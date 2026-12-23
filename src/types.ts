export type NavRoute =
  | 'dashboard'
  | 'profil'
  | 'cover'
  | 'perangkat'
  | 'modul'
  | 'lkpd'
  | 'soal'
  | 'analisis'
  | 'penunjang'
  | 'arsip'
  | 'prompt'
  | 'game'
  | 'master-data';

export type DocCategory = 'perangkat' | 'modul' | 'lkpd' | 'soal' | 'vocab' | 'prompt' | 'game';

export interface SchoolProfile {
  pemda: string;
  dinas: string;
  namaSekolah: string;
  npsn: string;
  alamat: string;
  telepon: string;
  emailWeb: string;
  namaGuru: string;
  nipGuru: string;
  namaKepsek: string;
  nipKepsek: string;
  tahunAjaran: string;
  kotaTtd: string;
  tanggalTtd: string;
  kktpDefault: number;
  logoPemda: string; // Base64 Data URL
  logoSekolah: string; // Base64 Data URL
}

export interface CoverConfig {
  template:
    | 'minimalis'
    | 'akademik'
    | 'elegan'
    | 'geometris'
    | 'editorial'
    | 'nusantara'
    | 'banner'
    | 'poster';
  themeColor: string;
  judul: string;
  subjudul: string;
  kelas: string;
  faseSemester: string;
  mataPelajaran: string;
  catatanBawah: string;
  showPemdaLogo: boolean;
  showSchoolLogo: boolean;
  customImage?: string; // Compressed Base64 Data URL
  imagePosition?: 'top' | 'center' | 'background';
  imageOpacity?: number; // 0.05 - 0.65 for background layers
  imageFit?: 'cover' | 'contain';
}

// 1. Perangkat Ajar (CP, ATP, Prota, Promes, KKTP)
export interface PerangkatCP {
  elemen: string;
  deskripsi: string;
}

export interface PekanEfektifBulan {
  bulan: string; // e.g. "Jul"
  namaLengkap: string; // e.g. "Juli"
  semester: 'Ganjil' | 'Genap';
  totalPekan: number;
  pekanTidakEfektif: number;
  keteranganTidakEfektif: string;
}

export interface PerangkatATP {
  kode: string;
  semester: 'Ganjil' | 'Genap';
  elemen: string;
  capaianPembelajaran?: string; // Turunan dari CP resmi sesuai elemen
  tujuanPembelajaran: string;
  indikatorTp?: string; // Indikator Ketercapaian TP (IKTP) pada menu TP
  materiPokok: string;
  profilPelajar: string;
  jp: number;
}

export interface PerangkatProta {
  no: number;
  semester: 'Ganjil' | 'Genap';
  kodeTp: string;
  elemen?: string;
  materiPokok: string;
  alokasiJp: number;
}

export interface PerangkatPromesRow {
  no: number;
  semester: 'Ganjil' | 'Genap';
  kodeTp: string;
  materiPokok: string;
  jp: number;
  // Matrix of 6 months x 5 weeks = 30 slots (value e.g. "", "2", "4", "STS", "SAS")
  pekan: string[];
  keterangan?: string;
}

export interface PerangkatPromes {
  no: number;
  materiPokok: string;
  jp: number;
  bulan: string[]; // 6 months e.g. ["Jul","Agu","Sep","Okt","Nov","Des"]
  distribusi: string[]; // 6 entries showing JP per month
}

export interface PerangkatKKTP {
  kodeTp: string;
  semester?: 'Ganjil' | 'Genap';
  tujuanPembelajaran: string;
  perluBimbingan: string;
  cukup: string;
  baik: string;
  sangatBaik: string;
}

