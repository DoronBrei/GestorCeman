# Security Specification — Gestor CEMAN (Phase 0 TDD)

## 1. Data Invariants
1. **Verified Identity**: All reads and writes require `request.auth != null` and `request.auth.token.email_verified == true`.
2. **RBAC & PII Protection**:
   - `users/{userId}` can only be read by the owning user or an admin. Self-created profiles cannot set `role == 'admin'` or `ativo == true` unless created by an admin.
   - PII-heavy collections (`servidores`, `terceirizados`, `egressos`) and unit operational data can only be read/listed by `isAdmin()`, `isActiveOperator()`, or the record creator (`resource.data.createdBy == request.auth.uid`).
3. **Referential & Boundary Integrity**:
   - All document IDs must satisfy `^[a-zA-Z0-9_\-]+$` and length `<= 128`.
   - Every string field has an explicit `.size()` bound matching `firebase-blueprint.json`.
   - `createdBy` must equal `request.auth.uid` on `create` and is immutable on `update`.
   - `createdAt` must equal `request.time` on `create` and is immutable on `update`.
   - `updatedAt` must equal `request.time` on `create` and `update`.
4. **Domain Logic Invariants**:
   - `materiais`: `qtdEmUso >= 0`, `qtdDanificados >= 0`, `estoqueTotal >= 0`, and `qtdEmUso + qtdDanificados <= estoqueTotal` so `disponiveis` is never negative.
   - `movimentacoesEstoque`: `motivo.size() >= 3` (mandatory motivation) and `exists(/databases/$(database)/documents/materiais/$(incoming().materialId))` or `existsAfter(...)`.
   - `inscricoesAbono`: `horasSolicitadas > 0 && horasSolicitadas <= 48`, parent `intersticios/$(intersticioId)` and `servidores/$(servidorId)` must exist.
   - `relatoriosMissao`: parent `missoes/$(missaoId)` must exist. Subcollections (`/componentes`, `/egressos`, `/materiais`) enforce Master Gate check against parent `relatoriosMissao/{relatorioId}`.
   - `frequenciasEgressos`: parent `intersticios/$(intersticioId)` must exist. Subcollections (`/itens`, `/conferencias`) enforce Master Gate check against parent `frequenciasEgressos/{frequenciaId}`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Read/Write**: Unauthenticated request attempting to read `/servidores` or write `/missoes/m1`. -> `PERMISSION_DENIED`
2. **Email Spoofing (`email_verified: false`)**: Request with `email: "upjsacharlie@gmail.com"` and `email_verified: false` reading `/servidores`. -> `PERMISSION_DENIED`
3. **Privilege Escalation on Profile Create**: Non-admin user creating `/users/{uid}` with `role: "admin"` and `ativo: true`. -> `PERMISSION_DENIED`
4. **Shadow Field Injection ("Ghost Field")**: Operator creating `/missoes/m1` with extra key `approvedBySystem: true`. -> `PERMISSION_DENIED`
5. **Identity Spoofing on Create**: Operator creating `/servidores/s1` with `createdBy: "other_uid"`. -> `PERMISSION_DENIED`
6. **ID Poisoning**: Operator creating `/materiais/bad$id_with_spaces_or_1500_chars` violating `isValidId()`. -> `PERMISSION_DENIED`
7. **Resource Exhaustion (1MB String)**: Operator creating `/missoes/m1` with `descricao` > 1000 chars. -> `PERMISSION_DENIED`
8. **Negative Available Stock**: Operator updating `/materiais/mat1` with `qtdEmUso: 10, qtdDanificados: 5, estoqueTotal: 10`. -> `PERMISSION_DENIED`
9. **Unmotivated Stock Movement**: Operator creating `/movimentacoesEstoque/mov1` with `motivo: ""` (< 3 chars). -> `PERMISSION_DENIED`
10. **Temporal Tampering**: Operator creating `/intersticios/int1` with client-supplied `createdAt` not equal to `request.time`. -> `PERMISSION_DENIED`
11. **Orphan Subcollection Write**: Operator creating `/relatoriosMissao/nonexistent/materiais/m1` without valid parent doc. -> `PERMISSION_DENIED`
12. **Blanket List Query by Unauthorized User**: Unapproved non-creator user listing `/egressos` (PII). -> `PERMISSION_DENIED`
