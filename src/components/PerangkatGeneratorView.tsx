import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useDocumentAutoSave } from '../utils/useAutoSave';
import {
  Loader2,
  Sparkles,
  AlertCircle,
  CalendarRange,
  ChevronDown,
  ChevronUp,
  Plus,
  Trash2,
  Wand2,
} from 'lucide-react';
import type {
  CoverConfig,
  PekanEfektifBulan,
  PerangkatATP,
  PerangkatCP,
  PerangkatData,
  PerangkatKKTP,
  PerangkatPromesRow,
  PerangkatProta,
  SavedDocument,
  SchoolProfile,
} from '../types';
import { Letterhead, SignatureBlock } from './Letterhead';
import { DocActionBar } from './DocActionBar';
import { CoverGeneratorView } from './CoverGeneratorView';
import { InlinePromptPanel } from './InlinePromptPanel';
import { buildPerangkatPrompt } from '../utils/promptBuilder';
import { copyPlainText, exportHtmlToWord, exportRowsToCsv, printElementDocument } from '../utils/exporters';
import { ProfilLulusanDropdown, parseProfilString } from './ProfilLulusanDropdown';

const DEFAULT_PEKAN_EFEKTIF: PekanEfektifBulan[] = [
  { bulan: 'Jul', namaLengkap: 'Juli', semester: 'Ganjil', totalPekan: 5, pekanTidakEfektif: 2, keteranganTidakEfektif: 'Libur & MPLS' },
  { bulan: 'Agu', namaLengkap: 'Agustus', semester: 'Ganjil', totalPekan: 4, pekanTidakEfektif: 0, keteranganTidakEfektif: '-' },
  { bulan: 'Sep', namaLengkap: 'September', semester: 'Ganjil', totalPekan: 4, pekanTidakEfektif: 1, keteranganTidakEfektif: 'STS Ganjil' },
  { bulan: 'Okt', namaLengkap: 'Oktober', semester: 'Ganjil', totalPekan: 5, pekanTidakEfektif: 1, keteranganTidakEfektif: 'Proyek P5 / Jeda' },
  { bulan: 'Nov', namaLengkap: 'November', semester: 'Ganjil', totalPekan: 4, pekanTidakEfektif: 0, keteranganTidakEfektif: '-' },
  { bulan: 'Des', namaLengkap: 'Desember', semester: 'Ganjil', totalPekan: 4, pekanTidakEfektif: 2, keteranganTidakEfektif: 'SAS & Libur Sem.' },
  { bulan: 'Jan', namaLengkap: 'Januari', semester: 'Genap', totalPekan: 5, pekanTidakEfektif: 1, keteranganTidakEfektif: 'Libur Awal Tahun' },
  { bulan: 'Feb', namaLengkap: 'Februari', semester: 'Genap', totalPekan: 4, pekanTidakEfektif: 0, keteranganTidakEfektif: '-' },
  { bulan: 'Mar', namaLengkap: 'Maret', semester: 'Genap', totalPekan: 4, pekanTidakEfektif: 1, keteranganTidakEfektif: 'STS Genap / Libur' },
  { bulan: 'Apr', namaLengkap: 'April', semester: 'Genap', totalPekan: 5, pekanTidakEfektif: 1, keteranganTidakEfektif: 'Proyek P5 / Libur' },
  { bulan: 'Mei', namaLengkap: 'Mei', semester: 'Genap', totalPekan: 4, pekanTidakEfektif: 0, keteranganTidakEfektif: '-' },
  { bulan: 'Jun', namaLengkap: 'Juni', semester: 'Genap', totalPekan: 4, pekanTidakEfektif: 2, keteranganTidakEfektif: 'SAT & Libur Kenaikan' },
];

const JP_DROPDOWN_OPTIONS = [2, 3, 4, 6, 8, 9, 10, 12, 14, 15, 16, 18, 20, 22, 24, 28, 30, 32, 36];

const PROMES_CELL_CODES = ['STS', 'SAS', 'SAT', 'P5', 'L'];

function ensurePromesDetail(d: PerangkatData): PerangkatPromesRow[] {
  if (d.promesDetail && d.promesDetail.length > 0) {
    return d.promesDetail.map((row, idx) => {
      const p = Array.isArray(row.pekan) ? [...row.pekan] : [];
      while (p.length < 30) p.push('');
      return {
        ...row,
        no: row.no || idx + 1,
        semester: row.semester === 'Genap' ? 'Genap' : 'Ganjil',
        pekan: p.slice(0, 30),
      };
    });
  }
  // Backward compatibility for older documents using monthly `promes`
  return (d.promes || []).map((row, idx) => {
    const p = Array<string>(30).fill('');
    row.distribusi.forEach((val, mIdx) => {
      const num = Number(val);
      if (Number.isFinite(num) && num > 0 && mIdx < 6) {
        p[mIdx * 5] = String(num);
      }
    });
    const isGenap = (row.bulan?.[0] || '').toLowerCase() === 'jan' || d.semester.toLowerCase() === 'genap';
    return {
      no: row.no || idx + 1,
      semester: isGenap ? 'Genap' : 'Ganjil',
      kodeTp: d.atp[idx]?.kode || `${d.kelas}.${idx + 1}`,
      materiPokok: row.materiPokok,
      jp: row.jp,
      pekan: p,
      keterangan: '',
    };
  });
}

function sumPromesRowJp(row: PerangkatPromesRow): number {
  return row.pekan.reduce((acc, cell) => {
    const n = Number(cell);
    return Number.isFinite(n) && n > 0 ? acc + n : acc;
  }, 0);
}

function getEffWeeks(b: PekanEfektifBulan): number {
  return Math.max(0, Number(b.totalPekan) - Number(b.pekanTidakEfektif));
}

function escapeHtml(text: string): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function createEmptyPerangkat(
  kelas: string,
  jpPerPekan: number,
  pekanEfektif: PekanEfektifBulan[],
): PerangkatData {
  const totalJp = pekanEfektif.reduce((a, m) => a + getEffWeeks(m), 0) * jpPerPekan;
  return {
    kelas,
    semester: 'Ganjil & Genap (1 Tahun)',
    jpPerPekan,
    totalJp,
    pekanEfektif,
    catatanKurikulum: '',
    cp: [],
    atp: [],
    prota: [],
    promes: [],
    promesDetail: [],
    kktp: [],
  };
}

function createStarterCp(): PerangkatCP[] {
  return [
    {
      elemen: 'Menyimak - Berbicara (Listening - Speaking)',
      deskripsi:
        'Peserta didik menggunakan Bahasa Inggris untuk berinteraksi dan saling bertukar ide, pengalaman, minat, pendapat, dan pandangan dengan guru, teman sebaya, dan orang lain dalam berbagai konteks familiar di lingkungan sekolah dan rumah.',
    },
    {
      elemen: 'Membaca - Memirsa (Reading - Viewing)',
      deskripsi:
        'Peserta didik membaca dan merespons teks familiar dan tidak familiar yang mengandung struktur yang telah dipelajari dan kosakata yang familiar secara mandiri.',
    },
    {
      elemen: 'Menulis - Mempresentasikan (Writing - Presenting)',
      deskripsi:
        'Peserta didik mengomunikasikan ide dan pengalaman mereka melalui paragraf sederhana dan terstruktur, menunjukkan perkembangan penggunaan kosakata spesifik dan struktur kalimat sederhana.',
    },
  ];
}

function createStarterKktpRow(kelas: string, semester: 'Ganjil' | 'Genap', idx: number): PerangkatKKTP {
  return {
    kodeTp: `${kelas}.${idx + 1}`,
    semester,
    tujuanPembelajaran: 'Peserta didik mampu memahami dan memproduksi teks sederhana sesuai konteks.',
    perluBimbingan: 'Belum mampu mengidentifikasi informasi utama dan struktur teks.',
    cukup: 'Mampu mengidentifikasi sebagian informasi dengan bantuan guru.',
    baik: 'Mampu mengidentifikasi informasi utama dan menulis teks sederhana secara tepat.',
    sangatBaik: 'Mampu menganalisis dan memproduksi teks runtut dengan kosakata bervariasi secara mandiri.',
  };
}

type GeneratableSection = 'cp' | 'atp' | 'prota' | 'promes' | 'kktp';

const SECTION_LABELS: Record<GeneratableSection, string> = {
  cp: 'CP',
  atp: 'ATP',
  prota: 'Prota',
  promes: 'Promes',
  kktp: 'KKTP',
};

const SECTION_FULL_LABELS: Record<GeneratableSection, string> = {
  cp: 'Capaian Pembelajaran (CP)',
  atp: 'Alur Tujuan Pembelajaran (ATP)',
  prota: 'Program Tahunan (Prota)',
  promes: 'Program Semester Rinci (Promes)',
  kktp: 'Kriteria Ketercapaian Tujuan Pembelajaran (KKTP)',
};

function summarizeSections(d: PerangkatData): string {
  const parts: string[] = [];
  if (d.cp.length > 0) parts.push('CP');
  if (d.atp.length > 0) parts.push('ATP');
  if (d.prota.length > 0) parts.push('Prota');
  if ((d.promesDetail?.length || d.promes?.length || 0) > 0) parts.push('Promes');
  if (d.kktp.length > 0) parts.push('KKTP');
  return parts.length > 0 ? parts.join(', ') : 'Pekan Efektif';
}

interface PerangkatGeneratorViewProps {
  profile: SchoolProfile;
  coverConfig?: CoverConfig;
  onChangeCoverConfig?: (next: CoverConfig) => void;
  onForceSave?: () => void;
  initialTab?: SectionTab;
  initialDoc?: SavedDocument | null;
  onSaveDocument: (doc: SavedDocument) => void;
}

type SectionTab = 'semua' | 'cover' | 'pekan' | 'cp' | 'atp' | 'prota' | 'promes' | 'kktp';