export interface PerangkatData {
  kelas: string;
  semester: string; // e.g. "Ganjil & Genap (1 Tahun)"
  jpPerPekan?: number;
  totalJp: number;
  catatanKurikulum: string;
  pekanEfektif?: PekanEfektifBulan[];
  cp: PerangkatCP[];
  atp: PerangkatATP[];
  prota: PerangkatProta[];
  promes: PerangkatPromes[];
  promesDetail?: PerangkatPromesRow[];
  kktp: PerangkatKKTP[];
}

// 2. Modul Ajar (Genre-Based)
export interface ModulLangkah {
  tahap: string; // e.g. BKOF, MOT, JCOT, ICOT
  judul: string;
  alokasi: string;
  aktivitasGuru: string;
  aktivitasSiswa: string;
}

export interface ModulRubrikRow {
  aspek: string;
  bobot: string;
  skor4: string;
  skor3: string;
  skor2: string;
  skor1: string;
}

export interface ModulPertemuan {
  pertemuanKe: number;
  judulPertemuan: string;
  alokasiWaktu: string;
  materiPertemuan: string;
  tujuanPertemuan?: string;
  lkpdDigunakan?: string;
  pendahuluan: string[];
  inti: ModulLangkah[];
  penutup: string[];
}

export interface ModulLkpdRef {
  sourceType: 'saved' | 'manual' | 'none';
  docId?: string;
  judul: string;
  catatan?: string;
}

export interface ModulData {
  judul: string;
  kelas: string;
  semester: string;
  genre: string;
  topik: string;
  alokasiWaktu: string;
  jumlahPertemuan?: number;
  materiTerkait?: string;
  lkpdReferensi?: ModulLkpdRef[];
  pertemuanList?: ModulPertemuan[];
  modelPembelajaran: string;
  pendekatanPembelajaran?: string;
  prinsipMendalam?: string;
  integrasiSsk?: boolean;
  temaSsk?: string;
  catatanSsk?: string;
  profilPelajar: string[];
  kompetensiAwal: string;
  saranaPrasarana: string;
  targetPesertaDidik: string;
  capaianPembelajaran?: string;
  lintasDisiplin?: string;
  kemitraanPembelajaran?: string;
  lingkunganPembelajaran?: string;
  pemanfaatanDigital?: string;
  tujuanPembelajaran: string[];
  pemahamanBermakna: string;
  pertanyaanPemantik: string[];
  pendahuluan: string[];
  intiGba: ModulLangkah[];
  penutup: string[];
  asesmenAwal?: string;
  asesmenProses?: string;
  asesmenFormatif: string;
  asesmenSumatif: string;
  rubrikSkill: string;
  rubrik: ModulRubrikRow[];
  remedial: string;
  pengayaan: string;
}

// 3. Materi Ajar & LKPD
export interface VocabItem {
  word: string;
  ipa: string;
  pos: string;
  meaning: string;
  example: string;
}

export interface GrammarPoint {
  title: string;
  explanation: string;
  formula: string;
  examples: string[];
}

export interface LkpdActivity {
  part: string;
  title: string;
  type: string;
  instruction: string;
  items: string[];
}

export interface LkpdData {
  judul: string;
  kelas: string;
  semester: string;
  topik: string;
  bahasa: string;
  tujuanBelajar: string[];
  vocabulary: VocabItem[];
  grammarFocus: GrammarPoint[];
  readingTitle: string;
  readingText: string;
  readingTranslation: string;
  iceBreaking: string;
  activities: LkpdActivity[];
  answerKey: string[];
}

// 4. Soal & Kisi-Kisi
export interface KisiKisiRow {
  no: number;
  tujuanPembelajaran: string;
  materi: string;
  indikatorSoal: string;
  levelKognitif: string;
  bentukSoal: string;
  noSoal: number;
}

export interface SoalItem {
  no: number;
  tipe: string; // PG, PG Kompleks, Menjodohkan, Isian, Esai
  levelKognitif: string;
  stimulus: string;
  pertanyaan: string;
  opsi: string[]; // For PG / PG Kompleks / Menjodohkan pairs
  kunci: string;
  skor: number;
  pembahasan: string;
}

