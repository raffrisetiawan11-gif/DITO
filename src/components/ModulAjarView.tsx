import React, { useEffect, useMemo, useState } from 'react';
import { useDocumentAutoSave } from '../utils/useAutoSave';
import {
  Loader2,
  Sparkles,
  AlertCircle,
  PenLine,
  CalendarDays,
  FileSpreadsheet,
  Layers,
  Copy,
  Check,
  Plus,
  Trash2,
  BookOpen,
  FileCode2,
  ChevronDown,
  ChevronUp,
  SlidersHorizontal,
} from 'lucide-react';
import type {
  ModulData,
  ModulLkpdRef,
  ModulPertemuan,
  SavedDocument,
  SavedPromptData,
  SchoolProfile,
} from '../types';
import { Letterhead, SignatureBlock } from './Letterhead';
import { DocActionBar } from './DocActionBar';
import { copyPlainText, exportHtmlToWord, printElementDocument } from '../utils/exporters';
import { ProfilLulusanDropdown } from './ProfilLulusanDropdown';
import { MateriFieldWithPicker, TpFieldWithPicker } from './SavedSourcePicker';
import { normalizeKelas } from '../utils/docPickers';
import { InlinePromptPanel } from './InlinePromptPanel';
import { LkpdGeneratorView } from './LkpdGeneratorView';
import { buildModulPrompt } from '../utils/promptBuilder';

const GENRE_OPTIONS = [
  'Descriptive Text',
  'Procedure Text',
  'Recount Text',
  'Narrative Text',
  'Report Text',
  'Announcement & Short Functional Text',
  'Greeting Card & Invitation',
  'Personal Letter / Message',
];

const MODEL_OPTIONS = [
  'Problem Based Learning (PBL)',
  'Project Based Learning (PjBL)',
  'Discovery Learning',
  'Inquiry Learning',
];

const PENDEKATAN_OPTIONS = [
  'Pembelajaran Mendalam (Deep Learning)',
  'Pendekatan Berbasis STEM',
];

const SSK_TEMA_OPTIONS = [
  'Dinamika & Kependudukan Dasar (Pertumbuhan, Mobilitas & Bonus Demografi)',
  'Dampak Kepadatan Penduduk terhadap Lingkungan & Sumber Daya',
  'Pembangunan & Ketahanan Keluarga (Fungsi Keluarga & Pola Asuh)',
  'Perencanaan Masa Depan & Pendewasaan Usia Perkawinan (PUP)',
  'Kesehatan Reproduksi Remaja & Pencegahan Perilaku Berisiko',
  'Pencegahan Perundungan (Bullying) & Tiga Zero Remaja',
  'Literasi Kependudukan melalui Pojok Kependudukan (Population Corner)',
];

const DURASI_PRESETS = [
  '2 x 40 menit',
  '3 x 40 menit',
  '2 x 45 menit',
  '1 x 40 menit',
];

const MEETING_ACCENTS = [
  {
    border: 'border-indigo-200',
    headerBg: 'bg-gradient-to-r from-indigo-700 to-blue-600',
    badge: 'bg-indigo-100 text-indigo-800 border-indigo-200',
    metaBg: 'bg-indigo-50/70',
    stageBadge: 'bg-indigo-600 text-white',
    softCard: 'bg-indigo-50/40 border-indigo-100',
    hex: '#4338ca',
  },
  {
    border: 'border-teal-200',
    headerBg: 'bg-gradient-to-r from-teal-700 to-emerald-600',
    badge: 'bg-teal-100 text-teal-800 border-teal-200',
    metaBg: 'bg-teal-50/70',
    stageBadge: 'bg-teal-600 text-white',
    softCard: 'bg-teal-50/40 border-teal-100',
    hex: '#0f766e',
  },
  {
    border: 'border-amber-200',
    headerBg: 'bg-gradient-to-r from-amber-600 to-orange-500',
    badge: 'bg-amber-100 text-amber-900 border-amber-200',
    metaBg: 'bg-amber-50/70',
    stageBadge: 'bg-amber-600 text-white',
    softCard: 'bg-amber-50/40 border-amber-100',
    hex: '#b45309',
  },
  {
    border: 'border-rose-200',
    headerBg: 'bg-gradient-to-r from-rose-700 to-pink-600',
    badge: 'bg-rose-100 text-rose-800 border-rose-200',
    metaBg: 'bg-rose-50/70',
    stageBadge: 'bg-rose-600 text-white',
    softCard: 'bg-rose-50/40 border-rose-100',
    hex: '#be123c',
  },
  {
    border: 'border-sky-200',
    headerBg: 'bg-gradient-to-r from-sky-700 to-cyan-600',
    badge: 'bg-sky-100 text-sky-800 border-sky-200',
    metaBg: 'bg-sky-50/70',
    stageBadge: 'bg-sky-600 text-white',
    softCard: 'bg-sky-50/40 border-sky-100',
    hex: '#0369a1',
  },
  {
    border: 'border-violet-200',
    headerBg: 'bg-gradient-to-r from-violet-700 to-purple-600',
    badge: 'bg-violet-100 text-violet-800 border-violet-200',
    metaBg: 'bg-violet-50/70',
    stageBadge: 'bg-violet-600 text-white',
    softCard: 'bg-violet-50/40 border-violet-100',
    hex: '#6d28d9',
  },
];

interface MeetingPlanDraft {
  pertemuanKe: number;
  fokusMateri: string;
  lkpdMode: 'auto' | 'saved' | 'manual';
  lkpdDocId: string;
  lkpdManual: string;
}

function makeDefaultPlans(count: number, existing: MeetingPlanDraft[] = []): MeetingPlanDraft[] {
  return Array.from({ length: count }, (_, idx) => {
    const prev = existing[idx];
    if (prev) return { ...prev, pertemuanKe: idx + 1 };
    return {
      pertemuanKe: idx + 1,
      fokusMateri: '',
      lkpdMode: 'auto',
      lkpdDocId: '',
      lkpdManual: '',
    };
  });
}

function getSyntaxHeading(pendekatan?: string): string {
  const lower = (pendekatan || '').toLowerCase();
  if (lower.includes('stem')) {
    return 'Alur Pendekatan Berbasis STEM (Ask · Imagine · Create · Present)';
  }
  return 'Pengalaman Belajar Mendalam (Memahami · Mengaplikasi · Merefleksi)';
}

function normalizeApproachLabel(pendekatan?: string): string {
  const lower = (pendekatan || '').toLowerCase();
  if (lower.includes('stem')) return 'Pendekatan Berbasis STEM';
  return 'Pembelajaran Mendalam (Deep Learning)';
}

function getNormalizedPertemuan(d: ModulData): ModulPertemuan[] {
  if (Array.isArray(d.pertemuanList) && d.pertemuanList.length > 0) {
    return d.pertemuanList;
  }
  return [
    {
      pertemuanKe: 1,
      judulPertemuan: d.topik || 'Pelaksanaan Pembelajaran',
      alokasiWaktu: d.alokasiWaktu || '2 x 40 menit',
      materiPertemuan: d.materiTerkait || `${d.genre} — ${d.topik}`,
      tujuanPertemuan: d.tujuanPembelajaran?.[0] || '',
      lkpdDigunakan: d.lkpdReferensi?.[0]?.judul || '',
      pendahuluan: d.pendahuluan || [],
      inti: d.intiGba || [],
      penutup: d.penutup || [],
    },
  ];
}

function getRpmDefaults(d: ModulData) {
  return {
    capaianPembelajaran:
      d.capaianPembelajaran ||
      `Pada akhir Fase D, peserta didik menggunakan teks lisan, tulisan, dan visual dalam Bahasa Inggris untuk berinteraksi dan berkomunikasi dalam konteks kehidupan sehari-hari terkait ${d.genre} (${d.topik}) pada elemen Menyimak–Berbicara, Membaca–Memirsa, serta Menulis–Mempresentasikan.`,
    lintasDisiplin:
      d.lintasDisiplin ||
      'Bahasa Indonesia (struktur teks & koherensi), IPS (konteks sosial & budaya), serta Informatika (literasi & produksi media digital sederhana).',
    kemitraanPembelajaran:
      d.kemitraanPembelajaran ||
      'Kolaborasi antarteman sejawat (peer feedback), guru mata pelajaran terkait, perpustakaan sekolah, serta dukungan orang tua/wali dalam proyek rumah.',
    lingkunganPembelajaran:
      d.lingkunganPembelajaran ||
      'Ruang kelas yang aman, inklusif, dan mendukung diskusi kelompok kecil; dikombinasikan dengan ruang virtual/papan pajang karya siswa.',
    pemanfaatanDigital:
      d.pemanfaatanDigital ||
      d.saranaPrasarana ||
      'Proyektor/LCD, video/audio autentik, kamus daring, Quizizz/Wordwall, atau Canva untuk produk kreatif siswa.',
    asesmenAwal:
      d.asesmenAwal ||
      'Tanya jawab pemantik, kuis kosakata singkat (diagnostic check), atau pemetaan kesiapan awal peserta didik sebelum kegiatan inti.',
    asesmenProses:
      d.asesmenProses ||
      d.asesmenFormatif ||
      'Observasi keaktifan diskusi & kolaborasi, penilaian progres LKPD, serta umpan balik lisan antarteman (peer assessment).',
  };
}

interface ModulAjarViewProps {
  profile: SchoolProfile;
  documents: SavedDocument[];
  initialDoc?: SavedDocument | null;
  onSaveDocument: (doc: SavedDocument) => void;
}