export function PerangkatGeneratorView({
  profile,
  coverConfig,
  onChangeCoverConfig,
  onForceSave,
  initialTab,
  initialDoc,
  onSaveDocument,
}: PerangkatGeneratorViewProps) {
  const [kelas, setKelas] = useState('8');
  const [jpPerPekan, setJpPerPekan] = useState(4);
  const [fokusTopik, setFokusTopik] = useState('');
  const [catatanSekolah, setCatatanSekolah] = useState('');
  const [selectedProfil, setSelectedProfil] = useState<string[]>([
    'Penalaran Kritis',
    'Kolaborasi',
    'Kreativitas',
    'Komunikasi',
  ]);
  const [pekanEfektif, setPekanEfektif] = useState<PekanEfektifBulan[]>(DEFAULT_PEKAN_EFEKTIF);
  const [showCalendarConfig, setShowCalendarConfig] = useState(true);

  const [loading, setLoading] = useState(false);
  const [sectionLoading, setSectionLoading] = useState<GeneratableSection | null>(null);
  const [error, setError] = useState('');
  const [data, setData] = useState<PerangkatData | null>(null);
  const [docId, setDocId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<SectionTab>(initialTab || 'semua');
  const [promesSemesterView, setPromesSemesterView] = useState<'Semua' | 'Ganjil' | 'Genap'>('Semua');
  const [savedMsg, setSavedMsg] = useState('');
  const [showPromptPanel, setShowPromptPanel] = useState(false);
  const [customPrompt, setCustomPrompt] = useState<string | null>(null);
  const docSheetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (initialTab) setActiveTab(initialTab);
  }, [initialTab]);

  const promptFocusLabel =
    activeTab === 'semua' || activeTab === 'cover'
      ? 'CP, ATP, Prota, Promes, Rincian Pekan Efektif & KKTP'
      : activeTab === 'pekan'
        ? 'Rincian Pekan Efektif'
        : SECTION_FULL_LABELS[activeTab];

  const generatedPerangkatPrompt = useMemo(
    () =>
      buildPerangkatPrompt({
        profile,
        kelas,
        tahunAjaran: profile.tahunAjaran,
        jpPerPekan,
        fokusBagian: promptFocusLabel,
        catatanTambahan: [
          fokusTopik.trim() ? `Fokus topik/tema: ${fokusTopik.trim()}` : '',
          catatanSekolah.trim() ? `Catatan sekolah/konteks: ${catatanSekolah.trim()}` : '',
          selectedProfil.length > 0 ? `Dimensi Profil Lulusan pilihan: ${selectedProfil.join(', ')}` : '',
        ]
          .filter(Boolean)
          .join('\n'),
      }),
    [profile, kelas, jpPerPekan, promptFocusLabel, fokusTopik, catatanSekolah, selectedProfil],
  );

  useEffect(() => {
    if (initialDoc && initialDoc.category === 'perangkat') {
      const d = initialDoc.data as PerangkatData;
      const normalizedDetail = ensurePromesDetail(d);
      const normalizedCalendar =
        d.pekanEfektif && d.pekanEfektif.length === 12 ? d.pekanEfektif : DEFAULT_PEKAN_EFEKTIF;
      const normalizedAtp: PerangkatATP[] = (d.atp || []).map((a) => ({
        ...a,
        semester:
          a.semester === 'Genap' || (d.semester || '').toLowerCase() === 'genap' ? 'Genap' : 'Ganjil',
      }));
      const normalizedProta = (d.prota || []).map((p) => ({
        ...p,
        semester:
          String(p.semester).toLowerCase().includes('genap') || (d.semester || '').toLowerCase() === 'genap'
            ? ('Genap' as const)
            : ('Ganjil' as const),
      }));

      setData({
        ...d,
        jpPerPekan: d.jpPerPekan || 4,
        pekanEfektif: normalizedCalendar,
        atp: normalizedAtp,
        prota: normalizedProta,
        promesDetail: normalizedDetail,
      });
      setDocId(initialDoc.id);
      setKelas(d.kelas || '8');
      setJpPerPekan(d.jpPerPekan || 4);
      setPekanEfektif(normalizedCalendar);
    }
  }, [initialDoc]);

  const calendarStats = useMemo(() => {
    const activeCal = data?.pekanEfektif && data.pekanEfektif.length === 12 ? data.pekanEfektif : pekanEfektif;
    const jpWeek = data?.jpPerPekan || jpPerPekan;
    const ganjil = activeCal.filter((m) => m.semester === 'Ganjil');
    const genap = activeCal.filter((m) => m.semester === 'Genap');
    const pGanjil = ganjil.reduce((a, b) => a + getEffWeeks(b), 0);
    const pGenap = genap.reduce((a, b) => a + getEffWeeks(b), 0);
    return {
      ganjil,
      genap,
      pGanjil,
      pGenap,
      pTotal: pGanjil + pGenap,
      jpGanjil: pGanjil * jpWeek,
      jpGenap: pGenap * jpWeek,
      jpTotal: (pGanjil + pGenap) * jpWeek,
      jpWeek,
    };
  }, [data?.pekanEfektif, data?.jpPerPekan, pekanEfektif, jpPerPekan]);

  const updateCalendarMonth = (
    idx: number,
    patch: Partial<PekanEfektifBulan>,
  ) => {
    const next = [...pekanEfektif];
    next[idx] = { ...next[idx], ...patch };
    setPekanEfektif(next);
    if (data) {
      const jpW = data.jpPerPekan || jpPerPekan;
      const total = next.reduce((a, m) => a + getEffWeeks(m), 0) * jpW;
      setData({ ...data, pekanEfektif: next, totalJp: total });
    }
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/generate/perangkat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kelas,
          jpPerPekan,
          pekanEfektif,
          fokusTopik,
          catatanSekolah,
          profilLulusan: selectedProfil,
        }),
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error || 'Gagal menyusun perangkat ajar.');
      const generated = payload.data as PerangkatData;
      const newId = `perangkat_${Date.now()}`;
      setData(generated);
      setDocId(newId);
      setActiveTab('semua');
      setShowCalendarConfig(false);
      onSaveDocument({
        id: newId,
        category: 'perangkat',
        title: `Perangkat Ajar Kelas ${generated.kelas} — 1 Tahun (Ganjil & Genap)`,
        subtitle: `${summarizeSections(generated)} · ${generated.totalJp} JP (${generated.jpPerPekan || jpPerPekan} JP/pekan)`,
        kelas: generated.kelas,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        data: generated,
      });
      setSavedMsg('Tersimpan otomatis ke arsip lokal.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Terjadi kesalahan jaringan.');
    } finally {
      setLoading(false);
    }
  };

  const persistData = (next: PerangkatData, msg?: string) => {
    const id = docId || `perangkat_${Date.now()}`;
    setData(next);
    setDocId(id);
    onSaveDocument({
      id,
      category: 'perangkat',
      title: `Perangkat Ajar Kelas ${next.kelas} — 1 Tahun (Ganjil & Genap)`,
      subtitle: `${summarizeSections(next)} · ${next.totalJp} JP (${next.jpPerPekan || jpPerPekan} JP/pekan)`,
      kelas: next.kelas,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      data: next,
    });
    if (msg) {
      setSavedMsg(msg);
      setTimeout(() => setSavedMsg(''), 2500);
    }
  };

  const handleGenerateSection = async (section: GeneratableSection) => {
    setSectionLoading(section);
    setError('');
    try {
      const res = await fetch('/api/generate/perangkat-section', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          section,
          kelas,
          jpPerPekan,
          pekanEfektif,
          fokusTopik,
          catatanSekolah,
          profilLulusan: selectedProfil,
          existingAtp: data?.atp || [],
        }),
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error || `Gagal menyusun ${SECTION_LABELS[section]}.`);

      const base = data ? { ...data } : createEmptyPerangkat(kelas, jpPerPekan, pekanEfektif);
      base.kelas = kelas;
      base.jpPerPekan = jpPerPekan;
      base.pekanEfektif = pekanEfektif;
      base.totalJp = pekanEfektif.reduce((a, m) => a + getEffWeeks(m), 0) * jpPerPekan;

      const secData = (payload.data || {}) as Record<string, unknown>;
      let updated: PerangkatData = base;

      if (section === 'cp' && Array.isArray(secData.cp)) {
        updated = { ...base, cp: secData.cp as PerangkatCP[] };
      } else if (section === 'atp' && Array.isArray(secData.atp)) {
        const atpRows = (secData.atp as PerangkatATP[]).map((a) => ({
          ...a,
          semester: a.semester === 'Genap' ? ('Genap' as const) : ('Ganjil' as const),
        }));
        updated = syncDerivedFromAtp(atpRows, base);
      } else if (section === 'prota' && Array.isArray(secData.prota)) {
        const protaRows = (secData.prota as PerangkatProta[]).map((p, idx) => ({
          ...p,
          no: p.no || idx + 1,
          semester: String(p.semester).toLowerCase() === 'genap' ? ('Genap' as const) : ('Ganjil' as const),
        }));
        updated = { ...base, prota: protaRows };
      } else if (section === 'promes' && Array.isArray(secData.promesDetail)) {
        updated = { ...base, promesDetail: secData.promesDetail as PerangkatPromesRow[] };
      } else if (section === 'kktp' && Array.isArray(secData.kktp)) {
        updated = { ...base, kktp: secData.kktp as PerangkatKKTP[] };
      }

      persistData(updated, `${SECTION_LABELS[section]} berhasil disusun & disimpan.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Terjadi kesalahan jaringan.');
    } finally {
      setSectionLoading(null);
    }
  };

  const handleInitManualSection = (section: GeneratableSection | 'pekan') => {
    const base = data ? { ...data } : createEmptyPerangkat(kelas, jpPerPekan, pekanEfektif);
    base.kelas = kelas;
    base.jpPerPekan = jpPerPekan;
    base.pekanEfektif = pekanEfektif;
    base.totalJp = pekanEfektif.reduce((a, m) => a + getEffWeeks(m), 0) * jpPerPekan;

    if (section === 'pekan') {
      persistData(base, 'Lembar Analisis Pekan Efektif (Ganjil & Genap) siap dipratinjau & dicetak.');
      setTimeout(() => {
        docSheetRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 120);
      return;
    }

    const defaultProfil =
      selectedProfil.length > 0
        ? selectedProfil.slice(0, 3).join(', ')
        : 'Penalaran Kritis, Kreativitas, Komunikasi';

    if (section === 'cp') {
      persistData({ ...base, cp: createStarterCp() }, 'Template CP siap diedit.');
    } else if (section === 'atp') {
      const starterAtp: PerangkatATP[] = [
        {
          kode: `${kelas}.1`,
          semester: 'Ganjil',
          elemen: 'Menyimak - Berbicara',
          tujuanPembelajaran: 'Peserta didik mampu memahami dan menggunakan ungkapan interaksi sehari-hari sesuai konteks.',
          materiPokok: 'Classroom & Daily Interaction',
          profilPelajar: defaultProfil,
          jp: jpPerPekan * 2,
        },
        {
          kode: `${kelas}.2`,
          semester: 'Genap',
          elemen: 'Menulis - Mempresentasikan',
          tujuanPembelajaran: 'Peserta didik mampu menyusun dan mempresentasikan teks fungsional atau genre sederhana.',
          materiPokok: 'Simple Genre Text',
          profilPelajar: defaultProfil,
          jp: jpPerPekan * 2,
        },
      ];
      persistData(syncDerivedFromAtp(starterAtp, base), 'Template ATP siap diedit (Prota & Promes ikut tersinkron).');
    } else if (section === 'prota') {
      const starterProta: PerangkatProta[] =
        base.atp.length > 0
          ? base.atp.map((a, idx) => ({
              no: idx + 1,
              semester: a.semester,
              kodeTp: a.kode,
              elemen: a.elemen,
              materiPokok: a.materiPokok,
              alokasiJp: Number(a.jp) || 0,
            }))
          : [
              {
                no: 1,
                semester: 'Ganjil',
                kodeTp: `${kelas}.1`,
                elemen: 'Menyimak - Berbicara',
                materiPokok: 'Materi Semester Ganjil',
                alokasiJp: jpPerPekan * 2,
              },
              {
                no: 2,
                semester: 'Genap',
                kodeTp: `${kelas}.2`,
                elemen: 'Menulis - Mempresentasikan',
                materiPokok: 'Materi Semester Genap',
                alokasiJp: jpPerPekan * 2,
              },
            ];
      persistData({ ...base, prota: starterProta }, 'Template Prota siap diedit.');
    } else if (section === 'promes') {
      if (base.atp.length > 0) {
        persistData(syncDerivedFromAtp(base.atp, base), 'Matriks Promes dibuat dari ATP.');
      } else if (base.prota.length > 0) {
        const rows: PerangkatPromesRow[] = base.prota.map((p, idx) => ({
          no: idx + 1,
          semester: p.semester === 'Genap' ? 'Genap' : 'Ganjil',
          kodeTp: p.kodeTp,
          materiPokok: p.materiPokok,
          jp: Number(p.alokasiJp) || jpPerPekan * 2,
          pekan: Array<string>(30).fill(''),
          keterangan: '',
        }));
        persistData({ ...base, promesDetail: rows }, 'Matriks Promes dibuat dari Prota.');
      } else {
        const starterRows: PerangkatPromesRow[] = [
          {
            no: 1,
            semester: 'Ganjil',
            kodeTp: `${kelas}.1`,
            materiPokok: 'Materi Semester Ganjil',
            jp: jpPerPekan * 2,
            pekan: Array<string>(30).fill(''),
            keterangan: '',
          },
          {
            no: 2,
            semester: 'Genap',
            kodeTp: `${kelas}.2`,
            materiPokok: 'Materi Semester Genap',
            jp: jpPerPekan * 2,
            pekan: Array<string>(30).fill(''),
            keterangan: '',
          },
        ];
        persistData({ ...base, promesDetail: starterRows }, 'Template Promes siap diisi.');
      }
    } else if (section === 'kktp') {
      const rows: PerangkatKKTP[] =
        base.atp.length > 0
          ? base.atp.map((a) => ({
              kodeTp: a.kode,
              semester: a.semester,
              tujuanPembelajaran: a.tujuanPembelajaran,
              perluBimbingan: 'Belum mampu menunjukkan pencapaian indikator utama.',
              cukup: 'Mampu menunjukkan sebagian indikator dengan bimbingan.',
              baik: 'Mampu memenuhi indikator utama secara tepat.',
              sangatBaik: 'Mampu memenuhi indikator dengan sangat baik dan mandiri.',
            }))
          : [
              createStarterKktpRow(kelas, 'Ganjil', 0),
              createStarterKktpRow(kelas, 'Genap', 1),
            ];
      persistData({ ...base, kktp: rows }, 'Template KKTP siap diedit.');
    }
  };

  const handleSaveChanges = () => {
    if (!data) return;
    persistData(data, 'Perubahan berhasil disimpan.');
  };

  useDocumentAutoSave(
    Boolean(data),
    data ? `${docId || 'new'}::${JSON.stringify(data)}` : null,
    () => {
      if (data) persistData(data, 'Tersimpan otomatis.');
    },
    800,
  );

  const syncDerivedFromAtp = (nextAtp: PerangkatATP[], prevData: PerangkatData): PerangkatData => {
    const sortedProta = nextAtp.map((a, idx) => ({
      no: idx + 1,
      semester: a.semester,
      kodeTp: a.kode,
      elemen: a.elemen,
      materiPokok: a.materiPokok,
      alokasiJp: Number(a.jp) || 0,
    }));

    const existingPromes = ensurePromesDetail(prevData);
    const nextPromesDetail: PerangkatPromesRow[] = nextAtp.map((a, idx) => {
      const matched = existingPromes.find((r) => r.kodeTp === a.kode) || existingPromes[idx];
      return {
        no: idx + 1,
        semester: a.semester,
        kodeTp: a.kode,
        materiPokok: a.materiPokok,
        jp: Number(a.jp) || 0,
        pekan: matched ? [...matched.pekan] : Array<string>(30).fill(''),
        keterangan: matched?.keterangan || '',
      };
    });

    return {
      ...prevData,
      atp: nextAtp,
      prota: sortedProta,
      promesDetail: nextPromesDetail,
    };
  };

  const updateCp = (idx: number, field: 'elemen' | 'deskripsi', val: string) => {
    if (!data) return;
    const next = [...data.cp];
    next[idx] = { ...next[idx], [field]: val };
    setData({ ...data, cp: next });
  };

  const updateAtp = (idx: number, field: keyof PerangkatATP, val: string | number) => {
    if (!data) return;
    const next = [...data.atp];
    next[idx] = {
      ...next[idx],
      [field]: field === 'jp' ? Math.max(1, Number(val) || 2) : val,
    };
    setData(syncDerivedFromAtp(next, data));
  };

  const addAtpRow = (semester: 'Ganjil' | 'Genap') => {
    if (!data) return;
    const nextNum = data.atp.length + 1;
    const newRow: PerangkatATP = {
      kode: `${data.kelas}.${nextNum}`,
      semester,
      elemen: 'Menulis - Mempresentasikan',
      tujuanPembelajaran: 'Peserta didik mampu menyusun teks sederhana sesuai konteks.',
      materiPokok: 'New Learning Topic',
      profilPelajar:
        selectedProfil.length > 0
          ? selectedProfil.slice(0, 3).join(', ')
          : 'Penalaran Kritis, Kreativitas, Komunikasi',
      jp: data.jpPerPekan || jpPerPekan,
    };
    setData(syncDerivedFromAtp([...data.atp, newRow], data));
  };

  const removeAtpRow = (idx: number) => {
    if (!data || data.atp.length <= 1) return;
    const next = data.atp.filter((_, i) => i !== idx);
    setData(syncDerivedFromAtp(next, data));
  };

  const updatePromesCell = (semester: 'Ganjil' | 'Genap', rowKode: string, weekIndex: number, val: string) => {
    if (!data) return;
    const detail = ensurePromesDetail(data);
    const next = detail.map((row) => {
      if (row.semester === semester && row.kodeTp === rowKode) {
        const p = [...row.pekan];
        p[weekIndex] = val;
        return { ...row, pekan: p };
      }
      return row;
    });
    setData({ ...data, promesDetail: next });
  };

  const updatePromesNote = (semester: 'Ganjil' | 'Genap', rowKode: string, note: string) => {
    if (!data) return;
    const detail = ensurePromesDetail(data);
    const next = detail.map((row) =>
      row.semester === semester && row.kodeTp === rowKode ? { ...row, keterangan: note } : row,
    );
    setData({ ...data, promesDetail: next });
  };

  const autoDistributePromes = (semester: 'Ganjil' | 'Genap') => {
    if (!data) return;
    const jpWeek = data.jpPerPekan || jpPerPekan;
    const cal = (data.pekanEfektif || pekanEfektif).filter((m) => m.semester === semester);
    const activeWeekSlots: number[] = [];
    cal.forEach((m, mIdx) => {
      const eff = getEffWeeks(m);
      for (let w = 0; w < eff && w < 5; w++) {
        activeWeekSlots.push(mIdx * 5 + w);
      }
    });

    const detail = ensurePromesDetail(data);
    let cursor = 0;
    const next = detail.map((row) => {
      if (row.semester !== semester) return row;
      const p = Array<string>(30).fill('');
      let remaining = Number(row.jp) || 0;
      while (remaining > 0 && cursor < activeWeekSlots.length) {
        const slot = activeWeekSlots[cursor];
        const take = Math.min(jpWeek, remaining);
        p[slot] = String(take);
        remaining -= take;
        cursor += 1;
      }
      return { ...row, pekan: p };
    });

    setData({ ...data, promesDetail: next });
    setSavedMsg(`Distribusi mingguan Semester ${semester} berhasil dihitung otomatis.`);
    setTimeout(() => setSavedMsg(''), 2500);
  };

  const addCpRow = () => {
    const base = data || createEmptyPerangkat(kelas, jpPerPekan, pekanEfektif);
    const next = [...base.cp, { elemen: 'Elemen Baru', deskripsi: 'Tuliskan deskripsi capaian pembelajaran...' }];
    setData({ ...base, cp: next });
  };

  const removeCpRow = (idx: number) => {
    if (!data) return;
    setData({ ...data, cp: data.cp.filter((_, i) => i !== idx) });
  };

  const updateProtaRow = (
    semester: 'Ganjil' | 'Genap',
    indexInSem: number,
    field: keyof PerangkatProta,
    val: string | number,
  ) => {
    if (!data) return;
    let seen = -1;
    const next = data.prota.map((p) => {
      const isTargetSem = (String(p.semester).toLowerCase() === 'genap' ? 'Genap' : 'Ganjil') === semester;
      if (!isTargetSem) return p;
      seen += 1;
      if (seen !== indexInSem) return p;
      return {
        ...p,
        [field]: field === 'alokasiJp' ? Math.max(1, Number(val) || 2) : val,
      };
    });
    setData({ ...data, prota: next });
  };

  const addProtaRow = (semester: 'Ganjil' | 'Genap') => {
    const base = data || createEmptyPerangkat(kelas, jpPerPekan, pekanEfektif);
    const nextNum = base.prota.length + 1;
    const newRow: PerangkatProta = {
      no: nextNum,
      semester,
      kodeTp: `${base.kelas}.${nextNum}`,
      elemen: 'Menulis - Mempresentasikan',
      materiPokok: 'Lingkup Materi Baru',
      alokasiJp: base.jpPerPekan || jpPerPekan,
    };
    setData({ ...base, prota: [...base.prota, newRow] });
  };

  const removeProtaRow = (semester: 'Ganjil' | 'Genap', indexInSem: number) => {
    if (!data) return;
    let seen = -1;
    const next = data.prota.filter((p) => {
      const isTargetSem = (String(p.semester).toLowerCase() === 'genap' ? 'Genap' : 'Ganjil') === semester;
      if (!isTargetSem) return true;
      seen += 1;
      return seen !== indexInSem;
    });
    setData({ ...data, prota: next });
  };

  const updateKktp = (
    idx: number,
    field: 'semester' | 'kodeTp' | 'tujuanPembelajaran' | 'perluBimbingan' | 'cukup' | 'baik' | 'sangatBaik',
    val: string,
  ) => {
    if (!data) return;
    const next = [...data.kktp];
    next[idx] = { ...next[idx], [field]: val };
    setData({ ...data, kktp: next });
  };

  const addKktpRow = (semester: 'Ganjil' | 'Genap') => {
    const base = data || createEmptyPerangkat(kelas, jpPerPekan, pekanEfektif);
    setData({ ...base, kktp: [...base.kktp, createStarterKktpRow(base.kelas, semester, base.kktp.length)] });
  };

  const removeKktpRow = (idx: number) => {
    if (!data) return;
    setData({ ...data, kktp: data.kktp.filter((_, i) => i !== idx) });
  };

  // Totals derived from ATP / Prota
  const atpGanjilJp = data ? data.atp.filter((a) => a.semester === 'Ganjil').reduce((s, r) => s + (Number(r.jp) || 0), 0) : 0;
  const atpGenapJp = data ? data.atp.filter((a) => a.semester === 'Genap').reduce((s, r) => s + (Number(r.jp) || 0), 0) : 0;
  const atpTotalJp = atpGanjilJp + atpGenapJp;

  const promesAll = useMemo(() => (data ? ensurePromesDetail(data) : []), [data]);
  const promesGanjil = useMemo(() => promesAll.filter((r) => r.semester === 'Ganjil'), [promesAll]);
  const promesGenap = useMemo(() => promesAll.filter((r) => r.semester === 'Genap'), [promesAll]);

  const buildPromesWordTable = (sem: 'Ganjil' | 'Genap', rows: PerangkatPromesRow[], calMonths: PekanEfektifBulan[]) => {
    const monthHeaders = calMonths
      .map((m) => `<th colspan="5" style="text-align:center;">${escapeHtml(m.bulan)} (${getEffWeeks(m)} pe)</th>`)
      .join('');
    const weekHeaders = calMonths
      .map(() => [1, 2, 3, 4, 5].map((w) => `<th style="text-align:center;font-size:7pt;padding:2px;">${w}</th>`).join(''))
      .join('');
    const bodyRows = rows
      .map((r, i) => {
        const plotted = sumPromesRowJp(r);
        const cells = r.pekan
          .map((c) => `<td style="text-align:center;font-size:7pt;padding:2px;${c ? 'background:#fef3c7;font-weight:bold;' : ''}">${escapeHtml(c)}</td>`)
          .join('');
        return `<tr>
          <td style="text-align:center;">${i + 1}</td>
          <td>${escapeHtml(r.kodeTp)}</td>
          <td>${escapeHtml(r.materiPokok)}</td>
          <td style="text-align:center;">${r.jp}</td>
          ${cells}
          <td style="text-align:center;font-weight:bold;">${plotted}</td>
        </tr>`;
      })
      .join('');

    return `
      <h4>Program Semester (Promes) — Semester ${sem}</h4>
      <table style="font-size:8pt;">
        <thead>
          <tr>
            <th rowspan="2">No</th>
            <th rowspan="2">Kode</th>
            <th rowspan="2">Materi Pokok</th>
            <th rowspan="2">JP</th>
            ${monthHeaders}
            <th rowspan="2">Terplot</th>
          </tr>
          <tr>${weekHeaders}</tr>
        </thead>
        <tbody>${bodyRows}</tbody>
      </table>
    `;
  };

  const buildWordBody = (d: PerangkatData) => {
    const cal = d.pekanEfektif && d.pekanEfektif.length === 12 ? d.pekanEfektif : pekanEfektif;
    const jpW = d.jpPerPekan || jpPerPekan;
    const pGanjilRows = d.prota.filter((p) => String(p.semester).toLowerCase() !== 'genap');
    const pGenapRows = d.prota.filter((p) => String(p.semester).toLowerCase() === 'genap');
    const subGanjil = pGanjilRows.reduce((a, b) => a + (Number(b.alokasiJp) || 0), 0);
    const subGenap = pGenapRows.reduce((a, b) => a + (Number(b.alokasiJp) || 0), 0);

    const blocks: string[] = [];

    if (showSection('pekan')) {
      const ganjilRows = cal.filter((m) => m.semester === 'Ganjil');
      const genapRows = cal.filter((m) => m.semester === 'Genap');
      const buildPekanTable = (label: string, range: string, list: PekanEfektifBulan[]) => {
        const tot = list.reduce((a, b) => a + Number(b.totalPekan), 0);
        const nonEff = list.reduce((a, b) => a + Number(b.pekanTidakEfektif), 0);
        const effSum = list.reduce((a, b) => a + getEffWeeks(b), 0);
        return `
          <h4>${label} (${range})</h4>
          <table>
            <thead>
              <tr>
                <th style="width:6%;text-align:center;">No</th>
                <th style="width:20%;">Bulan</th>
                <th style="width:12%;text-align:center;">Jml Pekan</th>
                <th style="width:12%;text-align:center;">Tdk Efektif</th>
                <th style="width:13%;text-align:center;">Pekan Efektif</th>
                <th>Keterangan Agenda / Libur</th>
              </tr>
            </thead>
            <tbody>
              ${list
                .map((m, idx) => {
                  const ef = getEffWeeks(m);
                  return `<tr>
                    <td style="text-align:center;">${idx + 1}</td>
                    <td><strong>${escapeHtml(m.namaLengkap)}</strong></td>
                    <td style="text-align:center;">${m.totalPekan}</td>
                    <td style="text-align:center;">${m.pekanTidakEfektif}</td>
                    <td style="text-align:center;"><strong>${ef}</strong></td>
                    <td>${escapeHtml(m.keteranganTidakEfektif || '-')}</td>
                  </tr>`;
                })
                .join('')}
              <tr style="background:#f1f5f9;font-weight:bold;">
                <td colspan="2" style="text-align:right;">Subtotal ${label.replace(/^\d+\.\s*/, '')}</td>
                <td style="text-align:center;">${tot}</td>
                <td style="text-align:center;">${nonEff}</td>
                <td style="text-align:center;">${effSum} pekan</td>
                <td>${effSum * jpW} JP (${jpW} JP/pekan)</td>
              </tr>
            </tbody>
          </table>
        `;
      };
      const pG = ganjilRows.reduce((a, b) => a + getEffWeeks(b), 0);
      const pN = genapRows.reduce((a, b) => a + getEffWeeks(b), 0);
      blocks.push(`
        <h3>Analisis Pekan Efektif (Kalender Pendidikan)</h3>
        ${buildPekanTable('1. Semester Ganjil', 'Juli – Desember', ganjilRows)}
        <br/>
        ${buildPekanTable('2. Semester Genap', 'Januari – Juni', genapRows)}
        <p style="background:#e2e8f0;padding:6px 10px;font-weight:bold;text-align:right;">REKAPITULASI 1 TAHUN AJARAN: ${pG + pN} pekan efektif (${(pG + pN) * jpW} JP) — Ganjil ${pG} pe (${pG * jpW} JP) + Genap ${pN} pe (${pN * jpW} JP)</p>
      `);
    }

    if (showSection('cp') && d.cp.length > 0) {
      blocks.push(`
        <h3>Capaian Pembelajaran (CP) Fase D</h3>
        <table><thead><tr><th style="width:26%">Elemen</th><th>Deskripsi Capaian Pembelajaran</th></tr></thead>
        <tbody>${d.cp.map((c) => `<tr><td><strong>${escapeHtml(c.elemen)}</strong></td><td>${escapeHtml(c.deskripsi)}</td></tr>`).join('')}</tbody></table>
      `);
    }

    if (showSection('atp') && d.atp.length > 0) {
      blocks.push(`
        <h3>Alur Tujuan Pembelajaran (ATP) — 1 Tahun</h3>
        <table><thead><tr><th>Sem</th><th>Kode</th><th>Elemen</th><th>Tujuan Pembelajaran</th><th>Materi Pokok</th><th>Dimensi Profil Lulusan</th><th>JP</th></tr></thead>
        <tbody>${d.atp.map((a) => `<tr><td>${a.semester}</td><td>${escapeHtml(a.kode)}</td><td>${escapeHtml(a.elemen)}</td><td>${escapeHtml(a.tujuanPembelajaran)}</td><td>${escapeHtml(a.materiPokok)}</td><td>${escapeHtml(a.profilPelajar)}</td><td style="text-align:center">${a.jp}</td></tr>`).join('')}</tbody></table>
      `);
    }

    if (showSection('prota') && d.prota.length > 0) {
      blocks.push(`
        <h3>Program Tahunan (Prota — Semester Ganjil &amp; Semester Genap)</h3>
        <h4>1. Semester Ganjil (Juli – Desember)</h4>
        <table><thead><tr><th style="width:6%">No</th><th style="width:12%">Kode TP</th><th style="width:24%">Elemen</th><th>Materi Pokok / Lingkup Materi</th><th style="width:12%">Alokasi JP</th></tr></thead>
        <tbody>
          ${pGanjilRows.map((p, i) => `<tr><td style="text-align:center">${i + 1}</td><td>${escapeHtml(p.kodeTp)}</td><td>${escapeHtml(p.elemen || '-')}</td><td>${escapeHtml(p.materiPokok)}</td><td style="text-align:center">${p.alokasiJp} JP</td></tr>`).join('')}
          <tr style="background:#f1f5f9;font-weight:bold;"><td colspan="4" style="text-align:right">Subtotal Semester Ganjil</td><td style="text-align:center">${subGanjil} JP</td></tr>
        </tbody></table>
        <br/>
        <h4>2. Semester Genap (Januari – Juni)</h4>
        <table><thead><tr><th style="width:6%">No</th><th style="width:12%">Kode TP</th><th style="width:24%">Elemen</th><th>Materi Pokok / Lingkup Materi</th><th style="width:12%">Alokasi JP</th></tr></thead>
        <tbody>
          ${pGenapRows.map((p, i) => `<tr><td style="text-align:center">${i + 1}</td><td>${escapeHtml(p.kodeTp)}</td><td>${escapeHtml(p.elemen || '-')}</td><td>${escapeHtml(p.materiPokok)}</td><td style="text-align:center">${p.alokasiJp} JP</td></tr>`).join('')}
          <tr style="background:#f1f5f9;font-weight:bold;"><td colspan="4" style="text-align:right">Subtotal Semester Genap</td><td style="text-align:center">${subGenap} JP</td></tr>
        </tbody></table>
        <p style="background:#e2e8f0;padding:6px 10px;font-weight:bold;text-align:right;">GRAND TOTAL 1 TAHUN AJARAN: ${subGanjil + subGenap} JP (Ganjil ${subGanjil} JP + Genap ${subGenap} JP)</p>
      `);
    }

    if (showSection('promes') && promesAll.length > 0) {
      blocks.push(`
        <h3 style="${blocks.length > 0 ? 'page-break-before:always;' : ''}">Program Semester Rinci (Matriks Pekanan)</h3>
        ${buildPromesWordTable('Ganjil', promesGanjil, cal.filter((m) => m.semester === 'Ganjil'))}
        <br/>
        ${buildPromesWordTable('Genap', promesGenap, cal.filter((m) => m.semester === 'Genap'))}
      `);
    }

    if (showSection('kktp') && d.kktp.length > 0) {
      blocks.push(`
        <h3 style="${blocks.length > 0 ? 'page-break-before:always;' : ''}">Kriteria Ketercapaian Tujuan Pembelajaran (KKTP)</h3>
        <table><thead><tr><th>Sem</th><th>Kode</th><th>Tujuan Pembelajaran</th><th>Perlu Bimbingan</th><th>Cukup</th><th>Baik</th><th>Sangat Baik</th></tr></thead>
        <tbody>${d.kktp.map((k) => `<tr><td>${k.semester || '-'}</td><td>${escapeHtml(k.kodeTp)}</td><td>${escapeHtml(k.tujuanPembelajaran)}</td><td>${escapeHtml(k.perluBimbingan)}</td><td>${escapeHtml(k.cukup)}</td><td>${escapeHtml(k.baik)}</td><td>${escapeHtml(k.sangatBaik)}</td></tr>`).join('')}</tbody></table>
      `);
    }

    return `
      <h2 style="text-align:center;margin-bottom:4px;">PERANGKAT AJAR BAHASA INGGRIS — FASE D</h2>
      <p style="text-align:center;margin-top:0;font-size:10pt;">Kelas ${d.kelas} &middot; Tahun Ajaran ${profile.tahunAjaran}</p>
      <table style="margin-top:8px;margin-bottom:14px;font-size:9.5pt;">
        <tbody>
          <tr><td style="width:22%;border:none;padding:2px 4px;"><strong>Nama Guru</strong></td><td style="width:30%;border:none;padding:2px 4px;">: ${escapeHtml(profile.namaGuru || '-')}</td><td style="width:20%;border:none;padding:2px 4px;"><strong>Satuan Pendidikan</strong></td><td style="border:none;padding:2px 4px;">: ${escapeHtml(profile.namaSekolah || '-')}</td></tr>
          <tr><td style="border:none;padding:2px 4px;"><strong>NIP</strong></td><td style="border:none;padding:2px 4px;">: ${escapeHtml(profile.nipGuru || '-')}</td><td style="border:none;padding:2px 4px;"><strong>Kelas / Fase</strong></td><td style="border:none;padding:2px 4px;">: Kelas ${escapeHtml(d.kelas)} / Fase D</td></tr>
          <tr><td style="border:none;padding:2px 4px;"><strong>Mata Pelajaran</strong></td><td style="border:none;padding:2px 4px;">: Bahasa Inggris</td><td style="border:none;padding:2px 4px;"><strong>Tahun Ajaran</strong></td><td style="border:none;padding:2px 4px;">: ${escapeHtml(profile.tahunAjaran)}${activeTab !== 'pekan' ? ` (${jpW} JP/pekan)` : ''}</td></tr>
        </tbody>
      </table>
      ${blocks.join('\n')}
    `;
  };

  const handleCopy = async () => {
    if (!data) return;
    const lines: string[] = [
      `PERANGKAT AJAR BAHASA INGGRIS KELAS ${data.kelas} (FASE D)`,
      `Total Pekan Efektif: ${calendarStats.pTotal} pekan (Ganjil ${calendarStats.pGanjil} pe + Genap ${calendarStats.pGenap} pe)`,
    ];
    if (activeTab === 'pekan' || activeTab === 'semua') {
      const activeCal = data.pekanEfektif || pekanEfektif;
      const ganjilCal = activeCal.filter((m) => m.semester === 'Ganjil');
      const genapCal = activeCal.filter((m) => m.semester === 'Genap');
      lines.push(
        '',
        'ANALISIS PEKAN EFEKTIF — SEMESTER GANJIL (JULI – DESEMBER):',
        ...ganjilCal.map(
          (m) => `- ${m.namaLengkap}: ${getEffWeeks(m)} pekan efektif (${m.totalPekan} total, ${m.pekanTidakEfektif} tdk efektif — ${m.keteranganTidakEfektif || '-'})`,
        ),
        `Subtotal Ganjil: ${calendarStats.pGanjil} pekan efektif (${calendarStats.jpGanjil} JP)`,
        '',
        'ANALISIS PEKAN EFEKTIF — SEMESTER GENAP (JANUARI – JUNI):',
        ...genapCal.map(
          (m) => `- ${m.namaLengkap}: ${getEffWeeks(m)} pekan efektif (${m.totalPekan} total, ${m.pekanTidakEfektif} tdk efektif — ${m.keteranganTidakEfektif || '-'})`,
        ),
        `Subtotal Genap: ${calendarStats.pGenap} pekan efektif (${calendarStats.jpGenap} JP)`,
      );
    }
    if (showSection('cp') && data.cp.length > 0) {
      lines.push('', 'CAPAIAN PEMBELAJARAN (CP):', ...data.cp.map((c) => `- ${c.elemen}: ${c.deskripsi}`));
    }
    if (showSection('atp') && data.atp.length > 0) {
      lines.push(
        '',
        'ALUR TUJUAN PEMBELAJARAN (ATP):',
        ...data.atp.map((a) => `- [${a.semester}] ${a.kode} (${a.jp} JP) ${a.tujuanPembelajaran} | ${a.materiPokok} | ${a.profilPelajar}`),
      );
    }
    if (showSection('prota') && data.prota.length > 0) {
      lines.push(
        '',
        'PROGRAM TAHUNAN (PROTA):',
        ...data.prota.map((p) => `- [${p.semester}] ${p.kodeTp} | ${p.materiPokok} (${p.alokasiJp} JP)`),
      );
    }
    if (showSection('kktp') && data.kktp.length > 0) {
      lines.push(
        '',
        'KKTP:',
        ...data.kktp.map((k) => `- [${k.semester || '-'}] ${k.kodeTp}: ${k.tujuanPembelajaran}`),
      );
    }
    await copyPlainText(lines.join('\n'));
  };

  const handleExportCsv = () => {
    if (!data) return;
    const makeWeekHeaders = (calMonths: PekanEfektifBulan[]) => {
      const cols: string[] = [];
      calMonths.forEach((m) => {
        for (let w = 1; w <= 5; w++) cols.push(`${m.bulan} M${w}`);
      });
      return cols;
    };
    const headers = ['Semester', 'Kode TP', 'Materi Pokok', 'Target JP', ...makeWeekHeaders(calendarStats.ganjil), 'Total Terplot', 'Keterangan'];
    const genapHeaderRow = ['Semester', 'Kode TP', 'Materi Pokok', 'Target JP', ...makeWeekHeaders(calendarStats.genap), 'Total Terplot', 'Keterangan'];
    const rows: Array<Array<string | number>> = [
      ...promesGanjil.map((r) => [r.semester, r.kodeTp, r.materiPokok, r.jp, ...r.pekan, sumPromesRowJp(r), r.keterangan || '']),
      [],
      genapHeaderRow,
      ...promesGenap.map((r) => [r.semester, r.kodeTp, r.materiPokok, r.jp, ...r.pekan, sumPromesRowJp(r), r.keterangan || '']),
    ];
    exportRowsToCsv(`Promes_Rinci_Kelas_${data.kelas}_1Tahun.csv`, headers, rows);
  };

  const showSection = (s: Exclude<SectionTab, 'semua'>) => activeTab === 'semua' || activeTab === s;

  const renderPromesMatrix = (sem: 'Ganjil' | 'Genap', rows: PerangkatPromesRow[], calMonths: PekanEfektifBulan[]) => {
    const colTotals = Array<number>(30).fill(0);
    let targetTotal = 0;
    let plottedTotal = 0;
    rows.forEach((r) => {
      targetTotal += Number(r.jp) || 0;
      r.pekan.forEach((val, idx) => {
        const n = Number(val);
        if (Number.isFinite(n) && n > 0) {
          colTotals[idx] += n;
          plottedTotal += n;
        }
      });
    });

    return (
      <div className="space-y-2 print-avoid-break">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-xs sm:text-sm font-bold text-[#0f1f4b] font-sans">
              Semester {sem} ({calMonths.map((m) => m.bulan).join(' – ')})
            </h4>
            <p className="text-[11px] font-sans text-slate-600">
              Pekan efektif: {calMonths.reduce((a, b) => a + getEffWeeks(b), 0)} pekan · Target Kalender:{' '}
              <span className="font-mono tabular-nums font-semibold">
                {calMonths.reduce((a, b) => a + getEffWeeks(b), 0) * calendarStats.jpWeek} JP
              </span>{' '}
              · Terplot:{' '}
              <span className="font-mono tabular-nums font-semibold text-slate-900">{plottedTotal} JP</span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => autoDistributePromes(sem)}
            className="no-print inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Wand2 className="w-3 h-3 text-[#0f1f4b]" />
            Auto-plot JP ke Pekan Efektif
          </button>
        </div>

        <div className="overflow-x-auto border border-slate-400 rounded-xs">
          <table className="w-full border-collapse text-[10.5px] font-sans">
            <thead>
              <tr className="bg-slate-100 text-slate-900">
                <th rowSpan={2} className="border border-slate-400 px-1.5 py-1.5 text-center w-8">No</th>
                <th rowSpan={2} className="border border-slate-400 px-1.5 py-1.5 text-left w-14">Kode</th>
                <th rowSpan={2} className="border border-slate-400 px-2 py-1.5 text-left min-w-[140px]">Materi Pokok / TP</th>
                <th rowSpan={2} className="border border-slate-400 px-1.5 py-1.5 text-center w-10">JP</th>
                {calMonths.map((m) => (
                  <th
                    key={m.bulan}
                    colSpan={5}
                    className="border border-slate-400 px-1 py-1 text-center font-semibold"
                  >
                    {m.bulan}
                    <div className="text-[9px] font-normal text-slate-500">{getEffWeeks(m)} pe</div>
                  </th>
                ))}
                <th rowSpan={2} className="border border-slate-400 px-1.5 py-1.5 text-center w-12">Plot</th>
                <th rowSpan={2} className="no-print border border-slate-400 px-1.5 py-1.5 text-center w-12">Sisa</th>
                <th rowSpan={2} className="border border-slate-400 px-2 py-1.5 text-left min-w-[90px]">Ket.</th>
              </tr>
              <tr className="bg-slate-50 text-[9.5px] text-slate-600">
                {calMonths.map((m) =>
                  [1, 2, 3, 4, 5].map((w) => {
                    const isInactive = w > getEffWeeks(m);
                    return (
                      <th
                        key={`${m.bulan}-${w}`}
                        className={`border border-slate-400 px-0.5 py-0.5 text-center w-6 font-mono ${
                          isInactive ? 'bg-slate-200/80 text-slate-400' : ''
                        }`}
                      >
                        {w}
                      </th>
                    );
                  }),
                )}
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={37} className="border border-slate-400 px-3 py-4 text-center text-slate-500">
                    Belum ada TP pada Semester {sem}. Tambahkan TP melalui tabel ATP di atas.
                  </td>
                </tr>
              ) : (
                rows.map((r, rIdx) => {
                  const plotted = sumPromesRowJp(r);
                  const diff = (Number(r.jp) || 0) - plotted;
                  return (
                    <tr key={`${sem}-${r.kodeTp}-${rIdx}`} className="hover:bg-slate-50/70">
                      <td className="border border-slate-400 px-1 py-1 text-center font-mono tabular-nums">{rIdx + 1}</td>
                      <td className="border border-slate-400 px-1.5 py-1 font-mono text-[10px]">{r.kodeTp}</td>
                      <td className="border border-slate-400 px-2 py-1 font-serif text-[11px] leading-snug">{r.materiPokok}</td>
                      <td className="border border-slate-400 px-1 py-1 text-center font-mono tabular-nums font-semibold bg-slate-50/60">
                        {r.jp}
                      </td>
                      {r.pekan.map((cellVal, wIdx) => {
                        const mIdx = Math.floor(wIdx / 5);
                        const wNum = (wIdx % 5) + 1;
                        const isOffWeek = wNum > getEffWeeks(calMonths[mIdx]);
                        const isSpecial = PROMES_CELL_CODES.includes(cellVal.toUpperCase());
                        const hasNum = Number(cellVal) > 0;
                        return (
                          <td
                            key={wIdx}
                            className={`border border-slate-400 p-0 text-center align-middle ${
                              isSpecial
                                ? 'bg-slate-200 text-slate-700 font-semibold'
                                : hasNum
                                  ? 'bg-amber-100/90 text-[#0f1f4b] font-semibold'
                                  : isOffWeek
                                    ? 'bg-slate-100'
                                    : 'bg-white'
                            }`}
                          >
                            <select
                              aria-label={`${r.kodeTp} ${calMonths[mIdx]?.bulan} M${wNum}`}
                              value={cellVal}
                              onChange={(e) => updatePromesCell(sem, r.kodeTp, wIdx, e.target.value)}
                              className="w-6 h-6 text-[9.5px] font-mono text-center bg-transparent appearance-none cursor-pointer focus:outline-none focus:ring-1 focus:ring-[#0f1f4b]"
                            >
                              <option value="">·</option>
                              {[1, 2, 3, 4, 5, 6].map((n) => (
                                <option key={n} value={String(n)}>{n}</option>
                              ))}
                              {PROMES_CELL_CODES.map((code) => (
                                <option key={code} value={code}>{code}</option>
                              ))}
                            </select>
                          </td>
                        );
                      })}
                      <td className="border border-slate-400 px-1 py-1 text-center font-mono tabular-nums font-bold">
                        {plotted}
                      </td>
                      <td
                        className={`no-print border border-slate-400 px-1 py-1 text-center font-mono tabular-nums font-semibold ${
                          diff === 0 ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {diff === 0 ? 'Pas' : diff > 0 ? `+${diff}` : diff}
                      </td>
                      <td className="border border-slate-400 px-1.5 py-1 text-[10px]">
                        <div
                          contentEditable
                          suppressContentEditableWarning
                          onBlur={(e) => updatePromesNote(sem, r.kodeTp, e.currentTarget.textContent || '')}
                          className="doc-editable min-h-[16px]"
                        >
                          {r.keterangan || ''}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
              <tr className="bg-slate-100 font-semibold font-mono text-[10px]">
                <td colSpan={3} className="border border-slate-400 px-2 py-1 text-right font-sans">
                  Jumlah JP per Pekan
                </td>
                <td className="border border-slate-400 px-1 py-1 text-center tabular-nums">{targetTotal}</td>
                {colTotals.map((t, i) => (
                  <td key={i} className="border border-slate-400 px-0.5 py-1 text-center tabular-nums text-[9px]">
                    {t > 0 ? t : ''}
                  </td>
                ))}
                <td className="border border-slate-400 px-1 py-1 text-center tabular-nums">{plottedTotal}</td>
                <td className="no-print border border-slate-400 px-1 py-1 text-center tabular-nums">
                  {targetTotal - plottedTotal}
                </td>
                <td className="border border-slate-400 px-1 py-1" />
              </tr>
            </tbody>
          </table>
        </div>
        <div className="text-[10.5px] font-sans text-slate-500">
          Klik sel minggu untuk mengubah alokasi JP atau kode agenda (STS / SAS / SAT / P5 / L = Libur). Kotak abu-abu menunjukkan minggu di luar pekan efektif.
        </div>
      </div>
    );
  };

  const protaGanjil = data ? data.prota.filter((p) => String(p.semester).toLowerCase() !== 'genap') : [];
  const protaGenap = data ? data.prota.filter((p) => String(p.semester).toLowerCase() === 'genap') : [];
  const protaSumGanjil = protaGanjil.reduce((a, b) => a + (Number(b.alokasiJp) || 0), 0);
  const protaSumGenap = protaGenap.reduce((a, b) => a + (Number(b.alokasiJp) || 0), 0);

  const hasSectionData = (tab: SectionTab): boolean => {
    if (!data) return false;
    switch (tab) {
      case 'pekan':
        return (data.pekanEfektif?.length || 0) > 0;
      case 'cp':
        return data.cp.length > 0;
      case 'atp':
        return data.atp.length > 0;
      case 'prota':
        return data.prota.length > 0;
      case 'promes':
        return promesAll.length > 0;
      case 'kktp':
        return data.kktp.length > 0;
      default:
        return true;
    }
  };

  const renderSectionEmptyState = (section: GeneratableSection) => {
    const busy = sectionLoading === section;
    return (
      <div className="no-print bg-white border border-slate-200 rounded-lg p-6 sm:p-10 text-center space-y-4">
        <div className="max-w-lg mx-auto space-y-1.5">
          <h2 className="text-base sm:text-lg font-bold text-slate-900">
            {SECTION_FULL_LABELS[section]}
          </h2>
          <p className="text-sm text-slate-600">
            Anda dapat membuat {SECTION_LABELS[section]} secara terpisah tanpa perlu generate perangkat 1 tahun penuh terlebih dahulu.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <button
            type="button"
            disabled={busy || loading}
            onClick={() => handleGenerateSection(section)}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-md bg-[#0f1f4b] text-white hover:bg-[#19306e] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4 text-amber-300" />}
            {busy ? `Menyusun ${SECTION_LABELS[section]}...` : `Generate ${SECTION_LABELS[section]} Saja`}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => handleInitManualSection(section)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Mulai Isi Manual
          </button>
          <button
            type="button"
            onClick={() => setShowPromptPanel(true)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium rounded-md border border-indigo-300 bg-indigo-50 text-indigo-900 hover:bg-indigo-100 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Wand2 className="w-4 h-4" />
            Prompt {SECTION_LABELS[section]}
          </button>
        </div>
      </div>
    );
  };

  const isSingleGeneratable =
    activeTab === 'cp' ||
    activeTab === 'atp' ||
    activeTab === 'prota' ||
    activeTab === 'promes' ||
    activeTab === 'kktp';

  const shouldRenderDocumentSheet =
    Boolean(data) &&
    (activeTab === 'semua' ||
      activeTab === 'pekan' ||
      (isSingleGeneratable && hasSectionData(activeTab)));

  return (
    <div className="space-y-6">
      <div className="no-print">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Perangkat Ajar (CP, ATP, Prota, Promes, KKTP &amp; Cover)
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Susun perangkat tahunan lengkap, kelola tiap bagian secara mandiri, atau desain Cover Perangkat A4 siap jilid.
        </p>
      </div>

      {/* Navigasi Bagian — Selalu Tampil Bahkan Sebelum Generate 1 Tahun */}
      <div className="no-print flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit max-w-full">
        {(
          [
            { id: 'semua', label: 'Semua Bagian' },
            { id: 'cp', label: 'CP' },
            { id: 'atp', label: 'ATP' },
            { id: 'prota', label: 'Prota' },
            { id: 'promes', label: 'Promes' },
            { id: 'kktp', label: 'KKTP' },
            { id: 'pekan', label: 'Pekan Efektif' },
            ...(coverConfig && onChangeCoverConfig ? [{ id: 'cover' as SectionTab, label: 'Cover Perangkat' }] : []),
          ] as Array<{ id: SectionTab; label: string }>
        ).map((t) => {
          const filled = t.id !== 'semua' && t.id !== 'cover' && hasSectionData(t.id);
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setActiveTab(t.id);
                setError('');
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === t.id ? 'bg-white text-[#0f1f4b] font-semibold shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>{t.label}</span>
              {filled && (
                <span
                  aria-label="Sudah terisi"
                  className="w-1.5 h-1.5 rounded-full bg-emerald-600 shrink-0"
                />
              )}
            </button>
          );
        })}
      </div>

      {activeTab === 'cover' && coverConfig && onChangeCoverConfig && (
        <CoverGeneratorView
          embedded
          profile={profile}
          config={coverConfig}
          onChange={onChangeCoverConfig}
          onForceSave={onForceSave}
        />
      )}

      {/* Compact Parameter Strip saat memilih CP / ATP / Prota / Promes / KKTP */}
      {isSingleGeneratable && (
        <div className="no-print bg-white border border-slate-200 rounded-lg p-4 sm:p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Kelas (Fase D)</span>
              <select
                value={kelas}
                onChange={(e) => setKelas(e.target.value)}
                className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                <option value="7">Kelas 7</option>
                <option value="8">Kelas 8</option>
                <option value="9">Kelas 9</option>
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Beban Jam / Pekan</span>
              <select
                value={jpPerPekan}
                onChange={(e) => {
                  const val = Number(e.target.value) || 4;
                  setJpPerPekan(val);
                  if (data) {
                    const total = (data.pekanEfektif || pekanEfektif).reduce((a, m) => a + getEffWeeks(m), 0) * val;
                    setData({ ...data, jpPerPekan: val, totalJp: total });
                  }
                }}
                className="mt-1 w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md bg-white"
              >
                {[2, 3, 4, 5, 6].map((n) => (
                  <option key={n} value={n}>
                    {n} JP / pekan
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Fokus Topik (Opsional)</span>
              <input
                type="text"
                value={fokusTopik}
                onChange={(e) => setFokusTopik(e.target.value)}
                placeholder="Misal: Recount, Narrative"
                className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </label>
            <div>
              <span className="text-xs font-medium text-slate-700 block mb-1">
                8 Dimensi Profil Lulusan
              </span>
              <ProfilLulusanDropdown
                selected={selectedProfil}
                onChange={setSelectedProfil}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-100">
            <span className="text-xs text-slate-500">
              {hasSectionData(activeTab)
                ? `Menampilkan ${SECTION_FULL_LABELS[activeTab]}. Anda dapat menyusun ulang atau mengedit langsung pada lembar kerja.`
                : `Target alokasi dari kalender: Ganjil ${calendarStats.jpGanjil} JP · Genap ${calendarStats.jpGenap} JP.`}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowPromptPanel((v) => !v)}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md border border-indigo-300 bg-indigo-50 text-indigo-900 hover:bg-indigo-100 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Wand2 className="w-3.5 h-3.5" />
                {showPromptPanel ? 'Tutup Prompt' : `Prompt ${SECTION_LABELS[activeTab]}`}
              </button>
              {hasSectionData(activeTab) && (
                <button
                  type="button"
                  disabled={sectionLoading === activeTab || loading}
                  onClick={() => handleGenerateSection(activeTab)}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold rounded-md bg-[#0f1f4b] text-white hover:bg-[#19306e] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {sectionLoading === activeTab ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                  )}
                  {sectionLoading === activeTab
                    ? `Menyusun ${SECTION_LABELS[activeTab]}...`
                    : `Generate Ulang ${SECTION_LABELS[activeTab]}`}
                </button>
              )}
            </div>
          </div>

          {error && (
            <div className="flex items-start gap-2 text-sm text-red-800 bg-red-50 border border-red-200 rounded-md px-3.5 py-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
        </div>
      )}

      {/* Standalone Empty State saat tab tunggal belum ada datanya */}
      {isSingleGeneratable && !hasSectionData(activeTab) && renderSectionEmptyState(activeTab)}

      {/* Form Input Lengkap (Semua Bagian) + Kalender Pekan Efektif (tab Semua & Pekan Efektif) */}
      {(activeTab === 'semua' || activeTab === 'pekan') && (
      <form
        onSubmit={handleGenerate}
        className="no-print bg-white border border-slate-200 rounded-lg p-5 sm:p-6 space-y-5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <label className="block">
            <span className="text-xs font-medium text-slate-700">Kelas (Fase D)</span>
            <select
              value={kelas}
              onChange={(e) => setKelas(e.target.value)}
              className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
            >
              <option value="7">Kelas 7</option>
              <option value="8">Kelas 8</option>
              <option value="9">Kelas 9</option>
            </select>
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-700">Beban Jam per Pekan</span>
            <select
              value={jpPerPekan}
              onChange={(e) => {
                const val = Number(e.target.value) || 4;
                setJpPerPekan(val);
                if (data) {
                  const total = (data.pekanEfektif || pekanEfektif).reduce((a, m) => a + getEffWeeks(m), 0) * val;
                  setData({ ...data, jpPerPekan: val, totalJp: total });
                }
              }}
              className="mt-1 w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md bg-white"
            >
              {[2, 3, 4, 5, 6].map((n) => (
                <option key={n} value={n}>
                  {n} JP / pekan
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-700">Fokus Topik (Opsional)</span>
            <input
              type="text"
              value={fokusTopik}
              onChange={(e) => setFokusTopik(e.target.value)}
              placeholder="Misal: Recount, Narrative, Procedure"
              className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-700">Catatan Konteks Sekolah</span>
            <input
              type="text"
              value={catatanSekolah}
              onChange={(e) => setCatatanSekolah(e.target.value)}
              placeholder="Kearifan lokal / proyek P5"
              className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </label>
        </div>

        <div className="max-w-lg">
          <span className="text-xs font-medium text-slate-700 block mb-1">
            8 Dimensi Profil Lulusan (Diprioritaskan pada ATP)
          </span>
          <ProfilLulusanDropdown
            selected={selectedProfil}
            onChange={setSelectedProfil}
          />
          {selectedProfil.length > 0 && (
            <p className="text-[11px] text-slate-500 mt-1.5 leading-relaxed">
              {selectedProfil.join(' · ')}
            </p>
          )}
        </div>

        {/* Collapsible Kalender Pekan Efektif Editor */}
        <div className="border border-slate-200 rounded-lg overflow-hidden">
          <button
            type="button"
            onClick={() => setShowCalendarConfig((v) => !v)}
            className="w-full px-4 py-3 bg-slate-50 hover:bg-slate-100 flex flex-wrap items-center justify-between gap-2 text-left cursor-pointer transition-colors"
          >
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <CalendarRange className="w-4 h-4 text-[#0f1f4b]" />
              Pengaturan Jumlah Pekan Efektif Tiap Bulan (Ganjil &amp; Genap)
            </div>
            <div className="flex items-center gap-3 text-xs font-mono tabular-nums text-slate-700">
              <span>
                Ganjil: <strong>{calendarStats.pGanjil} pe</strong>
              </span>
              <span className="text-slate-300">·</span>
              <span>
                Genap: <strong>{calendarStats.pGenap} pe</strong>
              </span>
              <span className="text-slate-300">·</span>
              <span className="text-[#0f1f4b] font-bold">Total: {calendarStats.pTotal} pekan</span>
              {showCalendarConfig ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </div>
          </button>

          {showCalendarConfig && (
            <div className="p-5 sm:p-6 space-y-6 bg-white">
              {(['Ganjil', 'Genap'] as const).map((sem, sIdx) => {
                const startIdx = sem === 'Ganjil' ? 0 : 6;
                const slice = pekanEfektif.slice(startIdx, startIdx + 6);
                const sumTotal = slice.reduce((a, b) => a + Number(b.totalPekan), 0);
                const sumNonEff = slice.reduce((a, b) => a + Number(b.pekanTidakEfektif), 0);
                const sumEff = slice.reduce((a, b) => a + getEffWeeks(b), 0);
                const monthRange = sem === 'Ganjil' ? 'Juli – Desember' : 'Januari – Juni';
                return (
                  <div key={sem} className="border border-slate-200 rounded-lg overflow-hidden">
                    <div className="px-4 py-2.5 bg-[#0f1f4b]/5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-xs font-bold text-[#0f1f4b]">
                          {sIdx + 1}. Semester {sem}
                        </span>
                        <span className="text-xs text-slate-500 ml-2">({monthRange})</span>
                      </div>
                      <div className="text-xs font-mono tabular-nums text-slate-700">
                        <strong className="text-[#0f1f4b]">{sumEff} pekan efektif</strong>
                      </div>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead className="bg-slate-50 border-b border-slate-200 text-slate-700">
                          <tr>
                            <th className="px-4 py-2.5 text-left w-[22%]">Bulan</th>
                            <th className="px-3 py-2.5 text-center w-[15%]">Total Pekan</th>
                            <th className="px-3 py-2.5 text-center w-[15%]">Tidak Efektif</th>
                            <th className="px-3 py-2.5 text-center w-[14%]">Pekan Efektif</th>
                            <th className="px-4 py-2.5 text-left">Keterangan Agenda / Libur</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {slice.map((m, i) => {
                            const realIdx = startIdx + i;
                            const eff = getEffWeeks(m);
                            return (
                              <tr key={m.bulan} className="hover:bg-slate-50/70">
                                <td className="px-4 py-2.5 font-medium text-slate-900">{m.namaLengkap}</td>
                                <td className="px-3 py-2 text-center">
                                  <select
                                    value={m.totalPekan}
                                    onChange={(e) => updateCalendarMonth(realIdx, { totalPekan: Number(e.target.value) })}
                                    className="px-2.5 py-1.5 border border-slate-300 rounded-md font-mono text-xs bg-white cursor-pointer"
                                  >
                                    {[3, 4, 5].map((n) => (
                                      <option key={n} value={n}>{n} pekan</option>
                                    ))}
                                  </select>
                                </td>
                                <td className="px-3 py-2 text-center">
                                  <select
                                    value={m.pekanTidakEfektif}
                                    onChange={(e) => updateCalendarMonth(realIdx, { pekanTidakEfektif: Number(e.target.value) })}
                                    className="px-2.5 py-1.5 border border-slate-300 rounded-md font-mono text-xs bg-white cursor-pointer"
                                  >
                                    {[0, 1, 2, 3, 4].map((n) => (
                                      <option key={n} value={n}>{n} pekan</option>
                                    ))}
                                  </select>
                                </td>
                                <td className="px-3 py-2.5 text-center font-mono font-bold text-[#0f1f4b] tabular-nums">
                                  {eff}
                                </td>
                                <td className="px-4 py-2">
                                  <input
                                    type="text"
                                    value={m.keteranganTidakEfektif}
                                    onChange={(e) => updateCalendarMonth(realIdx, { keteranganTidakEfektif: e.target.value })}
                                    placeholder="Misal: MPLS, STS, SAS, Libur"
                                    className="w-full px-3 py-1.5 border border-slate-200 rounded-md text-xs focus:outline-none focus:border-[#0f1f4b]"
                                  />
                                </td>
                              </tr>
                            );
                          })}
                          <tr className="bg-slate-50 font-semibold">
                            <td className="px-4 py-2.5 text-right text-slate-700">Subtotal {sem}</td>
                            <td className="px-3 py-2.5 text-center font-mono tabular-nums text-slate-700">{sumTotal}</td>
                            <td className="px-3 py-2.5 text-center font-mono tabular-nums text-slate-700">{sumNonEff}</td>
                            <td className="px-3 py-2.5 text-center font-mono tabular-nums text-[#0f1f4b]">{sumEff}</td>
                            <td className="px-4 py-2.5" />
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-xs text-slate-500">
            {activeTab === 'pekan'
              ? 'Atur jumlah pekan efektif tiap bulan, lalu siapkan lembar cetak atau lanjutkan ke tab CP, ATP, Prota, Promes, dan KKTP.'
              : 'Menyusun sekaligus 1 tahun ajaran penuh (Semester Ganjil & Genap) sesuai pekan efektif yang Anda atur.'}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {activeTab === 'pekan' && (
              <button
                type="button"
                onClick={() => handleInitManualSection('pekan')}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                <CalendarRange className="w-4 h-4 text-[#0f1f4b]" />
                Siapkan Lembar Cetak
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowPromptPanel((v) => !v)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium rounded-md border border-indigo-300 bg-indigo-50 text-indigo-900 hover:bg-indigo-100 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Wand2 className="w-4 h-4" />
              {showPromptPanel ? 'Tutup Prompt' : 'Prompt Gemini'}
            </button>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-md bg-[#0f1f4b] text-white hover:bg-[#19306e] disabled:opacity-60 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4 text-amber-300" />}
              {loading ? 'Menyusun Perangkat 1 Tahun...' : 'Generate Perangkat 1 Tahun'}
            </button>
          </div>
        </div>

        {error && (
          <div className="flex items-start gap-2 text-sm text-red-800 bg-red-50 border border-red-200 rounded-md px-3.5 py-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
      </form>
      )}

      {activeTab !== 'cover' && (
      <InlinePromptPanel
        open={showPromptPanel}
        title={`Prompt Gemini — ${activeTab === 'semua' ? 'Perangkat Ajar Lengkap (CP, ATP, Prota, Promes, KKTP)' : promptFocusLabel}`}
        generatedPrompt={generatedPerangkatPrompt}
        customPrompt={customPrompt}
        onCustomPromptChange={setCustomPrompt}
        onClose={() => setShowPromptPanel(false)}
        profile={profile}
        downloadName={`Prompt_Perangkat_${activeTab}_Kls_${kelas}`}
        onSaveToArchive={(editedPrompt) => {
          onSaveDocument({
            id: `prompt_${Date.now()}`,
            category: 'prompt',
            title: `Prompt ${activeTab === 'semua' ? 'Perangkat Tahunan' : activeTab.toUpperCase()} — Kelas ${kelas}`,
            subtitle: `${promptFocusLabel} · Kelas ${kelas}`,
            kelas,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            data: {
              jenis: 'perangkat',
              judul: `Prompt ${activeTab === 'semua' ? 'Perangkat Tahunan' : activeTab.toUpperCase()} — Kelas ${kelas}`,
              kelas,
              semester: 'Ganjil & Genap',
              topik: promptFocusLabel,
              promptText: editedPrompt,
            },
          });
        }}
      />
      )}

      {/* Output Document */}
      {shouldRenderDocumentSheet && data && (
        <div ref={docSheetRef} className="space-y-4 scroll-mt-6">
          <div className="bg-white border border-slate-200 shadow-xs rounded-md p-5 sm:p-8 print-container font-serif max-w-full overflow-hidden">
            <DocActionBar
              onSave={handleSaveChanges}
              savedLabel={savedMsg || undefined}
              onCopy={handleCopy}
              onPrint={() => printElementDocument(false, activeTab === 'promes' ? 'landscape' : 'portrait')}
              defaultOrientation={activeTab === 'promes' ? 'landscape' : 'portrait'}
              previewTitle={
                activeTab === 'semua'
                  ? `Pratinjau Perangkat Ajar Kelas ${data.kelas}`
                  : activeTab === 'pekan'
                    ? `Pratinjau Analisis Pekan Efektif Kelas ${data.kelas}`
                    : `Pratinjau ${SECTION_LABELS[activeTab]} Kelas ${data.kelas}`
              }
              pdfFilename={
                activeTab === 'semua'
                  ? `Perangkat_Ajar_1Tahun_Kelas_${data.kelas}`
                  : activeTab === 'pekan'
                    ? `Analisis_Pekan_Efektif_Kelas_${data.kelas}`
                    : `${activeTab.toUpperCase()}_Kelas_${data.kelas}`
              }
              onExportWord={() =>
                exportHtmlToWord(
                  activeTab === 'semua'
                    ? `Perangkat_Ajar_1Tahun_Kelas_${data.kelas}`
                    : activeTab === 'pekan'
                      ? `Analisis_Pekan_Efektif_Kelas_${data.kelas}`
                      : `${activeTab.toUpperCase()}_Kelas_${data.kelas}`,
                  buildWordBody(data),
                  profile,
                )
              }
              onExportCsv={promesAll.length > 0 ? handleExportCsv : undefined}
              csvLabel="Export Promes (.csv)"
            />

            <Letterhead profile={profile} />

            <div className="mb-6">
              <h2 className="text-center text-base sm:text-lg font-bold tracking-tight uppercase text-slate-950">
                {activeTab === 'semua'
                  ? 'Perangkat Ajar Bahasa Inggris — Fase D'
                  : activeTab === 'pekan'
                    ? 'Analisis Pekan Efektif — Bahasa Inggris Fase D'
                    : `${SECTION_FULL_LABELS[activeTab]} — Bahasa Inggris Fase D`}
              </h2>
              <div className="mt-4 border-t border-b border-slate-300 py-2.5 px-1 font-sans text-xs text-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-1">
                <div className="flex gap-2">
                  <span className="w-32 shrink-0 text-slate-600">Nama Guru</span>
                  <span className="font-semibold text-slate-950">: {profile.namaGuru || '-'}</span>
                </div>
                <div className="flex gap-2">
                  <span className="w-32 shrink-0 text-slate-600">Satuan Pendidikan</span>
                  <span className="font-semibold text-slate-950">: {profile.namaSekolah || '-'}</span>
                </div>
                <div className="flex gap-2">
                  <span className="w-32 shrink-0 text-slate-600">NIP</span>
                  <span className="font-mono tabular-nums">: {profile.nipGuru || '-'}</span>
                </div>
                <div className="flex gap-2">
                  <span className="w-32 shrink-0 text-slate-600">Kelas / Fase</span>
                  <span>: Kelas {data.kelas} / Fase D</span>
                </div>
                <div className="flex gap-2">
                  <span className="w-32 shrink-0 text-slate-600">Mata Pelajaran</span>
                  <span>: Bahasa Inggris</span>
                </div>
                <div className="flex gap-2">
                  <span className="w-32 shrink-0 text-slate-600">Tahun Ajaran</span>
                  <span className="font-mono tabular-nums">
                    : {profile.tahunAjaran}
                    {activeTab !== 'pekan' ? ` · ${calendarStats.jpWeek} JP/pekan` : ''}
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-8 text-[12.5px] leading-relaxed">
              {/* Analisis Pekan Efektif — Tabel Terpisah Semester Ganjil & Semester Genap */}
              {showSection('pekan') && (
                <section className="space-y-5">
                  <h3 className="text-sm font-bold text-slate-900 font-sans">
                    {activeTab === 'semua' ? 'A. ' : ''}Analisis Pekan Efektif (Kalender Pendidikan)
                  </h3>

                  {(['Ganjil', 'Genap'] as const).map((sem, sIdx) => {
                    const semMonths = (data.pekanEfektif || pekanEfektif).filter((m) => m.semester === sem);
                    const sumTotal = semMonths.reduce((a, b) => a + Number(b.totalPekan), 0);
                    const sumNonEff = semMonths.reduce((a, b) => a + Number(b.pekanTidakEfektif), 0);
                    const sumEff = semMonths.reduce((a, b) => a + getEffWeeks(b), 0);
                    const rangeLabel = sem === 'Ganjil' ? 'Juli – Desember' : 'Januari – Juni';
                    const semJp = sumEff * calendarStats.jpWeek;
                    return (
                      <div
                        key={sem}
                        className="border border-slate-400 rounded-sm overflow-hidden print-avoid-break"
                      >
                        <div className="px-3.5 py-2 bg-[#0f1f4b] text-white font-sans flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold tracking-wide">
                            {sIdx + 1}. Semester {sem} ({rangeLabel})
                          </span>
                          <span className="text-[11px] font-mono tabular-nums text-amber-200">
                            {sumEff} pekan efektif · {semJp} JP
                          </span>
                        </div>
                        <div className="overflow-x-auto">
                          <table className="w-full border-collapse text-[11.5px] font-sans">
                            <thead>
                              <tr className="bg-slate-100 text-slate-800">
                                <th className="border-b border-r border-slate-400 px-2 py-1.5 text-center w-10">No</th>
                                <th className="border-b border-r border-slate-400 px-2.5 py-1.5 text-left w-[20%]">Bulan</th>
                                <th className="border-b border-r border-slate-400 px-2 py-1.5 text-center w-[13%]">Jml Pekan</th>
                                <th className="border-b border-r border-slate-400 px-2 py-1.5 text-center w-[13%]">Tdk Efektif</th>
                                <th className="border-b border-r border-slate-400 px-2 py-1.5 text-center w-[14%]">Pekan Efektif</th>
                                <th className="border-b border-slate-400 px-2.5 py-1.5 text-left">Keterangan Agenda / Libur</th>
                              </tr>
                            </thead>
                            <tbody>
                              {semMonths.map((m, idx) => {
                                const eff = getEffWeeks(m);
                                return (
                                  <tr key={`${sem}-${m.bulan}`}>
                                    <td className="border-b border-r border-slate-300 px-2 py-1.5 text-center font-mono tabular-nums">
                                      {idx + 1}
                                    </td>
                                    <td className="border-b border-r border-slate-300 px-2.5 py-1.5 font-semibold text-slate-900">
                                      {m.namaLengkap}
                                    </td>
                                    <td className="border-b border-r border-slate-300 px-2 py-1.5 text-center font-mono tabular-nums">
                                      {m.totalPekan}
                                    </td>
                                    <td className="border-b border-r border-slate-300 px-2 py-1.5 text-center font-mono tabular-nums">
                                      {m.pekanTidakEfektif}
                                    </td>
                                    <td className="border-b border-r border-slate-300 px-2 py-1.5 text-center font-mono font-bold tabular-nums text-[#0f1f4b]">
                                      {eff}
                                    </td>
                                    <td className="border-b border-slate-300 px-2.5 py-1.5 text-[11px] text-slate-700">
                                      {m.keteranganTidakEfektif || '-'}
                                    </td>
                                  </tr>
                                );
                              })}
                              <tr className="bg-slate-100 font-semibold">
                                <td
                                  colSpan={2}
                                  className="border-r border-slate-400 px-2.5 py-1.5 text-right text-slate-800"
                                >
                                  Subtotal Semester {sem}
                                </td>
                                <td className="border-r border-slate-400 px-2 py-1.5 text-center font-mono tabular-nums">
                                  {sumTotal}
                                </td>
                                <td className="border-r border-slate-400 px-2 py-1.5 text-center font-mono tabular-nums">
                                  {sumNonEff}
                                </td>
                                <td className="border-r border-slate-400 px-2 py-1.5 text-center font-mono font-bold tabular-nums text-[#0f1f4b]">
                                  {sumEff} pekan
                                </td>
                                <td className="px-2.5 py-1.5 text-[11px] font-mono tabular-nums text-slate-700">
                                  {semJp} JP ({calendarStats.jpWeek} JP/pekan)
                                </td>
                              </tr>
                            </tbody>
                          </table>
                        </div>
                      </div>
                    );
                  })}

                  {/* Rekapitulasi 1 Tahun Ajaran */}
                  <div className="border border-slate-400 rounded-sm bg-slate-50 px-4 py-3 font-sans grid grid-cols-1 sm:grid-cols-3 gap-3 print-avoid-break">
                    <div>
                      <div className="text-[10.5px] uppercase tracking-wide text-slate-500 font-semibold">
                        Semester Ganjil
                      </div>
                      <div className="text-sm font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                        {calendarStats.pGanjil} pekan{' '}
                        <span className="text-[11px] font-normal text-slate-600">
                          ({calendarStats.jpGanjil} JP)
                        </span>
                      </div>
                    </div>
                    <div>
                      <div className="text-[10.5px] uppercase tracking-wide text-slate-500 font-semibold">
                        Semester Genap
                      </div>
                      <div className="text-sm font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                        {calendarStats.pGenap} pekan{' '}
                        <span className="text-[11px] font-normal text-slate-600">
                          ({calendarStats.jpGenap} JP)
                        </span>
                      </div>
                    </div>
                    <div className="sm:text-right">
                      <div className="text-[10.5px] uppercase tracking-wide text-slate-500 font-semibold">
                        Total 1 Tahun Ajaran
                      </div>
                      <div className="text-base font-bold font-mono tabular-nums text-[#0f1f4b] mt-0.5">
                        {calendarStats.pTotal} pekan{' '}
                        <span className="text-[11px] font-semibold text-slate-700">
                          ({calendarStats.jpTotal} JP)
                        </span>
                      </div>
                    </div>
                  </div>
                </section>
              )}

              {/* CP */}
              {showSection('cp') && (activeTab === 'cp' || data.cp.length > 0) && (
                <section>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <h3 className="text-sm font-bold text-slate-900 font-sans">
                      {activeTab === 'semua' ? 'B. ' : ''}Capaian Pembelajaran (CP) Bahasa Inggris Fase D
                    </h3>
                    <button
                      type="button"
                      onClick={addCpRow}
                      className="no-print inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded border border-slate-300 bg-white hover:bg-slate-50 cursor-pointer font-sans"
                    >
                      <Plus className="w-3 h-3" /> Elemen
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse border border-slate-400">
                      <thead>
                        <tr className="bg-slate-100 font-sans text-xs">
                          <th className="border border-slate-400 px-3 py-2 text-left w-[26%]">Elemen</th>
                          <th className="border border-slate-400 px-3 py-2 text-left">Deskripsi Capaian Pembelajaran</th>
                          <th className="no-print border border-slate-400 px-1 py-2 w-8" />
                        </tr>
                      </thead>
                      <tbody>
                        {data.cp.map((c, idx) => (
                          <tr key={idx}>
                            <td className="border border-slate-400 px-3 py-2 font-semibold align-top">
                              <div contentEditable suppressContentEditableWarning onBlur={(e) => updateCp(idx, 'elemen', e.currentTarget.textContent || '')} className="doc-editable">{c.elemen}</div>
                            </td>
                            <td className="border border-slate-400 px-3 py-2 align-top">
                              <div contentEditable suppressContentEditableWarning onBlur={(e) => updateCp(idx, 'deskripsi', e.currentTarget.textContent || '')} className="doc-editable">{c.deskripsi}</div>
                            </td>
                            <td className="no-print border border-slate-400 px-1 py-2 text-center align-top">
                              <button
                                type="button"
                                onClick={() => removeCpRow(idx)}
                                title="Hapus Elemen"
                                className="text-slate-400 hover:text-red-600 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}

              {/* ATP with professional JP dropdown & semester selector */}
              {showSection('atp') && (activeTab === 'atp' || data.atp.length > 0) && (
                <section>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <h3 className="text-sm font-bold text-slate-900 font-sans">
                      {activeTab === 'semua' ? 'C. ' : ''}Alur Tujuan Pembelajaran (ATP) — Penentuan Jam per TP
                    </h3>
                    <div className="no-print flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => addAtpRow('Ganjil')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded border border-slate-300 bg-white hover:bg-slate-50 cursor-pointer font-sans"
                      >
                        <Plus className="w-3 h-3" /> TP Ganjil
                      </button>
                      <button
                        type="button"
                        onClick={() => addAtpRow('Genap')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded border border-slate-300 bg-white hover:bg-slate-50 cursor-pointer font-sans"
                      >
                        <Plus className="w-3 h-3" /> TP Genap
                      </button>
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse border border-slate-400 text-[12px]">
                      <thead>
                        <tr className="bg-slate-100 font-sans text-xs">
                          <th className="border border-slate-400 px-2 py-2 text-center w-24">Semester</th>
                          <th className="border border-slate-400 px-2 py-2 text-left w-14">Kode</th>
                          <th className="border border-slate-400 px-2 py-2 text-left w-28">Elemen</th>
                          <th className="border border-slate-400 px-2 py-2 text-left">Tujuan Pembelajaran</th>
                          <th className="border border-slate-400 px-2 py-2 text-left w-36">Materi Pokok</th>
                          <th className="border border-slate-400 px-2 py-2 text-left w-40">Profil Lulusan</th>
                          <th className="border border-slate-400 px-2 py-2 text-center w-24">Alokasi JP</th>
                          <th className="no-print border border-slate-400 px-1 py-2 w-8" />
                        </tr>
                      </thead>
                      <tbody>
                        {data.atp.map((a, idx) => {
                          const jpChoices = JP_DROPDOWN_OPTIONS.includes(Number(a.jp))
                            ? JP_DROPDOWN_OPTIONS
                            : [...JP_DROPDOWN_OPTIONS, Number(a.jp) || 4].sort((x, y) => x - y);
                          return (
                            <tr key={idx}>
                              <td className="border border-slate-400 px-1.5 py-1.5 align-top text-center font-sans">
                                <select
                                  value={a.semester}
                                  onChange={(e) => updateAtp(idx, 'semester', e.target.value as 'Ganjil' | 'Genap')}
                                  className="w-full px-1.5 py-1 text-xs border border-slate-300 rounded bg-white focus:outline-none focus:ring-1 focus:ring-[#0f1f4b]"
                                >
                                  <option value="Ganjil">Ganjil</option>
                                  <option value="Genap">Genap</option>
                                </select>
                              </td>
                              <td className="border border-slate-400 px-2 py-1.5 font-mono text-xs align-top">
                                <div contentEditable suppressContentEditableWarning onBlur={(e) => updateAtp(idx, 'kode', e.currentTarget.textContent || '')} className="doc-editable">{a.kode}</div>
                              </td>
                              <td className="border border-slate-400 px-2 py-1.5 align-top">
                                <div contentEditable suppressContentEditableWarning onBlur={(e) => updateAtp(idx, 'elemen', e.currentTarget.textContent || '')} className="doc-editable">{a.elemen}</div>
                              </td>
                              <td className="border border-slate-400 px-2 py-1.5 align-top">
                                <div contentEditable suppressContentEditableWarning onBlur={(e) => updateAtp(idx, 'tujuanPembelajaran', e.currentTarget.textContent || '')} className="doc-editable">{a.tujuanPembelajaran}</div>
                              </td>
                              <td className="border border-slate-400 px-2 py-1.5 align-top">
                                <div contentEditable suppressContentEditableWarning onBlur={(e) => updateAtp(idx, 'materiPokok', e.currentTarget.textContent || '')} className="doc-editable">{a.materiPokok}</div>
                              </td>
                              <td className="border border-slate-400 px-1.5 py-1.5 align-top">
                                <div className="no-print">
                                  <ProfilLulusanDropdown
                                    compact
                                    align="right"
                                    selected={parseProfilString(a.profilPelajar)}
                                    onChange={(next) => updateAtp(idx, 'profilPelajar', next.join(', '))}
                                    placeholder="Pilih profil..."
                                  />
                                </div>
                                <span className="print-only text-[11px] leading-snug">{a.profilPelajar}</span>
                              </td>
                              <td className="border border-slate-400 px-1.5 py-1.5 text-center align-top font-sans">
                                <select
                                  aria-label={`Alokasi JP ${a.kode}`}
                                  value={a.jp}
                                  onChange={(e) => updateAtp(idx, 'jp', Number(e.target.value))}
                                  className="no-print w-full px-2 py-1 text-xs font-mono font-semibold tabular-nums border border-slate-300 rounded bg-amber-50/60 text-[#0f1f4b] focus:outline-none focus:ring-1 focus:ring-[#0f1f4b] cursor-pointer"
                                >
                                  {jpChoices.map((n) => (
                                    <option key={n} value={n}>
                                      {n} JP
                                    </option>
                                  ))}
                                </select>
                                <span className="print-only font-mono font-semibold tabular-nums">{a.jp} JP</span>
                              </td>
                              <td className="no-print border border-slate-400 px-1 py-1.5 text-center align-top">
                                <button
                                  type="button"
                                  onClick={() => removeAtpRow(idx)}
                                  title="Hapus TP"
                                  className="text-slate-400 hover:text-red-600 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                        <tr className="bg-slate-50 font-sans text-xs">
                          <td colSpan={6} className="border border-slate-400 px-3 py-2 text-right font-semibold">
                            Rekapitulasi Alokasi ATP vs Target Pekan Efektif
                          </td>
                          <td colSpan={2} className="border border-slate-400 px-2 py-2 text-center font-mono tabular-nums font-bold">
                            {atpTotalJp} / {calendarStats.jpTotal} JP
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                  <div className="no-print mt-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs font-sans text-slate-600">
                    <span>
                      Ganjil:{' '}
                      <strong className={`font-mono tabular-nums ${atpGanjilJp === calendarStats.jpGanjil ? 'text-emerald-700' : 'text-amber-700'}`}>
                        {atpGanjilJp} / {calendarStats.jpGanjil} JP
                      </strong>
                    </span>
                    <span>
                      Genap:{' '}
                      <strong className={`font-mono tabular-nums ${atpGenapJp === calendarStats.jpGenap ? 'text-emerald-700' : 'text-amber-700'}`}>
                        {atpGenapJp} / {calendarStats.jpGenap} JP
                      </strong>
                    </span>
                    <span className="text-slate-500">
                      Mengubah JP atau semester pada ATP otomatis menyinkronkan tabel Prota &amp; target Promes.
                    </span>
                  </div>
                </section>
              )}

              {/* PROTA — Ganjil di Atas, Genap di Bawah (Terpisah Rapi) */}
              {showSection('prota') && (activeTab === 'prota' || data.prota.length > 0) && (
                <section className={`space-y-7 ${activeTab === 'semua' ? 'print-page-break' : ''}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-900 font-sans">
                      {activeTab === 'semua' ? 'D. ' : ''}Program Tahunan (Prota)
                    </h3>
                    <div className="no-print flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => addProtaRow('Ganjil')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded border border-slate-300 bg-white hover:bg-slate-50 cursor-pointer font-sans"
                      >
                        <Plus className="w-3 h-3" /> Baris Ganjil
                      </button>
                      <button
                        type="button"
                        onClick={() => addProtaRow('Genap')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded border border-slate-300 bg-white hover:bg-slate-50 cursor-pointer font-sans"
                      >
                        <Plus className="w-3 h-3" /> Baris Genap
                      </button>
                    </div>
                  </div>

                  {/* 1. Semester Ganjil (Atas) */}
                  <div className="border border-slate-300 rounded-md overflow-hidden print-avoid-break">
                    <div className="px-4 py-2.5 bg-[#0f1f4b] text-white font-sans flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold tracking-wide">
                        1. Semester Ganjil (Juli – Desember)
                      </span>
                      <span className="text-[11px] font-mono tabular-nums text-amber-200">
                        Target: {calendarStats.pGanjil} pekan efektif · {calendarStats.jpGanjil} JP
                      </span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-[12.5px]">
                        <thead>
                          <tr className="bg-slate-100 font-sans text-xs text-slate-700 border-b border-slate-300">
                            <th className="border-r border-slate-300 px-3 py-2.5 text-center w-12">No</th>
                            <th className="border-r border-slate-300 px-3 py-2.5 text-left w-20">Kode TP</th>
                            <th className="border-r border-slate-300 px-3 py-2.5 text-left w-48">Elemen</th>
                            <th className="border-r border-slate-300 px-3 py-2.5 text-left">Materi Pokok / Lingkup Materi</th>
                            <th className="px-3 py-2.5 text-center w-24">Alokasi JP</th>
                            <th className="no-print border-l border-slate-300 px-1 py-2 w-8" />
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {protaGanjil.length === 0 ? (
                            <tr>
                              <td colSpan={6} className="px-4 py-5 text-center text-xs text-slate-500 font-sans">
                                Belum ada materi Semester Ganjil. Klik Baris Ganjil untuk menambahkan.
                              </td>
                            </tr>
                          ) : (
                            protaGanjil.map((p, idx) => (
                              <tr key={`g-${idx}`} className="hover:bg-slate-50/70">
                                <td className="border-r border-slate-200 px-3 py-2.5 text-center font-mono tabular-nums text-xs">{idx + 1}</td>
                                <td className="border-r border-slate-200 px-3 py-2.5 font-mono text-xs text-slate-700">
                                  <div contentEditable suppressContentEditableWarning onBlur={(e) => updateProtaRow('Ganjil', idx, 'kodeTp', e.currentTarget.textContent || '')} className="doc-editable">{p.kodeTp}</div>
                                </td>
                                <td className="border-r border-slate-200 px-3 py-2.5 text-xs text-slate-700">
                                  <div contentEditable suppressContentEditableWarning onBlur={(e) => updateProtaRow('Ganjil', idx, 'elemen', e.currentTarget.textContent || '')} className="doc-editable">{p.elemen || '-'}</div>
                                </td>
                                <td className="border-r border-slate-200 px-3 py-2.5 text-slate-900 leading-relaxed">
                                  <div contentEditable suppressContentEditableWarning onBlur={(e) => updateProtaRow('Ganjil', idx, 'materiPokok', e.currentTarget.textContent || '')} className="doc-editable">{p.materiPokok}</div>
                                </td>
                                <td className="px-2 py-2 text-center font-mono tabular-nums font-semibold text-[#0f1f4b]">
                                  <select
                                    aria-label={`Alokasi JP Prota Ganjil ${p.kodeTp}`}
                                    value={p.alokasiJp}
                                    onChange={(e) => updateProtaRow('Ganjil', idx, 'alokasiJp', Number(e.target.value))}
                                    className="no-print w-full px-1.5 py-1 text-xs font-mono font-semibold border border-slate-300 rounded bg-amber-50/60 text-[#0f1f4b] cursor-pointer"
                                  >
                                    {(JP_DROPDOWN_OPTIONS.includes(Number(p.alokasiJp))
                                      ? JP_DROPDOWN_OPTIONS
                                      : [...JP_DROPDOWN_OPTIONS, Number(p.alokasiJp) || 4].sort((x, y) => x - y)
                                    ).map((n) => (
                                      <option key={n} value={n}>{n} JP</option>
                                    ))}
                                  </select>
                                  <span className="print-only">{p.alokasiJp} JP</span>
                                </td>
                                <td className="no-print border-l border-slate-200 px-1 py-2 text-center">
                                  <button type="button" onClick={() => removeProtaRow('Ganjil', idx)} title="Hapus Baris" className="text-slate-400 hover:text-red-600 cursor-pointer">
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </td>
                              </tr>
                            ))
                          )}
                          <tr className="bg-slate-50 font-sans text-xs font-semibold border-t border-slate-300">
                            <td colSpan={4} className="border-r border-slate-300 px-4 py-2.5 text-right text-slate-700">
                              Subtotal Alokasi Waktu Semester Ganjil
                            </td>
                            <td colSpan={2} className="px-3 py-2.5 text-center font-mono tabular-nums font-bold text-[#0f1f4b]">
                              {protaSumGanjil} JP
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* 2. Semester Genap (Bawah) */}
                  <div className="border border-slate-300 rounded-md overflow-hidden print-avoid-break">
                    <div className="px-4 py-2.5 bg-[#0f1f4b] text-white font-sans flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold tracking-wide">
                        2. Semester Genap (Januari – Juni)
                      </span>
                      <span className="text-[11px] font-mono tabular-nums text-amber-200">
                        Target: {calendarStats.pGenap} pekan efektif · {calendarStats.jpGenap} JP
                      </span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-[12.5px]">
                        <thead>
                          <tr className="bg-slate-100 font-sans text-xs text-slate-700 border-b border-slate-300">
                            <th className="border-r border-slate-300 px-3 py-2.5 text-center w-12">No</th>
                            <th className="border-r border-slate-300 px-3 py-2.5 text-left w-20">Kode TP</th>
                            <th className="border-r border-slate-300 px-3 py-2.5 text-left w-48">Elemen</th>
                            <th className="border-r border-slate-300 px-3 py-2.5 text-left">Materi Pokok / Lingkup Materi</th>
                            <th className="px-3 py-2.5 text-center w-24">Alokasi JP</th>
                            <th className="no-print border-l border-slate-300 px-1 py-2 w-8" />
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {protaGenap.length === 0 ? (
                            <tr>
                              <td colSpan={6} className="px-4 py-5 text-center text-xs text-slate-500 font-sans">
                                Belum ada materi Semester Genap. Klik Baris Genap untuk menambahkan.
                              </td>
                            </tr>
                          ) : (
                            protaGenap.map((p, idx) => (
                              <tr key={`gn-${idx}`} className="hover:bg-slate-50/70">
                                <td className="border-r border-slate-200 px-3 py-2.5 text-center font-mono tabular-nums text-xs">{idx + 1}</td>
                                <td className="border-r border-slate-200 px-3 py-2.5 font-mono text-xs text-slate-700">
                                  <div contentEditable suppressContentEditableWarning onBlur={(e) => updateProtaRow('Genap', idx, 'kodeTp', e.currentTarget.textContent || '')} className="doc-editable">{p.kodeTp}</div>
                                </td>
                                <td className="border-r border-slate-200 px-3 py-2.5 text-xs text-slate-700">
                                  <div contentEditable suppressContentEditableWarning onBlur={(e) => updateProtaRow('Genap', idx, 'elemen', e.currentTarget.textContent || '')} className="doc-editable">{p.elemen || '-'}</div>
                                </td>
                                <td className="border-r border-slate-200 px-3 py-2.5 text-slate-900 leading-relaxed">
                                  <div contentEditable suppressContentEditableWarning onBlur={(e) => updateProtaRow('Genap', idx, 'materiPokok', e.currentTarget.textContent || '')} className="doc-editable">{p.materiPokok}</div>
                                </td>
                                <td className="px-2 py-2 text-center font-mono tabular-nums font-semibold text-[#0f1f4b]">
                                  <select
                                    aria-label={`Alokasi JP Prota Genap ${p.kodeTp}`}
                                    value={p.alokasiJp}
                                    onChange={(e) => updateProtaRow('Genap', idx, 'alokasiJp', Number(e.target.value))}
                                    className="no-print w-full px-1.5 py-1 text-xs font-mono font-semibold border border-slate-300 rounded bg-amber-50/60 text-[#0f1f4b] cursor-pointer"
                                  >
                                    {(JP_DROPDOWN_OPTIONS.includes(Number(p.alokasiJp))
                                      ? JP_DROPDOWN_OPTIONS
                                      : [...JP_DROPDOWN_OPTIONS, Number(p.alokasiJp) || 4].sort((x, y) => x - y)
                                    ).map((n) => (
                                      <option key={n} value={n}>{n} JP</option>
                                    ))}
                                  </select>
                                  <span className="print-only">{p.alokasiJp} JP</span>
                                </td>
                                <td className="no-print border-l border-slate-200 px-1 py-2 text-center">
                                  <button type="button" onClick={() => removeProtaRow('Genap', idx)} title="Hapus Baris" className="text-slate-400 hover:text-red-600 cursor-pointer">
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </td>
                              </tr>
                            ))
                          )}
                          <tr className="bg-slate-50 font-sans text-xs font-semibold border-t border-slate-300">
                            <td colSpan={4} className="border-r border-slate-300 px-4 py-2.5 text-right text-slate-700">
                              Subtotal Alokasi Waktu Semester Genap
                            </td>
                            <td colSpan={2} className="px-3 py-2.5 text-center font-mono tabular-nums font-bold text-[#0f1f4b]">
                              {protaSumGenap} JP
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Grand Total Summary Strip */}
                  <div className="border border-slate-300 rounded-md bg-slate-50 px-5 py-4 font-sans grid grid-cols-1 sm:grid-cols-3 gap-4 print-avoid-break">
                    <div>
                      <div className="text-[11px] text-slate-500">Semester Ganjil</div>
                      <div className="text-base font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                        {protaSumGanjil} JP{' '}
                        <span className="text-[11px] font-normal text-slate-500">/ {calendarStats.jpGanjil} JP</span>
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-500">Semester Genap</div>
                      <div className="text-base font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                        {protaSumGenap} JP{' '}
                        <span className="text-[11px] font-normal text-slate-500">/ {calendarStats.jpGenap} JP</span>
                      </div>
                    </div>
                    <div className="sm:text-right">
                      <div className="text-[11px] text-slate-500">Grand Total 1 Tahun Ajaran</div>
                      <div className="text-lg font-bold font-mono tabular-nums text-[#0f1f4b] mt-0.5">
                        {protaSumGanjil + protaSumGenap} JP{' '}
                        <span className="text-[11px] font-normal text-slate-500">
                          (Target {calendarStats.jpTotal} JP)
                        </span>
                      </div>
                    </div>
                  </div>
                </section>
              )}

              {/* PROMES RINCI — Matriks Mingguan */}
              {showSection('promes') && (activeTab === 'promes' || promesAll.length > 0) && (
                <section className={`space-y-6 ${activeTab === 'semua' ? 'print-page-break' : ''}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-900 font-sans">
                      {activeTab === 'semua' ? 'E. ' : ''}Program Semester Rinci (Promes — Matriks Mingguan 1–5 per Bulan)
                    </h3>
                    <div className="no-print flex items-center gap-1 p-0.5 bg-slate-100 rounded border border-slate-200 font-sans">
                      {(['Semua', 'Ganjil', 'Genap'] as const).map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setPromesSemesterView(s)}
                          className={`px-2.5 py-1 text-[11px] font-medium rounded cursor-pointer ${
                            promesSemesterView === s ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>

                  {(promesSemesterView === 'Semua' || promesSemesterView === 'Ganjil') &&
                    renderPromesMatrix('Ganjil', promesGanjil, calendarStats.ganjil)}

                  {(promesSemesterView === 'Semua' || promesSemesterView === 'Genap') &&
                    renderPromesMatrix('Genap', promesGenap, calendarStats.genap)}
                </section>
              )}

              {/* KKTP */}
              {showSection('kktp') && (activeTab === 'kktp' || data.kktp.length > 0) && (
                <section className={activeTab === 'semua' ? 'print-page-break' : ''}>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <h3 className="text-sm font-bold text-slate-900 font-sans">
                      {activeTab === 'semua' ? 'F. ' : ''}Kriteria Ketercapaian Tujuan Pembelajaran (KKTP)
                    </h3>
                    <div className="no-print flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => addKktpRow('Ganjil')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded border border-slate-300 bg-white hover:bg-slate-50 cursor-pointer font-sans"
                      >
                        <Plus className="w-3 h-3" /> KKTP Ganjil
                      </button>
                      <button
                        type="button"
                        onClick={() => addKktpRow('Genap')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded border border-slate-300 bg-white hover:bg-slate-50 cursor-pointer font-sans"
                      >
                        <Plus className="w-3 h-3" /> KKTP Genap
                      </button>
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse border border-slate-400 text-[11.5px]">
                      <thead>
                        <tr className="bg-slate-100 font-sans text-[11px]">
                          <th className="border border-slate-400 px-2 py-2 text-center w-20">Sem</th>
                          <th className="border border-slate-400 px-2 py-2 text-left w-16">Kode</th>
                          <th className="border border-slate-400 px-2 py-2 text-left w-44">Tujuan Pembelajaran</th>
                          <th className="border border-slate-400 px-2 py-2 text-left">Perlu Bimbingan (0–60)</th>
                          <th className="border border-slate-400 px-2 py-2 text-left">Cukup (61–74)</th>
                          <th className="border border-slate-400 px-2 py-2 text-left">Baik (75–87)</th>
                          <th className="border border-slate-400 px-2 py-2 text-left">Sangat Baik (88–100)</th>
                          <th className="no-print border border-slate-400 px-1 py-2 w-8" />
                        </tr>
                      </thead>
                      <tbody>
                        {data.kktp.map((k, idx) => (
                          <tr key={idx}>
                            <td className="border border-slate-400 px-1.5 py-1.5 text-center text-[11px] font-sans align-top">
                              <select
                                value={k.semester || 'Ganjil'}
                                onChange={(e) => updateKktp(idx, 'semester', e.target.value)}
                                className="no-print w-full px-1 py-0.5 text-[11px] border border-slate-300 rounded bg-white"
                              >
                                <option value="Ganjil">Ganjil</option>
                                <option value="Genap">Genap</option>
                              </select>
                              <span className="print-only">{k.semester || '-'}</span>
                            </td>
                            <td className="border border-slate-400 px-2 py-1.5 font-mono text-xs align-top">
                              <div contentEditable suppressContentEditableWarning onBlur={(e) => updateKktp(idx, 'kodeTp', e.currentTarget.textContent || '')} className="doc-editable">{k.kodeTp}</div>
                            </td>
                            <td className="border border-slate-400 px-2 py-1.5 align-top">
                              <div contentEditable suppressContentEditableWarning onBlur={(e) => updateKktp(idx, 'tujuanPembelajaran', e.currentTarget.textContent || '')} className="doc-editable">{k.tujuanPembelajaran}</div>
                            </td>
                            <td className="border border-slate-400 px-2 py-1.5 align-top">
                              <div contentEditable suppressContentEditableWarning onBlur={(e) => updateKktp(idx, 'perluBimbingan', e.currentTarget.textContent || '')} className="doc-editable">{k.perluBimbingan}</div>
                            </td>
                            <td className="border border-slate-400 px-2 py-1.5 align-top">
                              <div contentEditable suppressContentEditableWarning onBlur={(e) => updateKktp(idx, 'cukup', e.currentTarget.textContent || '')} className="doc-editable">{k.cukup}</div>
                            </td>
                            <td className="border border-slate-400 px-2 py-1.5 align-top">
                              <div contentEditable suppressContentEditableWarning onBlur={(e) => updateKktp(idx, 'baik', e.currentTarget.textContent || '')} className="doc-editable">{k.baik}</div>
                            </td>
                            <td className="border border-slate-400 px-2 py-1.5 align-top">
                              <div contentEditable suppressContentEditableWarning onBlur={(e) => updateKktp(idx, 'sangatBaik', e.currentTarget.textContent || '')} className="doc-editable">{k.sangatBaik}</div>
                            </td>
                            <td className="no-print border border-slate-400 px-1 py-1.5 text-center align-top">
                              <button
                                type="button"
                                onClick={() => removeKktpRow(idx)}
                                title="Hapus Baris KKTP"
                                className="text-slate-400 hover:text-red-600 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}
            </div>

            <SignatureBlock profile={profile} />
          </div>
        </div>
      )}
    </div>
  );
}