export interface SoalData {
  judul: string;
  jenisAsesmen: string;
  kelas: string;
  semester: string;
  topik: string;
  waktuPengerjaan: string;
  petunjukUmum: string[];
  kisiKisi: KisiKisiRow[];
  soal: SoalItem[];
  pedomanPenskoran: string;
}

// 5. Vocabulary & Grammar Bank
export interface VocabBankData {
  topik: string;
  kelas: string;
  cefrLevel: string;
  vocabulary: Array<VocabItem & { synonym: string }>;
  grammarNotes: GrammarPoint[];
  collocations: string[];
}

// 6. Saved Gemini Prompt Template
export type PromptTemplateType =
  | 'modul'
  | 'soal'
  | 'lkpd'
  | 'perangkat'
  | 'vocab'
  | 'rubrik'
  | 'editing';

export interface SavedPromptData {
  jenis: PromptTemplateType;
  judul: string;
  kelas: string;
  semester: string;
  topik: string;
  promptText: string;
  catatan?: string;
}

// 7. Interactive Game Builder
export type GameType = 'multiple_choice' | 'word_scramble' | 'flashcards';

export interface QuizQuestionItem {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface ScrambleWordItem {
  id: string;
  word: string;
  scrambled: string;
  clue: string;
  hintId: string;
  exampleSentence: string;
}

export interface FlashcardItem {
  id: string;
  front: string;
  pronunciation?: string;
  category: string;
  back: string;
  example: string;
  tip: string;
}

export interface GameData {
  title: string;
  topic: string;
  grade: string;
  gameType: GameType;
  questionCount: number;
  instructions: string;
  quizItems?: QuizQuestionItem[];
  scrambleItems?: ScrambleWordItem[];
  flashcardItems?: FlashcardItem[];
}

export type CustomGameKind =
  | 'ai_game_master'
  | 'multiple_choice'
  | 'word_scramble'
  | 'flashcards'
  | 'roleplay'
  | 'ice_breaking';

export interface CustomGameData {
  kind: 'custom_game';
  ownerId: string;
  ownerName?: string;
  title: string;
  subjectGrade: string;
  grade: string;
  gameType: CustomGameKind;
  instructions: string;
}

// Stored document wrapper
export interface SavedDocument {
  id: string;
  category: DocCategory;
  title: string;
  subtitle: string;
  kelas: string;
  createdAt: string;
  updatedAt: string;
  data:
    | PerangkatData
    | ModulData
    | LkpdData
    | SoalData
    | VocabBankData
    | SavedPromptData
    | GameData
    | CustomGameData;
}

// Analisis Butir Soal & Nilai (Non-AI, client-side statistics)
export interface ItemConfig {
  id: string;
  label: string; // e.g. "Q1"
  type: 'PG' | 'Esai';
  key: string; // "A"-"D"/"E" for PG
  maxScore: number; // 1 for PG, e.g. 5 or 10 for Esai
}

export interface StudentRow {
  id: string;
  name: string;
  responses: Record<string, string>; // itemId -> answer letter (PG) or numeric score string (Esai)
}

export interface AnalysisDataset {
  title: string;
  kelas: string;
  subject: string;
  date: string;
  kktp: number;
  items: ItemConfig[];
  students: StudentRow[];
}

// Speaking / Writing Rubric Record
export interface RubricRecord {
  id: string;
  skill: 'Speaking' | 'Writing';
  studentName: string;
  kelas: string;
  taskTitle: string;
  scores: Record<string, number>;
  finalScore: number;
  predicate: string;
  notes: string;
  date: string;
}

export interface AppBackupPayload {
  version: string;
  exportedAt: string;
  profile: SchoolProfile;
  coverConfig: CoverConfig;
  documents: SavedDocument[];
  analysisDataset: AnalysisDataset;
  rubricRecords: RubricRecord[];
}