export function ModulAjarView({
  profile,
  documents,
  initialDoc,
  onSaveDocument,
}: ModulAjarViewProps) {
  const [kelas, setKelas] = useState('8');
  const [semester, setSemester] = useState('Ganjil');
  const [genre, setGenre] = useState('Recount Text');
  const [topik, setTopik] = useState('My Unforgettable Holiday Experience');
  const [selectedTps, setSelectedTps] = useState<string[]>([]);
  const [jumlahPertemuan, setJumlahPertemuan] = useState(2);
  const [durasiPerPertemuan, setDurasiPerPertemuan] = useState('2 x 40 menit');
  const [materiTerkait, setMateriTerkait] = useState('');
  const [meetingPlans, setMeetingPlans] = useState<MeetingPlanDraft[]>(() => makeDefaultPlans(2));
  const [pendekatanPembelajaran, setPendekatanPembelajaran] = useState('Pembelajaran Mendalam (Deep Learning)');
  const [modelPembelajaran, setModelPembelajaran] = useState('Problem Based Learning (PBL)');
  const [integrasiSsk, setIntegrasiSsk] = useState(false);
  const [temaSsk, setTemaSsk] = useState(SSK_TEMA_OPTIONS[0]);
  const [fokusSsk, setFokusSsk] = useState('');
  const [rubrikSkill, setRubrikSkill] = useState<'Writing' | 'Speaking'>('Writing');
  const [selectedProfil, setSelectedProfil] = useState<string[]>([
    'Penalaran Kritis',
    'Kolaborasi',
    'Kreativitas',
    'Komunikasi',
  ]);

  const [activeMainTab, setActiveMainTab] = useState<'modul' | 'lkpd'>('modul');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [data, setData] = useState<ModulData | null>(null);
  const [docId, setDocId] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState('');
  const [activeMeetingTab, setActiveMeetingTab] = useState<'all' | number>('all');
  const [showPromptPanel, setShowPromptPanel] = useState(false);
  const [customPrompt, setCustomPrompt] = useState<string | null>(null);
  const [promptCopied, setPromptCopied] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const allLkpdDocs = useMemo(
    () => documents.filter((d) => d.category === 'lkpd'),
    [documents],
  );
  const classLkpdDocs = useMemo(
    () => allLkpdDocs.filter((d) => normalizeKelas(d.kelas) === normalizeKelas(kelas)),
    [allLkpdDocs, kelas],
  );

  const computedAlokasiWaktu = `${durasiPerPertemuan} × ${jumlahPertemuan} Pertemuan`;

  const handleJumlahPertemuanChange = (nextCount: number) => {
    const safe = Math.max(1, Math.min(6, nextCount));
    setJumlahPertemuan(safe);
    setMeetingPlans((prev) => makeDefaultPlans(safe, prev));
  };

  const updateMeetingPlan = (idx: number, patch: Partial<MeetingPlanDraft>) => {
    setMeetingPlans((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, ...patch } : item)),
    );
  };

  const resolvePlanLkpd = (plan: MeetingPlanDraft): { label: string; ref?: ModulLkpdRef } => {
    if (plan.lkpdMode === 'saved' && plan.lkpdDocId) {
      const found = documents.find((d) => d.id === plan.lkpdDocId);
      if (found) {
        return {
          label: found.title,
          ref: {
            sourceType: 'saved',
            docId: found.id,
            judul: found.title,
            catatan: `Pertemuan ${plan.pertemuanKe} · Kelas ${normalizeKelas(found.kelas)}`,
          },
        };
      }
    }
    if (plan.lkpdMode === 'manual' && plan.lkpdManual.trim()) {
      const judul = plan.lkpdManual.trim();
      return {
        label: judul,
        ref: {
          sourceType: 'manual',
          judul,
          catatan: `Pertemuan ${plan.pertemuanKe}`,
        },
      };
    }
    return { label: '' };
  };

  useEffect(() => {
    if (!initialDoc) return;
    if (initialDoc.category === 'lkpd') {
      setActiveMainTab('lkpd');
      return;
    }
    if (initialDoc.category === 'prompt') {
      const p = initialDoc.data as SavedPromptData | undefined;
      setActiveMainTab('modul');
      if (p?.promptText) {
        setCustomPrompt(p.promptText);
      }
      setShowPromptPanel(true);
      return;
    }
    if (initialDoc.category === 'modul') {
      setActiveMainTab('modul');
      const d = initialDoc.data as ModulData;
      setData(d);
      setDocId(initialDoc.id);
      setKelas(d.kelas || '8');
      setSemester(d.semester || 'Ganjil');
      setGenre(d.genre || 'Recount Text');
      setTopik(d.topik || '');
      setPendekatanPembelajaran(normalizeApproachLabel(d.pendekatanPembelajaran));
      if (d.materiTerkait) setMateriTerkait(d.materiTerkait);
      const count = d.jumlahPertemuan || d.pertemuanList?.length || 1;
      setJumlahPertemuan(Math.max(1, Math.min(6, count)));
      if (d.pertemuanList && d.pertemuanList.length > 0) {
        setDurasiPerPertemuan(d.pertemuanList[0].alokasiWaktu || '2 x 40 menit');
        setMeetingPlans(
          d.pertemuanList.map((p, idx) => ({
            pertemuanKe: p.pertemuanKe || idx + 1,
            fokusMateri: p.materiPertemuan || '',
            lkpdMode: p.lkpdDigunakan ? 'manual' : 'auto',
            lkpdDocId: '',
            lkpdManual: p.lkpdDigunakan || '',
          })),
        );
      }
      setIntegrasiSsk(Boolean(d.integrasiSsk));
      if (d.temaSsk) setTemaSsk(d.temaSsk);
      setActiveMeetingTab('all');
    }
  }, [initialDoc]);

  const buildLkpdPayload = () => {
    const lkpdReferensi: ModulLkpdRef[] = [];
    const seen = new Set<string>();
    const rencanaPertemuan = meetingPlans.map((plan) => {
      const { label, ref } = resolvePlanLkpd(plan);
      if (ref && !seen.has(`${ref.sourceType}|${ref.judul.toLowerCase()}`)) {
        seen.add(`${ref.sourceType}|${ref.judul.toLowerCase()}`);
        lkpdReferensi.push(ref);
      }
      return {
        pertemuanKe: plan.pertemuanKe,
        fokusMateri: plan.fokusMateri.trim(),
        lkpd: label,
      };
    });
    return { rencanaPertemuan, lkpdReferensi };
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const { rencanaPertemuan, lkpdReferensi } = buildLkpdPayload();
      const res = await fetch('/api/generate/modul', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kelas,
          semester,
          genre,
          topik,
          jumlahPertemuan,
          durasiPerPertemuan,
          alokasiWaktu: computedAlokasiWaktu,
          materiTerkait,
          rencanaPertemuan,
          lkpdReferensi,
          pendekatanPembelajaran,
          modelPembelajaran,
          integrasiSsk,
          temaSsk: integrasiSsk ? temaSsk : '',
          fokusSsk: integrasiSsk ? fokusSsk : '',
          rubrikSkill,
          profilPelajar: selectedProfil,
          tujuanPembelajaran: selectedTps,
        }),
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error || 'Gagal menyusun modul ajar.');
      const generated = payload.data as ModulData;
      const newId = `modul_${Date.now()}`;
      setData(generated);
      setDocId(newId);
      setActiveMeetingTab('all');
      const pendLabel = generated.pendekatanPembelajaran || pendekatanPembelajaran;
      onSaveDocument({
        id: newId,
        category: 'modul',
        title: generated.judul || `Modul Ajar ${generated.genre} — ${generated.topik}`,
        subtitle: `${jumlahPertemuan} Pertemuan · ${pendLabel}${generated.integrasiSsk ? ' · SSK' : ''}`,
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

  const handleStartManual = () => {
    const { rencanaPertemuan, lkpdReferensi } = buildLkpdPayload();
    const manualPertemuan: ModulPertemuan[] = rencanaPertemuan.map((plan, idx) => ({
      pertemuanKe: idx + 1,
      judulPertemuan:
        plan.fokusMateri ||
        (jumlahPertemuan === 1
          ? topik || 'Topik Baru'
          : idx === 0
            ? `Eksplorasi Konsep & Kosakata — ${topik || 'Topik Baru'}`
            : idx === jumlahPertemuan - 1
              ? `Produksi, Presentasi & Refleksi — ${topik || 'Topik Baru'}`
              : `Pengembangan & Praktik Terbimbing (${idx + 1})`),
      alokasiWaktu: durasiPerPertemuan,
      materiPertemuan:
        plan.fokusMateri ||
        materiTerkait ||
        `Kosakata kunci, language features, contoh teks autentik, dan konteks nyata terkait ${genre} — ${topik}.`,
      tujuanPertemuan:
        selectedTps[idx] ||
        selectedTps[0] ||
        `Peserta didik mampu memahami dan menerapkan ${genre} pada pertemuan ke-${idx + 1}.`,
      lkpdDigunakan: plan.lkpd || `LKPD Pertemuan ${idx + 1} (${topik || genre})`,
      pendahuluan: [
        'Salam, doa, presensi, ice breaking singkat dalam Bahasa Inggris.',
        'Apersepsi dan penyampaian tujuan serta manfaat pembelajaran.',
      ],
      inti: [
        {
          tahap: idx === 0 ? 'Tahap 1' : `Tahap ${idx + 1}.1`,
          judul: idx === 0 ? 'Membangun Konsep & Stimulus' : 'Pendalaman & Praktik Kelompok',
          alokasi: '25 menit',
          aktivitasGuru: 'Memfasilitasi eksplorasi teks/media dan penggunaan LKPD.',
          aktivitasSiswa: 'Mengamati stimulus, berdiskusi, dan melengkapi tugas awal LKPD.',
        },
        {
          tahap: idx === 0 ? 'Tahap 2' : `Tahap ${idx + 1}.2`,
          judul: idx === jumlahPertemuan - 1 ? 'Presentasi & Umpan Balik' : 'Latihan Terbimbing',
          alokasi: '35 menit',
          aktivitasGuru: 'Membimbing pengerjaan kolaboratif/mandiri dan memberi umpan balik.',
          aktivitasSiswa: 'Menyelesaikan aktivitas LKPD dan berbagi hasil kerja dalam Bahasa Inggris.',
        },
      ],
      penutup: [
        'Refleksi bersama tentang hal baru yang dipelajari dan tantangan siswa.',
        'Kesimpulan singkat, apresiasi, dan informasi persiapan pertemuan berikutnya.',
      ],
    }));

    const manual: ModulData = {
      judul: `Modul Ajar ${genre} — ${topik || 'Topik Baru'}`,
      kelas,
      semester,
      genre,
      topik: topik || 'Topik Baru',
      alokasiWaktu: computedAlokasiWaktu,
      jumlahPertemuan,
      materiTerkait:
        materiTerkait ||
        `Cakupan materi meliputi: kosakata tematik ${topik}, struktur teks & language features ${genre}, contoh teks autentik kontekstual SMP, serta media visual/audio pendukung.`,
      lkpdReferensi,
      pertemuanList: manualPertemuan,
      modelPembelajaran,
      pendekatanPembelajaran,
      prinsipMendalam: pendekatanPembelajaran.toLowerCase().includes('stem')
        ? 'Keterpaduan Science (konsep), Technology (media), Engineering (merancang karya), dan Mathematics (data/estimasi) dalam Bahasa Inggris.'
        : 'Berkesadaran (Mindful), Bermakna (Meaningful), dan Menggembirakan (Joyful).',
      integrasiSsk,
      temaSsk: integrasiSsk ? temaSsk : '',
      catatanSsk: integrasiSsk ? `Integrasi tema: ${temaSsk}.` : '',
      profilPelajar: selectedProfil,
      kompetensiAwal: 'Peserta didik mengenal kosakata dasar terkait topik.',
      saranaPrasarana: 'Papan tulis, proyektor/LCD, LKPD cetak/digital, kamus, dan media audio/visual.',
      targetPesertaDidik: 'Peserta didik reguler SMP Fase D.',
      capaianPembelajaran: `Pada akhir Fase D, peserta didik menggunakan teks lisan, tulisan, dan visual dalam Bahasa Inggris untuk berinteraksi dan berkomunikasi terkait ${genre} (${topik || 'topik pilihan'}) pada elemen Menyimak–Berbicara, Membaca–Memirsa, dan Menulis–Mempresentasikan.`,
      lintasDisiplin: 'Bahasa Indonesia (struktur teks), IPS (konteks sosial/budaya), dan Informatika (media digital sederhana).',
      kemitraanPembelajaran: 'Kolaborasi teman sejawat, guru mata pelajaran serumpun, perpustakaan sekolah, dan orang tua/wali.',
      lingkunganPembelajaran: 'Ruang kelas inklusif dan kolaboratif dengan penataan diskusi kelompok serta papan pajang karya.',
      pemanfaatanDigital: 'Video/audio autentik, kamus daring, proyektor/LCD, serta Canva/Quizizz bila tersedia.',
      tujuanPembelajaran:
        selectedTps.length > 0
          ? selectedTps
          : [`Peserta didik mampu memahami dan memproduksi ${genre} sederhana terkait ${topik}.`],
      pemahamanBermakna: `Kemampuan memahami ${genre} membantu peserta didik berkomunikasi secara kontekstual dan percaya diri.`,
      pertanyaanPemantik: [
        `What do you know about ${topik || 'this topic'}?`,
        `Why is ${genre} useful in our daily life?`,
      ],
      pendahuluan: manualPertemuan[0].pendahuluan,
      intiGba: manualPertemuan[0].inti,
      penutup: manualPertemuan[0].penutup,
      asesmenAwal: 'Tanya jawab pemantik dan pengecekan kosakata awal secara lisan/tertulis singkat.',
      asesmenProses: 'Observasi keaktifan diskusi, kolaborasi kelompok, dan penilaian progres pengerjaan LKPD.',
      asesmenFormatif: 'Observasi keaktifan diskusi, tanya jawab lisan, dan progres LKPD.',
      asesmenSumatif: `Penilaian produk ${rubrikSkill} sesuai rubrik analitik.`,
      rubrikSkill,
      rubrik: [
        { aspek: 'Content', bobot: '40%', skor4: 'Sangat lengkap dan relevan.', skor3: 'Lengkap dan sesuai.', skor2: 'Cukup relevan.', skor1: 'Perlu bimbingan.' },
        { aspek: 'Language & Grammar', bobot: '40%', skor4: 'Akurat dan alami.', skor3: 'Sebagian besar akurat.', skor2: 'Beberapa kekeliruan.', skor1: 'Banyak kekeliruan.' },
        { aspek: 'Presentation / Mechanics', bobot: '20%', skor4: 'Rapi dan komunikatif.', skor3: 'Cukup rapi.', skor2: 'Kurang rapi.', skor1: 'Perlu bimbingan.' },
      ],
      remedial: 'Pendampingan ulang kosakata kunci dan latihan terstruktur dengan contoh terbimbing.',
      pengayaan: 'Tugas proyek lanjutan dengan tingkat kerumitan atau variasi audiens lebih tinggi.',
    };
    setData(manual);
    setDocId(null);
    setActiveMeetingTab('all');
    setEditMode(true);
    setError('');
    setSavedMsg('Mode isi sendiri siap diedit. Ubah bagian mana saja, lalu klik Simpan atau Cetak.');
  };

  const handleSaveChanges = () => {
    if (!data) return;
    const id = docId || `modul_${Date.now()}`;
    setDocId(id);
    const totalMeeting = data.pertemuanList?.length || data.jumlahPertemuan || 1;
    onSaveDocument({
      id,
      category: 'modul',
      title: data.judul || `Modul Ajar ${data.genre}`,
      subtitle: `${totalMeeting} Pertemuan · ${data.genre} · ${data.modelPembelajaran}`,
      kelas: data.kelas,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      data,
    });
    setSavedMsg('Perubahan berhasil disimpan.');
    setTimeout(() => setSavedMsg(''), 2500);
  };

  useDocumentAutoSave(
    Boolean(data),
    data ? `${docId || 'new'}::${JSON.stringify(data)}` : null,
    () => {
      if (!data) return;
      const id = docId || `modul_${Date.now()}`;
      setDocId(id);
      const totalMeeting = data.pertemuanList?.length || data.jumlahPertemuan || 1;
      onSaveDocument({
        id,
        category: 'modul',
        title: data.judul || `Modul Ajar ${data.genre}`,
        subtitle: `${totalMeeting} Pertemuan · ${data.genre} · ${data.modelPembelajaran}`,
        kelas: data.kelas,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        data,
      });
      setSavedMsg('Tersimpan otomatis.');
      setTimeout(() => setSavedMsg(''), 2200);
    },
    800,
  );

  const updateMeetingField = (
    mIdx: number,
    field: keyof ModulPertemuan,
    val: string,
  ) => {
    if (!data) return;
    const list = [...getNormalizedPertemuan(data)];
    list[mIdx] = { ...list[mIdx], [field]: val };
    setData({ ...data, pertemuanList: list });
  };

  const updateMeetingStep = (
    mIdx: number,
    sIdx: number,
    field: keyof ModulPertemuan['inti'][0],
    val: string,
  ) => {
    if (!data) return;
    const list = [...getNormalizedPertemuan(data)];
    const steps = [...list[mIdx].inti];
    steps[sIdx] = { ...steps[sIdx], [field]: val };
    list[mIdx] = { ...list[mIdx], inti: steps };
    setData({
      ...data,
      pertemuanList: list,
      ...(mIdx === 0 ? { intiGba: steps } : {}),
    });
  };

  const updateMeetingListItem = (
    mIdx: number,
    section: 'pendahuluan' | 'penutup',
    itemIdx: number,
    val: string,
  ) => {
    if (!data) return;
    const list = [...getNormalizedPertemuan(data)];
    const arr = [...list[mIdx][section]];
    arr[itemIdx] = val;
    list[mIdx] = { ...list[mIdx], [section]: arr };
    setData({
      ...data,
      pertemuanList: list,
      ...(mIdx === 0 ? { [section]: arr } : {}),
    });
  };

  const buildWordBody = (d: ModulData) => {
    const pend = normalizeApproachLabel(d.pendekatanPembelajaran);
    const syntaxTitle = getSyntaxHeading(pend);
    const meetings = getNormalizedPertemuan(d);
    const rpm = getRpmDefaults(d);
    const lkpdRows = (d.lkpdReferensi || []).length > 0
      ? `<ul>${(d.lkpdReferensi || []).map((l) => `<li><strong>${l.judul}</strong>${l.catatan ? ` (${l.catatan})` : ''}</li>`).join('')}</ul>`
      : '<p><em>Sesuai keterangan pada masing-masing pertemuan.</em></p>';

    return `
    <h2 style="text-align:center;margin-bottom:2px;font-size:13pt;">MODUL AJAR / RENCANA PEMBELAJARAN MENDALAM</h2>
    <p style="text-align:center;margin-top:0;font-size:11pt;"><strong>${d.judul}</strong></p>
    <p style="text-align:center;margin-top:0;font-size:9.5pt;color:#475569;">Bahasa Inggris &middot; Kelas ${d.kelas} / Semester ${d.semester} &middot; Fase D &middot; Tahun Ajaran ${profile.tahunAjaran || '-'}</p>

    <h3>I. IDENTIFIKASI</h3>
    <table>
      <tbody>
        <tr><th style="width:22%;background:#f1f5f9;">Satuan Pendidikan</th><td style="width:28%;">${profile.namaSekolah || '-'}</td><th style="width:22%;background:#f1f5f9;">Mata Pelajaran</th><td>Bahasa Inggris</td></tr>
        <tr><th style="background:#f1f5f9;">Nama Guru</th><td>${profile.namaGuru || '-'}</td><th style="background:#f1f5f9;">Tahun Ajaran</th><td>${profile.tahunAjaran || '-'}</td></tr>
        <tr><th style="background:#f1f5f9;">Kelas / Fase / Semester</th><td>Kelas ${d.kelas} / Fase D / ${d.semester}</td><th style="background:#f1f5f9;">Alokasi Waktu</th><td>${meetings.length} Pertemuan (${d.alokasiWaktu})</td></tr>
        <tr><th style="background:#f1f5f9;">Topik / Genre</th><td colspan="3">${d.genre} — ${d.topik}</td></tr>
        <tr><th style="background:#f1f5f9;">Peserta Didik</th><td colspan="3"><strong>Target:</strong> ${d.targetPesertaDidik}<br/><strong>Kesiapan / Kompetensi Awal:</strong> ${d.kompetensiAwal}</td></tr>
        <tr><th style="background:#f1f5f9;">Materi Pelajaran</th><td colspan="3">${d.materiTerkait || `${d.genre} — ${d.topik}`}</td></tr>
        <tr><th style="background:#f1f5f9;">Dimensi Profil Lulusan</th><td colspan="3">${d.profilPelajar.join(', ')}</td></tr>
      </tbody>
    </table>

    <h3>II. DESAIN PEMBELAJARAN</h3>
    <table>
      <tbody>
        <tr><th style="width:26%;background:#f1f5f9;">Capaian Pembelajaran (Fase D)</th><td>${rpm.capaianPembelajaran}</td></tr>
        <tr><th style="background:#f1f5f9;">Lintas Disiplin Ilmu</th><td>${rpm.lintasDisiplin}${d.integrasiSsk ? `<br/><strong>Integrasi SSK:</strong> ${d.temaSsk || 'Sekolah Siaga Kependudukan'}${d.catatanSsk ? ` — ${d.catatanSsk}` : ''}` : ''}</td></tr>
        <tr><th style="background:#f1f5f9;">Tujuan Pembelajaran</th><td><ol style="margin:0 0 0 16px;padding:0;">${d.tujuanPembelajaran.map((t) => `<li>${t}</li>`).join('')}</ol></td></tr>
        <tr><th style="background:#f1f5f9;">Pemahaman Bermakna</th><td>${d.pemahamanBermakna}</td></tr>
        <tr><th style="background:#f1f5f9;">Pertanyaan Pemantik</th><td><ul style="margin:0 0 0 16px;padding:0;">${d.pertanyaanPemantik.map((q) => `<li><em>${q}</em></li>`).join('')}</ul></td></tr>
        <tr><th style="background:#f1f5f9;">Praktik Pedagogis</th><td><strong>Pendekatan:</strong> ${pend}<br/><strong>Model:</strong> ${d.modelPembelajaran}</td></tr>
        <tr><th style="background:#f1f5f9;">Kemitraan Pembelajaran</th><td>${rpm.kemitraanPembelajaran}</td></tr>
        <tr><th style="background:#f1f5f9;">Lingkungan Pembelajaran</th><td>${rpm.lingkunganPembelajaran}</td></tr>
        <tr><th style="background:#f1f5f9;">Pemanfaatan Digital &amp; Sarana</th><td>${rpm.pemanfaatanDigital}${d.saranaPrasarana && d.saranaPrasarana !== rpm.pemanfaatanDigital ? `<br/><strong>Sarana/Media:</strong> ${d.saranaPrasarana}` : ''}</td></tr>
        <tr><th style="background:#f1f5f9;">LKPD yang Digunakan</th><td>${lkpdRows}</td></tr>
      </tbody>
    </table>

    <h3>III. PENGALAMAN BELAJAR</h3>
    <p style="font-size:9.5pt;background:#f8fafc;border:1px solid #cbd5e1;padding:6px 8px;"><strong>${syntaxTitle}</strong>${d.prinsipMendalam ? ` — <em>${d.prinsipMendalam}</em>` : ''}</p>
    ${meetings
      .map(
        (m) => `
      <div style="border:1px solid #94a3b8;margin-bottom:14px;page-break-inside:avoid;">
        <div style="background:#0f1f4b;color:#ffffff;padding:6px 10px;font-weight:bold;">
          Pertemuan ${m.pertemuanKe}: ${m.judulPertemuan} (${m.alokasiWaktu})
        </div>
        <div style="padding:6px 10px;background:#f8fafc;border-bottom:1px solid #cbd5e1;font-size:9.5pt;">
          <strong>Materi:</strong> ${m.materiPertemuan}<br/>
          ${m.tujuanPertemuan ? `<strong>Target:</strong> ${m.tujuanPertemuan}<br/>` : ''}
          ${m.lkpdDigunakan ? `<strong>LKPD:</strong> ${m.lkpdDigunakan}` : ''}
        </div>
        <div style="padding:8px 10px;">
          <p style="margin:2px 0;"><strong>1. Awal / Pendahuluan:</strong></p>
          <ul style="margin-top:2px;">${m.pendahuluan.map((p) => `<li>${p}</li>`).join('')}</ul>
          <p style="margin:6px 0 3px;"><strong>2. Inti (Memahami · Mengaplikasi · Merefleksi):</strong></p>
          <table>
            <thead><tr><th style="width:22%">Tahap &amp; Waktu</th><th style="width:39%">Aktivitas Guru</th><th style="width:39%">Aktivitas Siswa</th></tr></thead>
            <tbody>${m.inti.map((g) => `<tr><td><strong>${g.tahap}</strong><br/>${g.judul}<br/><em>(${g.alokasi})</em></td><td>${g.aktivitasGuru}</td><td>${g.aktivitasSiswa}</td></tr>`).join('')}</tbody>
          </table>
          <p style="margin:6px 0 2px;"><strong>3. Penutup:</strong></p>
          <ul style="margin-top:2px;">${m.penutup.map((p) => `<li>${p}</li>`).join('')}</ul>
        </div>
      </div>`,
      )
      .join('')}

    <h3>IV. ASESMEN PEMBELAJARAN</h3>
    <table>
      <tbody>
        <tr><th style="width:33%;background:#f1f5f9;">Asesmen Awal (Diagnostik)</th><th style="width:33%;background:#f1f5f9;">Asesmen Proses (Formatif)</th><th style="width:34%;background:#f1f5f9;">Asesmen Akhir (Sumatif)</th></tr>
        <tr><td>${rpm.asesmenAwal}</td><td>${rpm.asesmenProses}</td><td>${d.asesmenSumatif}</td></tr>
      </tbody>
    </table>
    <p><strong>Rubrik Penilaian Analitik (${d.rubrikSkill}):</strong></p>
    <table>
      <thead><tr><th>Aspek</th><th>Bobot</th><th>Skor 4 (Sangat Baik)</th><th>Skor 3 (Baik)</th><th>Skor 2 (Cukup)</th><th>Skor 1 (Kurang)</th></tr></thead>
      <tbody>${d.rubrik.map((r) => `<tr><td><strong>${r.aspek}</strong></td><td style="text-align:center">${r.bobot}</td><td>${r.skor4}</td><td>${r.skor3}</td><td>${r.skor2}</td><td>${r.skor1}</td></tr>`).join('')}</tbody>
    </table>
    <table>
      <tbody>
        <tr><th style="width:50%;background:#f1f5f9;">Program Remedial</th><th style="width:50%;background:#f1f5f9;">Program Pengayaan</th></tr>
        <tr><td>${d.remedial}</td><td>${d.pengayaan}</td></tr>
      </tbody>
    </table>
  `;
  };

  const handleCopy = async () => {
    if (!data) return;
    const pend = normalizeApproachLabel(data.pendekatanPembelajaran);
    const meetings = getNormalizedPertemuan(data);
    const rpm = getRpmDefaults(data);
    const text = [
      `MODUL AJAR / RENCANA PEMBELAJARAN MENDALAM: ${data.judul}`,
      `Bahasa Inggris | Kelas ${data.kelas} (Fase D) / ${data.semester} | TA ${profile.tahunAjaran || '-'}`,
      `I. IDENTIFIKASI`,
      `Satuan Pendidikan: ${profile.namaSekolah || '-'} | Guru: ${profile.namaGuru || '-'}`,
      `Topik/Genre: ${data.genre} — ${data.topik} | ${meetings.length} Pertemuan (${data.alokasiWaktu})`,
      `Target & Kesiapan Awal: ${data.targetPesertaDidik} | ${data.kompetensiAwal}`,
      `Materi Pelajaran: ${data.materiTerkait || `${data.genre} — ${data.topik}`}`,
      `8 Dimensi Profil Lulusan: ${data.profilPelajar.join(', ')}`,
      '',
      `II. DESAIN PEMBELAJARAN`,
      `Capaian Pembelajaran: ${rpm.capaianPembelajaran}`,
      `Lintas Disiplin: ${rpm.lintasDisiplin}`,
      ...(data.integrasiSsk ? [`Integrasi SSK: ${data.temaSsk || ''} — ${data.catatanSsk || ''}`] : []),
      `Tujuan Pembelajaran:`,
      ...data.tujuanPembelajaran.map((t, i) => `  ${i + 1}. ${t}`),
      `Praktik Pedagogis: ${pend} | ${data.modelPembelajaran}`,
      `Kemitraan: ${rpm.kemitraanPembelajaran}`,
      `Lingkungan: ${rpm.lingkunganPembelajaran}`,
      `Pemanfaatan Digital: ${rpm.pemanfaatanDigital}`,
      '',
      `III. PENGALAMAN BELAJAR`,
      ...meetings.flatMap((m) => [
        `--- Pertemuan ${m.pertemuanKe}: ${m.judulPertemuan} (${m.alokasiWaktu}) ---`,
        `Materi: ${m.materiPertemuan}`,
        ...(m.lkpdDigunakan ? [`LKPD: ${m.lkpdDigunakan}`] : []),
        `Awal/Pendahuluan: ${m.pendahuluan.join(' ')}`,
        ...m.inti.map((g) => `[${g.tahap} - ${g.alokasi}] ${g.judul}\nGuru: ${g.aktivitasGuru}\nSiswa: ${g.aktivitasSiswa}`),
        `Penutup: ${m.penutup.join(' ')}`,
        '',
      ]),
      `IV. ASESMEN PEMBELAJARAN`,
      `Asesmen Awal: ${rpm.asesmenAwal}`,
      `Asesmen Proses: ${rpm.asesmenProses}`,
      `Asesmen Akhir/Sumatif: ${data.asesmenSumatif}`,
      `Remedial: ${data.remedial}`,
      `Pengayaan: ${data.pengayaan}`,
      '',
      `Mengetahui, Kepala ${profile.namaSekolah || 'Sekolah'}: ${profile.namaKepsek || '-'} (NIP. ${profile.nipKepsek || '-'})`,
      `${profile.kotaTtd || 'Kota'}, ${profile.tanggalTtd || ''} — Guru Mapel: ${profile.namaGuru || '-'} (NIP/NUPTK. ${profile.nipGuru || '-'})`,
    ].join('\n');
    await copyPlainText(text);
  };

  const generatedPrompt = useMemo(() => {
    const { rencanaPertemuan, lkpdReferensi } = buildLkpdPayload();
    return buildModulPrompt({
      kelas,
      semester,
      genre,
      topik,
      jumlahPertemuan,
      durasiPerPertemuan,
      materiTerkait,
      tujuanPembelajaran: selectedTps,
      pendekatanPembelajaran,
      modelPembelajaran,
      integrasiSsk,
      temaSsk: integrasiSsk ? temaSsk : undefined,
      fokusSsk: integrasiSsk ? fokusSsk : undefined,
      rubrikSkill,
      profilPelajar: selectedProfil,
      rencanaPertemuan,
      lkpdList: lkpdReferensi.map((l) => l.judul),
      profile,
    });
  }, [
    kelas,
    semester,
    genre,
    topik,
    jumlahPertemuan,
    durasiPerPertemuan,
    materiTerkait,
    selectedTps,
    pendekatanPembelajaran,
    modelPembelajaran,
    integrasiSsk,
    temaSsk,
    fokusSsk,
    rubrikSkill,
    selectedProfil,
    meetingPlans,
    documents,
    profile,
  ]);

  const handleQuickCopyPrompt = async () => {
    await copyPlainText(customPrompt !== null ? customPrompt : generatedPrompt);
    setPromptCopied(true);
    window.setTimeout(() => setPromptCopied(false), 2000);
  };

  const renderedMeetings = data ? getNormalizedPertemuan(data) : [];
  const visibleMeetings =
    activeMeetingTab === 'all'
      ? renderedMeetings
      : renderedMeetings.filter((m) => m.pertemuanKe === activeMeetingTab);

  return (
    <div className="space-y-6">
      <div className="no-print space-y-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Modul Ajar, Materi &amp; LKPD
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Satu ruang kerja terpadu untuk menyusun Modul Ajar, Materi Ajar &amp; LKPD, melihat/menyalin prompt Gemini, serta mengedit hasil dokumen sebelum dicetak.
          </p>
        </div>

        {/* Unified Tab Bar: Modul Ajar | Materi Ajar & LKPD */}
        <div className="inline-flex flex-wrap gap-1 p-1 rounded-xl bg-slate-200/80 border border-slate-200">
          <button
            type="button"
            onClick={() => setActiveMainTab('modul')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-all cursor-pointer ${
              activeMainTab === 'modul'
                ? 'bg-[#0f1f4b] text-white shadow-xs'
                : 'text-slate-700 hover:text-slate-950 hover:bg-white/60'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            Modul Ajar
          </button>
          <button
            type="button"
            onClick={() => setActiveMainTab('lkpd')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-all cursor-pointer ${
              activeMainTab === 'lkpd'
                ? 'bg-[#0f1f4b] text-white shadow-xs'
                : 'text-slate-700 hover:text-slate-950 hover:bg-white/60'
            }`}
          >
            <FileSpreadsheet className="w-4 h-4" />
            Materi Ajar &amp; LKPD
            {allLkpdDocs.length > 0 && (
              <span
                className={`px-1.5 py-0.5 text-[10px] font-mono rounded-md ${
                  activeMainTab === 'lkpd'
                    ? 'bg-white/20 text-amber-200'
                    : 'bg-white text-slate-600'
                }`}
              >
                {allLkpdDocs.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {activeMainTab === 'lkpd' && (
        <LkpdGeneratorView
          embedded
          profile={profile}
          documents={documents}
          initialDoc={initialDoc?.category === 'lkpd' ? initialDoc : null}
          onSaveDocument={onSaveDocument}
        />
      )}

      {activeMainTab === 'modul' && (
        <>

      {(() => {
        const customPlanCount = meetingPlans.filter(
          (p) => p.fokusMateri.trim() || p.lkpdMode !== 'auto',
        ).length;
        const advancedCount =
          (materiTerkait.trim() ? 1 : 0) +
          (customPlanCount > 0 ? 1 : 0) +
          (selectedTps.length > 0 ? 1 : 0) +
          (integrasiSsk ? 1 : 0) +
          (rubrikSkill !== 'Writing' ? 1 : 0) +
          (modelPembelajaran !== 'Problem Based Learning (PBL)' ? 1 : 0);

        return (
          <form
            onSubmit={handleGenerate}
            className="no-print bg-white border border-slate-200 rounded-xl shadow-xs p-4 sm:p-6 space-y-4"
          >
            {/* Essential Inputs (Always Visible — Simple & Fast) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <label className="block">
                <span className="text-xs font-semibold text-slate-700">Kelas</span>
                <select
                  value={kelas}
                  onChange={(e) => setKelas(e.target.value)}
                  className="mt-1.5 w-full min-h-[40px] px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="7">Kelas 7</option>
                  <option value="8">Kelas 8</option>
                  <option value="9">Kelas 9</option>
                </select>
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-slate-700">Semester</span>
                <select
                  value={semester}
                  onChange={(e) => setSemester(e.target.value)}
                  className="mt-1.5 w-full min-h-[40px] px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="Ganjil">Ganjil</option>
                  <option value="Genap">Genap</option>
                </select>
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-slate-700">Genre Teks</span>
                <select
                  value={genre}
                  onChange={(e) => setGenre(e.target.value)}
                  className="mt-1.5 w-full min-h-[40px] px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {GENRE_OPTIONS.map((g) => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-slate-700">Pendekatan</span>
                <select
                  value={pendekatanPembelajaran}
                  onChange={(e) => setPendekatanPembelajaran(e.target.value)}
                  className="mt-1.5 w-full min-h-[40px] px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {PENDEKATAN_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt.includes('STEM') ? 'STEM' : 'Pembelajaran Mendalam'}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-end">
              <div className="lg:col-span-6">
                <MateriFieldWithPicker
                  documents={documents}
                  kelas={kelas}
                  semester={semester}
                  value={topik}
                  onChange={setTopik}
                  label="Topik / Materi Utama"
                  placeholder="Contoh: My Unforgettable Holiday"
                />
              </div>
              <label className="block lg:col-span-3">
                <span className="text-xs font-semibold text-slate-700">Pertemuan</span>
                <select
                  value={jumlahPertemuan}
                  onChange={(e) => handleJumlahPertemuanChange(Number(e.target.value))}
                  className="mt-1.5 w-full min-h-[40px] px-3 py-2 text-sm font-semibold border border-indigo-200 rounded-lg bg-indigo-50/40 text-[#0f1f4b]"
                >
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <option key={n} value={n}>{n} Pertemuan</option>
                  ))}
                </select>
              </label>
              <label className="block lg:col-span-3">
                <span className="text-xs font-semibold text-slate-700">Durasi / Pertemuan</span>
                <input
                  type="text"
                  list="durasi-presets"
                  value={durasiPerPertemuan}
                  onChange={(e) => setDurasiPerPertemuan(e.target.value)}
                  placeholder="2 x 40 menit"
                  className="mt-1.5 w-full min-h-[40px] px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <datalist id="durasi-presets">
                  {DURASI_PRESETS.map((p) => (
                    <option key={p} value={p} />
                  ))}
                </datalist>
              </label>
            </div>

            {/* Collapsible Advanced Settings */}
            <div className="border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => setShowAdvanced((v) => !v)}
                className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 hover:text-[#0f1f4b] transition-colors cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-indigo-600" />
                <span>Pengaturan Lanjutan (Opsional)</span>
                {advancedCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[10px] font-bold">
                    {advancedCount} diatur
                  </span>
                )}
                {showAdvanced ? (
                  <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                )}
                <span className="text-[11px] font-normal text-slate-400 hidden sm:inline">
                  TP/ATP, Materi &amp; LKPD per pertemuan, Model, Rubrik, 8 Dimensi Profil, SSK
                </span>
              </button>

              {showAdvanced && (
                <div className="mt-4 space-y-4 pt-4 border-t border-dashed border-slate-200">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <label className="block">
                      <span className="text-xs font-semibold text-slate-700">Model Pembelajaran</span>
                      <select
                        value={modelPembelajaran}
                        onChange={(e) => setModelPembelajaran(e.target.value)}
                        className="mt-1.5 w-full min-h-[40px] px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      >
                        {MODEL_OPTIONS.map((m) => (
                          <option key={m} value={m}>{m}</option>
                        ))}
                      </select>
                    </label>
                    <label className="block">
                      <span className="text-xs font-semibold text-slate-700">Fokus Rubrik Asesmen</span>
                      <select
                        value={rubrikSkill}
                        onChange={(e) => setRubrikSkill(e.target.value as 'Writing' | 'Speaking')}
                        className="mt-1.5 w-full min-h-[40px] px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="Writing">Writing (Menulis)</option>
                        <option value="Speaking">Speaking (Berbicara)</option>
                      </select>
                    </label>
                  </div>

                  {/* TP Picker */}
                  <TpFieldWithPicker
                    documents={documents}
                    kelas={kelas}
                    semester={semester}
                    selectedTps={selectedTps}
                    onChangeTps={setSelectedTps}
                    label="Tujuan Pembelajaran / ATP Acuan (Opsional)"
                  />

                  {/* Broader Related Materials */}
                  <label className="block">
                    <span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-indigo-600" />
                      Materi Pertemuan Terkait (Opsional — AI akan memperkaya)
                    </span>
                    <textarea
                      rows={2}
                      value={materiTerkait}
                      onChange={(e) => setMateriTerkait(e.target.value)}
                      placeholder="Contoh: Kosakata wisata lokal, Simple Past Tense, time connectives, analisis vlog perjalanan, poster digital."
                      className="mt-1.5 w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    />
                  </label>

                  {/* Per-Meeting Focus & LKPD Selector */}
                  <div className="rounded-xl border border-indigo-100 bg-slate-50/70 p-3.5 space-y-3">
                    <div>
                      <h3 className="text-xs font-bold text-[#0f1f4b] flex items-center gap-1.5">
                        <CalendarDays className="w-4 h-4 text-indigo-600" />
                        Rincian &amp; LKPD per Pertemuan ({jumlahPertemuan} Pertemuan · {computedAlokasiWaktu})
                      </h3>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Biarkan kosong/Otomatis bila ingin disusun otomatis. LKPD tersimpan Kelas {kelas}: {classLkpdDocs.length} tersedia.
                      </p>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {meetingPlans.map((plan, idx) => {
                        const accent = MEETING_ACCENTS[idx % MEETING_ACCENTS.length];
                        return (
                          <div
                            key={plan.pertemuanKe}
                            className={`rounded-lg border ${accent.border} bg-white p-3 space-y-2`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold border ${accent.badge}`}>
                                Pertemuan {plan.pertemuanKe}
                              </span>
                              <span className="text-[11px] font-mono text-slate-500">{durasiPerPertemuan}</span>
                            </div>

                            <input
                              type="text"
                              value={plan.fokusMateri}
                              onChange={(e) => updateMeetingPlan(idx, { fokusMateri: e.target.value })}
                              placeholder={`Fokus materi P${plan.pertemuanKe} (opsional)`}
                              className="w-full min-h-[36px] px-2.5 py-1.5 text-xs border border-slate-300 rounded-md"
                            />

                            <div className="space-y-1.5">
                              <div className="flex flex-wrap items-center justify-between gap-1">
                                <span className="text-[11px] font-semibold text-slate-700">LKPD</span>
                                <div className="inline-flex rounded-md border border-slate-200 bg-slate-100 p-0.5">
                                  {(
                                    [
                                      ['auto', 'Otomatis'],
                                      ['saved', `Arsip (${classLkpdDocs.length})`],
                                      ['manual', 'Manual'],
                                    ] as const
                                  ).map(([mode, lbl]) => (
                                    <button
                                      key={mode}
                                      type="button"
                                      onClick={() => updateMeetingPlan(idx, { lkpdMode: mode })}
                                      className={`px-2 py-0.5 text-[10px] font-semibold rounded transition-colors cursor-pointer ${
                                        plan.lkpdMode === mode
                                          ? 'bg-white text-[#0f1f4b] shadow-2xs'
                                          : 'text-slate-600 hover:text-slate-900'
                                      }`}
                                    >
                                      {lbl}
                                    </button>
                                  ))}
                                </div>
                              </div>

                              {plan.lkpdMode === 'saved' && (
                                classLkpdDocs.length === 0 ? (
                                  <p className="text-[11px] text-slate-500 bg-slate-50 border border-dashed border-slate-300 rounded-md px-2.5 py-2">
                                    Belum ada LKPD Kelas {kelas}.{' '}
                                    <button
                                      type="button"
                                      onClick={() => setActiveMainTab('lkpd')}
                                      className="font-semibold text-[#0f1f4b] underline cursor-pointer"
                                    >
                                      Buat LKPD
                                    </button>
                                  </p>
                                ) : (
                                  <select
                                    value={plan.lkpdDocId}
                                    onChange={(e) => updateMeetingPlan(idx, { lkpdDocId: e.target.value })}
                                    className="w-full min-h-[36px] px-2.5 py-1.5 text-xs border border-teal-200 rounded-md bg-teal-50/40"
                                  >
                                    <option value="">-- Pilih LKPD tersimpan --</option>
                                    {classLkpdDocs.map((ld) => (
                                      <option key={ld.id} value={ld.id}>
                                        {ld.title}
                                      </option>
                                    ))}
                                  </select>
                                )
                              )}

                              {plan.lkpdMode === 'manual' && (
                                <input
                                  type="text"
                                  value={plan.lkpdManual}
                                  onChange={(e) => updateMeetingPlan(idx, { lkpdManual: e.target.value })}
                                  placeholder="Judul LKPD manual"
                                  className="w-full min-h-[36px] px-2.5 py-1.5 text-xs border border-slate-300 rounded-md"
                                />
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* 8 Dimensi Profil Lulusan & SSK */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                    <div>
                      <span className="text-xs font-semibold text-slate-700 block mb-1">
                        8 Dimensi Profil Lulusan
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

                    <div className="border border-emerald-200 rounded-lg p-3 bg-emerald-50/40 space-y-2.5">
                      <label className="flex items-start gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={integrasiSsk}
                          onChange={(e) => setIntegrasiSsk(e.target.checked)}
                          className="mt-0.5 w-4 h-4 accent-emerald-700 rounded cursor-pointer"
                        />
                        <div>
                          <span className="text-xs font-semibold text-emerald-950 block">
                            Integrasi SSK (Sekolah Siaga Kependudukan)
                          </span>
                          <span className="text-[11px] text-emerald-800/80 block">
                            Opsional — sisipkan tema kependudukan ke dalam teks &amp; aktivitas siswa.
                          </span>
                        </div>
                      </label>

                      {integrasiSsk && (
                        <div className="space-y-2 pt-2 border-t border-emerald-200">
                          <select
                            value={temaSsk}
                            onChange={(e) => setTemaSsk(e.target.value)}
                            className="w-full min-h-[36px] px-2.5 py-1.5 text-xs border border-emerald-300 rounded-md bg-white"
                          >
                            {SSK_TEMA_OPTIONS.map((t) => (
                              <option key={t} value={t}>{t}</option>
                            ))}
                          </select>
                          <input
                            type="text"
                            value={fokusSsk}
                            onChange={(e) => setFokusSsk(e.target.value)}
                            placeholder="Fokus khusus SSK (opsional)"
                            className="w-full min-h-[36px] px-2.5 py-1.5 text-xs border border-emerald-300 rounded-md bg-white"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Clean Action Row */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-slate-100">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowPromptPanel((v) => !v)}
                  className={`inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                    showPromptPanel
                      ? 'border-violet-500 bg-violet-600 text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-violet-50 hover:border-violet-300 hover:text-violet-800'
                  }`}
                >
                  <FileCode2 className="w-3.5 h-3.5" />
                  {showPromptPanel ? 'Tutup Prompt' : 'Lihat Prompt'}
                </button>
                <button
                  type="button"
                  onClick={handleQuickCopyPrompt}
                  className={`inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                    promptCopied
                      ? 'border-emerald-500 bg-emerald-600 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-violet-50 hover:border-violet-300 hover:text-violet-800'
                  }`}
                >
                  {promptCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {promptCopied ? 'Tersalin!' : 'Salin Prompt'}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleStartManual}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg border border-slate-300 bg-white text-[#0f1f4b] hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <PenLine className="w-4 h-4" />
                  Isi Manual
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex items-center justify-center gap-2 min-h-[40px] px-5 py-2 text-xs sm:text-sm font-semibold rounded-lg bg-[#0f1f4b] text-white hover:bg-[#19306e] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap shadow-xs"
                >
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4 text-amber-300" />}
                  {loading ? `Menyusun ${jumlahPertemuan} Pertemuan...` : 'Generate Modul Ajar'}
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
        );
      })()}

      <InlinePromptPanel
        open={showPromptPanel}
        title="Prompt Gemini — Modul Ajar Bahasa Inggris"
        generatedPrompt={generatedPrompt}
        customPrompt={customPrompt}
        onCustomPromptChange={setCustomPrompt}
        onClose={() => setShowPromptPanel(false)}
        profile={profile}
        downloadName={`Prompt_Modul_${genre}_Kls_${kelas}`}
        onSaveToArchive={(editedPrompt) => {
          onSaveDocument({
            id: `prompt_${Date.now()}`,
            category: 'prompt',
            title: `Prompt Modul Ajar — ${topik || genre}`,
            subtitle: `Modul Ajar · Kelas ${kelas} · ${jumlahPertemuan} Pertemuan`,
            kelas,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            data: {
              jenis: 'modul',
              judul: `Prompt Modul Ajar — ${topik || genre}`,
              kelas,
              semester,
              topik,
              promptText: editedPrompt,
            },
          });
        }}
      />

      {data && (
        <div className="space-y-3">
          <div className="no-print flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-2.5">
            <div className="flex items-center gap-2 text-xs text-amber-950">
              <PenLine className="w-4 h-4 text-amber-700 shrink-0" />
              <span>
                {editMode
                  ? 'Mode Edit aktif: ubah identitas, tujuan, materi, langkah per pertemuan, asesmen, hingga rubrik sebelum dicetak. Perubahan tersimpan otomatis.'
                  : 'Anda dapat mengedit seluruh isi hasil modul sebelum dicetak atau diunduh ke Word.'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setActiveMeetingTab('all');
                setEditMode((v) => !v);
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                editMode
                  ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                  : 'bg-[#0f1f4b] text-white hover:bg-[#19306e]'
              }`}
            >
              {editMode ? <Check className="w-3.5 h-3.5" /> : <PenLine className="w-3.5 h-3.5 text-amber-300" />}
              {editMode ? 'Selesai Edit (Pratinjau Cetak)' : 'Edit Hasil Modul'}
            </button>
          </div>

          <div className="a4-sheet p-6 sm:p-10 print-container space-y-6">
          <DocActionBar
            onSave={handleSaveChanges}
            savedLabel={savedMsg || undefined}
            onCopy={handleCopy}
            previewTitle={`Pratinjau Modul Ajar Kelas ${data.kelas} — ${data.topik}`}
            pdfFilename={`Modul_Ajar_${data.genre.replace(/\s+/g, '_')}_Kls_${data.kelas}`}
            onPrint={() => {
              setEditMode(false);
              setActiveMeetingTab('all');
              window.setTimeout(() => printElementDocument(false), 60);
            }}
            onExportWord={() =>
              exportHtmlToWord(
                `Modul_Ajar_${data.genre.replace(/\s+/g, '_')}_Kls_${data.kelas}`,
                buildWordBody(data),
                profile,
              )
            }
          />

          <Letterhead profile={profile} />

          {/* Clean RPM Document Title */}
          <div className="text-center border-b border-slate-300 pb-4 space-y-1 print-avoid-break">
            <div className="font-sans text-[11px] font-bold uppercase tracking-widest text-[#0f1f4b]">
              Modul Ajar / Rencana Pembelajaran Mendalam · Fase D
            </div>
            {editMode ? (
              <input
                type="text"
                value={data.judul}
                onChange={(e) => setData({ ...data, judul: e.target.value })}
                className="no-print w-full max-w-2xl mx-auto px-3 py-1.5 text-center text-base sm:text-lg font-bold border border-indigo-300 rounded-md bg-indigo-50/40"
              />
            ) : (
              <h2
                contentEditable
                suppressContentEditableWarning
                onBlur={(e) => setData({ ...data, judul: e.currentTarget.textContent || '' })}
                className="doc-editable text-lg sm:text-xl font-bold text-slate-950 leading-snug"
              >
                {data.judul}
              </h2>
            )}
            <p className="font-sans text-xs text-slate-600">
              Bahasa Inggris · Kelas {data.kelas} / Semester {data.semester} · TA {profile.tahunAjaran || '-'} ·{' '}
              {renderedMeetings.length} Pertemuan ({data.alokasiWaktu})
            </p>
          </div>

          {(() => {
            const rpm = getRpmDefaults(data);
            return (
          <div className="space-y-6 text-[12.5px] leading-relaxed">
            {/* I. IDENTIFIKASI */}
            <section className="space-y-2 print-avoid-break">
              <h3 className="font-sans text-sm font-bold text-[#0f1f4b] border-b border-slate-300 pb-1 uppercase tracking-wide">
                I. Identifikasi
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse border border-slate-400 text-xs font-sans">
                  <tbody>
                    <tr>
                      <th className="border border-slate-400 bg-slate-100 px-3 py-1.5 text-left w-[22%] text-slate-700">Satuan Pendidikan</th>
                      <td className="border border-slate-400 px-3 py-1.5 w-[28%] text-slate-900">{profile.namaSekolah || '-'}</td>
                      <th className="border border-slate-400 bg-slate-100 px-3 py-1.5 text-left w-[22%] text-slate-700">Mata Pelajaran</th>
                      <td className="border border-slate-400 px-3 py-1.5 text-slate-900">Bahasa Inggris</td>
                    </tr>
                    <tr>
                      <th className="border border-slate-400 bg-slate-100 px-3 py-1.5 text-left text-slate-700">Nama Guru</th>
                      <td className="border border-slate-400 px-3 py-1.5 text-slate-900">{profile.namaGuru || '-'}</td>
                      <th className="border border-slate-400 bg-slate-100 px-3 py-1.5 text-left text-slate-700">Tahun Ajaran</th>
                      <td className="border border-slate-400 px-3 py-1.5 text-slate-900">{profile.tahunAjaran || '-'}</td>
                    </tr>
                    <tr>
                      <th className="border border-slate-400 bg-slate-100 px-3 py-1.5 text-left text-slate-700">Kelas / Fase / Semester</th>
                      <td className="border border-slate-400 px-3 py-1.5 text-slate-900">
                        {editMode ? (
                          <div className="flex gap-1.5">
                            <input
                              type="text"
                              value={data.kelas}
                              onChange={(e) => setData({ ...data, kelas: e.target.value })}
                              className="w-16 px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                            />
                            <select
                              value={data.semester}
                              onChange={(e) => setData({ ...data, semester: e.target.value })}
                              className="flex-1 px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                            >
                              <option value="Ganjil">Ganjil</option>
                              <option value="Genap">Genap</option>
                            </select>
                          </div>
                        ) : (
                          <>Kelas {data.kelas} / Fase D / {data.semester}</>
                        )}
                      </td>
                      <th className="border border-slate-400 bg-slate-100 px-3 py-1.5 text-left text-slate-700">Alokasi Waktu</th>
                      <td className="border border-slate-400 px-3 py-1.5 text-slate-900">
                        {editMode ? (
                          <input
                            type="text"
                            value={data.alokasiWaktu}
                            onChange={(e) => setData({ ...data, alokasiWaktu: e.target.value })}
                            className="w-full px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                          />
                        ) : (
                          <>{renderedMeetings.length} Pertemuan ({data.alokasiWaktu})</>
                        )}
                      </td>
                    </tr>
                    <tr>
                      <th className="border border-slate-400 bg-slate-100 px-3 py-1.5 text-left text-slate-700">Topik / Genre</th>
                      <td colSpan={3} className="border border-slate-400 px-3 py-1.5 text-slate-900">
                        {editMode ? (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                            <input
                              type="text"
                              value={data.genre}
                              onChange={(e) => setData({ ...data, genre: e.target.value })}
                              placeholder="Genre"
                              className="w-full px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                            />
                            <input
                              type="text"
                              value={data.topik}
                              onChange={(e) => setData({ ...data, topik: e.target.value })}
                              placeholder="Topik"
                              className="w-full px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                            />
                          </div>
                        ) : (
                          <>{data.genre} — {data.topik}</>
                        )}
                      </td>
                    </tr>
                    <tr>
                      <th className="border border-slate-400 bg-slate-100 px-3 py-1.5 text-left text-slate-700">Peserta Didik</th>
                      <td colSpan={3} className="border border-slate-400 px-3 py-1.5 text-slate-900 font-serif space-y-1">
                        {editMode ? (
                          <div className="space-y-1.5 font-sans">
                            <input
                              type="text"
                              value={data.targetPesertaDidik}
                              onChange={(e) => setData({ ...data, targetPesertaDidik: e.target.value })}
                              placeholder="Target peserta didik"
                              className="w-full px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                            />
                            <textarea
                              rows={2}
                              value={data.kompetensiAwal}
                              onChange={(e) => setData({ ...data, kompetensiAwal: e.target.value })}
                              placeholder="Kesiapan / kompetensi awal"
                              className="w-full px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                            />
                          </div>
                        ) : (
                          <>
                            <div><strong className="font-sans">Target:</strong> {data.targetPesertaDidik}</div>
                            <div>
                              <strong className="font-sans">Kesiapan Awal:</strong>{' '}
                              <span
                                contentEditable
                                suppressContentEditableWarning
                                onBlur={(e) => setData({ ...data, kompetensiAwal: e.currentTarget.textContent || '' })}
                                className="doc-editable"
                              >
                                {data.kompetensiAwal}
                              </span>
                            </div>
                          </>
                        )}
                      </td>
                    </tr>
                    <tr>
                      <th className="border border-slate-400 bg-slate-100 px-3 py-1.5 text-left text-slate-700">Materi Pelajaran</th>
                      <td colSpan={3} className="border border-slate-400 px-3 py-1.5 text-slate-900 font-serif">
                        {editMode ? (
                          <textarea
                            rows={2}
                            value={data.materiTerkait || ''}
                            onChange={(e) => setData({ ...data, materiTerkait: e.target.value })}
                            className="w-full px-2 py-1 text-xs font-sans border border-slate-300 rounded bg-white"
                          />
                        ) : (
                          <div
                            contentEditable
                            suppressContentEditableWarning
                            onBlur={(e) => setData({ ...data, materiTerkait: e.currentTarget.textContent || '' })}
                            className="doc-editable"
                          >
                            {data.materiTerkait || `${data.genre} — ${data.topik} beserta kosakata kunci, struktur bahasa, dan contoh teks sesuai konteks siswa.`}
                          </div>
                        )}
                      </td>
                    </tr>
                    <tr>
                      <th className="border border-slate-400 bg-slate-100 px-3 py-1.5 text-left text-slate-700">Dimensi Profil Lulusan</th>
                      <td colSpan={3} className="border border-slate-400 px-3 py-1.5 text-slate-900 font-semibold">
                        {editMode ? (
                          <input
                            type="text"
                            value={data.profilPelajar.join(', ')}
                            onChange={(e) =>
                              setData({
                                ...data,
                                profilPelajar: e.target.value
                                  .split(',')
                                  .map((x) => x.trim())
                                  .filter(Boolean),
                              })
                            }
                            placeholder="Pisahkan dengan koma"
                            className="w-full px-2 py-1 text-xs font-normal border border-slate-300 rounded bg-white"
                          />
                        ) : (
                          data.profilPelajar.join(', ')
                        )}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>

            {/* II. DESAIN PEMBELAJARAN */}
            <section className="space-y-3 print-avoid-break">
              <h3 className="font-sans text-sm font-bold text-[#0f1f4b] border-b border-slate-300 pb-1 uppercase tracking-wide">
                II. Desain Pembelajaran
              </h3>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse border border-slate-400 text-xs">
                  <tbody>
                    <tr>
                      <th className="border border-slate-400 bg-slate-100 px-3 py-1.5 text-left w-[26%] font-sans text-slate-700 align-top">
                        Capaian Pembelajaran (Fase D)
                      </th>
                      <td className="border border-slate-400 px-3 py-1.5 text-slate-900 align-top">
                        {editMode ? (
                          <textarea
                            rows={2}
                            value={data.capaianPembelajaran ?? rpm.capaianPembelajaran}
                            onChange={(e) => setData({ ...data, capaianPembelajaran: e.target.value })}
                            className="w-full px-2 py-1 text-xs font-sans border border-slate-300 rounded bg-white"
                          />
                        ) : (
                          <div
                            contentEditable
                            suppressContentEditableWarning
                            onBlur={(e) => setData({ ...data, capaianPembelajaran: e.currentTarget.textContent || '' })}
                            className="doc-editable"
                          >
                            {rpm.capaianPembelajaran}
                          </div>
                        )}
                      </td>
                    </tr>
                    <tr>
                      <th className="border border-slate-400 bg-slate-100 px-3 py-1.5 text-left font-sans text-slate-700 align-top">
                        Lintas Disiplin Ilmu{data.integrasiSsk ? ' & SSK' : ''}
                      </th>
                      <td className="border border-slate-400 px-3 py-1.5 text-slate-900 align-top space-y-1.5">
                        {editMode ? (
                          <textarea
                            rows={2}
                            value={data.lintasDisiplin ?? rpm.lintasDisiplin}
                            onChange={(e) => setData({ ...data, lintasDisiplin: e.target.value })}
                            className="w-full px-2 py-1 text-xs font-sans border border-slate-300 rounded bg-white"
                          />
                        ) : (
                          <div
                            contentEditable
                            suppressContentEditableWarning
                            onBlur={(e) => setData({ ...data, lintasDisiplin: e.currentTarget.textContent || '' })}
                            className="doc-editable"
                          >
                            {rpm.lintasDisiplin}
                          </div>
                        )}
                        {data.integrasiSsk && (
                          <div className="pt-1 border-t border-slate-200 text-[11.5px]">
                            <strong className="font-sans text-emerald-900">Integrasi SSK:</strong>{' '}
                            {editMode ? (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 mt-1 font-sans">
                                <input
                                  type="text"
                                  value={data.temaSsk || ''}
                                  onChange={(e) => setData({ ...data, temaSsk: e.target.value })}
                                  placeholder="Tema SSK"
                                  className="w-full px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                                />
                                <input
                                  type="text"
                                  value={data.catatanSsk || ''}
                                  onChange={(e) => setData({ ...data, catatanSsk: e.target.value })}
                                  placeholder="Catatan integrasi SSK"
                                  className="w-full px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                                />
                              </div>
                            ) : (
                              <>
                                <strong>{data.temaSsk || 'Sekolah Siaga Kependudukan'}</strong>
                                {data.catatanSsk ? ` — ${data.catatanSsk}` : ''}
                              </>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                    <tr>
                      <th className="border border-slate-400 bg-slate-100 px-3 py-1.5 text-left font-sans text-slate-700 align-top">
                        <div className="flex items-center justify-between gap-2">
                          <span>Tujuan Pembelajaran</span>
                          {editMode && (
                            <button
                              type="button"
                              onClick={() =>
                                setData({ ...data, tujuanPembelajaran: [...data.tujuanPembelajaran, ''] })
                              }
                              className="no-print inline-flex items-center gap-0.5 text-[10.5px] font-semibold text-indigo-700 hover:underline cursor-pointer"
                            >
                              <Plus className="w-3 h-3" /> TP
                            </button>
                          )}
                        </div>
                      </th>
                      <td className="border border-slate-400 px-3 py-1.5 text-slate-900 align-top">
                        {editMode ? (
                          <div className="no-print space-y-1.5 font-sans">
                            {data.tujuanPembelajaran.map((t, i) => (
                              <div key={i} className="flex items-center gap-2">
                                <span className="text-xs font-mono text-slate-500 w-5">{i + 1}.</span>
                                <input
                                  type="text"
                                  value={t}
                                  onChange={(e) => {
                                    const next = [...data.tujuanPembelajaran];
                                    next[i] = e.target.value;
                                    setData({ ...data, tujuanPembelajaran: next });
                                  }}
                                  className="flex-1 px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    setData({
                                      ...data,
                                      tujuanPembelajaran: data.tujuanPembelajaran.filter((_, idx) => idx !== i),
                                    })
                                  }
                                  aria-label="Hapus TP"
                                  className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <ol className="list-decimal pl-5 space-y-0.5">
                            {data.tujuanPembelajaran.filter(Boolean).map((t, i) => (
                              <li key={i}>{t}</li>
                            ))}
                          </ol>
                        )}
                      </td>
                    </tr>
                    <tr>
                      <th className="border border-slate-400 bg-slate-100 px-3 py-1.5 text-left font-sans text-slate-700 align-top">
                        Pemahaman Bermakna
                      </th>
                      <td className="border border-slate-400 px-3 py-1.5 text-slate-900 align-top">
                        {editMode ? (
                          <textarea
                            rows={2}
                            value={data.pemahamanBermakna}
                            onChange={(e) => setData({ ...data, pemahamanBermakna: e.target.value })}
                            className="w-full px-2 py-1 text-xs font-sans border border-slate-300 rounded bg-white"
                          />
                        ) : (
                          <div
                            contentEditable
                            suppressContentEditableWarning
                            onBlur={(e) => setData({ ...data, pemahamanBermakna: e.currentTarget.textContent || '' })}
                            className="doc-editable"
                          >
                            {data.pemahamanBermakna}
                          </div>
                        )}
                      </td>
                    </tr>
                    <tr>
                      <th className="border border-slate-400 bg-slate-100 px-3 py-1.5 text-left font-sans text-slate-700 align-top">
                        <div className="flex items-center justify-between gap-2">
                          <span>Pertanyaan Pemantik</span>
                          {editMode && (
                            <button
                              type="button"
                              onClick={() =>
                                setData({ ...data, pertanyaanPemantik: [...data.pertanyaanPemantik, ''] })
                              }
                              className="no-print inline-flex items-center gap-0.5 text-[10.5px] font-semibold text-indigo-700 hover:underline cursor-pointer"
                            >
                              <Plus className="w-3 h-3" /> Tanya
                            </button>
                          )}
                        </div>
                      </th>
                      <td className="border border-slate-400 px-3 py-1.5 text-slate-900 align-top">
                        {editMode ? (
                          <div className="no-print space-y-1.5 font-sans">
                            {data.pertanyaanPemantik.map((q, i) => (
                              <div key={i} className="flex items-center gap-2">
                                <input
                                  type="text"
                                  value={q}
                                  onChange={(e) => {
                                    const next = [...data.pertanyaanPemantik];
                                    next[i] = e.target.value;
                                    setData({ ...data, pertanyaanPemantik: next });
                                  }}
                                  className="flex-1 px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    setData({
                                      ...data,
                                      pertanyaanPemantik: data.pertanyaanPemantik.filter((_, idx) => idx !== i),
                                    })
                                  }
                                  aria-label="Hapus pertanyaan"
                                  className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <ul className="list-disc pl-5 space-y-0.5 italic">
                            {data.pertanyaanPemantik.filter(Boolean).map((q, i) => (
                              <li key={i}>&ldquo;{q}&rdquo;</li>
                            ))}
                          </ul>
                        )}
                      </td>
                    </tr>
                    <tr>
                      <th className="border border-slate-400 bg-slate-100 px-3 py-1.5 text-left font-sans text-slate-700 align-top">
                        Praktik Pedagogis
                      </th>
                      <td className="border border-slate-400 px-3 py-1.5 text-slate-900 align-top font-sans">
                        {editMode ? (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                            <select
                              value={normalizeApproachLabel(data.pendekatanPembelajaran)}
                              onChange={(e) => setData({ ...data, pendekatanPembelajaran: e.target.value })}
                              className="w-full px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                            >
                              {PENDEKATAN_OPTIONS.map((opt) => (
                                <option key={opt} value={opt}>{opt}</option>
                              ))}
                            </select>
                            <input
                              type="text"
                              value={data.modelPembelajaran}
                              onChange={(e) => setData({ ...data, modelPembelajaran: e.target.value })}
                              placeholder="Model pembelajaran"
                              className="w-full px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                            />
                          </div>
                        ) : (
                          <>
                            <strong>Pendekatan:</strong> {normalizeApproachLabel(data.pendekatanPembelajaran)} ·{' '}
                            <strong>Model:</strong> {data.modelPembelajaran}
                          </>
                        )}
                      </td>
                    </tr>
                    <tr>
                      <th className="border border-slate-400 bg-slate-100 px-3 py-1.5 text-left font-sans text-slate-700 align-top">
                        Kemitraan Pembelajaran
                      </th>
                      <td className="border border-slate-400 px-3 py-1.5 text-slate-900 align-top">
                        {editMode ? (
                          <input
                            type="text"
                            value={data.kemitraanPembelajaran ?? rpm.kemitraanPembelajaran}
                            onChange={(e) => setData({ ...data, kemitraanPembelajaran: e.target.value })}
                            className="w-full px-2 py-1 text-xs font-sans border border-slate-300 rounded bg-white"
                          />
                        ) : (
                          <div
                            contentEditable
                            suppressContentEditableWarning
                            onBlur={(e) => setData({ ...data, kemitraanPembelajaran: e.currentTarget.textContent || '' })}
                            className="doc-editable"
                          >
                            {rpm.kemitraanPembelajaran}
                          </div>
                        )}
                      </td>
                    </tr>
                    <tr>
                      <th className="border border-slate-400 bg-slate-100 px-3 py-1.5 text-left font-sans text-slate-700 align-top">
                        Lingkungan Pembelajaran
                      </th>
                      <td className="border border-slate-400 px-3 py-1.5 text-slate-900 align-top">
                        {editMode ? (
                          <input
                            type="text"
                            value={data.lingkunganPembelajaran ?? rpm.lingkunganPembelajaran}
                            onChange={(e) => setData({ ...data, lingkunganPembelajaran: e.target.value })}
                            className="w-full px-2 py-1 text-xs font-sans border border-slate-300 rounded bg-white"
                          />
                        ) : (
                          <div
                            contentEditable
                            suppressContentEditableWarning
                            onBlur={(e) => setData({ ...data, lingkunganPembelajaran: e.currentTarget.textContent || '' })}
                            className="doc-editable"
                          >
                            {rpm.lingkunganPembelajaran}
                          </div>
                        )}
                      </td>
                    </tr>
                    <tr>
                      <th className="border border-slate-400 bg-slate-100 px-3 py-1.5 text-left font-sans text-slate-700 align-top">
                        Pemanfaatan Digital &amp; Sarana
                      </th>
                      <td className="border border-slate-400 px-3 py-1.5 text-slate-900 align-top space-y-1">
                        {editMode ? (
                          <div className="space-y-1.5 font-sans">
                            <input
                              type="text"
                              value={data.pemanfaatanDigital ?? rpm.pemanfaatanDigital}
                              onChange={(e) => setData({ ...data, pemanfaatanDigital: e.target.value })}
                              placeholder="Pemanfaatan digital"
                              className="w-full px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                            />
                            <input
                              type="text"
                              value={data.saranaPrasarana}
                              onChange={(e) => setData({ ...data, saranaPrasarana: e.target.value })}
                              placeholder="Sarana & prasarana"
                              className="w-full px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                            />
                          </div>
                        ) : (
                          <>
                            <div
                              contentEditable
                              suppressContentEditableWarning
                              onBlur={(e) => setData({ ...data, pemanfaatanDigital: e.currentTarget.textContent || '' })}
                              className="doc-editable"
                            >
                              {rpm.pemanfaatanDigital}
                            </div>
                            {data.saranaPrasarana && data.saranaPrasarana !== rpm.pemanfaatanDigital && (
                              <div className="text-[11.5px] text-slate-700">
                                <strong className="font-sans">Sarana:</strong> {data.saranaPrasarana}
                              </div>
                            )}
                          </>
                        )}
                      </td>
                    </tr>
                    <tr>
                      <th className="border border-slate-400 bg-slate-100 px-3 py-1.5 text-left font-sans text-slate-700 align-top">
                        <div className="flex items-center justify-between gap-2">
                          <span>LKPD yang Digunakan</span>
                          {editMode && (
                            <button
                              type="button"
                              onClick={() =>
                                setData({
                                  ...data,
                                  lkpdReferensi: [
                                    ...(data.lkpdReferensi || []),
                                    { sourceType: 'manual', judul: '', catatan: '' },
                                  ],
                                })
                              }
                              className="no-print inline-flex items-center gap-0.5 text-[10.5px] font-semibold text-indigo-700 hover:underline cursor-pointer"
                            >
                              <Plus className="w-3 h-3" /> LKPD
                            </button>
                          )}
                        </div>
                      </th>
                      <td className="border border-slate-400 px-3 py-1.5 text-slate-900 align-top">
                        {editMode ? (
                          <div className="no-print space-y-1.5 font-sans">
                            {(data.lkpdReferensi || []).length === 0 ? (
                              <p className="text-[11px] text-slate-500 italic">Sesuai keterangan pada tiap pertemuan.</p>
                            ) : (
                              (data.lkpdReferensi || []).map((l, idx) => (
                                <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-1.5 items-center">
                                  <input
                                    type="text"
                                    value={l.judul}
                                    onChange={(e) => {
                                      const next = [...(data.lkpdReferensi || [])];
                                      next[idx] = { ...next[idx], judul: e.target.value };
                                      setData({ ...data, lkpdReferensi: next });
                                    }}
                                    placeholder="Judul LKPD"
                                    className="sm:col-span-6 px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                                  />
                                  <input
                                    type="text"
                                    value={l.catatan || ''}
                                    onChange={(e) => {
                                      const next = [...(data.lkpdReferensi || [])];
                                      next[idx] = { ...next[idx], catatan: e.target.value };
                                      setData({ ...data, lkpdReferensi: next });
                                    }}
                                    placeholder="Catatan"
                                    className="sm:col-span-5 px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setData({
                                        ...data,
                                        lkpdReferensi: (data.lkpdReferensi || []).filter((_, i) => i !== idx),
                                      })
                                    }
                                    aria-label="Hapus LKPD"
                                    className="sm:col-span-1 p-1 text-slate-400 hover:text-red-600 cursor-pointer flex justify-center"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ))
                            )}
                          </div>
                        ) : data.lkpdReferensi && data.lkpdReferensi.length > 0 ? (
                          <ul className="list-disc pl-5 space-y-0.5">
                            {data.lkpdReferensi.map((l, idx) => (
                              <li key={`${l.judul}_${idx}`}>
                                <strong>{l.judul}</strong>
                                {l.catatan ? <span className="text-slate-600"> — {l.catatan}</span> : null}
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <span className="text-slate-600">Sesuai daftar LKPD pada masing-masing pertemuan.</span>
                        )}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>

            {/* III. PENGALAMAN BELAJAR */}
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-300 pb-1">
                <h3 className="font-sans text-sm font-bold text-[#0f1f4b] uppercase tracking-wide">
                  III. Pengalaman Belajar
                </h3>
                <div className="no-print flex flex-wrap items-center gap-2 font-sans">
                  {editMode && (
                    <button
                      type="button"
                      onClick={() => {
                        const nextList: ModulPertemuan[] = [
                          ...renderedMeetings,
                          {
                            pertemuanKe: renderedMeetings.length + 1,
                            judulPertemuan: 'Pertemuan Baru',
                            alokasiWaktu: durasiPerPertemuan,
                            materiPertemuan: '',
                            tujuanPertemuan: '',
                            lkpdDigunakan: '',
                            pendahuluan: ['Salam, doa, presensi, dan apersepsi.'],
                            inti: [
                              {
                                tahap: 'Tahap 1',
                                judul: 'Aktivitas Utama',
                                alokasi: '40 menit',
                                aktivitasGuru: '',
                                aktivitasSiswa: '',
                              },
                            ],
                            penutup: ['Refleksi, kesimpulan, dan doa penutup.'],
                          },
                        ];
                        setData({ ...data, pertemuanList: nextList, jumlahPertemuan: nextList.length });
                        setActiveMeetingTab('all');
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 text-[11px] font-semibold rounded border border-indigo-300 bg-indigo-50 text-indigo-800 hover:bg-indigo-100 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" /> Tambah Pertemuan
                    </button>
                  )}
                  {renderedMeetings.length > 1 && (
                    <div className="flex flex-wrap gap-1">
                      <button
                        type="button"
                        onClick={() => setActiveMeetingTab('all')}
                        className={`px-2.5 py-0.5 text-[11px] font-semibold rounded border transition-colors cursor-pointer ${
                          activeMeetingTab === 'all'
                            ? 'bg-[#0f1f4b] text-white border-[#0f1f4b]'
                            : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        Semua ({renderedMeetings.length})
                      </button>
                      {renderedMeetings.map((m) => (
                        <button
                          key={m.pertemuanKe}
                          type="button"
                          onClick={() => setActiveMeetingTab(m.pertemuanKe)}
                          className={`px-2.5 py-0.5 text-[11px] font-semibold rounded border transition-colors cursor-pointer ${
                            activeMeetingTab === m.pertemuanKe
                              ? 'bg-[#0f1f4b] text-white border-[#0f1f4b]'
                              : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          P{m.pertemuanKe}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {editMode ? (
                <div className="no-print space-y-1 bg-slate-50 border border-slate-300 rounded-sm px-3 py-2">
                  <div className="font-sans text-[11px] font-bold text-slate-700">
                    {getSyntaxHeading(data.pendekatanPembelajaran)}
                  </div>
                  <input
                    type="text"
                    value={data.prinsipMendalam || ''}
                    onChange={(e) => setData({ ...data, prinsipMendalam: e.target.value })}
                    placeholder="Prinsip pendekatan pembelajaran"
                    className="w-full px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                  />
                </div>
              ) : (
                <p className="font-sans text-xs text-slate-700 bg-slate-50 border border-slate-300 rounded-sm px-3 py-2">
                  <strong>{getSyntaxHeading(data.pendekatanPembelajaran)}</strong>
                  {data.prinsipMendalam ? ` — ${data.prinsipMendalam}` : ''}
                </p>
              )}

              <div className="space-y-5">
                {visibleMeetings.map((m) => {
                  const mIdx = renderedMeetings.findIndex((x) => x.pertemuanKe === m.pertemuanKe);
                  return (
                    <article
                      key={`meeting_${m.pertemuanKe}`}
                      className="border border-slate-400 rounded-sm overflow-hidden print-avoid-break"
                    >
                      {/* Consistent Clean Header */}
                      <div className="bg-[#0f1f4b] text-white px-4 py-2 flex flex-wrap items-center justify-between gap-2 font-sans">
                        <h4 className="text-xs font-bold flex items-center gap-1.5 min-w-0 flex-1">
                          <span className="shrink-0">Pertemuan {m.pertemuanKe}:</span>
                          {editMode ? (
                            <input
                              type="text"
                              value={m.judulPertemuan}
                              onChange={(e) => updateMeetingField(mIdx, 'judulPertemuan', e.target.value)}
                              className="flex-1 min-w-[160px] px-2 py-0.5 text-xs font-semibold rounded bg-white text-slate-900"
                            />
                          ) : (
                            <span
                              contentEditable
                              suppressContentEditableWarning
                              onBlur={(e) => updateMeetingField(mIdx, 'judulPertemuan', e.currentTarget.textContent || '')}
                              className="doc-editable font-semibold"
                            >
                              {m.judulPertemuan}
                            </span>
                          )}
                        </h4>
                        <div className="flex items-center gap-2 shrink-0">
                          {editMode ? (
                            <input
                              type="text"
                              value={m.alokasiWaktu}
                              onChange={(e) => updateMeetingField(mIdx, 'alokasiWaktu', e.target.value)}
                              className="w-28 px-2 py-0.5 text-[11px] font-mono rounded bg-white text-slate-900"
                            />
                          ) : (
                            <span className="text-[11px] font-mono text-amber-200 shrink-0">
                              {m.alokasiWaktu}
                            </span>
                          )}
                          {editMode && renderedMeetings.length > 1 && (
                            <button
                              type="button"
                              onClick={() => {
                                const nextList = renderedMeetings
                                  .filter((_, idx) => idx !== mIdx)
                                  .map((item, idx) => ({ ...item, pertemuanKe: idx + 1 }));
                                setData({ ...data, pertemuanList: nextList, jumlahPertemuan: nextList.length });
                                setActiveMeetingTab('all');
                              }}
                              aria-label="Hapus pertemuan"
                              className="p-1 rounded bg-white/10 text-red-200 hover:bg-red-500 hover:text-white cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Simple Metadata Strip */}
                      <div className="bg-slate-50 border-b border-slate-300 px-4 py-2.5 text-xs space-y-1.5">
                        <div className="flex flex-col sm:flex-row sm:items-center gap-1">
                          <strong className="font-sans text-slate-700 shrink-0 w-16">Materi:</strong>
                          {editMode ? (
                            <input
                              type="text"
                              value={m.materiPertemuan}
                              onChange={(e) => updateMeetingField(mIdx, 'materiPertemuan', e.target.value)}
                              className="flex-1 px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                            />
                          ) : (
                            <span
                              contentEditable
                              suppressContentEditableWarning
                              onBlur={(e) => updateMeetingField(mIdx, 'materiPertemuan', e.currentTarget.textContent || '')}
                              className="doc-editable text-slate-900"
                            >
                              {m.materiPertemuan}
                            </span>
                          )}
                        </div>
                        {(m.tujuanPertemuan || editMode) && (
                          <div className="flex flex-col sm:flex-row sm:items-center gap-1">
                            <strong className="font-sans text-slate-700 shrink-0 w-16">Target:</strong>
                            {editMode ? (
                              <input
                                type="text"
                                value={m.tujuanPertemuan || ''}
                                onChange={(e) => updateMeetingField(mIdx, 'tujuanPertemuan', e.target.value)}
                                className="flex-1 px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                              />
                            ) : (
                              <span className="text-slate-800">{m.tujuanPertemuan}</span>
                            )}
                          </div>
                        )}
                        <div className="flex flex-col sm:flex-row sm:items-center gap-1">
                          <strong className="font-sans text-slate-700 shrink-0 w-16">LKPD:</strong>
                          {editMode ? (
                            <input
                              type="text"
                              value={m.lkpdDigunakan || ''}
                              onChange={(e) => updateMeetingField(mIdx, 'lkpdDigunakan', e.target.value)}
                              className="flex-1 px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                            />
                          ) : (
                            <span
                              contentEditable
                              suppressContentEditableWarning
                              onBlur={(e) => updateMeetingField(mIdx, 'lkpdDigunakan', e.currentTarget.textContent || '')}
                              className="doc-editable text-slate-900"
                            >
                              {m.lkpdDigunakan || 'LKPD sesuai topik pertemuan'}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Clear 3-Step Flow */}
                      <div className="p-4 bg-white space-y-3.5 text-xs">
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <div className="font-sans font-bold text-slate-900">1. Pendahuluan</div>
                            {editMode && (
                              <button
                                type="button"
                                onClick={() => {
                                  const list = [...renderedMeetings];
                                  list[mIdx] = { ...list[mIdx], pendahuluan: [...list[mIdx].pendahuluan, ''] };
                                  setData({ ...data, pertemuanList: list, ...(mIdx === 0 ? { pendahuluan: list[mIdx].pendahuluan } : {}) });
                                }}
                                className="no-print inline-flex items-center gap-1 text-[10.5px] font-semibold text-indigo-700 hover:underline cursor-pointer"
                              >
                                <Plus className="w-3 h-3" /> Tambah Baris
                              </button>
                            )}
                          </div>
                          {editMode ? (
                            <div className="no-print space-y-1.5">
                              {m.pendahuluan.map((p, i) => (
                                <div key={i} className="flex items-center gap-2">
                                  <input
                                    type="text"
                                    value={p}
                                    onChange={(e) => updateMeetingListItem(mIdx, 'pendahuluan', i, e.target.value)}
                                    className="flex-1 px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const list = [...renderedMeetings];
                                      const nextArr = list[mIdx].pendahuluan.filter((_, idx) => idx !== i);
                                      list[mIdx] = { ...list[mIdx], pendahuluan: nextArr };
                                      setData({ ...data, pertemuanList: list, ...(mIdx === 0 ? { pendahuluan: nextArr } : {}) });
                                    }}
                                    className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <ul className="list-disc pl-5 space-y-0.5 text-slate-800">
                              {m.pendahuluan.filter(Boolean).map((p, i) => (
                                <li key={i}>
                                  <span
                                    contentEditable
                                    suppressContentEditableWarning
                                    onBlur={(e) => updateMeetingListItem(mIdx, 'pendahuluan', i, e.currentTarget.textContent || '')}
                                    className="doc-editable"
                                  >
                                    {p}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>

                        <div>
                          <div className="flex items-center justify-between mb-1.5">
                            <div className="font-sans font-bold text-slate-900">2. Kegiatan Inti</div>
                            {editMode && (
                              <button
                                type="button"
                                onClick={() => {
                                  const list = [...renderedMeetings];
                                  const nextSteps = [
                                    ...list[mIdx].inti,
                                    {
                                      tahap: `Tahap ${list[mIdx].inti.length + 1}`,
                                      judul: 'Langkah Baru',
                                      alokasi: '15 menit',
                                      aktivitasGuru: '',
                                      aktivitasSiswa: '',
                                    },
                                  ];
                                  list[mIdx] = { ...list[mIdx], inti: nextSteps };
                                  setData({ ...data, pertemuanList: list, ...(mIdx === 0 ? { intiGba: nextSteps } : {}) });
                                }}
                                className="no-print inline-flex items-center gap-1 text-[10.5px] font-semibold text-indigo-700 hover:underline cursor-pointer"
                              >
                                <Plus className="w-3 h-3" /> Tambah Tahap
                              </button>
                            )}
                          </div>
                          <div className="overflow-x-auto">
                            <table className="w-full border-collapse border border-slate-400 text-[11.5px]">
                              <thead>
                                <tr className="bg-slate-100 font-sans text-slate-800">
                                  <th className="border border-slate-400 px-2.5 py-1.5 text-left w-[22%]">Tahap &amp; Waktu</th>
                                  <th className="border border-slate-400 px-2.5 py-1.5 text-left w-[39%]">Aktivitas Guru</th>
                                  <th className="border border-slate-400 px-2.5 py-1.5 text-left w-[39%]">Aktivitas Siswa</th>
                                  {editMode && <th className="no-print border border-slate-400 px-1 py-1.5 w-8" />}
                                </tr>
                              </thead>
                              <tbody>
                                {m.inti.map((g, sIdx) => (
                                  <tr key={sIdx}>
                                    <td className="border border-slate-400 px-2.5 py-2 align-top bg-slate-50/60">
                                      {editMode ? (
                                        <div className="space-y-1">
                                          <input
                                            type="text"
                                            value={g.tahap}
                                            onChange={(e) => updateMeetingStep(mIdx, sIdx, 'tahap', e.target.value)}
                                            placeholder="Tahap"
                                            className="w-full px-1.5 py-1 text-[11px] font-bold border border-slate-300 rounded bg-white"
                                          />
                                          <input
                                            type="text"
                                            value={g.judul}
                                            onChange={(e) => updateMeetingStep(mIdx, sIdx, 'judul', e.target.value)}
                                            placeholder="Judul tahap"
                                            className="w-full px-1.5 py-1 text-[11px] border border-slate-300 rounded bg-white"
                                          />
                                          <input
                                            type="text"
                                            value={g.alokasi}
                                            onChange={(e) => updateMeetingStep(mIdx, sIdx, 'alokasi', e.target.value)}
                                            placeholder="Alokasi"
                                            className="w-full px-1.5 py-1 text-[10.5px] font-mono border border-slate-300 rounded bg-white"
                                          />
                                        </div>
                                      ) : (
                                        <>
                                          <div className="font-sans font-bold text-[#0f1f4b]">{g.tahap}</div>
                                          <div className="text-slate-800 font-medium leading-snug">{g.judul}</div>
                                          <div className="font-mono text-[10.5px] text-slate-600 mt-0.5">{g.alokasi}</div>
                                        </>
                                      )}
                                    </td>
                                    <td className="border border-slate-400 px-2.5 py-2 align-top text-slate-800 leading-relaxed">
                                      {editMode ? (
                                        <textarea
                                          rows={3}
                                          value={g.aktivitasGuru}
                                          onChange={(e) => updateMeetingStep(mIdx, sIdx, 'aktivitasGuru', e.target.value)}
                                          className="w-full px-2 py-1 text-[11.5px] border border-slate-300 rounded bg-white"
                                        />
                                      ) : (
                                        <div
                                          contentEditable
                                          suppressContentEditableWarning
                                          onBlur={(e) => updateMeetingStep(mIdx, sIdx, 'aktivitasGuru', e.currentTarget.textContent || '')}
                                          className="doc-editable"
                                        >
                                          {g.aktivitasGuru}
                                        </div>
                                      )}
                                    </td>
                                    <td className="border border-slate-400 px-2.5 py-2 align-top text-slate-800 leading-relaxed">
                                      {editMode ? (
                                        <textarea
                                          rows={3}
                                          value={g.aktivitasSiswa}
                                          onChange={(e) => updateMeetingStep(mIdx, sIdx, 'aktivitasSiswa', e.target.value)}
                                          className="w-full px-2 py-1 text-[11.5px] border border-slate-300 rounded bg-white"
                                        />
                                      ) : (
                                        <div
                                          contentEditable
                                          suppressContentEditableWarning
                                          onBlur={(e) => updateMeetingStep(mIdx, sIdx, 'aktivitasSiswa', e.currentTarget.textContent || '')}
                                          className="doc-editable"
                                        >
                                          {g.aktivitasSiswa}
                                        </div>
                                      )}
                                    </td>
                                    {editMode && (
                                      <td className="no-print border border-slate-400 p-1 text-center align-top">
                                        <button
                                          type="button"
                                          onClick={() => {
                                            const list = [...renderedMeetings];
                                            const nextSteps = list[mIdx].inti.filter((_, idx) => idx !== sIdx);
                                            list[mIdx] = { ...list[mIdx], inti: nextSteps };
                                            setData({ ...data, pertemuanList: list, ...(mIdx === 0 ? { intiGba: nextSteps } : {}) });
                                          }}
                                          className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      </td>
                                    )}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>

                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <div className="font-sans font-bold text-slate-900">3. Penutup</div>
                            {editMode && (
                              <button
                                type="button"
                                onClick={() => {
                                  const list = [...renderedMeetings];
                                  list[mIdx] = { ...list[mIdx], penutup: [...list[mIdx].penutup, ''] };
                                  setData({ ...data, pertemuanList: list, ...(mIdx === 0 ? { penutup: list[mIdx].penutup } : {}) });
                                }}
                                className="no-print inline-flex items-center gap-1 text-[10.5px] font-semibold text-indigo-700 hover:underline cursor-pointer"
                              >
                                <Plus className="w-3 h-3" /> Tambah Baris
                              </button>
                            )}
                          </div>
                          {editMode ? (
                            <div className="no-print space-y-1.5">
                              {m.penutup.map((p, i) => (
                                <div key={i} className="flex items-center gap-2">
                                  <input
                                    type="text"
                                    value={p}
                                    onChange={(e) => updateMeetingListItem(mIdx, 'penutup', i, e.target.value)}
                                    className="flex-1 px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const list = [...renderedMeetings];
                                      const nextArr = list[mIdx].penutup.filter((_, idx) => idx !== i);
                                      list[mIdx] = { ...list[mIdx], penutup: nextArr };
                                      setData({ ...data, pertemuanList: list, ...(mIdx === 0 ? { penutup: nextArr } : {}) });
                                    }}
                                    className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <ul className="list-disc pl-5 space-y-0.5 text-slate-800">
                              {m.penutup.filter(Boolean).map((p, i) => (
                                <li key={i}>
                                  <span
                                    contentEditable
                                    suppressContentEditableWarning
                                    onBlur={(e) => updateMeetingListItem(mIdx, 'penutup', i, e.currentTarget.textContent || '')}
                                    className="doc-editable"
                                  >
                                    {p}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>

            {/* IV. ASESMEN PEMBELAJARAN */}
            <section className="space-y-3 print-avoid-break">
              <h3 className="font-sans text-sm font-bold text-[#0f1f4b] border-b border-slate-300 pb-1 uppercase tracking-wide">
                IV. Asesmen Pembelajaran
              </h3>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse border border-slate-400 text-xs">
                  <thead>
                    <tr className="bg-slate-100 font-sans text-slate-800">
                      <th className="border border-slate-400 px-3 py-1.5 text-left w-1/3">Asesmen Awal (Diagnostik)</th>
                      <th className="border border-slate-400 px-3 py-1.5 text-left w-1/3">Asesmen Proses (Formatif)</th>
                      <th className="border border-slate-400 px-3 py-1.5 text-left w-1/3">Asesmen Akhir (Sumatif)</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="border border-slate-400 px-3 py-2 align-top text-slate-800">
                        {editMode ? (
                          <textarea
                            rows={2}
                            value={data.asesmenAwal ?? rpm.asesmenAwal}
                            onChange={(e) => setData({ ...data, asesmenAwal: e.target.value })}
                            className="w-full px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                          />
                        ) : (
                          rpm.asesmenAwal
                        )}
                      </td>
                      <td className="border border-slate-400 px-3 py-2 align-top text-slate-800">
                        {editMode ? (
                          <textarea
                            rows={2}
                            value={data.asesmenProses ?? rpm.asesmenProses}
                            onChange={(e) =>
                              setData({
                                ...data,
                                asesmenProses: e.target.value,
                                asesmenFormatif: e.target.value,
                              })
                            }
                            className="w-full px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                          />
                        ) : (
                          rpm.asesmenProses
                        )}
                      </td>
                      <td className="border border-slate-400 px-3 py-2 align-top text-slate-800">
                        {editMode ? (
                          <textarea
                            rows={2}
                            value={data.asesmenSumatif}
                            onChange={(e) => setData({ ...data, asesmenSumatif: e.target.value })}
                            className="w-full px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                          />
                        ) : (
                          data.asesmenSumatif
                        )}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <div className="font-sans text-xs font-bold text-slate-900">
                    Rubrik Penilaian ({data.rubrikSkill})
                  </div>
                  {editMode && (
                    <button
                      type="button"
                      onClick={() =>
                        setData({
                          ...data,
                          rubrik: [
                            ...data.rubrik,
                            { aspek: 'Aspek Baru', bobot: '20%', skor4: '', skor3: '', skor2: '', skor1: '' },
                          ],
                        })
                      }
                      className="no-print inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-700 hover:underline cursor-pointer"
                    >
                      <Plus className="w-3 h-3" /> Tambah Kriteria
                    </button>
                  )}
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px] border-collapse border border-slate-400 text-[11.5px]">
                    <thead>
                      <tr className="bg-slate-100 font-sans text-[11px] text-slate-800">
                        <th className="border border-slate-400 px-2.5 py-1.5 text-left w-28">Aspek</th>
                        <th className="border border-slate-400 px-2 py-1.5 text-center w-14">Bobot</th>
                        <th className="border border-slate-400 px-2.5 py-1.5 text-left">Skor 4 (Sangat Baik)</th>
                        <th className="border border-slate-400 px-2.5 py-1.5 text-left">Skor 3 (Baik)</th>
                        <th className="border border-slate-400 px-2.5 py-1.5 text-left">Skor 2 (Cukup)</th>
                        <th className="border border-slate-400 px-2.5 py-1.5 text-left">Skor 1 (Kurang)</th>
                        {editMode && <th className="no-print border border-slate-400 px-1 py-1.5 w-8" />}
                      </tr>
                    </thead>
                    <tbody>
                      {data.rubrik.map((r, i) => (
                        <tr key={i}>
                          {editMode ? (
                            <>
                              <td className="border border-slate-400 p-1 align-top">
                                <input
                                  type="text"
                                  value={r.aspek}
                                  onChange={(e) => {
                                    const next = [...data.rubrik];
                                    next[i] = { ...next[i], aspek: e.target.value };
                                    setData({ ...data, rubrik: next });
                                  }}
                                  className="w-full px-1.5 py-1 text-[11px] font-semibold border border-slate-300 rounded bg-white"
                                />
                              </td>
                              <td className="border border-slate-400 p-1 align-top">
                                <input
                                  type="text"
                                  value={r.bobot}
                                  onChange={(e) => {
                                    const next = [...data.rubrik];
                                    next[i] = { ...next[i], bobot: e.target.value };
                                    setData({ ...data, rubrik: next });
                                  }}
                                  className="w-full px-1 py-1 text-center text-[11px] font-mono border border-slate-300 rounded bg-white"
                                />
                              </td>
                              {(['skor4', 'skor3', 'skor2', 'skor1'] as const).map((field) => (
                                <td key={field} className="border border-slate-400 p-1 align-top">
                                  <textarea
                                    rows={2}
                                    value={r[field]}
                                    onChange={(e) => {
                                      const next = [...data.rubrik];
                                      next[i] = { ...next[i], [field]: e.target.value };
                                      setData({ ...data, rubrik: next });
                                    }}
                                    className="w-full px-1.5 py-1 text-[11px] border border-slate-300 rounded bg-white"
                                  />
                                </td>
                              ))}
                              <td className="no-print border border-slate-400 p-1 text-center align-top">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setData({
                                      ...data,
                                      rubrik: data.rubrik.filter((_, idx) => idx !== i),
                                    })
                                  }
                                  className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </>
                          ) : (
                            <>
                              <td className="border border-slate-400 px-2.5 py-1.5 font-semibold text-slate-900 align-top">{r.aspek}</td>
                              <td className="border border-slate-400 px-2 py-1.5 text-center font-mono tabular-nums align-top">{r.bobot}</td>
                              <td className="border border-slate-400 px-2.5 py-1.5 align-top">{r.skor4}</td>
                              <td className="border border-slate-400 px-2.5 py-1.5 align-top">{r.skor3}</td>
                              <td className="border border-slate-400 px-2.5 py-1.5 align-top">{r.skor2}</td>
                              <td className="border border-slate-400 px-2.5 py-1.5 align-top">{r.skor1}</td>
                            </>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse border border-slate-400 text-xs">
                  <thead>
                    <tr className="bg-slate-100 font-sans text-slate-800">
                      <th className="border border-slate-400 px-3 py-1.5 text-left w-1/2">Program Remedial</th>
                      <th className="border border-slate-400 px-3 py-1.5 text-left w-1/2">Program Pengayaan</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="border border-slate-400 px-3 py-2 align-top text-slate-800">
                        {editMode ? (
                          <textarea
                            rows={2}
                            value={data.remedial}
                            onChange={(e) => setData({ ...data, remedial: e.target.value })}
                            className="w-full px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                          />
                        ) : (
                          data.remedial
                        )}
                      </td>
                      <td className="border border-slate-400 px-3 py-2 align-top text-slate-800">
                        {editMode ? (
                          <textarea
                            rows={2}
                            value={data.pengayaan}
                            onChange={(e) => setData({ ...data, pengayaan: e.target.value })}
                            className="w-full px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                          />
                        ) : (
                          data.pengayaan
                        )}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>
          </div>
            );
          })()}

          {(!profile.namaKepsek || !profile.namaGuru) && (
            <div className="no-print text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-md px-3 py-2">
              Nama Kepala Sekolah / Guru &amp; NIP pada blok tanda tangan di bawah diambil otomatis dari menu{' '}
              <strong>Profil &amp; Kop Surat</strong>. Lengkapi di sana agar langsung terisi saat cetak maupun unduh Word.
            </div>
          )}

          <SignatureBlock profile={profile} />
        </div>
        </div>
      )}
        </>
      )}
    </div>
  );
}
