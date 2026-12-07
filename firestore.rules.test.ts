/**
 * Security Rules Verification Specification — Dirty Dozen Test Matrix
 * Designed for @firebase/rules-unit-testing against firestore.rules.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  payload?: Record<string, unknown>;
  rationale: string;
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unverified Admin Email Spoof',
    collection: 'students',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    rationale: 'isBootstrapAdmin() mandates request.auth.token.email_verified == true.',
  },
  {
    id: 2,
    name: 'Self-Assigned Admin Role on Profile Create',
    collection: 'users',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { role: 'admin', status: 'aktif' },
    rationale: 'Non-bootstrap users may only self-register with role == guru.',
  },
  {
    id: 3,
    name: 'Privilege Escalation via Own Profile Update',
    collection: 'users',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { role: 'admin' },
    rationale: 'Self-update action allowlist only permits displayName, nbm, jabatan, updatedAt.',
  },
  {
    id: 4,
    name: 'Shadow Ghost Field Injection',
    collection: 'rombels',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { namaRombel: '1 Ismail', isVerified: true },
    rationale: 'isValidRombel enforces strict data.keys().hasOnly([...]).',
  },
  {
    id: 5,
    name: 'Cross-Tenant Student PII Scraping',
    collection: 'students',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    rationale: 'Student reads require isBootstrapAdmin() || ownerId == uid || uid in allowedUids.',
  },
  {
    id: 6,
    name: 'Path Variable ID Poisoning',
    collection: 'subjects',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'isValidId(subjectId) blocks IDs > 128 chars or non-[a-zA-Z0-9_-] characters.',
  },
  {
    id: 7,
    name: 'KKTP Out-of-Bounds Value Poisoning',
    collection: 'subjects',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { kktpPerJenjang: { k1: 999, k2: 75, k3: 75, k4: 75, k5: 75, k6: 75 } },
    rationale: 'isValidKktpMap requires every grade score k1..k6 to be number between 0 and 100.',
  },
  {
    id: 8,
    name: 'Orphaned Assessment Write',
    collection: 'assessments',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { studentId: 'ghost_student_999', rombelId: 'r1', subjectId: 's1' },
    rationale: 'Assessment create verifies student, rombel, and subject via exists() || existsAfter().',
  },
  {
    id: 9,
    name: 'Owner Hijacking on Update',
    collection: 'school_profiles',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { ownerId: 'attacker_uid' },
    rationale: 'Immutable ownerId check enforces incoming().ownerId == existing().ownerId.',
  },
  {
    id: 10,
    name: 'Client Timestamp Forgery',
    collection: 'students',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    rationale: 'Temporal integrity requires incoming().createdAt == request.time.',
  },
  {
    id: 11,
    name: 'Unbounded allowedUids Array Exhaustion',
    collection: 'rombels',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { allowedUids: Array.from({ length: 51 }, (_, i) => `u_${i}`) },
    rationale: 'isValidAllowedUids caps array size to >= 1 && <= 50.',
  },
  {
    id: 12,
    name: 'Oversized Address String Exhaustion',
    collection: 'students',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { alamatSiswa: 'A'.repeat(5000) },
    rationale: 'isValidStudent enforces alamatSiswa.size() <= 250.',
  },
];
