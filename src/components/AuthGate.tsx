import React, { useState } from 'react';
import { Building2, ShieldCheck, Smartphone, WifiOff } from 'lucide-react';
import { useERP } from '../contexts/ERPContext';

export const AuthGate: React.FC = () => {
  const { signIn, settings, isOnline } = useERP();
  const [signingIn, setSigningIn] = useState(false);

  const handleLogin = async () => {
    setSigningIn(true);
    try {
      await signIn();
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F9FC] dark:bg-slate-950 flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-sm p-8">
        <div className="flex items-center gap-3.5 mb-6">
          <div className="w-12 h-12 rounded-2xl bg-[#0066FF] text-white flex items-center justify-center shadow-sm">
            <Building2 className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
              {settings.business.shopName}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Rampur Bus Stand · North 24 Parganas, WB
            </p>
          </div>
        </div>

        <h2 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight text-balance">
          Building Materials Business ERP
        </h2>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          Sign in to manage counter billing, warehouse stock, contractor Khata dues, supplier bills, expenses, and store customization.
        </p>

        {!isOnline && (
          <div className="mt-4 flex items-center gap-2 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 px-3.5 py-2.5 text-xs font-medium text-amber-800 dark:text-amber-300">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>Internet connection required for initial Google sign-in.</span>
          </div>
        )}

        <button
          onClick={handleLogin}
          disabled={signingIn || !isOnline}
          className="mt-6 w-full h-12 rounded-xl bg-[#0066FF] hover:bg-blue-700 disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2.5 transition-colors shadow-xs cursor-pointer"
        >
          <ShieldCheck className="w-5 h-5" />
          {signingIn ? 'Signing in...' : 'Sign in with Google'}
        </button>

        <div className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-3 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Role-Based Access</span>
          </div>
          <div className="flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-[#0066FF] shrink-0" />
            <span>Installable PWA</span>
          </div>
        </div>
      </div>
    </div>
  );
};
