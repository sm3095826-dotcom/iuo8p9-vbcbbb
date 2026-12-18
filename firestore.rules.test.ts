/**
 * Security Rules Specification Verification Suite (Dirty Dozen Payloads)
 * Documents expected PERMISSION_DENIED outcomes for adversarial operations.
 */

export interface DirtyDozenCase {
  id: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  description: string;
  payload?: Record<string, unknown>;
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 'DD-01',
    collection: 'products',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    description: 'Unauthenticated request cannot read catalog products.',
  },
  {
    id: 'DD-02',
    collection: 'settings',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    description: 'Unverified email token claiming owner email cannot modify store settings.',
    payload: { id: 'business', payload: { shopName: 'Hijacked' } },
  },
  {
    id: 'DD-03',
    collection: 'users',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Non-admin user cannot self-assign Super Admin role on profile creation.',
    payload: { uid: 'attacker', role: 'Super Admin', active: true },
  },
  {
    id: 'DD-04',
    collection: 'users',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    description: 'Sales Employee cannot elevate own role to Admin via update.',
    payload: { role: 'Admin' },
  },
  {
    id: 'DD-05',
    collection: 'users',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    description: 'Non-admin user cannot list other staff PII documents.',
  },
  {
    id: 'DD-06',
    collection: 'customers',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Shadow ghost field rejected by strict keys().hasOnly() blueprint.',
    payload: { id: 'c1', name: 'Test', shadowAdmin: true },
  },
  {
    id: 'DD-07',
    collection: 'products',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Invalid path ID rejected by isValidId() regex and size guard.',
  },
  {
    id: 'DD-08',
    collection: 'products',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Oversized description (>1000 chars) rejected by string size guard.',
  },
  {
    id: 'DD-09',
    collection: 'sales',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Client-spoofed createdAt timestamp rejected by request.time check.',
  },
  {
    id: 'DD-10',
    collection: 'auditLogs',
    operation: 'delete',
    expected: 'PERMISSION_DENIED',
    description: 'Audit logs are strictly append-only; delete always denied.',
  },
  {
    id: 'DD-11',
    collection: 'sales',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    description: 'Cancelled invoices cannot be mutated by non-admin staff.',
  },
  {
    id: 'DD-12',
    collection: 'expenses',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Impersonated createdBy UID rejected by request.auth.uid equality check.',
  },
];
