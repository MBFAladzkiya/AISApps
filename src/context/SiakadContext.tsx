import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  clearGoogleAccessToken,
  db,
  getGoogleAccessToken,
  handleFirestoreError,
  logoutGoogle,
  OperationType,
  reconnectGoogleSheets,
  signInWithGoogle,
} from '../lib/firebase';
import { seedSampleSchoolData } from '../lib/seedData';
import type { ParsedStudentRow } from '../lib/excelService';
import { setActiveSignatureAssets } from '../lib/pdfService';
import { MAX_SIGNATURE_DATA_URL_LENGTH } from '../lib/signatureImageProcessor';
import {
  canWriteDomain,
  ROLE_LABELS,
  type WriteDomain,
} from '../lib/rolePermissions';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  clampScore,
  clampTingkat,
  computeNilaiAkhir,
  computeStatusKetercapaian,
  generateCatatanCapaian,
  getFaseByTingkat,
  makeSafeDocId,
  normalizeSignerName,
  normalizeSignerNbm,
  sanitizeStr,
  type Assessment,
  type CompetencyMapping,
  type GradeProcessing,
  type GradeProcessingConfig,
  type GradeSourceMode,
  type ItemAssessment,
  type ItemAssessmentMode,
  type LingkupMateriItem,
  normalizeQuestionType,
  normalizeQuestionTypeCounts,
  type QuestionItem,
  type QuestionTypeCounts,
  type Rombel,
  type SchoolProfile,
  type SemesterType,
  type SignatureAssetConfig,
  type SignatureMode,
  type SignatureSettings,
  type StampAssetConfig,
  type Student,
  type StudentRemedialEntry,
  type Subject,
  type TeacherSignature,
  type UserProfile,
  type UserRole,
  type UserStatus,
} from '../types/siakad';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}

export interface ResetWorkspaceOptions {
  assessmentsAndGrades: boolean;
  competencyMappings: boolean;
  students: boolean;
  subjects: boolean;
  rombels: boolean;
  signatures: boolean;
  schoolProfile: boolean;
}

interface SiakadContextValue {
  firebaseUser: User | null;
  currentUserProfile: UserProfile | null;
  authReady: boolean;
  dataLoading: boolean;
  isBootstrapAdmin: boolean;
  isAdmin: boolean;
  actualRole: UserRole;
  previewRole: UserRole | null;
  effectiveRole: UserRole;
  isPreviewingRole: boolean;
  canPreviewRoles: boolean;
  setPreviewRole: (role: UserRole | null) => void;
  hasSheetsToken: boolean;

  schoolProfile: SchoolProfile | null;
  signatureSettings: SignatureSettings | null;
  teacherSignatures: TeacherSignature[];
  rombels: Rombel[];
  subjects: Subject[];
  students: Student[];
  assessments: Assessment[];
  competencyMappings: CompetencyMapping[];
  itemAssessments: ItemAssessment[];
  gradeProcessings: GradeProcessing[];
  users: UserProfile[];

  toasts: ToastMessage[];
  pushToast: (type: ToastMessage['type'], text: string) => void;
  dismissToast: (id: string) => void;

  handleSignIn: () => Promise<void>;
  handleReconnectSheets: () => Promise<string>;
  invalidateSheetsToken: () => void;
  handleSignOut: () => Promise<void>;

  saveSchoolProfile: (
    data: Omit<SchoolProfile, 'id' | 'ownerId' | 'allowedUids' | 'createdAt' | 'updatedAt' | 'spreadsheetId' | 'spreadsheetUrl' | 'spreadsheetTitle' | 'lastSyncedAt'>
  ) => Promise<void>;
  updateSpreadsheetMeta: (meta: {
    spreadsheetId: string;
    spreadsheetUrl: string;
    spreadsheetTitle: string;
    lastSyncedAt: string;
  }) => Promise<void>;

  saveSignatureSettings: (data: {
    mode: SignatureMode;
    kepsek: SignatureAssetConfig;
    kurikulum: SignatureAssetConfig;
    guruDefault: SignatureAssetConfig;
    stamp: StampAssetConfig;
  }) => Promise<void>;
  saveTeacherSignature: (
    data: {
      guruNama: string;
      guruNbm: string;
      imageDataUrl: string;
      whiteSensitivity: number;
      autoCrop: boolean;
      widthMm: number;
      offsetXMm: number;
      offsetYMm: number;
    },
    existingId?: string
  ) => Promise<void>;
  deleteTeacherSignature: (id: string) => Promise<void>;

