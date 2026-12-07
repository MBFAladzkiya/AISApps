import type {
  Assessment,
  GenderType,
  Rombel,
  SchoolProfile,
  Student,
  StudentStatus,
  Subject,
} from '../types/siakad';
import { clampTingkat, sanitizeStr } from '../types/siakad';
import { STUDENT_EXCEL_HEADERS, type ParsedStudentRow } from './excelService';

const SHEETS_API_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';

export const SIAKAD_SHEET_TABS = [
  'Profil_Sekolah',
  'Kelas_Rombel',
  'Mapel_KKTP',
  'Biodata_Siswa',
  'Nilai_Analisis',
] as const;

export class SheetsApiError extends Error {
  status: number;
  isAuthError: boolean;

  constructor(message: string, status: number, isAuthError = false) {
    super(message);
    this.name = 'SheetsApiError';
    this.status = status;
    this.isAuthError = isAuthError;
  }
}

export function extractSpreadsheetId(input: string): string {
  const trimmed = input.trim();
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (match && match[1]) return match[1];
  return trimmed.replace(/^\/+|\/+$/g, '');
}

function assertValidSpreadsheetId(id: string): void {
  if (!id || !/^[a-zA-Z0-9-_]{15,128}$/.test(id)) {
    throw new Error(
      'URL atau ID Google Spreadsheet tidak valid. Salin tautan lengkap dari bilah alamat browser (contoh: https://docs.google.com/spreadsheets/d/.../edit).'
    );
  }
}

async function sheetsFetch<T>(url: string, accessToken: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });

  if (!res.ok) {
    let rawMsg = `Google Sheets API error (${res.status})`;
    try {
      const errBody = await res.json();
      if (errBody?.error?.message) {
        rawMsg = errBody.error.message;
      }
    } catch {
      // ignore json parse error
    }

    const lower = rawMsg.toLowerCase();
    const isAuthError =
      res.status === 401 ||
      (res.status === 403 &&
        (lower.includes('insufficient authentication scopes') ||
          lower.includes('invalid authentication credentials') ||
          lower.includes('unauthenticated')));

    if (isAuthError) {
      throw new SheetsApiError(
        'Sesi izin Google Sheets kedaluwarsa atau belum dicentang. Klik "Aktifkan / Perbarui Izin Google Sheets" dan setujui izin akses.',
        res.status,
        true
      );
    }
    if (res.status === 403) {
      throw new SheetsApiError(
        `Akses ditolak oleh Google Sheets: ${rawMsg}. Pastikan akun Google Anda memiliki hak Editor pada spreadsheet tersebut.`,
        res.status,
        false
      );
    }
    if (res.status === 404) {
      throw new SheetsApiError(
        'Google Spreadsheet tidak ditemukan. Periksa kembali URL atau ID spreadsheet Anda.',
        res.status,
        false
      );
    }
    throw new SheetsApiError(rawMsg, res.status, false);
  }

  return (await res.json()) as T;
}

export interface SpreadsheetMeta {
  spreadsheetId: string;
  spreadsheetUrl: string;
  title: string;
  sheetTitles: string[];
}

