# Security Specification & Threat Model — Hena Builders ERP

## 1. Data Invariants
1. **Verified Identity Gate:** Every read and write requires `request.auth != null && request.auth.token.email_verified == true`.
2. **Owner Bootstrap & Non-Escalation:** Only `sahinreza025@gmail.com` (verified) or an existing `/admins/{uid}` document holds `isAdmin()` authority. Self-registration in `/users/{uid}` is locked to `role == 'Viewer'` unless performed by an Admin or the verified owner email.
3. **PII Isolation (`/users`):** User profiles containing emails and roles can only be read by the account owner (`request.auth.uid == userId`) or an Admin (`isAdmin()`). Unrelated users cannot list or read other staff PII.
4. **Path ID & Payload Bounds:** All document IDs match `^[a-zA-Z0-9_-]{1,128}$`. All string fields enforce explicit `.size()` maximums, all numeric amounts/quantities validate numeric types and non-negative constraints where required, and line-item arrays are bounded (`size() <= 100`).
5. **Temporal & Creator Integrity:** `createdAt == request.time` on document creation; `updatedAt == request.time` and `createdAt == existing().createdAt` on updates. `createdBy` / `performedBy` / `actorUid` must match `request.auth.uid` on create and remain immutable.
6. **Append-Only Audit & Stock Ledgers:** `auditLogs` cannot be updated or deleted by any client. `stockLedger` cannot be updated by non-admins.
7. **Terminal Invoice Locking:** Cancelled `sales` or `purchases` documents cannot be modified by non-admins once `status == 'cancelled'`.

## 2. Dirty Dozen Adversarial Payloads
1. **Unauthenticated Read:** Anonymous client attempts `get /products/p1` -> `PERMISSION_DENIED`.
2. **Unverified Email Spoof:** Authenticated user with `email_verified: false` claiming `email: 'sahinreza025@gmail.com'` attempts `write /settings/business` -> `PERMISSION_DENIED`.
3. **Self-Privilege Escalation on Signup:** New user writes `/users/{uid}` with `role: 'Super Admin'` -> `PERMISSION_DENIED`.
4. **Self-Role Update:** Existing `Sales Employee` updates `/users/{uid}` changing `role` to `'Admin'` -> `PERMISSION_DENIED`.
5. **PII Blanket Read:** Non-admin staff attempts `get /users/other_uid` or `list /users` -> `PERMISSION_DENIED`.
6. **Shadow Field Injection:** Staff sends `create /customers/c1` with extra ghost field `isApproved: true` -> `PERMISSION_DENIED` (blocked by `hasOnly`).
7. **ID Poisoning:** Client writes `/products/` with 500-char ID or invalid characters `../etc/passwd` -> `PERMISSION_DENIED`.
8. **Payload Size DoS:** Client writes `/products/p1` with 100KB `description` -> `PERMISSION_DENIED`.
9. **Spoofed Timestamp:** Client writes `/sales/s1` with backdated `createdAt` instead of `serverTimestamp()` -> `PERMISSION_DENIED`.
10. **Audit Trail Tampering:** Staff attempts `update` or `delete` on `/auditLogs/log1` -> `PERMISSION_DENIED`.
11. **Terminal Invoice Mutation:** Non-admin staff updates a `cancelled` sale invoice -> `PERMISSION_DENIED`.
12. **Creator Impersonation:** Staff creates `/expenses/e1` with `createdBy: 'another_uid'` -> `PERMISSION_DENIED`.