  saveRombel: (
    data: Omit<Rombel, 'id' | 'ownerId' | 'allowedUids' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => Promise<void>;
  deleteRombel: (id: string) => Promise<void>;

  saveSubject: (
    data: Omit<Subject, 'id' | 'ownerId' | 'allowedUids' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => Promise<void>;
  deleteSubject: (id: string) => Promise<void>;

  saveStudent: (
    data: Omit<Student, 'id' | 'ownerId' | 'allowedUids' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => Promise<void>;
  deleteStudent: (id: string) => Promise<void>;
  bulkDeleteStudents: (ids: string[]) => Promise<number>;
  bulkImportStudents: (rows: ParsedStudentRow[]) => Promise<number>;

  saveAssessment: (params: {
    studentId: string;
    rombelId: string;
    subjectId: string;
    tingkat: number;
    namaMapel: string;
    kktpAcuan: number;
    tp1: number;
    tp2: number;
    tp3: number;
    tp4: number;
    sts: number;
    sas: number;
    catatanCapaian?: string;
  }) => Promise<void>;

  saveCompetencyMapping: (params: {
    rombelId: string;
    rombelNama: string;
    tingkat: number;
    subjectId: string;
    tahunPelajaran?: string;
    semester?: SemesterType;
    lingkupMateriList: LingkupMateriItem[];
    asasCatatan?: string;
    asasSyncedAt?: string;
    guruMapelNama?: string;
    guruMapelNbm?: string;
  }) => Promise<void>;
  deleteCompetencyMapping: (id: string) => Promise<void>;

  saveItemAssessment: (params: {
    mode: ItemAssessmentMode;
    lmNumber: number;
    rombelId: string;
    rombelNama: string;
    tingkat: number;
    subjectId: string;
    tahunPelajaran?: string;
    semester?: SemesterType;
    typeCounts: QuestionTypeCounts;
    questions: QuestionItem[];
    studentScores: Record<string, Record<string, number>>;
    guruMapelNama?: string;
    guruMapelNbm?: string;
    syncParallelClasses?: boolean;
  }) => Promise<void>;
  deleteItemAssessment: (id: string) => Promise<void>;

  saveGradeProcessing: (params: {
    sourceMode: GradeSourceMode;
    lmNumber: number;
    rombelId: string;
    rombelNama: string;
    tingkat: number;
    subjectId: string;
    tahunPelajaran?: string;
    semester?: SemesterType;
    kktp: number;
    config: GradeProcessingConfig;
    entries: Record<string, StudentRemedialEntry>;
    guruMapelNama?: string;
    guruMapelNbm?: string;
  }) => Promise<void>;
  deleteGradeProcessing: (id: string) => Promise<void>;

  updateUserAccount: (
    targetUid: string,
    patch: Partial<{
      displayName: string;
      nbm: string;
      jabatan: string;
      role: UserRole;
      status: UserStatus;
      assignedRombelIds: string[];
    }>
  ) => Promise<void>;
  grantStaffAccessToWorkspace: (targetUid: string) => Promise<void>;
  loadSampleData: () => Promise<void>;
  resetWorkspaceData: (options: ResetWorkspaceOptions) => Promise<{ deletedCount: number }>;
}

const SiakadContext = createContext<SiakadContextValue | null>(null);

export const SiakadProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [dataLoading, setDataLoading] = useState(false);
  const [hasSheetsToken, setHasSheetsToken] = useState(false);

  const [schoolProfile, setSchoolProfile] = useState<SchoolProfile | null>(null);
  const [signatureSettings, setSignatureSettings] = useState<SignatureSettings | null>(null);
  const [teacherSignatures, setTeacherSignatures] = useState<TeacherSignature[]>([]);
  const [rombels, setRombels] = useState<Rombel[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [competencyMappings, setCompetencyMappings] = useState<CompetencyMapping[]>([]);
  const [itemAssessments, setItemAssessments] = useState<ItemAssessment[]>([]);
  const [gradeProcessings, setGradeProcessings] = useState<GradeProcessing[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = (type: ToastMessage['type'], text: string) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  };

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const isBootstrapAdmin = Boolean(
    firebaseUser?.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL && firebaseUser?.emailVerified
  );

  const currentUserProfile = useMemo(() => {
    if (!firebaseUser) return null;
    return users.find((u) => u.uid === firebaseUser.uid) || null;
  }, [firebaseUser, users]);

  const isAdmin = isBootstrapAdmin || currentUserProfile?.role === 'admin';
  const actualRole: UserRole =
    currentUserProfile?.role || (isBootstrapAdmin ? 'admin' : 'guru');
  const canPreviewRoles = isAdmin;
  const [previewRole, setPreviewRoleState] = useState<UserRole | null>(null);

  const effectiveRole: UserRole =
    canPreviewRoles && previewRole ? previewRole : actualRole;
  const isPreviewingRole = Boolean(canPreviewRoles && previewRole);

  const assertCanWrite = (domain: WriteDomain, actionLabel: string): boolean => {
    if (canWriteDomain(effectiveRole, domain)) return true;
    pushToast(
      'error',
      `Peran ${ROLE_LABELS[effectiveRole]} tidak memiliki izin untuk ${actionLabel}.`
    );
    return false;
  };

  const setPreviewRole = (role: UserRole | null) => {
    if (!canPreviewRoles) {
      setPreviewRoleState(null);
      return;
    }
    if (!role || role === actualRole) {
      setPreviewRoleState(null);
      pushToast('info', 'Kembali ke tampilan peran asli akun Anda.');
      return;
    }
    setPreviewRoleState(role);
    pushToast(
      'info',
      `Mode Pratinjau Peran aktif: ${ROLE_LABELS[role]} (simulasi antarmuka, hak akses akun asli tetap aman).`
    );
  };

  // Sync allowedUids baseline for creating new records
  const getWorkspaceAllowedUids = (ownerUid: string): string[] => {
    const existingAllowed = schoolProfile?.allowedUids || [];
    const activeStaffUids = users.filter((u) => u.status === 'aktif').map((u) => u.uid);
    return Array.from(new Set([ownerUid, ...existingAllowed, ...activeStaffUids])).slice(0, 50);
  };

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        clearGoogleAccessToken();
        setHasSheetsToken(false);
        setPreviewRoleState(null);
        setFirebaseUser(null);
        setSchoolProfile(null);
        setSignatureSettings(null);
        setTeacherSignatures([]);
        setRombels([]);
        setSubjects([]);
        setStudents([]);
        setAssessments([]);
        setCompetencyMappings([]);
        setItemAssessments([]);
        setGradeProcessings([]);
        setUsers([]);
        setAuthReady(true);
        return;
      }

      setFirebaseUser(user);
      setHasSheetsToken(Boolean(getGoogleAccessToken()));

      // Ensure user profile exists in /users/{uid}
      try {
        const userRef = doc(db, 'users', user.uid);
        const snap = await getDoc(userRef);
        if (!snap.exists()) {
          const isBoot =
            user.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL && user.emailVerified;
          await setDoc(userRef, {
            uid: user.uid,
            email: sanitizeStr(user.email || '', 160),
            displayName: sanitizeStr(user.displayName || user.email?.split('@')[0] || 'Pengguna', 120),
            nbm: '',
            jabatan: isBoot ? 'Administrator Sekolah' : 'Pendidik / Guru',
            role: isBoot ? 'admin' : 'guru',
            status: 'aktif',
            assignedRombelIds: [],
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        console.error('Profile init warning:', err);
      } finally {
        setAuthReady(true);
      }
    });
    return () => unsub();
  }, []);

  // Firestore real-time listeners (strictly attached ONLY after authReady && firebaseUser)
  useEffect(() => {
    if (!authReady || !firebaseUser) return;

    setDataLoading(true);
    const uid = firebaseUser.uid;
    const isBoot =
      firebaseUser.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL && firebaseUser.emailVerified;

    const makeScopedQuery = (colName: string) =>
      isBoot
        ? query(collection(db, colName))
        : query(collection(db, colName), where('allowedUids', 'array-contains', uid));

    const usersQuery = isBoot
      ? query(collection(db, 'users'))
      : query(collection(db, 'users'), where('uid', '==', uid));

    let loadedCount = 0;
    const markLoaded = () => {
      loadedCount += 1;
      if (loadedCount >= 5) setDataLoading(false);
    };

    const unsubSchool = onSnapshot(
      makeScopedQuery('school_profiles'),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SchoolProfile, 'id'>) }));
        const main = list.find((p) => p.id === 'profil_utama') || list[0] || null;
        setSchoolProfile(main);
        markLoaded();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'school_profiles')
    );

    const unsubRombels = onSnapshot(
      makeScopedQuery('rombels'),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Rombel, 'id'>) }));
        list.sort((a, b) => a.tingkat - b.tingkat || a.namaRombel.localeCompare(b.namaRombel));
        setRombels(list);
        markLoaded();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'rombels')
    );

    const unsubSubjects = onSnapshot(
      makeScopedQuery('subjects'),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Subject, 'id'>) }));
        list.sort((a, b) => a.urutan - b.urutan || a.namaMapel.localeCompare(b.namaMapel));
        setSubjects(list);
        markLoaded();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'subjects')
    );

    const unsubStudents = onSnapshot(
      makeScopedQuery('students'),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Student, 'id'>) }));
        list.sort((a, b) => a.tingkat - b.tingkat || a.namaLengkap.localeCompare(b.namaLengkap));
        setStudents(list);
        markLoaded();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'students')
    );

    const unsubAssessments = onSnapshot(
      makeScopedQuery('assessments'),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Assessment, 'id'>) }));
        setAssessments(list);
        markLoaded();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'assessments')
    );

    const unsubCompetencyMappings = onSnapshot(
      makeScopedQuery('competency_mappings'),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<CompetencyMapping, 'id'>),
        }));
        setCompetencyMappings(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'competency_mappings')
    );

    const unsubItemAssessments = onSnapshot(
      makeScopedQuery('item_assessments'),
      (snap) => {
        const list = snap.docs.map((d) => {
          const raw = d.data() as Omit<ItemAssessment, 'id'>;
          return {
            id: d.id,
            ...raw,
            typeCounts: normalizeQuestionTypeCounts(raw.typeCounts),
            questions: Array.isArray(raw.questions)
              ? raw.questions.map((q) => ({
                  ...q,
                  jenis: normalizeQuestionType(q.jenis),
                }))
              : [],
          };
        });
        setItemAssessments(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'item_assessments')
    );

    const unsubGradeProcessings = onSnapshot(
      makeScopedQuery('grade_processings'),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<GradeProcessing, 'id'>),
        }));
        setGradeProcessings(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'grade_processings')
    );

    const unsubSignatureSettings = onSnapshot(
      makeScopedQuery('signature_settings'),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<SignatureSettings, 'id'>),
        }));
        const main = list.find((s) => s.id === 'utama') || list[0] || null;
        setSignatureSettings(main);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'signature_settings')
    );

    const unsubTeacherSignatures = onSnapshot(
      makeScopedQuery('teacher_signatures'),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<TeacherSignature, 'id'>),
        }));
        list.sort((a, b) => a.guruNama.localeCompare(b.guruNama));
        setTeacherSignatures(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'teacher_signatures')
    );

    const unsubUsers = onSnapshot(
      usersQuery,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<UserProfile, 'id'>) }));
        setUsers(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'users')
    );

    return () => {
      unsubSchool();
      unsubRombels();
      unsubSubjects();
      unsubStudents();
      unsubAssessments();
      unsubCompetencyMappings();
      unsubItemAssessments();
      unsubGradeProcessings();
      unsubSignatureSettings();
      unsubTeacherSignatures();
      unsubUsers();
    };
  }, [authReady, firebaseUser]);

  // Keep PDF generator synced with live Firestore TTD & Cap Sekolah assets
  useEffect(() => {
    setActiveSignatureAssets(signatureSettings, teacherSignatures);
  }, [signatureSettings, teacherSignatures]);

  const handleSignIn = async () => {
    const res = await signInWithGoogle();
    setHasSheetsToken(Boolean(res.accessToken));
    pushToast('success', `Selamat datang, ${res.user.displayName || res.user.email}`);
  };

  const handleReconnectSheets = async (): Promise<string> => {
    const token = await reconnectGoogleSheets();
    setHasSheetsToken(true);
    pushToast('success', 'Koneksi Google Sheets berhasil diaktifkan.');
    return token;
  };

  const invalidateSheetsToken = () => {
    clearGoogleAccessToken();
    setHasSheetsToken(false);
  };

  const handleSignOut = async () => {
    await logoutGoogle();
    setHasSheetsToken(false);
    pushToast('info', 'Anda telah keluar dari IAS (Integrated Assessment System).');
  };

  const saveSchoolProfile: SiakadContextValue['saveSchoolProfile'] = async (data) => {
    if (!firebaseUser) return;
    if (!assertCanWrite('school_profile', 'mengubah profil sekolah')) return;
    const profileId = schoolProfile?.id || 'profil_utama';
    const ref = doc(db, 'school_profiles', profileId);

    const sanitized = {
      namaSekolah: sanitizeStr(data.namaSekolah || 'Sekolah Dasar', 150),
      npsn: sanitizeStr(data.npsn, 20),
      nss: sanitizeStr(data.nss, 30),
      alamatLengkap: sanitizeStr(data.alamatLengkap, 300),
      kelurahan: sanitizeStr(data.kelurahan, 80),
      kecamatan: sanitizeStr(data.kecamatan, 80),
      kabupatenKota: sanitizeStr(data.kabupatenKota, 80),
      provinsi: sanitizeStr(data.provinsi, 80),
      kodePos: sanitizeStr(data.kodePos, 12),
      telepon: sanitizeStr(data.telepon, 30),
      emailSekolah: sanitizeStr(data.emailSekolah, 120),
      website: sanitizeStr(data.website, 150),
      kepalaSekolah: sanitizeStr(data.kepalaSekolah, 120),
      nbmKepalaSekolah: sanitizeStr(data.nbmKepalaSekolah, 40),
      manajerKurikulum: sanitizeStr(data.manajerKurikulum, 120),
      nbmManajerKurikulum: sanitizeStr(data.nbmManajerKurikulum, 40),
      tahunPelajaran: sanitizeStr(data.tahunPelajaran || '2026/2027', 20),
      semester: data.semester === 'Genap' ? 'Genap' : 'Gasal',
      tempatTanggalRapor: sanitizeStr(data.tempatTanggalRapor, 100),
      logoUrl:
        typeof data.logoUrl === 'string' &&
        (data.logoUrl === '' ||
          data.logoUrl.startsWith('data:image/') ||
          data.logoUrl.startsWith('https://') ||
          data.logoUrl.startsWith('/'))
          ? data.logoUrl.slice(0, 200000)
          : '',
    };

    try {
      if (schoolProfile) {
        await updateDoc(ref, {
          ...sanitized,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          ...sanitized,
          spreadsheetId: '',
          spreadsheetUrl: '',
          spreadsheetTitle: '',
          lastSyncedAt: '',
          ownerId: firebaseUser.uid,
          allowedUids: getWorkspaceAllowedUids(firebaseUser.uid),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      pushToast('success', 'Profil Sekolah & Tahun Ajaran berhasil disimpan.');
    } catch (err) {
      handleFirestoreError(err, schoolProfile ? OperationType.UPDATE : OperationType.CREATE, `school_profiles/${profileId}`);
    }
  };

  const updateSpreadsheetMeta: SiakadContextValue['updateSpreadsheetMeta'] = async (meta) => {
    if (!firebaseUser) return;
    if (!assertCanWrite('spreadsheet_meta', 'menyimpan sinkronisasi spreadsheet')) return;
    const profileId = schoolProfile?.id || 'profil_utama';
    const ref = doc(db, 'school_profiles', profileId);

    const sanitizedMeta = {
      spreadsheetId: sanitizeStr(meta.spreadsheetId, 128),
      spreadsheetUrl: sanitizeStr(meta.spreadsheetUrl, 300),
      spreadsheetTitle: sanitizeStr(meta.spreadsheetTitle, 160),
      lastSyncedAt: sanitizeStr(meta.lastSyncedAt, 60),
    };

    try {
      if (schoolProfile) {
        await updateDoc(ref, {
          ...sanitizedMeta,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          namaSekolah: 'SD Muhammadiyah',
          npsn: '',
          nss: '',
          alamatLengkap: '',
          kelurahan: '',
          kecamatan: '',
          kabupatenKota: '',
          provinsi: '',
          kodePos: '',
          telepon: '',
          emailSekolah: '',
          website: '',
          kepalaSekolah: '',
          nbmKepalaSekolah: '',
          manajerKurikulum: '',
          nbmManajerKurikulum: '',
          tahunPelajaran: '2026/2027',
          semester: 'Gasal',
          tempatTanggalRapor: '',
          ...sanitizedMeta,
          ownerId: firebaseUser.uid,
          allowedUids: getWorkspaceAllowedUids(firebaseUser.uid),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `school_profiles/${profileId}`);
    }
  };

  const sanitizeSigImage = (val: unknown): string => {
    if (typeof val !== 'string') return '';
    if (val === '') return '';
    if (!val.startsWith('data:image/')) return '';
    return val.slice(0, MAX_SIGNATURE_DATA_URL_LENGTH);
  };

  const clampNum = (val: unknown, min: number, max: number, fallback: number, decimals = 1): number => {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    const bounded = Math.max(min, Math.min(max, n));
    const factor = Math.pow(10, decimals);
    return Math.round(bounded * factor) / factor;
  };

  const sanitizeSignatureAsset = (asset: SignatureAssetConfig): SignatureAssetConfig => ({
    imageDataUrl: sanitizeSigImage(asset.imageDataUrl),
    whiteSensitivity: clampNum(asset.whiteSensitivity, 0, 100, 35, 0),
    autoCrop: Boolean(asset.autoCrop),
    widthMm: clampNum(asset.widthMm, 12, 60, 32, 1),
    offsetXMm: clampNum(asset.offsetXMm, -25, 25, 0, 1),
    offsetYMm: clampNum(asset.offsetYMm, -20, 20, 0, 1),
  });

  const saveSignatureSettings: SiakadContextValue['saveSignatureSettings'] = async (data) => {
    if (!firebaseUser) return;
    if (!assertCanWrite('signature_settings', 'menyimpan pengaturan TTD & Cap Sekolah')) return;

    const docId = signatureSettings?.id || 'utama';
    const ref = doc(db, 'signature_settings', docId);
    const targetVal =
      data.stamp.target === 'kurikulum' || data.stamp.target === 'both'
        ? data.stamp.target
        : 'kepsek';

    const payload = {
      mode: data.mode === 'digital' ? ('digital' as const) : ('manual' as const),
      kepsek: sanitizeSignatureAsset(data.kepsek),
      kurikulum: sanitizeSignatureAsset(data.kurikulum),
      guruDefault: sanitizeSignatureAsset(data.guruDefault),
      stamp: {
        enabled: Boolean(data.stamp.enabled),
        imageDataUrl: sanitizeSigImage(data.stamp.imageDataUrl),
        whiteSensitivity: clampNum(data.stamp.whiteSensitivity, 0, 100, 32, 0),
        autoCrop: Boolean(data.stamp.autoCrop),
        sizeMm: clampNum(data.stamp.sizeMm, 15, 55, 30, 1),
        offsetXMm: clampNum(data.stamp.offsetXMm, -30, 30, -10, 1),
        offsetYMm: clampNum(data.stamp.offsetYMm, -20, 20, -2, 1),
        opacity: clampNum(data.stamp.opacity, 0.1, 1, 0.78, 2),
        target: targetVal,
      },
    };

    try {
      if (signatureSettings) {
        await updateDoc(ref, {
          ...payload,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          ...payload,
          ownerId: firebaseUser.uid,
          allowedUids: getWorkspaceAllowedUids(firebaseUser.uid),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      pushToast('success', 'Pengaturan TTD & Cap Sekolah berhasil disimpan ke Firestore.');
    } catch (err) {
      handleFirestoreError(
        err,
        signatureSettings ? OperationType.UPDATE : OperationType.CREATE,
        `signature_settings/${docId}`
      );
    }
  };

  const saveTeacherSignature: SiakadContextValue['saveTeacherSignature'] = async (
    data,
    existingId
  ) => {
    if (!firebaseUser) return;
    if (!assertCanWrite('signature_settings', 'menyimpan tanda tangan guru')) return;

    const guruNama = sanitizeStr(data.guruNama, 120);
    const guruNbm = sanitizeStr(data.guruNbm, 40);
    if (!guruNama) {
      pushToast('error', 'Nama guru wajib diisi sebelum menyimpan tanda tangan.');
      return;
    }

    const normalizedKey = sanitizeStr(
      normalizeSignerNbm(guruNbm) || normalizeSignerName(guruNama),
      120
    );
    const id = existingId || makeSafeDocId('ttd_guru', normalizedKey || guruNama);
    const ref = doc(db, 'teacher_signatures', id);

    const payload = {
      guruNama,
      guruNbm,
      normalizedKey: normalizedKey || 'guru',
      imageDataUrl: sanitizeSigImage(data.imageDataUrl),
      whiteSensitivity: clampNum(data.whiteSensitivity, 0, 100, 35, 0),
      autoCrop: Boolean(data.autoCrop),
      widthMm: clampNum(data.widthMm, 12, 60, 30, 1),
      offsetXMm: clampNum(data.offsetXMm, -25, 25, 0, 1),
      offsetYMm: clampNum(data.offsetYMm, -20, 20, 0, 1),
    };

    try {
      if (existingId) {
        await updateDoc(ref, { ...payload, updatedAt: serverTimestamp() });
        pushToast('success', `Tanda tangan ${guruNama} berhasil diperbarui.`);
      } else {
        await setDoc(ref, {
          ...payload,
          ownerId: firebaseUser.uid,
          allowedUids: getWorkspaceAllowedUids(firebaseUser.uid),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        pushToast('success', `Tanda tangan ${guruNama} berhasil disimpan.`);
      }
    } catch (err) {
      handleFirestoreError(
        err,
        existingId ? OperationType.UPDATE : OperationType.CREATE,
        `teacher_signatures/${id}`
      );
    }
  };

  const deleteTeacherSignature: SiakadContextValue['deleteTeacherSignature'] = async (id) => {
    if (!assertCanWrite('signature_settings', 'menghapus tanda tangan guru')) return;
    try {
      await deleteDoc(doc(db, 'teacher_signatures', id));
      pushToast('info', 'Tanda tangan guru berhasil dihapus.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `teacher_signatures/${id}`);
    }
  };

  const saveRombel: SiakadContextValue['saveRombel'] = async (data, existingId) => {
    if (!firebaseUser) return;
    if (!assertCanWrite('rombel', 'mengelola data rombel')) return;
    const tingkat = clampTingkat(data.tingkat);
    const id = existingId || makeSafeDocId('rombel', data.namaRombel);
    const ref = doc(db, 'rombels', id);

    const payload = {
      namaRombel: sanitizeStr(data.namaRombel, 60),
      tingkat,
      fase: getFaseByTingkat(tingkat),
      waliKelasNama: sanitizeStr(data.waliKelasNama, 120),
      waliKelasNbm: sanitizeStr(data.waliKelasNbm, 40),
      waliKelasUid: sanitizeStr(data.waliKelasUid, 128),
      kapasitas: Math.max(1, Math.min(100, Math.round(Number(data.kapasitas) || 28))),
      ruang: sanitizeStr(data.ruang, 50),
      tahunPelajaran: sanitizeStr(data.tahunPelajaran || schoolProfile?.tahunPelajaran || '2026/2027', 20),
      semester: data.semester === 'Genap' ? 'Genap' : 'Gasal',
    };

    try {
      if (existingId) {
        await updateDoc(ref, { ...payload, updatedAt: serverTimestamp() });
        pushToast('success', `Rombel ${payload.namaRombel} berhasil diperbarui.`);
      } else {
        await setDoc(ref, {
          ...payload,
          ownerId: firebaseUser.uid,
          allowedUids: getWorkspaceAllowedUids(firebaseUser.uid),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        pushToast('success', `Rombel ${payload.namaRombel} berhasil ditambahkan.`);
      }
    } catch (err) {
      handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, `rombels/${id}`);
    }
  };

  const deleteRombel = async (id: string) => {
    if (!assertCanWrite('rombel', 'menghapus data rombel')) return;
    try {
      await deleteDoc(doc(db, 'rombels', id));
      pushToast('success', 'Rombel berhasil dihapus.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `rombels/${id}`);
    }
  };

  const saveSubject: SiakadContextValue['saveSubject'] = async (data, existingId) => {
    if (!firebaseUser) return;
    if (!assertCanWrite('subject_kktp', 'mengelola mata pelajaran dan KKTP')) return;
    const id = existingId || makeSafeDocId('mapel', data.kodeMapel);
    const ref = doc(db, 'subjects', id);

    const sanitizedPerRombel: Record<string, { nama: string; nbm: string }> = {};
    if (data.guruMapelPerRombel && typeof data.guruMapelPerRombel === 'object') {
      for (const [rId, info] of Object.entries(data.guruMapelPerRombel).slice(0, 40)) {
        const cleanRId = sanitizeStr(rId, 128);
        const cleanNama = sanitizeStr(info?.nama, 120);
        const cleanNbm = sanitizeStr(info?.nbm, 40);
        if (cleanRId && (cleanNama || cleanNbm)) {
          sanitizedPerRombel[cleanRId] = { nama: cleanNama, nbm: cleanNbm };
        }
      }
    }

    const payload = {
      kodeMapel: sanitizeStr(data.kodeMapel, 20).toUpperCase(),
      namaMapel: sanitizeStr(data.namaMapel, 120),
      kelompok: data.kelompok,
      urutan: Math.max(1, Math.min(99, Math.round(Number(data.urutan) || 1))),
      kktpPerJenjang: {
        k1: clampScore(data.kktpPerJenjang.k1),
        k2: clampScore(data.kktpPerJenjang.k2),
        k3: clampScore(data.kktpPerJenjang.k3),
        k4: clampScore(data.kktpPerJenjang.k4),
        k5: clampScore(data.kktpPerJenjang.k5),
        k6: clampScore(data.kktpPerJenjang.k6),
      },
      aktifPerJenjang: {
        k1: Boolean(data.aktifPerJenjang.k1),
        k2: Boolean(data.aktifPerJenjang.k2),
        k3: Boolean(data.aktifPerJenjang.k3),
        k4: Boolean(data.aktifPerJenjang.k4),
        k5: Boolean(data.aktifPerJenjang.k5),
        k6: Boolean(data.aktifPerJenjang.k6),
      },
      guruMapelNama: sanitizeStr(data.guruMapelNama, 120),
      guruMapelNbm: sanitizeStr(data.guruMapelNbm, 40),
      guruMapelPerRombel: sanitizedPerRombel,
    };

    try {
      if (existingId) {
        await updateDoc(ref, { ...payload, updatedAt: serverTimestamp() });
        pushToast('success', `Mapel ${payload.namaMapel} berhasil disimpan.`);
      } else {
        await setDoc(ref, {
          ...payload,
          ownerId: firebaseUser.uid,
          allowedUids: getWorkspaceAllowedUids(firebaseUser.uid),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        pushToast('success', `Mapel ${payload.namaMapel} berhasil ditambahkan.`);
      }
    } catch (err) {
      handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, `subjects/${id}`);
    }
  };

  const deleteSubject = async (id: string) => {
    if (!assertCanWrite('subject_kktp', 'menghapus mata pelajaran')) return;
    try {
      await deleteDoc(doc(db, 'subjects', id));
      pushToast('success', 'Mata pelajaran berhasil dihapus.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `subjects/${id}`);
    }
  };

  const saveStudent: SiakadContextValue['saveStudent'] = async (data, existingId) => {
    if (!firebaseUser) return;
    if (!assertCanWrite('student', 'mengelola data peserta didik')) return;
    const id = existingId || makeSafeDocId('siswa', data.nis || data.namaLengkap);
    const ref = doc(db, 'students', id);

    const matchedRombel = rombels.find((r) => r.id === data.rombelId);
    const payload = {
      nis: sanitizeStr(data.nis, 30),
      nisn: sanitizeStr(data.nisn, 20),
      namaLengkap: sanitizeStr(data.namaLengkap, 120),
      jenisKelamin: data.jenisKelamin === 'P' ? 'P' : 'L',
      tempatLahir: sanitizeStr(data.tempatLahir, 80),
      tanggalLahir: sanitizeStr(data.tanggalLahir, 25),
      agama: sanitizeStr(data.agama || 'Islam', 30),
      pendidikanSebelumnya: sanitizeStr(data.pendidikanSebelumnya, 120),
      alamatSiswa: sanitizeStr(data.alamatSiswa, 250),
      rombelId: matchedRombel ? matchedRombel.id : '',
      rombelNama: matchedRombel ? matchedRombel.namaRombel : sanitizeStr(data.rombelNama, 60),
      tingkat: matchedRombel ? matchedRombel.tingkat : clampTingkat(data.tingkat),
      namaAyah: sanitizeStr(data.namaAyah, 120),
      pekerjaanAyah: sanitizeStr(data.pekerjaanAyah, 80),
      namaIbu: sanitizeStr(data.namaIbu, 120),
      pekerjaanIbu: sanitizeStr(data.pekerjaanIbu, 80),
      alamatOrtu: sanitizeStr(data.alamatOrtu, 250),
      namaWali: sanitizeStr(data.namaWali, 120),
      pekerjaanWali: sanitizeStr(data.pekerjaanWali, 80),
      alamatWali: sanitizeStr(data.alamatWali, 250),
      noTelp: sanitizeStr(data.noTelp, 30),
      statusSiswa: data.statusSiswa || 'Aktif',
    };

    try {
      if (existingId) {
        await updateDoc(ref, { ...payload, updatedAt: serverTimestamp() });
        pushToast('success', `Biodata ${payload.namaLengkap} berhasil diperbarui.`);
      } else {
        await setDoc(ref, {
          ...payload,
          ownerId: firebaseUser.uid,
          allowedUids: getWorkspaceAllowedUids(firebaseUser.uid),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        pushToast('success', `Peserta didik ${payload.namaLengkap} berhasil ditambahkan.`);
      }
    } catch (err) {
      handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, `students/${id}`);
    }
  };

  const deleteStudent = async (id: string) => {
    if (!assertCanWrite('student', 'menghapus data peserta didik')) return;
    try {
      await deleteDoc(doc(db, 'students', id));
      pushToast('success', 'Data peserta didik berhasil dihapus.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `students/${id}`);
    }
  };

  const bulkDeleteStudents = async (ids: string[]): Promise<number> => {
    if (!firebaseUser) return 0;
    const uniqueIds = Array.from(new Set(ids.filter((id) => typeof id === 'string' && id.trim().length > 0)));
    if (uniqueIds.length === 0) return 0;
    if (!assertCanWrite('student', 'menghapus data peserta didik secara terfilter')) return 0;

    // Chunk in batches of 15 to respect Firestore 20-lookup-per-batch security rule limit
    const CHUNK_SIZE = 15;
    let deletedCount = 0;

    try {
      for (let i = 0; i < uniqueIds.length; i += CHUNK_SIZE) {
        const chunk = uniqueIds.slice(i, i + CHUNK_SIZE);
        const batch = writeBatch(db);
        chunk.forEach((studentId) => {
          batch.delete(doc(db, 'students', studentId));
        });
        await batch.commit();
        deletedCount += chunk.length;
      }

      pushToast(
        'success',
        `${deletedCount} biodata peserta didik terfilter berhasil dihapus permanen.`
      );
      return deletedCount;
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'students_bulk_delete');
      return deletedCount;
    }
  };

  const bulkImportStudents = async (rows: ParsedStudentRow[]): Promise<number> => {
    if (!firebaseUser || rows.length === 0) return 0;
    if (!assertCanWrite('student', 'mengimpor data peserta didik')) return 0;
    const allowedUids = getWorkspaceAllowedUids(firebaseUser.uid);

    // Match rombelName to existing rombel IDs (case-insensitive)
    const rombelByName = new Map(rombels.map((r) => [r.namaRombel.toLowerCase().trim(), r]));

    // Chunk in batches of 15 to respect Firestore 20-lookup-per-batch security rule limit
    let importedCount = 0;
    for (let i = 0; i < rows.length; i += 15) {
      const chunk = rows.slice(i, i + 15);
      const batch = writeBatch(db);
      const now = serverTimestamp();

      for (const row of chunk) {
        const matchedRombel = rombelByName.get(row.rombelNama.toLowerCase().trim());
        const existingByNisn =
          row.nisn && students.find((s) => s.nisn && s.nisn === row.nisn);
        const existingByNis =
          !existingByNisn && row.nis && students.find((s) => s.nis && s.nis === row.nis);
        const existingDoc = existingByNisn || existingByNis;

        const basePayload = {
          nis: sanitizeStr(row.nis, 30),
          nisn: sanitizeStr(row.nisn, 20),
          namaLengkap: sanitizeStr(row.namaLengkap, 120),
          jenisKelamin: row.jenisKelamin,
          tempatLahir: sanitizeStr(row.tempatLahir, 80),
          tanggalLahir: sanitizeStr(row.tanggalLahir, 25),
          agama: sanitizeStr(row.agama || 'Islam', 30),
          pendidikanSebelumnya: sanitizeStr(row.pendidikanSebelumnya, 120),
          alamatSiswa: sanitizeStr(row.alamatSiswa, 250),
          rombelId: matchedRombel ? matchedRombel.id : '',
          rombelNama: matchedRombel ? matchedRombel.namaRombel : sanitizeStr(row.rombelNama, 60),
          tingkat: matchedRombel ? matchedRombel.tingkat : clampTingkat(row.tingkat),
          namaAyah: sanitizeStr(row.namaAyah, 120),
          pekerjaanAyah: sanitizeStr(row.pekerjaanAyah, 80),
          namaIbu: sanitizeStr(row.namaIbu, 120),
          pekerjaanIbu: sanitizeStr(row.pekerjaanIbu, 80),
          alamatOrtu: sanitizeStr(row.alamatOrtu, 250),
          namaWali: sanitizeStr(row.namaWali, 120),
          pekerjaanWali: sanitizeStr(row.pekerjaanWali, 80),
          alamatWali: sanitizeStr(row.alamatWali, 250),
          noTelp: sanitizeStr(row.noTelp, 30),
          statusSiswa: row.statusSiswa || 'Aktif',
        };

        if (existingDoc) {
          batch.update(doc(db, 'students', existingDoc.id), {
            ...basePayload,
            updatedAt: now,
          });
        } else {
          const newId = makeSafeDocId('siswa', row.nis || row.nisn || row.namaLengkap);
          batch.set(doc(db, 'students', newId), {
            ...basePayload,
            ownerId: firebaseUser.uid,
            allowedUids,
            createdAt: now,
            updatedAt: now,
          });
        }
        importedCount += 1;
      }

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'students_bulk_import');
      }
    }

    pushToast('success', `${importedCount} data peserta didik berhasil diimpor.`);
    return importedCount;
  };

  const saveAssessment: SiakadContextValue['saveAssessment'] = async (params) => {
    if (!firebaseUser) return;
    if (!assertCanWrite('assessment', 'menyimpan penilaian siswa')) return;
    const tp1 = clampScore(params.tp1);
    const tp2 = clampScore(params.tp2);
    const tp3 = clampScore(params.tp3);
    const tp4 = clampScore(params.tp4);
    const sts = clampScore(params.sts);
    const sas = clampScore(params.sas);
    const kktpAcuan = clampScore(params.kktpAcuan);
    const nilaiAkhir = computeNilaiAkhir({ tp1, tp2, tp3, tp4, sts, sas });
    const statusKetercapaian = computeStatusKetercapaian(nilaiAkhir, kktpAcuan);
    const catatanCapaian = sanitizeStr(
      params.catatanCapaian && params.catatanCapaian.trim()
        ? params.catatanCapaian
        : generateCatatanCapaian(params.namaMapel, nilaiAkhir, kktpAcuan),
      500
    );

    const docId = `nilai_${params.studentId}_${params.subjectId}`.slice(0, 120);
    const existing = assessments.find((a) => a.id === docId);
    const ref = doc(db, 'assessments', docId);

    const payload = {
      rombelId: params.rombelId,
      tingkat: clampTingkat(params.tingkat),
      tahunPelajaran: sanitizeStr(schoolProfile?.tahunPelajaran || '2026/2027', 20),
      semester: schoolProfile?.semester === 'Genap' ? ('Genap' as const) : ('Gasal' as const),
      tp1,
      tp2,
      tp3,
      tp4,
      sts,
      sas,
      nilaiAkhir,
      kktpAcuan,
      statusKetercapaian,
      catatanCapaian,
    };

    try {
      if (existing) {
        await updateDoc(ref, {
          ...payload,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          studentId: params.studentId,
          subjectId: params.subjectId,
          ...payload,
          ownerId: firebaseUser.uid,
          allowedUids: getWorkspaceAllowedUids(firebaseUser.uid),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, existing ? OperationType.UPDATE : OperationType.CREATE, `assessments/${docId}`);
    }
  };

  const saveCompetencyMapping: SiakadContextValue['saveCompetencyMapping'] = async (params) => {
    if (!firebaseUser) return;
    if (!assertCanWrite('competency_mapping', 'mengelola pemetaan ATP / LM / TP')) return;
    const tingkat = clampTingkat(params.tingkat);
    const semester: SemesterType =
      params.semester === 'Genap'
        ? 'Genap'
        : params.semester === 'Gasal'
        ? 'Gasal'
        : schoolProfile?.semester || 'Gasal';
    const tahunPelajaran = sanitizeStr(
      params.tahunPelajaran || schoolProfile?.tahunPelajaran || '2026/2027',
      20
    );
    const cleanScope = (params.rombelId || `k${tingkat}`).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40);
    const cleanSubj = params.subjectId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40);
    const docId = `map_${cleanScope}_${cleanSubj}_${semester.toLowerCase()}`.slice(0, 120);
    const ref = doc(db, 'competency_mappings', docId);
    const existing = competencyMappings.find((m) => m.id === docId);

    // Strictly sanitize & bound LM 1..10 and TP 1..12
    const sanitizedLms: LingkupMateriItem[] = params.lingkupMateriList
      .slice(0, 10)
      .map((lm, lmIdx) => {
        const lmNum = Math.max(1, Math.min(10, Math.round(Number(lm.lmNumber) || lmIdx + 1)));
        const tps = (lm.tujuanPembelajaran || []).slice(0, 12).map((tp, tpIdx) => {
          const tpNum = Math.max(1, Math.min(12, Math.round(Number(tp.tpNumber) || tpIdx + 1)));
          return {
            tpNumber: tpNum,
            kodeTp: sanitizeStr(tp.kodeTp || `LM${lmNum}.TP${tpNum}`, 20),
            deskripsi: sanitizeStr(tp.deskripsi, 300),
            includedInAsas: Boolean(tp.includedInAsas),
          };
        });
        const anyTpInAsas = tps.some((t) => t.includedInAsas);
        return {
          lmNumber: lmNum,
          judulLm: sanitizeStr(lm.judulLm, 180),
          aktif: Boolean(lm.aktif),
          includedInAsas: tps.length > 0 ? anyTpInAsas : Boolean(lm.includedInAsas),
          tujuanPembelajaran: tps,
        };
      });

    const payload = {
      rombelId: sanitizeStr(params.rombelId, 128),
      rombelNama: sanitizeStr(params.rombelNama || `Kelas ${tingkat}`, 60),
      tingkat,
      tahunPelajaran,
      semester,
      lingkupMateriList: sanitizedLms,
      asasCatatan: sanitizeStr(params.asasCatatan ?? existing?.asasCatatan ?? '', 500),
      asasSyncedAt: sanitizeStr(
        params.asasSyncedAt || new Date().toLocaleString('id-ID'),
        60
      ),
      guruMapelNama: sanitizeStr(params.guruMapelNama ?? existing?.guruMapelNama ?? '', 120),
      guruMapelNbm: sanitizeStr(params.guruMapelNbm ?? existing?.guruMapelNbm ?? '', 40),
    };

    try {
      if (existing) {
        await updateDoc(ref, {
          ...payload,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          subjectId: params.subjectId,
          ...payload,
          ownerId: firebaseUser.uid,
          allowedUids: getWorkspaceAllowedUids(firebaseUser.uid),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      pushToast('success', 'Pemetaan Kompetensi SLM & ASAS berhasil disimpan.');
    } catch (err) {
      handleFirestoreError(
        err,
        existing ? OperationType.UPDATE : OperationType.CREATE,
        `competency_mappings/${docId}`
      );
    }
  };

  const deleteCompetencyMapping: SiakadContextValue['deleteCompetencyMapping'] = async (id) => {
    if (!assertCanWrite('competency_mapping', 'menghapus pemetaan kompetensi')) return;
    try {
      await deleteDoc(doc(db, 'competency_mappings', id));
      pushToast('info', 'Pemetaan kompetensi berhasil dihapus.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `competency_mappings/${id}`);
    }
  };

  const saveItemAssessment: SiakadContextValue['saveItemAssessment'] = async (params) => {
    if (!firebaseUser) return;
    if (!assertCanWrite('item_assessment', 'mengelola penilaian butir soal')) return;
    const tingkat = clampTingkat(params.tingkat);
    const mode: ItemAssessmentMode = params.mode === 'ASAS' ? 'ASAS' : 'SLM';
    const lmNumber =
      mode === 'ASAS' ? 0 : Math.max(1, Math.min(10, Math.round(Number(params.lmNumber) || 1)));
    const semester: SemesterType =
      params.semester === 'Genap'
        ? 'Genap'
        : params.semester === 'Gasal'
        ? 'Gasal'
        : schoolProfile?.semester || 'Gasal';
    const tahunPelajaran = sanitizeStr(
      params.tahunPelajaran || schoolProfile?.tahunPelajaran || '2026/2027',
      20
    );

    const buildItemDocId = (scopeId: string) => {
      const cleanScope = (scopeId || `k${tingkat}`).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 34);
      const cleanSubj = params.subjectId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 34);
      const suffix = mode === 'ASAS' ? 'asas' : `slm_lm${lmNumber}`;
      return `item_${cleanScope}_${cleanSubj}_${semester.toLowerCase()}_${suffix}`.slice(0, 120);
    };

    const docId = buildItemDocId(params.rombelId);
    const ref = doc(db, 'item_assessments', docId);
    const existing = itemAssessments.find((item) => item.id === docId);

    const sanitizedCounts: QuestionTypeCounts = normalizeQuestionTypeCounts(params.typeCounts);

    const sanitizedQuestions: QuestionItem[] = params.questions.slice(0, 100).map((q, idx) => ({
      no: idx + 1,
      jenis: normalizeQuestionType(q.jenis),
      kodeTp: sanitizeStr(q.kodeTp, 25),
      lmNumber: Math.max(1, Math.min(10, Math.round(Number(q.lmNumber) || 1))),
      tpNumber: Math.max(1, Math.min(12, Math.round(Number(q.tpNumber) || 1))),
      skorMax: Math.max(1, Math.min(100, Number(q.skorMax) || 1)),
    }));

    const maxByNo = new Map<string, number>();
    sanitizedQuestions.forEach((q) => maxByNo.set(String(q.no), q.skorMax));

    const sanitizeScoresMap = (
      rawMap: Record<string, Record<string, number>> | undefined
    ): Record<string, Record<string, number>> => {
      const cleaned: Record<string, Record<string, number>> = {};
      const studentEntries = Object.entries(rawMap || {}).slice(0, 100);
      for (const [stId, row] of studentEntries) {
        if (!stId) continue;
        const cleanRow: Record<string, number> = {};
        for (const [qNo, rawScore] of Object.entries(row || {})) {
          const qMax = maxByNo.get(qNo);
          if (qMax === undefined) continue;
          const num = Number(rawScore);
          if (Number.isFinite(num)) {
            cleanRow[qNo] = Math.max(0, Math.min(qMax, Math.round(num * 100) / 100));
          }
        }
        cleaned[stId] = cleanRow;
      }
      return cleaned;
    };

    const isSameInstrument = (other: ItemAssessment): boolean => {
      const cA = normalizeQuestionTypeCounts(other.typeCounts);
      if (
        cA.pgSederhana !== sanitizedCounts.pgSederhana ||
        cA.pgKategori !== sanitizedCounts.pgKategori ||
        cA.mamc !== sanitizedCounts.mamc ||
        cA.esay !== sanitizedCounts.esay ||
        cA.uraian !== sanitizedCounts.uraian
      ) {
        return false;
      }
      const qA = other.questions || [];
      if (qA.length !== sanitizedQuestions.length) return false;
      for (let i = 0; i < qA.length; i++) {
        const a = qA[i];
        const b = sanitizedQuestions[i];
        if (
          a.no !== b.no ||
          normalizeQuestionType(a.jenis) !== b.jenis ||
          sanitizeStr(a.kodeTp, 25) !== b.kodeTp ||
          Number(a.lmNumber) !== b.lmNumber ||
          Number(a.tpNumber) !== b.tpNumber ||
          Number(a.skorMax) !== b.skorMax
        ) {
          return false;
        }
      }
      return true;
    };

    const sanitizedScores = sanitizeScoresMap(params.studentScores);

    const payload = {
      rombelId: sanitizeStr(params.rombelId, 128),
      rombelNama: sanitizeStr(params.rombelNama || `Kelas ${tingkat}`, 60),
      tingkat,
      tahunPelajaran,
      semester,
      typeCounts: sanitizedCounts,
      questions: sanitizedQuestions,
      studentScores: sanitizedScores,
      guruMapelNama: sanitizeStr(params.guruMapelNama ?? existing?.guruMapelNama ?? '', 120),
      guruMapelNbm: sanitizeStr(params.guruMapelNbm ?? existing?.guruMapelNbm ?? '', 40),
    };

    try {
      if (existing) {
        await updateDoc(ref, {
          ...payload,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          mode,
          lmNumber,
          subjectId: params.subjectId,
          ...payload,
          ownerId: firebaseUser.uid,
          allowedUids: getWorkspaceAllowedUids(firebaseUser.uid),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      // Automatically propagate question structure, LM.TP mapping & max scores to parallel classes of the same tingkat
      const syncedParallelNames: string[] = [];
      const shouldSyncParallel =
        params.syncParallelClasses !== false &&
        Boolean(params.rombelId) &&
        sanitizedQuestions.length > 0;

      if (shouldSyncParallel) {
        const parallelRombels = rombels
          .filter((r) => r.tingkat === tingkat && r.id !== params.rombelId)
          .sort((a, b) => a.namaRombel.localeCompare(b.namaRombel));

        if (parallelRombels.length > 0) {
          const subjectObj = subjects.find((s) => s.id === params.subjectId);
          const batch = writeBatch(db);
          let pendingBatchOps = 0;

          for (const pr of parallelRombels) {
            const pDocId = buildItemDocId(pr.id);
            const existingParallel = itemAssessments.find((item) => item.id === pDocId);

            // Skip no-op write if sibling class already has identical question mapping
            if (existingParallel && isSameInstrument(existingParallel)) {
              continue;
            }

            const pRef = doc(db, 'item_assessments', pDocId);
            const subjectRombelGuru = subjectObj?.guruMapelPerRombel?.[pr.id];
            const resolvedParallelGuruNama = sanitizeStr(
              existingParallel?.guruMapelNama ||
                subjectRombelGuru?.nama ||
                subjectObj?.guruMapelNama ||
                params.guruMapelNama ||
                '',
              120
            );
            const resolvedParallelGuruNbm = sanitizeStr(
              existingParallel?.guruMapelNbm ||
                subjectRombelGuru?.nbm ||
                subjectObj?.guruMapelNbm ||
                params.guruMapelNbm ||
                '',
              40
            );

            if (existingParallel) {
              // Preserve sibling class student scores, safely clamped to updated skorMax
              const preservedScores = sanitizeScoresMap(existingParallel.studentScores);
              batch.update(pRef, {
                rombelId: sanitizeStr(pr.id, 128),
                rombelNama: sanitizeStr(pr.namaRombel, 60),
                tingkat,
                tahunPelajaran,
                semester,
                typeCounts: sanitizedCounts,
                questions: sanitizedQuestions,
                studentScores: preservedScores,
                guruMapelNama: resolvedParallelGuruNama,
                guruMapelNbm: resolvedParallelGuruNbm,
                updatedAt: serverTimestamp(),
              });
            } else {
              batch.set(pRef, {
                mode,
                lmNumber,
                subjectId: params.subjectId,
                rombelId: sanitizeStr(pr.id, 128),
                rombelNama: sanitizeStr(pr.namaRombel, 60),
                tingkat,
                tahunPelajaran,
                semester,
                typeCounts: sanitizedCounts,
                questions: sanitizedQuestions,
                studentScores: {},
                guruMapelNama: resolvedParallelGuruNama,
                guruMapelNbm: resolvedParallelGuruNbm,
                ownerId: firebaseUser.uid,
                allowedUids: getWorkspaceAllowedUids(firebaseUser.uid),
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }

            syncedParallelNames.push(pr.namaRombel);
            pendingBatchOps += 1;
          }

          if (pendingBatchOps > 0) {
            await batch.commit();
          }
        }
      }

      const modeLabel = mode === 'ASAS' ? 'ASAS' : `SLM LM ${lmNumber}`;
      if (syncedParallelNames.length > 0) {
        pushToast(
          'success',
          `Instrumen & skor ${modeLabel} berhasil disimpan. Pemetaan soal otomatis diterapkan ke kelas paralel: ${syncedParallelNames.join(', ')}.`
        );
      } else {
        pushToast('success', `Instrumen & skor butir soal ${modeLabel} berhasil disimpan.`);
      }
    } catch (err) {
      handleFirestoreError(
        err,
        existing ? OperationType.UPDATE : OperationType.CREATE,
        `item_assessments/${docId}`
      );
    }
  };

  const deleteItemAssessment: SiakadContextValue['deleteItemAssessment'] = async (id) => {
    if (!assertCanWrite('item_assessment', 'menghapus data penilaian butir soal')) return;
    try {
      await deleteDoc(doc(db, 'item_assessments', id));
      pushToast('info', 'Data penilaian berbasis butir soal berhasil dihapus.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `item_assessments/${id}`);
    }
  };

  const saveGradeProcessing: SiakadContextValue['saveGradeProcessing'] = async (params) => {
    if (!firebaseUser) return;
    if (!assertCanWrite('grade_processing', 'mengelola remedial, pengayaan & nilai jadi')) return;
    const tingkat = clampTingkat(params.tingkat);
    const sourceMode: GradeSourceMode =
      params.sourceMode === 'ASAS'
        ? 'ASAS'
        : params.sourceMode === 'REKAP'
        ? 'REKAP'
        : 'SLM';
    const lmNumber =
      sourceMode === 'SLM'
        ? Math.max(1, Math.min(10, Math.round(Number(params.lmNumber) || 1)))
        : 0;
    const semester: SemesterType =
      params.semester === 'Genap'
        ? 'Genap'
        : params.semester === 'Gasal'
        ? 'Gasal'
        : schoolProfile?.semester || 'Gasal';
    const tahunPelajaran = sanitizeStr(
      params.tahunPelajaran || schoolProfile?.tahunPelajaran || '2026/2027',
      20
    );
    const kktp = Math.max(0, Math.min(100, Math.round(Number(params.kktp) || 75)));

    const cleanScope = (params.rombelId || `k${tingkat}`).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 32);
    const cleanSubj = params.subjectId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 32);
    const modeSuffix =
      sourceMode === 'SLM' ? `slm_lm${lmNumber}` : sourceMode.toLowerCase();
    const docId = `proc_${cleanScope}_${cleanSubj}_${semester.toLowerCase()}_${modeSuffix}`.slice(
      0,
      120
    );
    const ref = doc(db, 'grade_processings', docId);
    const existing = gradeProcessings.find((item) => item.id === docId);

    const safeMin = Math.max(0, Math.min(100, Number(params.config.katrolMin) || Math.min(98, kktp + 1)));
    const safeMax = Math.max(safeMin, Math.min(100, Number(params.config.katrolMax) || 95));

    const sanitizedConfig: GradeProcessingConfig = {
      remedialCapMode:
        params.config.remedialCapMode === 'best_score' ||
        params.config.remedialCapMode === 'avg_original_remedial'
          ? params.config.remedialCapMode
          : 'cap_kktp',
      allowRemedialEnrichmentOverride: Boolean(params.config.allowRemedialEnrichmentOverride),
      enrichmentRule:
        params.config.enrichmentRule === 'avg_score' ||
        params.config.enrichmentRule === 'keep_original'
          ? params.config.enrichmentRule
          : 'max_score',
      katrolEnabled: Boolean(params.config.katrolEnabled),
      katrolMin: Math.round(safeMin * 10) / 10,
      katrolMax: Math.round(safeMax * 10) / 10,
      roundToInteger: Boolean(params.config.roundToInteger),
    };

    const parseNullableScore = (val: unknown): number | null => {
      if (val === null || val === undefined || val === '') return null;
      const num = Number(val);
      if (!Number.isFinite(num)) return null;
      return Math.max(0, Math.min(100, Math.round(num * 10) / 10));
    };

    const sanitizedEntries: Record<string, StudentRemedialEntry> = {};
    for (const [stId, entry] of Object.entries(params.entries || {}).slice(0, 100)) {
      if (!stId) continue;
      const rawAsli = Number(entry?.nilaiAsliAudit);
      sanitizedEntries[stId] = {
        r1: parseNullableScore(entry?.r1),
        r2: parseNullableScore(entry?.r2),
        p: parseNullableScore(entry?.p),
        nilaiAsliAudit: Number.isFinite(rawAsli)
          ? Math.max(0, Math.min(100, Math.round(rawAsli * 10) / 10))
          : 0,
        catatan: sanitizeStr(entry?.catatan || '', 160),
      };
    }

    const payload = {
      rombelId: sanitizeStr(params.rombelId, 128),
      rombelNama: sanitizeStr(params.rombelNama || `Kelas ${tingkat}`, 60),
      tingkat,
      tahunPelajaran,
      semester,
      kktp,
      config: sanitizedConfig,
      entries: sanitizedEntries,
      guruMapelNama: sanitizeStr(params.guruMapelNama ?? existing?.guruMapelNama ?? '', 120),
      guruMapelNbm: sanitizeStr(params.guruMapelNbm ?? existing?.guruMapelNbm ?? '', 40),
    };

    try {
      if (existing) {
        await updateDoc(ref, {
          ...payload,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          sourceMode,
          lmNumber,
          subjectId: params.subjectId,
          ...payload,
          ownerId: firebaseUser.uid,
          allowedUids: getWorkspaceAllowedUids(firebaseUser.uid),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      pushToast(
        'success',
        `Pengolahan Remedial, Pengayaan & Nilai Jadi (${
          sourceMode === 'SLM' ? `SLM LM ${lmNumber}` : sourceMode
        }) berhasil disimpan.`
      );
    } catch (err) {
      handleFirestoreError(
        err,
        existing ? OperationType.UPDATE : OperationType.CREATE,
        `grade_processings/${docId}`
      );
    }
  };

  const deleteGradeProcessing: SiakadContextValue['deleteGradeProcessing'] = async (id) => {
    if (!assertCanWrite('grade_processing', 'menghapus pengolahan remedial & nilai jadi')) return;
    try {
      await deleteDoc(doc(db, 'grade_processings', id));
      pushToast('info', 'Data pengolahan remedial & katrol nilai berhasil dihapus.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `grade_processings/${id}`);
    }
  };

  const updateUserAccount: SiakadContextValue['updateUserAccount'] = async (targetUid, patch) => {
    const ref = doc(db, 'users', targetUid);
    const sanitized: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.displayName !== undefined) sanitized.displayName = sanitizeStr(patch.displayName, 120);
    if (patch.nbm !== undefined) sanitized.nbm = sanitizeStr(patch.nbm, 40);
    if (patch.jabatan !== undefined) sanitized.jabatan = sanitizeStr(patch.jabatan, 80);
    if (isBootstrapAdmin) {
      if (patch.role !== undefined) sanitized.role = patch.role;
      if (patch.status !== undefined) sanitized.status = patch.status;
      if (patch.assignedRombelIds !== undefined) {
        sanitized.assignedRombelIds = patch.assignedRombelIds.slice(0, 20);
      }
    }

    try {
      await updateDoc(ref, sanitized);
      pushToast('success', 'Data pengguna berhasil diperbarui.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${targetUid}`);
    }
  };

  const grantStaffAccessToWorkspace = async (targetUid: string) => {
    if (!firebaseUser) return;
    if (!assertCanWrite('school_profile', 'mengelola hak akses kolaborasi pengguna')) return;

    const mergeAllowed = (current: string[], ownerId: string) =>
      Array.from(new Set([ownerId, ...current, targetUid])).slice(0, 50);

    const targets: { col: string; id: string; allowedUids: string[] }[] = [];
    if (schoolProfile) {
      targets.push({
        col: 'school_profiles',
        id: schoolProfile.id,
        allowedUids: mergeAllowed(schoolProfile.allowedUids, schoolProfile.ownerId),
      });
    }
    rombels.forEach((r) =>
      targets.push({ col: 'rombels', id: r.id, allowedUids: mergeAllowed(r.allowedUids, r.ownerId) })
    );
    subjects.forEach((s) =>
      targets.push({ col: 'subjects', id: s.id, allowedUids: mergeAllowed(s.allowedUids, s.ownerId) })
    );
    students.forEach((st) =>
      targets.push({ col: 'students', id: st.id, allowedUids: mergeAllowed(st.allowedUids, st.ownerId) })
    );
    assessments.forEach((a) =>
      targets.push({ col: 'assessments', id: a.id, allowedUids: mergeAllowed(a.allowedUids, a.ownerId) })
    );
    competencyMappings.forEach((cm) =>
      targets.push({
        col: 'competency_mappings',
        id: cm.id,
        allowedUids: mergeAllowed(cm.allowedUids, cm.ownerId),
      })
    );
    itemAssessments.forEach((ia) =>
      targets.push({
        col: 'item_assessments',
        id: ia.id,
        allowedUids: mergeAllowed(ia.allowedUids, ia.ownerId),
      })
    );
    gradeProcessings.forEach((gp) =>
      targets.push({
        col: 'grade_processings',
        id: gp.id,
        allowedUids: mergeAllowed(gp.allowedUids, gp.ownerId),
      })
    );
    if (signatureSettings) {
      targets.push({
        col: 'signature_settings',
        id: signatureSettings.id,
        allowedUids: mergeAllowed(signatureSettings.allowedUids, signatureSettings.ownerId),
      });
    }
    teacherSignatures.forEach((ts) =>
      targets.push({
        col: 'teacher_signatures',
        id: ts.id,
        allowedUids: mergeAllowed(ts.allowedUids, ts.ownerId),
      })
    );

    try {
      for (let i = 0; i < targets.length; i += 12) {
        const chunk = targets.slice(i, i + 12);
        const batch = writeBatch(db);
        const now = serverTimestamp();
        chunk.forEach((t) => {
          batch.update(doc(db, t.col, t.id), {
            allowedUids: t.allowedUids,
            updatedAt: now,
          });
        });
        await batch.commit();
      }
      pushToast('success', 'Hak akses kolaborasi data sekolah berhasil diberikan ke pengguna tersebut.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'grant_staff_access');
    }
  };

  const loadSampleData = async () => {
    if (!firebaseUser) return;
    if (!assertCanWrite('school_profile', 'memuat data contoh sekolah')) return;
    await seedSampleSchoolData(firebaseUser.uid, getWorkspaceAllowedUids(firebaseUser.uid));
    pushToast('success', 'Data contoh SD Muhammadiyah Al Adzkiya (6 Rombel, 10 Mapel KKTP, 10 Siswa & Penilaian) berhasil dimuat.');
  };

  const resetWorkspaceData = async (
    options: ResetWorkspaceOptions
  ): Promise<{ deletedCount: number }> => {
    if (!firebaseUser) return { deletedCount: 0 };
    if (actualRole !== 'admin' || effectiveRole !== 'admin' || isPreviewingRole) {
      pushToast(
        'error',
        'Fitur reset data hanya dapat dijalankan oleh Admin Sekolah (bukan dalam mode pratinjau peran).'
      );
      return { deletedCount: 0 };
    }

    const targets: { col: string; id: string }[] = [];

    if (options.assessmentsAndGrades) {
      gradeProcessings.forEach((gp) => targets.push({ col: 'grade_processings', id: gp.id }));
      itemAssessments.forEach((ia) => targets.push({ col: 'item_assessments', id: ia.id }));
      assessments.forEach((a) => targets.push({ col: 'assessments', id: a.id }));
    }

    if (options.competencyMappings) {
      competencyMappings.forEach((cm) => targets.push({ col: 'competency_mappings', id: cm.id }));
    }

    if (options.students) {
      students.forEach((st) => targets.push({ col: 'students', id: st.id }));
    }

    if (options.subjects) {
      subjects.forEach((s) => targets.push({ col: 'subjects', id: s.id }));
    }

    if (options.rombels) {
      rombels.forEach((r) => targets.push({ col: 'rombels', id: r.id }));
    }

    if (options.signatures) {
      teacherSignatures.forEach((ts) => targets.push({ col: 'teacher_signatures', id: ts.id }));
      if (
        signatureSettings &&
        (isBootstrapAdmin || signatureSettings.ownerId === firebaseUser.uid)
      ) {
        targets.push({ col: 'signature_settings', id: signatureSettings.id });
      }
    }

    if (
      options.schoolProfile &&
      schoolProfile &&
      (isBootstrapAdmin || schoolProfile.ownerId === firebaseUser.uid)
    ) {
      targets.push({ col: 'school_profiles', id: schoolProfile.id });
    }

    if (targets.length === 0) {
      pushToast('info', 'Tidak ada data yang dipilih atau ditemukan untuk direset.');
      return { deletedCount: 0 };
    }

    try {
      const BATCH_LIMIT = 350;
      for (let i = 0; i < targets.length; i += BATCH_LIMIT) {
        const chunk = targets.slice(i, i + BATCH_LIMIT);
        const batch = writeBatch(db);
        chunk.forEach((t) => {
          batch.delete(doc(db, t.col, t.id));
        });
        await batch.commit();
      }

      // Clear stale assignedRombelIds on staff profiles if rombels were wiped
      if (options.rombels && isBootstrapAdmin) {
        const staffWithRombels = users.filter(
          (u) => Array.isArray(u.assignedRombelIds) && u.assignedRombelIds.length > 0
        );
        if (staffWithRombels.length > 0) {
          const batch = writeBatch(db);
          const now = serverTimestamp();
          staffWithRombels.forEach((u) => {
            batch.update(doc(db, 'users', u.uid), {
              assignedRombelIds: [],
              updatedAt: now,
            });
          });
          await batch.commit();
        }
      }

      if (options.signatures) {
        setActiveSignatureAssets(null, []);
      }

      pushToast(
        'success',
        `Reset berhasil: ${targets.length} data input sekolah telah dihapus secara permanen.`
      );
      return { deletedCount: targets.length };
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'reset_workspace_data');
      return { deletedCount: 0 };
    }
  };

  return (
    <SiakadContext.Provider
      value={{
        firebaseUser,
        currentUserProfile,
        authReady,
        dataLoading,
        isBootstrapAdmin,
        isAdmin,
        actualRole,
        previewRole,
        effectiveRole,
        isPreviewingRole,
        canPreviewRoles,
        setPreviewRole,
        hasSheetsToken,
        schoolProfile,
        signatureSettings,
        teacherSignatures,
        rombels,
        subjects,
        students,
        assessments,
        competencyMappings,
        itemAssessments,
        gradeProcessings,
        users,
        toasts,
        pushToast,
        dismissToast,
        handleSignIn,
        handleReconnectSheets,
        invalidateSheetsToken,
        handleSignOut,
        saveSchoolProfile,
        updateSpreadsheetMeta,
        saveSignatureSettings,
        saveTeacherSignature,
        deleteTeacherSignature,
        saveRombel,
        deleteRombel,
        saveSubject,
        deleteSubject,
        saveStudent,
        deleteStudent,
        bulkDeleteStudents,
        bulkImportStudents,
        saveAssessment,
        saveCompetencyMapping,
        deleteCompetencyMapping,
        saveItemAssessment,
        deleteItemAssessment,
        saveGradeProcessing,
        deleteGradeProcessing,
        updateUserAccount,
        grantStaffAccessToWorkspace,
        loadSampleData,
        resetWorkspaceData,
      }}
    >
      {children}
    </SiakadContext.Provider>
  );
};

export function useSiakad(): SiakadContextValue {
  const ctx = useContext(SiakadContext);
  if (!ctx) throw new Error('useSiakad must be used inside SiakadProvider');
  return ctx;
}
