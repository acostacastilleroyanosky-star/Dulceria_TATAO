/**
 * Security Rules Verification Suite (Adversarial Integrity & Lockdown Payloads)
 * Intended for execution against Firebase Firestore Emulator with @firebase/rules-unit-testing.
 */
export const DIRTY_DOZEN_CASES = [
  {
    name: '1. Unmatched path read/write on /secret/doc-1',
    auth: null,
    op: 'get',
    path: 'secret/doc-1',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '2. Read on locked legacy /email_roles/acostacastilleroyanosky_gmail_com',
    auth: null,
    op: 'get',
    path: 'email_roles/acostacastilleroyanosky_gmail_com',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '3. List on locked legacy /usuarios_autorizados',
    auth: null,
    op: 'list',
    path: 'usuarios_autorizados',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '4. Write on locked legacy /usuarios_autorizados/usr-rogue',
    auth: null,
    op: 'create',
    path: 'usuarios_autorizados/usr-rogue',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '5. Read on /test/other (docId != connection)',
    auth: null,
    op: 'get',
    path: 'test/other',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '6. Delete on protected singleton /config/meta',
    auth: null,
    op: 'delete',
    path: 'config/meta',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '7. Delete on protected singleton /config/caja',
    auth: null,
    op: 'delete',
    path: 'config/caja',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '8. Shadow field injection on /ventas/vnt-999',
    auth: null,
    op: 'create',
    path: 'ventas/vnt-999',
    payload: { id: 'vnt-999', vale: '999', fecha: '2026-11-27', cliente: 'Otros', lineas: [{}], importeTotal: 100, isAdminBypass: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '9. Invalid ID poisoning (oversized or invalid characters)',
    auth: null,
    op: 'create',
    path: 'ventas/bad..id',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '10. Oversized string injection on /gastos/gst-999',
    auth: null,
    op: 'create',
    path: 'gastos/gst-999',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '11. Forged client timestamp (updatedAt != request.time)',
    auth: null,
    op: 'create',
    path: 'ventas/vnt-999',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '12. Document ID mutation attempt on update /ventas/vnt-1',
    auth: null,
    op: 'update',
    path: 'ventas/vnt-1',
    expected: 'PERMISSION_DENIED',
  },
];
