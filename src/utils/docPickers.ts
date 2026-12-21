import type {
  LkpdData,
  ModulData,
  PerangkatData,
  SavedDocument,
  SoalData,
} from '../types';

export interface SavedMateriOption {
  id: string;
  value: string;
  label: string;
  sourceLabel: string;
  kelas: string;
  semester?: string;
}

export interface SavedTpOption {
  id: string;
  text: string;
  kode?: string;
  materi?: string;
  sourceLabel: string;
  kelas: string;
  semester?: string;
}

export function normalizeKelas(value?: string): string {
  const raw = String(value ?? '').trim();
  const match = raw.match(/\b([789])\b/);
  return match ? match[1] : raw.toLowerCase();
}

export function extractSavedMateriOptions(
  documents: SavedDocument[],
  kelas?: string,
): SavedMateriOption[] {
  const seen = new Set<string>();
  const results: SavedMateriOption[] = [];
  const targetKelas = kelas !== undefined && kelas !== '' ? normalizeKelas(kelas) : null;

  const push = (item: Omit<SavedMateriOption, 'id'>) => {
    const clean = item.value.trim();
    if (!clean) return;
    const itemKelas = normalizeKelas(item.kelas);
    if (targetKelas && itemKelas !== targetKelas) return;
    const key = `${itemKelas}|${clean.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    results.push({ ...item, kelas: itemKelas, value: clean, id: `mat_${results.length}` });
  };

  for (const doc of documents) {
    if (doc.category === 'perangkat') {
      const d = doc.data as PerangkatData;
      (d.atp || []).forEach((row) => {
        if (row.materiPokok) {
          push({
            value: row.materiPokok,
            label: `${row.materiPokok} (${row.semester})`,
            sourceLabel: `Perangkat · ATP ${row.kode || ''}`.trim(),
            kelas: doc.kelas,
            semester: row.semester,
          });
        }
      });
      (d.prota || []).forEach((row) => {
        if (row.materiPokok) {
          push({
            value: row.materiPokok,
            label: `${row.materiPokok} (${row.semester})`,
            sourceLabel: `Perangkat · Prota ${row.kodeTp || ''}`.trim(),
            kelas: doc.kelas,
            semester: row.semester,
          });
        }
      });
    } else if (doc.category === 'modul') {
      const d = doc.data as ModulData;
      if (d.topik) {
        push({
          value: d.genre ? `${d.genre} — ${d.topik}` : d.topik,
          label: `${d.genre ? `${d.genre}: ` : ''}${d.topik}${d.semester ? ` (${d.semester})` : ''}`,
          sourceLabel: 'Modul Ajar',
          kelas: d.kelas || doc.kelas,
          semester: d.semester,
        });
      }
    } else if (doc.category === 'lkpd') {
      const d = doc.data as LkpdData;
      if (d.topik) {
        push({
          value: d.topik,
          label: `${d.topik}${d.semester ? ` (${d.semester})` : ''}`,
          sourceLabel: 'Materi & LKPD',
          kelas: d.kelas || doc.kelas,
          semester: d.semester,
        });
      }
    } else if (doc.category === 'soal') {
      const d = doc.data as SoalData;
      if (d.topik) {
        push({
          value: d.topik,
          label: `${d.topik}${d.semester ? ` (${d.semester})` : ''}`,
          sourceLabel: 'Soal & Kisi-Kisi',
          kelas: d.kelas || doc.kelas,
          semester: d.semester,
        });
      }
    }
  }

  return results;
}

export function extractSavedTpOptions(
  documents: SavedDocument[],
  kelas?: string,
): SavedTpOption[] {
  const seen = new Set<string>();
  const results: SavedTpOption[] = [];
  const targetKelas = kelas !== undefined && kelas !== '' ? normalizeKelas(kelas) : null;

  const push = (item: Omit<SavedTpOption, 'id'>) => {
    const clean = item.text.trim();
    if (!clean) return;
    const itemKelas = normalizeKelas(item.kelas);
    if (targetKelas && itemKelas !== targetKelas) return;
    const key = `${itemKelas}|${clean.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    results.push({ ...item, kelas: itemKelas, text: clean, id: `tp_${results.length}` });
  };

  for (const doc of documents) {
    if (doc.category === 'perangkat') {
      const d = doc.data as PerangkatData;
      (d.atp || []).forEach((row) => {
        if (row.tujuanPembelajaran) {
          push({
            text: row.tujuanPembelajaran,
            kode: row.kode,
            materi: row.materiPokok,
            sourceLabel: `Perangkat · ATP (Kls ${normalizeKelas(doc.kelas)} · ${row.semester})`,
            kelas: doc.kelas,
            semester: row.semester,
          });
        }
      });
      (d.kktp || []).forEach((row) => {
        if (row.tujuanPembelajaran) {
          push({
            text: row.tujuanPembelajaran,
            kode: row.kodeTp,
            sourceLabel: `Perangkat · KKTP (Kls ${normalizeKelas(doc.kelas)}${row.semester ? ` · ${row.semester}` : ''})`,
            kelas: doc.kelas,
            semester: row.semester,
          });
        }
      });
    } else if (doc.category === 'modul') {
      const d = doc.data as ModulData;
      const itemKelas = d.kelas || doc.kelas;
      (d.tujuanPembelajaran || []).forEach((tp) => {
        push({
          text: tp,
          materi: d.topik,
          sourceLabel: `Modul Ajar (Kls ${normalizeKelas(itemKelas)}${d.semester ? ` · ${d.semester}` : ''})`,
          kelas: itemKelas,
          semester: d.semester,
        });
      });
    } else if (doc.category === 'lkpd') {
      const d = doc.data as LkpdData;
      const itemKelas = d.kelas || doc.kelas;
      (d.tujuanBelajar || []).forEach((tp) => {
        push({
          text: tp,
          materi: d.topik,
          sourceLabel: `LKPD (Kls ${normalizeKelas(itemKelas)}${d.semester ? ` · ${d.semester}` : ''})`,
          kelas: itemKelas,
          semester: d.semester,
        });
      });
    } else if (doc.category === 'soal') {
      const d = doc.data as SoalData;
      const itemKelas = d.kelas || doc.kelas;
      (d.kisiKisi || []).forEach((k) => {
        if (k.tujuanPembelajaran) {
          push({
            text: k.tujuanPembelajaran,
            materi: k.materi,
            sourceLabel: `Kisi-Kisi Soal (Kls ${normalizeKelas(itemKelas)}${d.semester ? ` · ${d.semester}` : ''})`,
            kelas: itemKelas,
            semester: d.semester,
          });
        }
      });
    }
  }

  return results;
}

interface PresetFaseDItem {
  kode: string;
  semester: 'Ganjil' | 'Genap';
  materi: string;
  tp: string;
}

const PRESET_FASE_D: Record<string, PresetFaseDItem[]> = {
  '7': [
    {
      kode: '7.1',
      semester: 'Ganjil',
      materi: 'About Me — Greetings, Introductions & Personal Identity',
      tp: 'Mengidentifikasi dan menggunakan ungkapan sapaan, perkenalan diri, serta informasi pribadi sederhana secara lisan dan tulis.',
    },
    {
      kode: '7.2',
      semester: 'Ganjil',
      materi: 'My Family & People Around Me',
      tp: 'Mendeskripsikan anggota keluarga, ciri fisik, dan sifat seseorang menggunakan kalimat Simple Present Tense sederhana.',
    },
    {
      kode: '7.3',
      semester: 'Ganjil',
      materi: 'Culinary & Me — Favorite Food and Drinks',
      tp: 'Menyatakan kesukaan, rasa, serta langkah membuat makanan/minuman sederhana dalam bahasa Inggris.',
    },
    {
      kode: '7.4',
      semester: 'Ganjil',
      materi: 'Home Sweet Home — Rooms & Things at Home',
      tp: 'Mendeskripsikan ruangan dan benda di sekitar rumah menggunakan preposition of place yang tepat.',
    },
    {
      kode: '7.5',
      semester: 'Genap',
      materi: 'My School Activities — Daily Routines & Time',
      tp: 'Menceritakan jadwal pelajaran, waktu, dan rutinitas harian sekolah secara runtut dan komunikatif.',
    },
    {
      kode: '7.6',
      semester: 'Genap',
      materi: 'This Is My School — Descriptive Text (Places)',
      tp: 'Memahami dan menyusun teks deskriptif pendek tentang bangunan, fasilitas, dan kegiatan sekolah.',
    },
    {
      kode: '7.7',
      semester: 'Genap',
      materi: 'Procedure Text — Simple Food / Drink Recipe',
      tp: 'Mengidentifikasi struktur dan unsur kebahasaan teks prosedur sederhana serta mempraktikkan instruksi berurutan.',
    },
    {
      kode: '7.8',
      semester: 'Genap',
      materi: 'Short Functional Text — Notice, Label & Greeting Card',
      tp: 'Menangkap makna dan membuat pesan fungsional pendek (notice, kartu ucapan) sesuai konteks kehidupan remaja.',
    },
  ],
  '8': [
    {
      kode: '8.1',
      semester: 'Ganjil',
      materi: 'Recount Text — Celebrating Independence Day / My Holiday',
      tp: 'Memahami struktur dan menyusun teks recount sederhana tentang pengalaman masa lalu menggunakan Simple Past Tense.',
    },
    {
      kode: '8.2',
      semester: 'Ganjil',
      materi: 'Kindness Begins with Me — Narrative Text (Fables)',
      tp: 'Mengidentifikasi tokoh, alur, dan pesan moral dalam cerita naratif pendek serta menceritakan kembali secara sederhana.',
    },
    {
      kode: '8.3',
      semester: 'Ganjil',
      materi: 'Asking & Giving Opinions in Daily Life',
      tp: 'Mengekspresikan pendapat, pujian, dan tanggapan sopan dalam dialog kontekstual remaja.',
    },
    {
      kode: '8.4',
      semester: 'Ganjil',
      materi: 'Ability, Obligation & Prohibition (Can, Must, Should)',
      tp: 'Menggunakan modal verbs (can, must, should) untuk menyampaikan kemampuan, aturan, dan saran di lingkungan sekolah.',
    },
    {
      kode: '8.5',
      semester: 'Genap',
      materi: 'Love Our World — Procedure Text & Environmental Tips',
      tp: 'Menyusun teks prosedur kreatif tentang menjaga kebersihan dan kelestarian lingkungan sekitar.',
    },
    {
      kode: '8.6',
      semester: 'Genap',
      materi: 'No Littering — Descriptive Text (Places & Tourism)',
      tp: 'Mendeskripsikan tempat wisata atau lingkungan sekitar secara terstruktur beserta kosakata sifat yang relevan.',
    },
    {
      kode: '8.7',
      semester: 'Genap',
      materi: 'Personal Experience — Simple Past & Time Connectives',
      tp: 'Menceritakan rangkaian peristiwa pribadi secara kronologis dengan time connectives (first, then, finally).',
    },
    {
      kode: '8.8',
      semester: 'Genap',
      materi: 'Degrees of Comparison & Short Messages',
      tp: 'Membandingkan benda, tempat, atau aktivitas menggunakan comparative dan superlative secara tepat.',
    },
  ],
  '9': [
    {
      kode: '9.1',
      semester: 'Ganjil',
      materi: 'Report Text — Exploring Fauna & Flora of Indonesia',
      tp: 'Menganalisis struktur umum dan unsur kebahasaan report text tentang hewan, tumbuhan, atau fenomena alam.',
    },
    {
      kode: '9.2',
      semester: 'Ganjil',
      materi: 'Taking Trips — Recount Text (Travel Experience)',
      tp: 'Menyusun teks recount tertulis dan lisan tentang perjalanan wisata secara runtut dan komunikatif.',
    },
    {
      kode: '9.3',
      semester: 'Ganjil',
      materi: 'Narrative Text — Indonesian Legends & Folktales',
      tp: 'Mengevaluasi nilai moral, konflik, dan resolusi dalam teks naratif legenda Nusantara serta membuat ringkasan kreatif.',
    },
    {
      kode: '9.4',
      semester: 'Ganjil',
      materi: 'Congratulations, Hope, Wish & Agreement',
      tp: 'Menerapkan ungkapan selamat, harapan, doa, serta persetujuan/ketidaksetujuan dalam percakapan nyata.',
    },
    {
      kode: '9.5',
      semester: 'Genap',
      materi: 'Procedure Text — Digital Tutorial & Healthy Lifestyle',
      tp: 'Membuat panduan/tutorial langkah demi langkah terkait penggunaan teknologi bijak atau gaya hidup sehat.',
    },
    {
      kode: '9.6',
      semester: 'Genap',
      materi: 'Report Text — Technology & Environment',
      tp: 'Menulis laporan informatif sederhana tentang isu teknologi atau lingkungan dengan kalimat fakta dan passive voice.',
    },
    {
      kode: '9.7',
      semester: 'Genap',
      materi: 'Advertisement, Announcement & Label Analysis',
      tp: 'Menemukan informasi tersurat dan tersirat dari teks iklan, pengumuman, dan label produk berbahasa Inggris.',
    },
    {
      kode: '9.8',
      semester: 'Genap',
      materi: 'Personal Letter & Song Lyrics Reflection',
      tp: 'Menafsirkan pesan dari lirik lagu inspiratif dan menulis surat pribadi sederhana untuk merefleksikan pengalaman belajar.',
    },
  ],
};

export function getPresetMateriOptions(kelas: string, semester?: string): SavedMateriOption[] {
  const norm = normalizeKelas(kelas);
  const items = PRESET_FASE_D[norm] || PRESET_FASE_D['8'];
  const sorted = semester
    ? [...items].sort((a, b) => (a.semester === semester ? -1 : b.semester === semester ? 1 : 0))
    : items;
  return sorted.map((item, idx) => ({
    id: `preset_mat_${norm}_${idx}`,
    value: item.materi,
    label: `${item.materi} (${item.semester})`,
    sourceLabel: `Rekomendasi Fase D · Kls ${norm}`,
    kelas: norm,
    semester: item.semester,
  }));
}

export function getPresetTpOptions(kelas: string, semester?: string): SavedTpOption[] {
  const norm = normalizeKelas(kelas);
  const items = PRESET_FASE_D[norm] || PRESET_FASE_D['8'];
  const sorted = semester
    ? [...items].sort((a, b) => (a.semester === semester ? -1 : b.semester === semester ? 1 : 0))
    : items;
  return sorted.map((item, idx) => ({
    id: `preset_tp_${norm}_${idx}`,
    text: item.tp,
    kode: `ATP ${item.kode}`,
    materi: item.materi,
    sourceLabel: `Rekomendasi Fase D · Kls ${norm} · ${item.semester}`,
    kelas: norm,
    semester: item.semester,
  }));
}
