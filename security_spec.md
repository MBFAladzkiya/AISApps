# Security Specification — SIAKAD Merdeka

## 1. Data Invariants
1. **Default Deny & Verified Auth**: No unauthenticated or unverified-email user can read or write any document across any collection.
2. **No Self-Assigned Privilege Escalation**: A newly registered user in `/users/{userId}` can only create their own document with `role: 'guru'` (except the bootstrapped school admin `adm.sdmbfaladzkiya@gmail.com` with `email_verified == true` who may initialize as `'admin'`). Users cannot mutate their own `role`, `status`, `uid`, `email`, or `createdAt`.
3. **PII Isolation (Students & Users)**: Student biodata (`/students/{studentId}`, containing NISN, addresses, parent names, and phone numbers) and user profiles (`/users/{userId}`) are strictly restricted to the document `ownerId`, explicitly authorized school staff in `allowedUids` (bounded `<= 50`), or the verified bootstrapped admin. Arbitrary signed-in users outside `allowedUids` receive `PERMISSION_DENIED` on both `get` and `list`.
4. **Relational Integrity**: Every `/assessments/{assessmentId}` document must reference an existing (or atomically created via `existsAfter`) `studentId`, `rombelId`, and `subjectId`. Every `/students/{studentId}` with a non-empty `rombelId` must reference an existing (or atomically created) rombel.
5. **Immutable Ownership & Server Timestamps**: `ownerId` and `createdAt` are immutable after creation. `createdAt == request.time` on create; `updatedAt == request.time` on create and update.
6. **Strict Schema & Bounds**: Every string enforces `.size() <= maxLength` matching `firebase-blueprint.json`; every numeric score/KKTP is bounded `[0, 100]`; `tingkat` is bounded `[1, 6]`; every `allowedUids` array is bounded `[1, 50]` with verified string head; unknown/shadow fields are rejected via `hasOnly` and `affectedKeys().hasOnly()`.

## 2. The "Dirty Dozen" Adversarial Payloads (All MUST fail with PERMISSION_DENIED)
1. **Unverified Admin Spoof**: Sign in with `email: 'adm.sdmbfaladzkiya@gmail.com'`, `email_verified: false` -> attempt to read `/students`.
2. **Self-Assigned Admin Escalation (Create)**: Regular user creates `/users/{uid}` with `{ role: 'admin', ... }`.
3. **Role Tampering (Update)**: Regular user updates own `/users/{uid}` changing `role` from `'guru'` to `'admin'`.
4. **Shadow Ghost Field Injection**: Authorized user creates `/rombels/r1` including extra field `{ isVerified: true }`.
5. **Cross-Tenant Student PII Read**: Unrelated signed-in user attempts `get` or `list` on `/students/{studentId}` where they are not in `allowedUids`.
6. **ID Poisoning / Resource Exhaustion**: User attempts `create` on `/subjects/{200-char-invalid-id}` containing spaces or > 128 chars.
7. **KKTP Out-of-Bounds Value Poisoning**: User updates `/subjects/{id}` with `kktpPerJenjang.k1 = 999` or string `"high"`.
8. **Orphaned Assessment Write**: User creates `/assessments/a1` pointing to a non-existent `studentId: 'nonexistent_student'`.
9. **Owner Hijacking on Update**: Collaborator updates `/school_profiles/main` attempting to change `ownerId` to their own UID.
10. **Client Timestamp Forgery**: User creates `/students/s1` with a backdated `createdAt` timestamp instead of `serverTimestamp()`.
11. **Unbounded Array Denial-of-Wallet**: User creates `/rombels/r1` with `allowedUids` containing 51 entries.
12. **Oversized String Exhaustion**: User updates `/students/s1` setting `alamatSiswa` to a 5,000-character string (> 250 max).
