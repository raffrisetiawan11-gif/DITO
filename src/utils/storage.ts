import type {
  AnalysisDataset,
  AppBackupPayload,
  CoverConfig,
  RubricRecord,
  SavedDocument,
  SchoolProfile,
} from '../types';

export const STORAGE_KEYS = {
  PROFILE: 'engliprep_mgmp_profile_v1',
  COVER: 'engliprep_mgmp_cover_v1',
  DOCS: 'engliprep_mgmp_documents_v1',
  ANALYSIS: 'engliprep_mgmp_analysis_v1',
  RUBRICS: 'engliprep_mgmp_rubrics_v1',
} as const;

export const DEFAULT_PROFILE: SchoolProfile = {
  pemda: 'PEMERINTAH KABUPATEN JEMBER',
  dinas: 'DINAS PENDIDIKAN',
  namaSekolah: 'SMP NEGERI 1 JEMBER',
  npsn: '20523841',
  alamat: 'Jl. Dewi Sartika No. 17, Kepatihan, Kec. Kaliwates, Kabupaten Jember 68131',
  telepon: '(0331) 485672',
  emailWeb: 'smpn1jember@gmail.com | www.smpn1jember.sch.id',
  namaGuru: 'Budi Santoso, S.Pd., M.Pd.',
  nipGuru: '19860412 201001 1 018',
  namaKepsek: 'Dr. Hj. Siti Aminah, M.Pd.',
  nipKepsek: '19690821 199512 2 003',
  tahunAjaran: '2026/2027',
  kotaTtd: 'Jember',
  tanggalTtd: '13 Juli 2026',
  kktpDefault: 75,
  logoPemda: '',
  logoSekolah: '',
};

export const DEFAULT_COVER: CoverConfig = {
  template: 'akademik',
  themeColor: '#0f1f4b',
  judul: 'PERANGKAT AJAR BAHASA INGGRIS KELAS VIII',
  subjudul: 'Capaian Pembelajaran, ATP, Prota, Promes, KKTP & Modul Ajar Kurikulum Merdeka',
  kelas: 'Kelas VIII (Delapan)',
  faseSemester: 'Fase D · Semester Ganjil & Genap',
  mataPelajaran: 'Bahasa Inggris',
  catatanBawah: '',
  showPemdaLogo: true,
  showSchoolLogo: true,
};

