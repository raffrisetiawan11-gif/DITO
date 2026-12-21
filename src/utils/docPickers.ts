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
