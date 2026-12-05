# Security & Integrity Specification — Dulcería TATAO Firestore (Open Workspace Mode)

## 1. Data Invariants
1. **Default-Deny Catch-All**: Every path not explicitly matched is denied (`allow read, write: if false`).
2. **Legacy Auth/PII Lockdown**:
   - `/email_roles/{emailKey}` and `/usuarios_autorizados/{usuarioId}` are locked (`allow read, write: if false;`) so existing records remain intact and unexposed while login/roles are disabled.
3. **Direct Workspace Access (Temporary Open Mode)**:
   - Gmail authentication and role gates (`Administrador`, `Operador`, `Lector`) are temporarily removed so management can open `/config/*` and the 10 workspace collections directly.
   - `allowedEmails` is optional on all documents so existing cloud records remain readable/updatable and new writes do not require Gmail addresses.
4. **Query Bounds**:
   - Workspace `list` operations validate `request.query.limit == null || request.query.limit <= 10000` and `/test/{docId}` is restricted to `docId == 'connection'`.
5. **Path ID & Payload Integrity**:
   - All document IDs match `^[a-zA-Z0-9_\-]+$` (`<= 128` chars) and `incoming().id == docId` (and `incoming().id == existing().id` on `update`).
   - All strings enforce explicit `.size()` bounds.
   - All arrays enforce explicit `.size() <= MAX` bounds and first-element checks when non-empty.
   - All `create` and `update` operations validate `request.resource.data.keys().hasAll(...)` and `hasOnly(...)` plus `updatedAt == request.time`.
   - `config/meta` and `config/caja` disable client `delete` (`allow delete: if false;`).

## 2. Adversarial Integrity Test Payloads (Expected: `PERMISSION_DENIED`)
1. Read/write on unmatched arbitrary path `/secret/doc-1` -> DENIED.
2. Read/write on locked `/email_roles/user_gmail_com` -> DENIED.
3. Read/write on locked `/usuarios_autorizados/usr-1` -> DENIED.
4. Read on `/test/other` (`docId != 'connection'`) -> DENIED.
5. Delete on `/config/meta` or `/config/caja` -> DENIED.
6. Shadow field injection: `create` `/ventas/vnt-999` with extra field `isAdminBypass: true` -> DENIED (`hasOnly` check).
7. Invalid ID poisoning: `create` `/ventas/bad..id` or 200-char ID -> DENIED (`isValidId`).
8. Unbounded/oversized string injection: `create` `/gastos/gst-999` with 2,000-char `concepto` -> DENIED.
9. Client-forged timestamp: `create` `/ventas/vnt-999` with `updatedAt != request.time` -> DENIED.
10. ID immutability violation on `update` `/ventas/vnt-1` changing `id` -> DENIED (`incoming().id == existing().id`).