export const SAMPLE_ANALYSIS_DATASET: AnalysisDataset = {
  title: 'Sumatif Tengah Semester — Recount Text',
  kelas: 'VIII-A',
  subject: 'Bahasa Inggris',
  date: '2026-10-14',
  kktp: 75,
  items: [
    { id: 'q1', label: 'PG 1', type: 'PG', key: 'B', maxScore: 1 },
    { id: 'q2', label: 'PG 2', type: 'PG', key: 'A', maxScore: 1 },
    { id: 'q3', label: 'PG 3', type: 'PG', key: 'C', maxScore: 1 },
    { id: 'q4', label: 'PG 4', type: 'PG', key: 'D', maxScore: 1 },
    { id: 'q5', label: 'PG 5', type: 'PG', key: 'A', maxScore: 1 },
    { id: 'q6', label: 'PG 6', type: 'PG', key: 'B', maxScore: 1 },
    { id: 'q7', label: 'PG 7', type: 'PG', key: 'C', maxScore: 1 },
    { id: 'q8', label: 'PG 8', type: 'PG', key: 'D', maxScore: 1 },
    { id: 'e1', label: 'Esai 1', type: 'Esai', key: '', maxScore: 4 },
    { id: 'e2', label: 'Esai 2', type: 'Esai', key: '', maxScore: 4 },
  ],
  students: [
    { id: 's1', name: 'Adinda Putri Maharani', responses: { q1: 'B', q2: 'A', q3: 'C', q4: 'D', q5: 'A', q6: 'B', q7: 'C', q8: 'D', e1: '4', e2: '4' } },
    { id: 's2', name: 'Bagas Pratama Wijaya', responses: { q1: 'B', q2: 'A', q3: 'C', q4: 'D', q5: 'A', q6: 'B', q7: 'C', q8: 'A', e1: '4', e2: '3' } },
    { id: 's3', name: 'Citra Ayu Lestari', responses: { q1: 'B', q2: 'A', q3: 'C', q4: 'B', q5: 'A', q6: 'B', q7: 'B', q8: 'D', e1: '3', e2: '3' } },
    { id: 's4', name: 'Dimas Arya Saputra', responses: { q1: 'B', q2: 'A', q3: 'A', q4: 'D', q5: 'A', q6: 'C', q7: 'C', q8: 'C', e1: '3', e2: '2' } },
    { id: 's5', name: 'Eka Nurul Hidayah', responses: { q1: 'B', q2: 'A', q3: 'C', q4: 'D', q5: 'A', q6: 'B', q7: 'C', q8: 'D', e1: '4', e2: '3' } },
    { id: 's6', name: 'Fajar Ramadhan', responses: { q1: 'B', q2: 'C', q3: 'C', q4: 'A', q5: 'B', q6: 'A', q7: 'A', q8: 'B', e1: '2', e2: '2' } },
    { id: 's7', name: 'Gita Savitri', responses: { q1: 'B', q2: 'A', q3: 'C', q4: 'D', q5: 'A', q6: 'B', q7: 'A', q8: 'D', e1: '3', e2: '4' } },
    { id: 's8', name: 'Hendra Gunawan', responses: { q1: 'A', q2: 'B', q3: 'D', q4: 'B', q5: 'C', q6: 'D', q7: 'B', q8: 'A', e1: '2', e2: '1' } },
    { id: 's9', name: 'Intan Permata Sari', responses: { q1: 'B', q2: 'A', q3: 'B', q4: 'D', q5: 'A', q6: 'B', q7: 'C', q8: 'B', e1: '3', e2: '3' } },
    { id: 's10', name: 'Joko Susilo', responses: { q1: 'B', q2: 'D', q3: 'A', q4: 'C', q5: 'D', q6: 'C', q7: 'D', q8: 'C', e1: '2', e2: '1' } },
    { id: 's11', name: 'Kayla Azzahra', responses: { q1: 'B', q2: 'A', q3: 'C', q4: 'D', q5: 'A', q6: 'B', q7: 'C', q8: 'D', e1: '4', e2: '4' } },
    { id: 's12', name: 'Lukman Hakim', responses: { q1: 'C', q2: 'A', q3: 'D', q4: 'A', q5: 'B', q6: 'A', q7: 'B', q8: 'C', e1: '1', e2: '2' } },
    { id: 's13', name: 'Maya Puspita', responses: { q1: 'B', q2: 'A', q3: 'C', q4: 'C', q5: 'A', q6: 'B', q7: 'A', q8: 'D', e1: '3', e2: '3' } },
    { id: 's14', name: 'Naufal Rizky', responses: { q1: 'B', q2: 'B', q3: 'C', q4: 'D', q5: 'C', q6: 'B', q7: 'C', q8: 'A', e1: '3', e2: '2' } },
    { id: 's15', name: 'Olivia Rahmawati', responses: { q1: 'B', q2: 'A', q3: 'C', q4: 'D', q5: 'A', q6: 'B', q7: 'C', q8: 'D', e1: '4', e2: '3' } },
    { id: 's16', name: 'Pramudya Ananta', responses: { q1: 'D', q2: 'C', q3: 'B', q4: 'A', q5: 'C', q6: 'D', q7: 'A', q8: 'B', e1: '2', e2: '1' } },
  ],
};

export function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function saveJson<T>(key: string, value: T): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function compressImageToBase64(file: File, maxSize = 260): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let { width, height } = img;
        if (width > maxSize || height > maxSize) {
          if (width >= height) {
            height = Math.round((height * maxSize) / width);
            width = maxSize;
          } else {
            width = Math.round((width * maxSize) / height);
            height = maxSize;
          }
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas tidak didukung browser ini.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        // Keep PNG transparency for logos
        const dataUrl = canvas.toDataURL('image/png', 0.9);
        resolve(dataUrl);
      };
      img.onerror = () => reject(new Error('File gambar tidak dapat dibaca.'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Gagal membaca file.'));
    reader.readAsDataURL(file);
  });
}

export function createBackupPayload(
  profile: SchoolProfile,
  coverConfig: CoverConfig,
  documents: SavedDocument[],
  analysisDataset: AnalysisDataset,
  rubricRecords: RubricRecord[],
): AppBackupPayload {
  return {
    version: '1.0',
    exportedAt: new Date().toISOString(),
    profile,
    coverConfig,
    documents,
    analysisDataset,
    rubricRecords,
  };
}
