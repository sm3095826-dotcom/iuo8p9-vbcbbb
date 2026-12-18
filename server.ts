import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import { GoogleGenAI } from '@google/genai';
import firebaseConfig from './firebase-applet-config.json' with { type: 'json' };

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const adminApp = getApps().length
  ? getApp()
  : initializeApp({
      projectId: firebaseConfig.projectId,
    });

const adminAuth = getAuth(adminApp);

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

interface AuthRequest extends Request {
  user?: DecodedIdToken;
}

const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized: Missing authentication token' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Unauthorized: Empty authentication token' });
    return;
  }

  try {
    req.user = await adminAuth.verifyIdToken(token);
    next();
  } catch (err) {
    console.error('Token verification failed:', err);
    res.status(401).json({ error: 'Unauthorized: Invalid or expired token' });
  }
};

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '12mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', service: 'hena-builders-erp' });
  });

  app.post('/api/ai/analyze-image', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({ error: 'GEMINI_API_KEY is not configured in server environment.' });
        return;
      }

      const { imageBase64, mimeType, mode, customHint } = req.body as {
        imageBase64?: string;
        mimeType?: string;
        mode?: 'bill_ocr' | 'material_inspect';
        customHint?: string;
      };

      if (!imageBase64 || typeof imageBase64 !== 'string') {
        res.status(400).json({ error: 'Image payload is required.' });
        return;
      }

      const allowedMimeTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
      const safeMime = mimeType && allowedMimeTypes.has(mimeType) ? mimeType : 'image/jpeg';
      const cleanedBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, '');

      if (cleanedBase64.length > 11_000_000) {
        res.status(400).json({ error: 'Image size exceeds 8MB limit.' });
        return;
      }

      const analysisMode = mode === 'material_inspect' ? 'material_inspect' : 'bill_ocr';

      if (analysisMode === 'bill_ocr') {
        const promptText =
          'Extract structured supplier bill, challan, or expense receipt details from this image for a building materials store (cement, sand, stone chips, TMT steel, PVC pipes, tiles, hardware). ' +
          (customHint ? `Additional user note: ${customHint}. ` : '') +
          'If a field is unreadable, return an empty string or 0.';

        const interaction = await ai.interactions.create({
          model: 'gemini-4-hydrogen',
          input: [
            { type: 'image', mime_type: safeMime, data: cleanedBase64 },
            { type: 'text', text: promptText },
          ],
          system_instruction:
            'You are an accurate Indian building materials accounting OCR assistant. Return strictly valid JSON matching the schema.',
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                supplierOrVendor: { type: 'string' },
                invoiceOrBillNo: { type: 'string' },
                date: { type: 'string', description: 'YYYY-MM-DD if visible' },
                suggestedExpenseCategory: { type: 'string' },
                items: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      name: { type: 'string' },
                      quantity: { type: 'number' },
                      unit: { type: 'string' },
                      rate: { type: 'number' },
                      amount: { type: 'number' },
                    },
                    required: ['name', 'quantity', 'unit', 'rate', 'amount'],
                  },
                },
                taxAmount: { type: 'number' },
                totalAmount: { type: 'number' },
                summaryNote: { type: 'string' },
              },
              required: ['supplierOrVendor', 'invoiceOrBillNo', 'items', 'totalAmount', 'summaryNote'],
            },
          },
        });

        const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
        res.json({ mode: 'bill_ocr', result: parsed });
        return;
      }

      const inspectPrompt =
        'Inspect this building materials or warehouse photo. Identify the material name, suggested category (Cement, Sand, Stone Chips, TMT Steel, PVC Pipes, Plumbing Materials, Sanitary Ware, Tiles, Adhesives, Other Materials), brand if visible, suggested unit (Bag, CFT, KG, Piece, Bundle, Ton, Box), estimated visible quantity, and condition notes. ' +
        (customHint ? `Additional user note: ${customHint}` : '');

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: [
          { type: 'image', mime_type: safeMime, data: cleanedBase64 },
          { type: 'text', text: inspectPrompt },
        ],
        system_instruction:
          'You are an experienced building materials warehouse inspector in West Bengal, India. Return strictly valid JSON matching the schema.',
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              materialName: { type: 'string' },
              brand: { type: 'string' },
              category: { type: 'string' },
              unit: { type: 'string' },
              estimatedQuantity: { type: 'number' },
              conditionAssessment: { type: 'string' },
              suggestedDescription: { type: 'string' },
            },
            required: [
              'materialName',
              'brand',
              'category',
              'unit',
              'estimatedQuantity',
              'conditionAssessment',
              'suggestedDescription',
            ],
          },
        },
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
      res.json({ mode: 'material_inspect', result: parsed });
    } catch (error: unknown) {
      console.error('AI image analysis error:', error);
      const message = error instanceof Error ? error.message : 'Failed to analyze image';
      res.status(500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Hena Builders ERP server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
