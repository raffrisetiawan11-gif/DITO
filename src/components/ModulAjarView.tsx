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
} from 'lucide-react';
import type {
  ModulData,
  ModulLkpdRef,
  ModulPertemuan,
  SavedDocument,
  SchoolProfile,
} from '../types';
import { Letterhead, SignatureBlock } from './Letterhead';
import { DocActionBar } from './DocActionBar';
import { copyPlainText, exportHtmlToWord, printElementDocument } from '../utils/exporters';
import { ProfilLulusanDropdown } from './ProfilLulusanDropdown';
import { MateriFieldWithPicker, TpFieldWithPicker } from './SavedSourcePicker';
import { normalizeKelas } from '../utils/docPickers';
import { QuickPromptModal } from './QuickPromptModal';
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

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [data, setData] = useState<ModulData | null>(null);
  const [docId, setDocId] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState('');
  const [activeMeetingTab, setActiveMeetingTab] = useState<'all' | number>('all');
  const [showPromptModal, setShowPromptModal] = useState(false);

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
    if (initialDoc && initialDoc.category === 'modul') {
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
    setError('');
    setSavedMsg('Mode isi sendiri siap diedit. Klik setiap bagian untuk mengubah, lalu Simpan.');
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
    const lkpdRows = (d.lkpdReferensi || []).length > 0
      ? `<ul>${(d.lkpdReferensi || []).map((l) => `<li><strong>${l.judul}</strong>${l.catatan ? ` (${l.catatan})` : ''}</li>`).join('')}</ul>`
      : '<p><em>Sesuai keterangan pada masing-masing pertemuan.</em></p>';

    return `
    <h2 style="text-align:center;margin-bottom:4px;">MODUL AJAR BAHASA INGGRIS</h2>
    <p style="text-align:center;margin-top:0;font-size:11pt;"><strong>${d.judul}</strong></p>
    <p style="text-align:center;margin-top:0;font-size:9.5pt;color:#475569;">Kelas ${d.kelas} / Semester ${d.semester} &middot; Fase D &middot; ${meetings.length} Pertemuan (${d.alokasiWaktu})</p>

    <h3>A. Identitas Modul</h3>
    <table>
      <tbody>
        <tr><th style="width:24%;background:#f1f5f9;">Nama Guru</th><td style="width:26%;">${profile.namaGuru || '-'}</td><th style="width:24%;background:#f1f5f9;">Satuan Pendidikan</th><td>${profile.namaSekolah || '-'}</td></tr>
        <tr><th style="background:#f1f5f9;">Kelas / Semester</th><td>Kelas ${d.kelas} / ${d.semester} (Fase D)</td><th style="background:#f1f5f9;">Genre / Topik</th><td>${d.genre} — ${d.topik}</td></tr>
        <tr><th style="background:#f1f5f9;">Pendekatan</th><td><strong>${pend}</strong></td><th style="background:#f1f5f9;">Model Pembelajaran</th><td>${d.modelPembelajaran}</td></tr>
        <tr><th style="background:#f1f5f9;">Alokasi Waktu</th><td>${meetings.length} Pertemuan (${d.alokasiWaktu})</td><th style="background:#f1f5f9;">Target Siswa</th><td>${d.targetPesertaDidik}</td></tr>
        <tr><th style="background:#f1f5f9;">Profil Lulusan</th><td colspan="3">${d.profilPelajar.join(', ')}</td></tr>
        <tr><th style="background:#f1f5f9;">Kompetensi Awal</th><td colspan="3">${d.kompetensiAwal}</td></tr>
        <tr><th style="background:#f1f5f9;">Sarana &amp; Prasarana</th><td colspan="3">${d.saranaPrasarana}</td></tr>
        ${d.integrasiSsk ? `<tr><th style="background:#f1f5f9;">Integrasi SSK</th><td colspan="3"><strong>${d.temaSsk || 'Sekolah Siaga Kependudukan'}</strong>${d.catatanSsk ? ` — ${d.catatanSsk}` : ''}</td></tr>` : ''}
      </tbody>
    </table>

    <h3>B. Tujuan &amp; Ringkasan Materi</h3>
    <p><strong>1. Tujuan Pembelajaran:</strong></p>
    <ol>${d.tujuanPembelajaran.map((t) => `<li>${t}</li>`).join('')}</ol>
    <p><strong>2. Pemahaman Bermakna:</strong> ${d.pemahamanBermakna}</p>
    <p><strong>3. Pertanyaan Pemantik:</strong></p>
    <ul>${d.pertanyaanPemantik.map((q) => `<li><em>${q}</em></li>`).join('')}</ul>
    <p><strong>4. Cakupan Materi:</strong> ${d.materiTerkait || `${d.genre} — ${d.topik}`}</p>
    <p><strong>5. LKPD yang Digunakan:</strong></p>
    ${lkpdRows}

    <h3>C. Langkah Pembelajaran (${syntaxTitle})</h3>
    ${d.prinsipMendalam ? `<p style="font-size:9.5pt;background:#f8fafc;border:1px solid #cbd5e1;padding:6px 8px;"><em>${d.prinsipMendalam}</em></p>` : ''}
    ${meetings
      .map(
        (m) => `
      <div style="border:1px solid #94a3b8;margin-bottom:14px;">
        <div style="background:#0f1f4b;color:#ffffff;padding:6px 10px;font-weight:bold;">
          Pertemuan ${m.pertemuanKe}: ${m.judulPertemuan} (${m.alokasiWaktu})
        </div>
        <div style="padding:6px 10px;background:#f8fafc;border-bottom:1px solid #cbd5e1;font-size:9.5pt;">
          <strong>Materi:</strong> ${m.materiPertemuan}<br/>
          ${m.tujuanPertemuan ? `<strong>Target:</strong> ${m.tujuanPertemuan}<br/>` : ''}
          ${m.lkpdDigunakan ? `<strong>LKPD:</strong> ${m.lkpdDigunakan}` : ''}
        </div>
        <div style="padding:8px 10px;">
          <p style="margin:2px 0;"><strong>1. Pendahuluan:</strong></p>
          <ul style="margin-top:2px;">${m.pendahuluan.map((p) => `<li>${p}</li>`).join('')}</ul>
          <p style="margin:6px 0 3px;"><strong>2. Kegiatan Inti:</strong></p>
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

    <h3>D. Asesmen &amp; Tindak Lanjut (${d.rubrikSkill})</h3>
    <table>
      <tbody>
        <tr><th style="width:50%;background:#f1f5f9;">Asesmen Formatif</th><th style="width:50%;background:#f1f5f9;">Asesmen Sumatif</th></tr>
        <tr><td>${d.asesmenFormatif}</td><td>${d.asesmenSumatif}</td></tr>
      </tbody>
    </table>
    <p><strong>Rubrik Penilaian (${d.rubrikSkill}):</strong></p>
    <table>
      <thead><tr><th>Aspek</th><th>Bobot</th><th>Skor 4 (Sangat Baik)</th><th>Skor 3 (Baik)</th><th>Skor 2 (Cukup)</th><th>Skor 1 (Kurang)</th></tr></thead>
      <tbody>${d.rubrik.map((r) => `<tr><td><strong>${r.aspek}</strong></td><td style="text-align:center">${r.bobot}</td><td>${r.skor4}</td><td>${r.skor3}</td><td>${r.skor2}</td><td>${r.skor1}</td></tr>`).join('')}</tbody>
    </table>
    <table>
      <tbody>
        <tr><th style="width:50%;background:#f1f5f9;">Remedial</th><th style="width:50%;background:#f1f5f9;">Pengayaan</th></tr>
        <tr><td>${d.remedial}</td><td>${d.pengayaan}</td></tr>
      </tbody>
    </table>
  `;
  };

  const handleCopy = async () => {
    if (!data) return;
    const pend = normalizeApproachLabel(data.pendekatanPembelajaran);
    const meetings = getNormalizedPertemuan(data);
    const text = [
      `MODUL AJAR: ${data.judul}`,
      `Kelas ${data.kelas} / ${data.semester} | Genre: ${data.genre} | Topik: ${data.topik}`,
      `Pendekatan: ${pend} | Model: ${data.modelPembelajaran} | ${meetings.length} Pertemuan (${data.alokasiWaktu})`,
      ...(data.materiTerkait ? [`Cakupan Materi: ${data.materiTerkait}`] : []),
      ...(data.integrasiSsk ? [`Integrasi SSK: ${data.temaSsk || ''} — ${data.catatanSsk || ''}`] : []),
      '',
      'TUJUAN PEMBELAJARAN:',
      ...data.tujuanPembelajaran.map((t, i) => `${i + 1}. ${t}`),
      '',
      ...meetings.flatMap((m) => [
        `=== PERTEMUAN ${m.pertemuanKe}: ${m.judulPertemuan} (${m.alokasiWaktu}) ===`,
        `Materi: ${m.materiPertemuan}`,
        ...(m.lkpdDigunakan ? [`LKPD: ${m.lkpdDigunakan}`] : []),
        `Pendahuluan: ${m.pendahuluan.join(' ')}`,
        ...m.inti.map((g) => `[${g.tahap} - ${g.alokasi}] ${g.judul}\nGuru: ${g.aktivitasGuru}\nSiswa: ${g.aktivitasSiswa}`),
        `Penutup: ${m.penutup.join(' ')}`,
        '',
      ]),
    ].join('\n');
    await copyPlainText(text);
  };

  const renderedMeetings = data ? getNormalizedPertemuan(data) : [];
  const visibleMeetings =
    activeMeetingTab === 'all'
      ? renderedMeetings
      : renderedMeetings.filter((m) => m.pertemuanKe === activeMeetingTab);

  return (
    <div className="space-y-6">
      <div className="no-print">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Generator Modul Ajar Bahasa Inggris
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Pilih pendekatan <strong>Pembelajaran Mendalam</strong> atau <strong>Berbasis STEM</strong>, atur pertemuan &amp; LKPD, dan dapatkan modul ajar sederhana yang mudah dipahami serta siap cetak.
        </p>
      </div>

      <form
        onSubmit={handleGenerate}
        className="no-print bg-white border border-slate-200 rounded-xl shadow-xs p-5 sm:p-6 space-y-5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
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
            <span className="text-xs font-semibold text-slate-700">Genre Teks Bahasa Inggris</span>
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

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-6">
            <MateriFieldWithPicker
              documents={documents}
              kelas={kelas}
              value={topik}
              onChange={setTopik}
              label="Topik / Judul Utama (Hasil AI atau Input Manual)"
              placeholder="Contoh: My Unforgettable Holiday"
            />
          </div>
          <label className="block lg:col-span-3">
            <span className="text-xs font-semibold text-slate-700">Jumlah Pertemuan</span>
            <select
              value={jumlahPertemuan}
              onChange={(e) => handleJumlahPertemuanChange(Number(e.target.value))}
              className="mt-2 w-full min-h-[40px] px-3 py-2 text-sm font-semibold border border-indigo-200 rounded-lg bg-indigo-50/40 text-[#0f1f4b]"
            >
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <option key={n} value={n}>{n} Pertemuan</option>
              ))}
            </select>
          </label>
          <label className="block lg:col-span-3">
            <span className="text-xs font-semibold text-slate-700">Alokasi per Pertemuan</span>
            <input
              type="text"
              list="durasi-presets"
              value={durasiPerPertemuan}
              onChange={(e) => setDurasiPerPertemuan(e.target.value)}
              placeholder="2 x 40 menit"
              className="mt-2 w-full min-h-[40px] px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <datalist id="durasi-presets">
              {DURASI_PRESETS.map((p) => (
                <option key={p} value={p} />
              ))}
            </datalist>
          </label>
        </div>

        {/* Broader Related Materials */}
        <label className="block">
          <span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-indigo-600" />
            Materi Pertemuan Terkait yang Lebih Luas (Opsional — AI akan memperkaya)
          </span>
          <textarea
            rows={2}
            value={materiTerkait}
            onChange={(e) => setMateriTerkait(e.target.value)}
            placeholder="Contoh: Meliputi kosakata wisata & budaya lokal, Simple Past Tense (regular/irregular verbs), time connectives, analisis vlog perjalanan, serta pembuatan poster digital."
            className="mt-1.5 w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          />
        </label>

        {/* Per-Meeting Focus & LKPD Selector */}
        <div className="rounded-xl border border-indigo-100 bg-gradient-to-br from-slate-50 to-indigo-50/40 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold text-[#0f1f4b] uppercase tracking-wider flex items-center gap-1.5">
                <CalendarDays className="w-4 h-4 text-indigo-600" />
                Rincian Materi &amp; Pilihan LKPD per Pertemuan ({jumlahPertemuan} Pertemuan · {computedAlokasiWaktu})
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Tentukan fokus materi dan LKPD khusus untuk tiap pertemuan. Daftar LKPD tersimpan otomatis difilter khusus <strong>Kelas {kelas}</strong> ({classLkpdDocs.length} tersedia
                {allLkpdDocs.length > classLkpdDocs.length ? `, ${allLkpdDocs.length - classLkpdDocs.length} di kelas lain` : ''}).
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {meetingPlans.map((plan, idx) => {
              const accent = MEETING_ACCENTS[idx % MEETING_ACCENTS.length];
              return (
                <div
                  key={plan.pertemuanKe}
                  className={`rounded-lg border ${accent.border} bg-white p-3 space-y-2.5 shadow-2xs`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-bold border ${accent.badge}`}>
                      Pertemuan {plan.pertemuanKe}
                    </span>
                    <span className="text-[11px] font-mono text-slate-500">{durasiPerPertemuan}</span>
                  </div>

                  <input
                    type="text"
                    value={plan.fokusMateri}
                    onChange={(e) => updateMeetingPlan(idx, { fokusMateri: e.target.value })}
                    placeholder={`Fokus materi P${plan.pertemuanKe} (kosongkan agar AI memperkaya otomatis)`}
                    className="w-full min-h-[38px] px-3 py-1.5 text-xs border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />

                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="text-[11px] font-semibold text-slate-700 flex items-center gap-1">
                        <FileSpreadsheet className="w-3.5 h-3.5 text-teal-600" />
                        LKPD Pertemuan {plan.pertemuanKe}
                      </span>
                      <div className="inline-flex rounded-md border border-slate-200 bg-slate-100 p-0.5">
                        {(
                          [
                            ['auto', 'Otomatis'],
                            ['saved', `Arsip Kls ${kelas} (${classLkpdDocs.length})`],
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
                          Belum ada LKPD tersimpan khusus Kelas {kelas}. Buat di menu <strong>Materi &amp; LKPD</strong> atau pilih mode <strong>Manual</strong>.
                        </p>
                      ) : (
                        <select
                          value={plan.lkpdDocId}
                          onChange={(e) => updateMeetingPlan(idx, { lkpdDocId: e.target.value })}
                          className="w-full min-h-[38px] px-2.5 py-1.5 text-xs border border-teal-200 rounded-md bg-teal-50/40 text-slate-900"
                        >
                          <option value="">-- Pilih LKPD tersimpan Kelas {kelas} --</option>
                          {classLkpdDocs.map((ld) => (
                            <option key={ld.id} value={ld.id}>
                              {ld.title} ({ld.subtitle})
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
                        placeholder="Contoh: LKPD 1 — Vocabulary Hunt & Story Map"
                        className="w-full min-h-[38px] px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* TP Picker */}
        <TpFieldWithPicker
          documents={documents}
          kelas={kelas}
          selectedTps={selectedTps}
          onChangeTps={setSelectedTps}
          label="Tujuan Pembelajaran (TP) Acuan Modul Ajar"
        />

        {/* Model, Pendekatan & Integrasi SSK */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-1">
          <div className="space-y-3">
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
              <span className="text-xs font-semibold text-slate-700">Pendekatan Pembelajaran</span>
              <select
                value={pendekatanPembelajaran}
                onChange={(e) => setPendekatanPembelajaran(e.target.value)}
                className="mt-1.5 w-full min-h-[40px] px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {PENDEKATAN_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
              </select>
              <span className="block text-[11px] text-slate-500 mt-1">
                {pendekatanPembelajaran.toLowerCase().includes('stem')
                  ? 'Mengintegrasikan Science, Technology, Engineering & Mathematics ke dalam tugas Bahasa Inggris.'
                  : 'Sesuai kebijakan Kemendikdasmen: Berkesadaran, Bermakna, dan Menggembirakan (Memahami–Mengaplikasi–Merefleksi).'}
              </span>
            </label>
          </div>

          <div className="border border-emerald-200 rounded-lg p-3.5 bg-emerald-50/40 space-y-3">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={integrasiSsk}
                onChange={(e) => setIntegrasiSsk(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-emerald-700 rounded cursor-pointer"
              />
              <div>
                <span className="text-xs font-semibold text-emerald-950 block">
                  Integrasikan SSK (Sekolah Siaga Kependudukan)
                </span>
                <span className="text-[11px] text-emerald-800/80 block">
                  Menyisipkan isu kependudukan &amp; ketahanan keluarga ke dalam materi, teks bacaan, dan produk siswa.
                </span>
              </div>
            </label>

            {integrasiSsk && (
              <div className="space-y-2.5 pt-2 border-t border-emerald-200">
                <label className="block">
                  <span className="text-[11px] font-semibold text-emerald-900">Pilih Tema Integrasi SSK</span>
                  <select
                    value={temaSsk}
                    onChange={(e) => setTemaSsk(e.target.value)}
                    className="mt-1 w-full min-h-[38px] px-2.5 py-1.5 text-xs border border-emerald-300 rounded-md bg-white"
                  >
                    {SSK_TEMA_OPTIONS.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="text-[11px] font-semibold text-emerald-900">Fokus / Pesan SSK Khusus (Opsional)</span>
                  <input
                    type="text"
                    value={fokusSsk}
                    onChange={(e) => setFokusSsk(e.target.value)}
                    placeholder="Contoh: Kampanye hemat air sekolah / rencana karier remaja"
                    className="mt-1 w-full min-h-[38px] px-2.5 py-1.5 text-xs border border-emerald-300 rounded-md bg-white"
                  />
                </label>
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 pt-1">
          <div className="w-full max-w-md">
            <span className="text-xs font-semibold text-slate-700 block mb-1">
              8 Dimensi Profil Lulusan (Pilih yang relevan)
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
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 lg:mt-5 shrink-0">
            <button
              type="button"
              onClick={() => setShowPromptModal(true)}
              className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 text-sm font-semibold rounded-lg border border-violet-300 bg-violet-50 text-violet-800 hover:bg-violet-100 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Copy className="w-4 h-4" />
              Salin Prompt
            </button>
            <button
              type="button"
              onClick={handleStartManual}
              className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 text-sm font-semibold rounded-lg border border-slate-300 bg-white text-[#0f1f4b] hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              <PenLine className="w-4 h-4" />
              Isi Sendiri (Manual)
            </button>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 min-h-[42px] px-5 py-2 text-sm font-semibold rounded-lg bg-[#0f1f4b] text-white hover:bg-[#19306e] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap shadow-xs"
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

      {data && (
        <div className="a4-sheet p-6 sm:p-10 print-container space-y-6">
          <DocActionBar
            onSave={handleSaveChanges}
            savedLabel={savedMsg || undefined}
            onCopy={handleCopy}
            previewTitle={`Pratinjau Modul Ajar Kelas ${data.kelas} — ${data.topik}`}
            pdfFilename={`Modul_Ajar_${data.genre.replace(/\s+/g, '_')}_Kls_${data.kelas}`}
            onPrint={() => {
              setActiveMeetingTab('all');
              setTimeout(() => printElementDocument(false), 50);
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

          {/* Clean, Simple Document Title */}
          <div className="text-center border-b border-slate-300 pb-4 space-y-1 print-avoid-break">
            <div className="font-sans text-[11px] font-bold uppercase tracking-widest text-[#0f1f4b]">
              Modul Ajar Bahasa Inggris · Fase D
            </div>
            <h2
              contentEditable
              suppressContentEditableWarning
              onBlur={(e) => setData({ ...data, judul: e.currentTarget.textContent || '' })}
              className="doc-editable text-lg sm:text-xl font-bold text-slate-950 leading-snug"
            >
              {data.judul}
            </h2>
            <p className="font-sans text-xs text-slate-600">
              Kelas {data.kelas} · Semester {data.semester} · {renderedMeetings.length} Pertemuan ({data.alokasiWaktu}) ·{' '}
              <strong className="text-slate-800">{normalizeApproachLabel(data.pendekatanPembelajaran)}</strong>
            </p>
          </div>

          <div className="space-y-6 text-[12.5px] leading-relaxed">
            {/* A. Identitas Modul */}
            <section className="space-y-2 print-avoid-break">
              <h3 className="font-sans text-sm font-bold text-[#0f1f4b] border-b border-slate-300 pb-1">
                A. Identitas Modul
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse border border-slate-400 text-xs font-sans">
                  <tbody>
                    <tr>
                      <th className="border border-slate-400 bg-slate-100 px-3 py-1.5 text-left w-[20%] text-slate-700">Nama Guru</th>
                      <td className="border border-slate-400 px-3 py-1.5 w-[30%] text-slate-900">{profile.namaGuru || '-'}</td>
                      <th className="border border-slate-400 bg-slate-100 px-3 py-1.5 text-left w-[20%] text-slate-700">Sekolah</th>
                      <td className="border border-slate-400 px-3 py-1.5 text-slate-900">{profile.namaSekolah || '-'}</td>
                    </tr>
                    <tr>
                      <th className="border border-slate-400 bg-slate-100 px-3 py-1.5 text-left text-slate-700">Kelas / Semester</th>
                      <td className="border border-slate-400 px-3 py-1.5 text-slate-900">Kelas {data.kelas} / {data.semester} (Fase D)</td>
                      <th className="border border-slate-400 bg-slate-100 px-3 py-1.5 text-left text-slate-700">Genre / Topik</th>
                      <td className="border border-slate-400 px-3 py-1.5 text-slate-900">{data.genre} — {data.topik}</td>
                    </tr>
                    <tr>
                      <th className="border border-slate-400 bg-slate-100 px-3 py-1.5 text-left text-slate-700">Pendekatan</th>
                      <td className="border border-slate-400 px-3 py-1.5 font-semibold text-[#0f1f4b]">
                        {normalizeApproachLabel(data.pendekatanPembelajaran)}
                      </td>
                      <th className="border border-slate-400 bg-slate-100 px-3 py-1.5 text-left text-slate-700">Model</th>
                      <td className="border border-slate-400 px-3 py-1.5 text-slate-900">{data.modelPembelajaran}</td>
                    </tr>
                    <tr>
                      <th className="border border-slate-400 bg-slate-100 px-3 py-1.5 text-left text-slate-700">Alokasi Waktu</th>
                      <td className="border border-slate-400 px-3 py-1.5 text-slate-900">{renderedMeetings.length} Pertemuan ({data.alokasiWaktu})</td>
                      <th className="border border-slate-400 bg-slate-100 px-3 py-1.5 text-left text-slate-700">Target Siswa</th>
                      <td className="border border-slate-400 px-3 py-1.5 text-slate-900">{data.targetPesertaDidik}</td>
                    </tr>
                    <tr>
                      <th className="border border-slate-400 bg-slate-100 px-3 py-1.5 text-left text-slate-700">Profil Lulusan</th>
                      <td colSpan={3} className="border border-slate-400 px-3 py-1.5 text-slate-900">
                        {data.profilPelajar.join(', ')}
                      </td>
                    </tr>
                    <tr>
                      <th className="border border-slate-400 bg-slate-100 px-3 py-1.5 text-left text-slate-700">Kompetensi Awal</th>
                      <td colSpan={3} className="border border-slate-400 px-3 py-1.5 text-slate-900 font-serif">
                        <div
                          contentEditable
                          suppressContentEditableWarning
                          onBlur={(e) => setData({ ...data, kompetensiAwal: e.currentTarget.textContent || '' })}
                          className="doc-editable"
                        >
                          {data.kompetensiAwal}
                        </div>
                      </td>
                    </tr>
                    <tr>
                      <th className="border border-slate-400 bg-slate-100 px-3 py-1.5 text-left text-slate-700">Sarana &amp; Media</th>
                      <td colSpan={3} className="border border-slate-400 px-3 py-1.5 text-slate-900 font-serif">
                        <div
                          contentEditable
                          suppressContentEditableWarning
                          onBlur={(e) => setData({ ...data, saranaPrasarana: e.currentTarget.textContent || '' })}
                          className="doc-editable"
                        >
                          {data.saranaPrasarana}
                        </div>
                      </td>
                    </tr>
                    {data.integrasiSsk && (
                      <tr>
                        <th className="border border-slate-400 bg-slate-100 px-3 py-1.5 text-left text-slate-700">Integrasi SSK</th>
                        <td colSpan={3} className="border border-slate-400 px-3 py-1.5 text-slate-900 font-serif">
                          <strong>{data.temaSsk || 'Sekolah Siaga Kependudukan'}</strong>
                          {data.catatanSsk ? ` — ${data.catatanSsk}` : ''}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            {/* B. Tujuan & Ringkasan Materi */}
            <section className="space-y-3 print-avoid-break">
              <h3 className="font-sans text-sm font-bold text-[#0f1f4b] border-b border-slate-300 pb-1">
                B. Tujuan &amp; Ringkasan Materi
              </h3>

              <div className="space-y-3 pl-0.5">
                <div>
                  <div className="font-sans text-xs font-bold text-slate-900 mb-1">1. Tujuan Pembelajaran</div>
                  <ol className="list-decimal pl-5 space-y-1 text-slate-800">
                    {data.tujuanPembelajaran.map((t, i) => (
                      <li key={i}>{t}</li>
                    ))}
                  </ol>
                </div>

                <div>
                  <div className="font-sans text-xs font-bold text-slate-900 mb-1">2. Pemahaman Bermakna</div>
                  <p
                    contentEditable
                    suppressContentEditableWarning
                    onBlur={(e) => setData({ ...data, pemahamanBermakna: e.currentTarget.textContent || '' })}
                    className="doc-editable text-slate-800"
                  >
                    {data.pemahamanBermakna}
                  </p>
                </div>

                <div>
                  <div className="font-sans text-xs font-bold text-slate-900 mb-1">3. Pertanyaan Pemantik</div>
                  <ul className="list-disc pl-5 space-y-0.5 text-slate-800 italic">
                    {data.pertanyaanPemantik.map((q, i) => (
                      <li key={i}>&ldquo;{q}&rdquo;</li>
                    ))}
                  </ul>
                </div>

                <div>
                  <div className="font-sans text-xs font-bold text-slate-900 mb-1">4. Cakupan Materi Terkait</div>
                  <p
                    contentEditable
                    suppressContentEditableWarning
                    onBlur={(e) => setData({ ...data, materiTerkait: e.currentTarget.textContent || '' })}
                    className="doc-editable text-slate-800"
                  >
                    {data.materiTerkait || `${data.genre} — ${data.topik} beserta kosakata kunci, struktur bahasa, dan contoh teks sesuai konteks siswa.`}
                  </p>
                </div>

                <div>
                  <div className="font-sans text-xs font-bold text-slate-900 mb-1">5. LKPD yang Digunakan</div>
                  {data.lkpdReferensi && data.lkpdReferensi.length > 0 ? (
                    <ul className="list-disc pl-5 space-y-0.5 text-slate-800">
                      {data.lkpdReferensi.map((l, idx) => (
                        <li key={`${l.judul}_${idx}`}>
                          <strong>{l.judul}</strong>
                          {l.catatan ? <span className="text-slate-600"> — {l.catatan}</span> : null}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-slate-600 text-xs">Sesuai daftar LKPD pada masing-masing pertemuan di bawah.</p>
                  )}
                </div>
              </div>
            </section>

            {/* C. Langkah Pembelajaran per Pertemuan */}
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-300 pb-1">
                <h3 className="font-sans text-sm font-bold text-[#0f1f4b]">
                  C. Langkah Pembelajaran per Pertemuan
                </h3>
                {renderedMeetings.length > 1 && (
                  <div className="no-print flex flex-wrap gap-1 font-sans">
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

              <p className="font-sans text-xs text-slate-700 bg-slate-50 border border-slate-300 rounded-sm px-3 py-2">
                <strong>{getSyntaxHeading(data.pendekatanPembelajaran)}</strong>
                {data.prinsipMendalam ? ` — ${data.prinsipMendalam}` : ''}
              </p>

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
                        <h4 className="text-xs font-bold flex items-center gap-1.5 min-w-0">
                          <span className="shrink-0">Pertemuan {m.pertemuanKe}:</span>
                          <span
                            contentEditable
                            suppressContentEditableWarning
                            onBlur={(e) => updateMeetingField(mIdx, 'judulPertemuan', e.currentTarget.textContent || '')}
                            className="doc-editable font-semibold"
                          >
                            {m.judulPertemuan}
                          </span>
                        </h4>
                        <span className="text-[11px] font-mono text-amber-200 shrink-0">
                          {m.alokasiWaktu}
                        </span>
                      </div>

                      {/* Simple Metadata Strip */}
                      <div className="bg-slate-50 border-b border-slate-300 px-4 py-2.5 text-xs space-y-1">
                        <div>
                          <strong className="font-sans text-slate-700">Materi: </strong>
                          <span
                            contentEditable
                            suppressContentEditableWarning
                            onBlur={(e) => updateMeetingField(mIdx, 'materiPertemuan', e.currentTarget.textContent || '')}
                            className="doc-editable text-slate-900"
                          >
                            {m.materiPertemuan}
                          </span>
                        </div>
                        {m.tujuanPertemuan && (
                          <div>
                            <strong className="font-sans text-slate-700">Target: </strong>
                            <span className="text-slate-800">{m.tujuanPertemuan}</span>
                          </div>
                        )}
                        <div>
                          <strong className="font-sans text-slate-700">LKPD: </strong>
                          <span
                            contentEditable
                            suppressContentEditableWarning
                            onBlur={(e) => updateMeetingField(mIdx, 'lkpdDigunakan', e.currentTarget.textContent || '')}
                            className="doc-editable text-slate-900"
                          >
                            {m.lkpdDigunakan || 'LKPD sesuai topik pertemuan'}
                          </span>
                        </div>
                      </div>

                      {/* Clear 3-Step Flow */}
                      <div className="p-4 bg-white space-y-3.5 text-xs">
                        <div>
                          <div className="font-sans font-bold text-slate-900 mb-1">1. Pendahuluan</div>
                          <ul className="list-disc pl-5 space-y-0.5 text-slate-800">
                            {m.pendahuluan.map((p, i) => (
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
                        </div>

                        <div>
                          <div className="font-sans font-bold text-slate-900 mb-1.5">2. Kegiatan Inti</div>
                          <div className="overflow-x-auto">
                            <table className="w-full border-collapse border border-slate-400 text-[11.5px]">
                              <thead>
                                <tr className="bg-slate-100 font-sans text-slate-800">
                                  <th className="border border-slate-400 px-2.5 py-1.5 text-left w-[22%]">Tahap &amp; Waktu</th>
                                  <th className="border border-slate-400 px-2.5 py-1.5 text-left w-[39%]">Aktivitas Guru</th>
                                  <th className="border border-slate-400 px-2.5 py-1.5 text-left w-[39%]">Aktivitas Siswa</th>
                                </tr>
                              </thead>
                              <tbody>
                                {m.inti.map((g, sIdx) => (
                                  <tr key={sIdx}>
                                    <td className="border border-slate-400 px-2.5 py-2 align-top bg-slate-50/60">
                                      <div className="font-sans font-bold text-[#0f1f4b]">{g.tahap}</div>
                                      <div className="text-slate-800 font-medium leading-snug">{g.judul}</div>
                                      <div className="font-mono text-[10.5px] text-slate-600 mt-0.5">{g.alokasi}</div>
                                    </td>
                                    <td className="border border-slate-400 px-2.5 py-2 align-top text-slate-800 leading-relaxed">
                                      <div
                                        contentEditable
                                        suppressContentEditableWarning
                                        onBlur={(e) => updateMeetingStep(mIdx, sIdx, 'aktivitasGuru', e.currentTarget.textContent || '')}
                                        className="doc-editable"
                                      >
                                        {g.aktivitasGuru}
                                      </div>
                                    </td>
                                    <td className="border border-slate-400 px-2.5 py-2 align-top text-slate-800 leading-relaxed">
                                      <div
                                        contentEditable
                                        suppressContentEditableWarning
                                        onBlur={(e) => updateMeetingStep(mIdx, sIdx, 'aktivitasSiswa', e.currentTarget.textContent || '')}
                                        className="doc-editable"
                                      >
                                        {g.aktivitasSiswa}
                                      </div>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>

                        <div>
                          <div className="font-sans font-bold text-slate-900 mb-1">3. Penutup</div>
                          <ul className="list-disc pl-5 space-y-0.5 text-slate-800">
                            {m.penutup.map((p, i) => (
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
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>

            {/* D. Asesmen & Tindak Lanjut */}
            <section className="space-y-3 print-avoid-break">
              <h3 className="font-sans text-sm font-bold text-[#0f1f4b] border-b border-slate-300 pb-1">
                D. Asesmen &amp; Tindak Lanjut ({data.rubrikSkill})
              </h3>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse border border-slate-400 text-xs">
                  <thead>
                    <tr className="bg-slate-100 font-sans text-slate-800">
                      <th className="border border-slate-400 px-3 py-1.5 text-left w-1/2">Asesmen Formatif</th>
                      <th className="border border-slate-400 px-3 py-1.5 text-left w-1/2">Asesmen Sumatif</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="border border-slate-400 px-3 py-2 align-top text-slate-800">{data.asesmenFormatif}</td>
                      <td className="border border-slate-400 px-3 py-2 align-top text-slate-800">{data.asesmenSumatif}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div>
                <div className="font-sans text-xs font-bold text-slate-900 mb-1.5">
                  Rubrik Penilaian ({data.rubrikSkill})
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
                      </tr>
                    </thead>
                    <tbody>
                      {data.rubrik.map((r, i) => (
                        <tr key={i}>
                          <td className="border border-slate-400 px-2.5 py-1.5 font-semibold text-slate-900 align-top">{r.aspek}</td>
                          <td className="border border-slate-400 px-2 py-1.5 text-center font-mono tabular-nums align-top">{r.bobot}</td>
                          <td className="border border-slate-400 px-2.5 py-1.5 align-top">{r.skor4}</td>
                          <td className="border border-slate-400 px-2.5 py-1.5 align-top">{r.skor3}</td>
                          <td className="border border-slate-400 px-2.5 py-1.5 align-top">{r.skor2}</td>
                          <td className="border border-slate-400 px-2.5 py-1.5 align-top">{r.skor1}</td>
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
                      <td className="border border-slate-400 px-3 py-2 align-top text-slate-800">{data.remedial}</td>
                      <td className="border border-slate-400 px-3 py-2 align-top text-slate-800">{data.pengayaan}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>
          </div>

          <SignatureBlock profile={profile} />
        </div>
      )}

      <QuickPromptModal
        open={showPromptModal}
        title="Prompt Gemini — Modul Ajar Bahasa Inggris"
        initialPrompt={buildModulPrompt({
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
          rencanaPertemuan: buildLkpdPayload().rencanaPertemuan,
          lkpdList: buildLkpdPayload().lkpdReferensi.map((l) => l.judul),
        })}
        onClose={() => setShowPromptModal(false)}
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
    </div>
  );
}