export async function fetchSpreadsheetMetadata(
  accessToken: string,
  rawIdOrUrl: string
): Promise<SpreadsheetMeta> {
  const spreadsheetId = extractSpreadsheetId(rawIdOrUrl);
  assertValidSpreadsheetId(spreadsheetId);
  const data = await sheetsFetch<{
    spreadsheetId: string;
    spreadsheetUrl: string;
    properties: { title: string };
    sheets: { properties: { title: string; sheetId: number } }[];
  }>(
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}?fields=spreadsheetId,spreadsheetUrl,properties.title,sheets.properties(title,sheetId)`,
    accessToken
  );

  return {
    spreadsheetId: data.spreadsheetId,
    spreadsheetUrl: data.spreadsheetUrl,
    title: data.properties?.title || 'Google Spreadsheet',
    sheetTitles: (data.sheets || []).map((s) => s.properties.title),
  };
}

export async function createSchoolSpreadsheet(
  accessToken: string,
  schoolName: string,
  tahunPelajaran: string
): Promise<SpreadsheetMeta> {
  const title = `IAS (Integrated Assessment System) - ${schoolName || 'Sekolah'} (${tahunPelajaran || '2026/2027'})`;
  const created = await sheetsFetch<{
    spreadsheetId: string;
    spreadsheetUrl: string;
    properties: { title: string };
    sheets: { properties: { title: string; sheetId: number } }[];
  }>(SHEETS_API_BASE, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      properties: { title },
      sheets: SIAKAD_SHEET_TABS.map((tabName, index) => ({
        properties: {
          title: tabName,
          index,
          gridProperties: { frozenRowCount: 1 },
        },
      })),
    }),
  });

  // Format header rows on all 5 tabs (non-fatal if styling fails)
  try {
    const formatRequests = (created.sheets || []).map((s) => ({
      repeatCell: {
        range: {
          sheetId: s.properties.sheetId,
          startRowIndex: 0,
          endRowIndex: 1,
        },
        cell: {
          userEnteredFormat: {
            backgroundColor: { red: 0.016, green: 0.47, blue: 0.34 },
            textFormat: {
              foregroundColor: { red: 1, green: 1, blue: 1 },
              bold: true,
            },
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat)',
      },
    }));

    if (formatRequests.length > 0) {
      await sheetsFetch(
        `${SHEETS_API_BASE}/${encodeURIComponent(created.spreadsheetId)}:batchUpdate`,
        accessToken,
        {
          method: 'POST',
          body: JSON.stringify({ requests: formatRequests }),
        }
      );
    }
  } catch (styleErr) {
    console.warn('Non-fatal header styling warning:', styleErr);
  }

  return {
    spreadsheetId: created.spreadsheetId,
    spreadsheetUrl: created.spreadsheetUrl,
    title: created.properties?.title || title,
    sheetTitles: (created.sheets || []).map((s) => s.properties.title),
  };
}

export async function pushAllToGoogleSheets(
  accessToken: string,
  spreadsheetId: string,
  payload: {
    schoolProfile: SchoolProfile | null;
    rombels: Rombel[];
    subjects: Subject[];
    students: Student[];
    assessments: Assessment[];
  }
): Promise<{ updatedCells: number; sheetTitles: string[] }> {
  assertValidSpreadsheetId(spreadsheetId);
  const meta = await fetchSpreadsheetMetadata(accessToken, spreadsheetId);
  const existingSet = new Set(meta.sheetTitles);
  const missingTabs = SIAKAD_SHEET_TABS.filter((tab) => !existingSet.has(tab));

  if (missingTabs.length > 0) {
    await sheetsFetch(
      `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({
          requests: missingTabs.map((title) => ({
            addSheet: {
              properties: {
                title,
                gridProperties: { frozenRowCount: 1 },
              },
            },
          })),
        }),
      }
    );
  }

  // Clear existing data in the 5 SIAKAD tabs using safe full-column range A:Z
  await sheetsFetch(
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchClear`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        ranges: SIAKAD_SHEET_TABS.map((t) => `'${t}'!A:Z`),
      }),
    }
  );

  const { schoolProfile, rombels, subjects, students, assessments } = payload;

  const profilValues = [
    ['Field', 'Nilai'],
    ['Nama Sekolah', schoolProfile?.namaSekolah || ''],
    ['NPSN', schoolProfile?.npsn || ''],
    ['NSS', schoolProfile?.nss || ''],
    ['Alamat Lengkap', schoolProfile?.alamatLengkap || ''],
    ['Kelurahan', schoolProfile?.kelurahan || ''],
    ['Kecamatan', schoolProfile?.kecamatan || ''],
    ['Kabupaten/Kota', schoolProfile?.kabupatenKota || ''],
    ['Provinsi', schoolProfile?.provinsi || ''],
    ['Kode Pos', schoolProfile?.kodePos || ''],
    ['Telepon', schoolProfile?.telepon || ''],
    ['Email Sekolah', schoolProfile?.emailSekolah || ''],
    ['Website', schoolProfile?.website || ''],
    ['Kepala Sekolah', schoolProfile?.kepalaSekolah || ''],
    ['NBM Kepala Sekolah', schoolProfile?.nbmKepalaSekolah || ''],
    ['Manajer Kurikulum', schoolProfile?.manajerKurikulum || ''],
    ['NBM Manajer Kurikulum', schoolProfile?.nbmManajerKurikulum || ''],
    ['Tahun Pelajaran', schoolProfile?.tahunPelajaran || ''],
    ['Semester', schoolProfile?.semester || 'Gasal'],
    ['Tempat & Tanggal Rapor', schoolProfile?.tempatTanggalRapor || ''],
  ];

  const rombelValues = [
    ['Nama Rombel', 'Tingkat', 'Fase', 'Wali Kelas', 'NBM Wali Kelas', 'Kapasitas', 'Ruang', 'Tahun Pelajaran', 'Semester'],
    ...rombels.map((r) => [
      r.namaRombel,
      r.tingkat,
      r.fase,
      r.waliKelasNama,
      r.waliKelasNbm,
      r.kapasitas,
      r.ruang,
      r.tahunPelajaran,
      r.semester,
    ]),
  ];

  const mapelValues = [
    ['Urutan', 'Kode Mapel', 'Nama Mata Pelajaran', 'Kelompok', 'KKTP Kls 1', 'KKTP Kls 2', 'KKTP Kls 3', 'KKTP Kls 4', 'KKTP Kls 5', 'KKTP Kls 6'],
    ...[...subjects]
      .sort((a, b) => a.urutan - b.urutan)
      .map((m) => [
        m.urutan,
        m.kodeMapel,
        m.namaMapel,
        m.kelompok,
        m.aktifPerJenjang.k1 ? m.kktpPerJenjang.k1 : '-',
        m.aktifPerJenjang.k2 ? m.kktpPerJenjang.k2 : '-',
        m.aktifPerJenjang.k3 ? m.kktpPerJenjang.k3 : '-',
        m.aktifPerJenjang.k4 ? m.kktpPerJenjang.k4 : '-',
        m.aktifPerJenjang.k5 ? m.kktpPerJenjang.k5 : '-',
        m.aktifPerJenjang.k6 ? m.kktpPerJenjang.k6 : '-',
      ]),
  ];

  const studentValues = [
    [...STUDENT_EXCEL_HEADERS],
    ...students.map((s) => [
      s.nis,
      s.nisn,
      s.namaLengkap,
      s.jenisKelamin,
      s.tempatLahir,
      s.tanggalLahir,
      s.agama,
      s.pendidikanSebelumnya,
      s.alamatSiswa,
      s.rombelNama,
      s.tingkat,
      s.namaAyah,
      s.pekerjaanAyah,
      s.namaIbu,
      s.pekerjaanIbu,
      s.alamatOrtu,
      s.namaWali,
      s.pekerjaanWali,
      s.alamatWali,
      s.noTelp,
      s.statusSiswa,
    ]),
  ];

  const studentMap = new Map(students.map((s) => [s.id, s]));
  const subjectMap = new Map(subjects.map((m) => [m.id, m]));
  const rombelMap = new Map(rombels.map((r) => [r.id, r]));

  const nilaiValues = [
    ['NIS', 'Nama Siswa', 'Rombel', 'Tingkat', 'Kode Mapel', 'Mata Pelajaran', 'TP 1', 'TP 2', 'TP 3', 'TP 4', 'STS', 'SAS', 'Nilai Akhir', 'KKTP', 'Status Ketercapaian', 'Catatan Capaian'],
    ...assessments.map((a) => {
      const st = studentMap.get(a.studentId);
      const sb = subjectMap.get(a.subjectId);
      const rb = rombelMap.get(a.rombelId);
      return [
        st?.nis || '-',
        st?.namaLengkap || a.studentId,
        rb?.namaRombel || st?.rombelNama || '-',
        a.tingkat,
        sb?.kodeMapel || '-',
        sb?.namaMapel || a.subjectId,
        a.tp1,
        a.tp2,
        a.tp3,
        a.tp4,
        a.sts,
        a.sas,
        a.nilaiAkhir,
        a.kktpAcuan,
        a.statusKetercapaian,
        a.catatanCapaian,
      ];
    }),
  ];

  const result = await sheetsFetch<{ totalUpdatedCells: number }>(
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: [
          { range: "'Profil_Sekolah'!A1", values: profilValues },
          { range: "'Kelas_Rombel'!A1", values: rombelValues },
          { range: "'Mapel_KKTP'!A1", values: mapelValues },
          { range: "'Biodata_Siswa'!A1", values: studentValues },
          { range: "'Nilai_Analisis'!A1", values: nilaiValues },
        ],
      }),
    }
  );

  return {
    updatedCells: result.totalUpdatedCells || 0,
    sheetTitles: [...SIAKAD_SHEET_TABS],
  };
}

export async function pullStudentsFromGoogleSheets(
  accessToken: string,
  spreadsheetId: string,
  preferredTab?: string
): Promise<{ tabUsed: string; rows: ParsedStudentRow[] }> {
  assertValidSpreadsheetId(spreadsheetId);
  const meta = await fetchSpreadsheetMetadata(accessToken, spreadsheetId);
  const tabUsed =
    (preferredTab && meta.sheetTitles.includes(preferredTab) ? preferredTab : null) ||
    meta.sheetTitles.find((t) => t.toLowerCase().includes('siswa')) ||
    meta.sheetTitles[0];

  if (!tabUsed) {
    throw new Error('Tidak ditemukan tab lembar kerja di Google Spreadsheet.');
  }

  const escapedTab = tabUsed.replace(/'/g, "''");
  const encodedRange = encodeURIComponent(`'${escapedTab}'!A:U`);
  const data = await sheetsFetch<{ values?: string[][] }>(
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodedRange}`,
    accessToken
  );

  const values = data.values || [];
  if (values.length < 2) {
    return { tabUsed, rows: [] };
  }

  const headers = values[0].map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
  const colIdx = (aliases: string[]) => headers.findIndex((h) => aliases.includes(h));

  const idxNis = colIdx(['nis', 'nomorinduk']);
  const idxNisn = colIdx(['nisn']);
  const idxNama = colIdx(['namalengkap', 'nama', 'namasiswa']);
  const idxJk = colIdx(['jklp', 'jk', 'jeniskelamin', 'lp']);
  const idxTmp = colIdx(['tempatlahir', 'tmptlahir']);
  const idxTgl = colIdx(['tanggallahiryyyymmdd', 'tanggallahir', 'tgllahir']);
  const idxAgama = colIdx(['agama']);
  const idxPend = colIdx(['pendidikansebelumnya', 'asaltk']);
  const idxAlamat = colIdx(['alamatsiswa', 'alamat']);
  const idxRombel = colIdx(['rombel', 'kelas', 'namarombel']);
  const idxTingkat = colIdx(['tingkat16', 'tingkat', 'jenjang']);
  const idxAyah = colIdx(['namaayah', 'ayah']);
  const idxKerjaAyah = colIdx(['pekerjaanayah']);
  const idxIbu = colIdx(['namaibu', 'ibu']);
  const idxKerjaIbu = colIdx(['pekerjaanibu']);
  const idxAlamatOrtu = colIdx(['alamatorangtua', 'alamatortu']);
  const idxWali = colIdx(['namawali', 'wali']);
  const idxKerjaWali = colIdx(['pekerjaanwali']);
  const idxAlamatWali = colIdx(['alamatwali']);
  const idxTelp = colIdx(['notelp', 'telp', 'nohp', 'telepon']);
  const idxStatus = colIdx(['statusaktifmutasilulus', 'status', 'statussiswa']);

  const cell = (row: string[], i: number) => (i >= 0 && row[i] !== undefined ? String(row[i]).trim() : '');

  const rows: ParsedStudentRow[] = [];
  values.slice(1).forEach((row, index) => {
    const namaLengkap = sanitizeStr(cell(row, idxNama), 120);
    if (!namaLengkap) return;
    const jkRaw = cell(row, idxJk).toUpperCase();
    const jenisKelamin: GenderType = jkRaw.startsWith('P') || jkRaw.startsWith('W') ? 'P' : 'L';
    const rombelNama = sanitizeStr(cell(row, idxRombel), 60);
    const tingkatRaw = cell(row, idxTingkat);
    const tingkat = tingkatRaw
      ? clampTingkat(tingkatRaw)
      : clampTingkat(parseInt(rombelNama.match(/\d+/)?.[0] || '1', 10));
    const statusRaw = cell(row, idxStatus).toLowerCase();
    const statusSiswa: StudentStatus = statusRaw.includes('mutasi')
      ? 'Mutasi'
      : statusRaw.includes('lulus')
      ? 'Lulus'
      : 'Aktif';

    rows.push({
      rowNumber: index + 2,
      nis: sanitizeStr(cell(row, idxNis), 30),
      nisn: sanitizeStr(cell(row, idxNisn), 20),
      namaLengkap,
      jenisKelamin,
      tempatLahir: sanitizeStr(cell(row, idxTmp), 80),
      tanggalLahir: sanitizeStr(cell(row, idxTgl), 25),
      agama: sanitizeStr(cell(row, idxAgama) || 'Islam', 30),
      pendidikanSebelumnya: sanitizeStr(cell(row, idxPend), 120),
      alamatSiswa: sanitizeStr(cell(row, idxAlamat), 250),
      rombelNama,
      tingkat,
      namaAyah: sanitizeStr(cell(row, idxAyah), 120),
      pekerjaanAyah: sanitizeStr(cell(row, idxKerjaAyah), 80),
      namaIbu: sanitizeStr(cell(row, idxIbu), 120),
      pekerjaanIbu: sanitizeStr(cell(row, idxKerjaIbu), 80),
      alamatOrtu: sanitizeStr(cell(row, idxAlamatOrtu), 250),
      namaWali: sanitizeStr(cell(row, idxWali), 120),
      pekerjaanWali: sanitizeStr(cell(row, idxKerjaWali), 80),
      alamatWali: sanitizeStr(cell(row, idxAlamatWali), 250),
      noTelp: sanitizeStr(cell(row, idxTelp), 30),
      statusSiswa,
    });
  });

  return { tabUsed, rows };
}
