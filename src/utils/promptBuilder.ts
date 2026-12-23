import type { PromptTemplateType, SchoolProfile } from '../types';

function buildIdentityBlock(profile?: SchoolProfile): string[] {
  if (!profile) return [];
  const lines = [
    `- Satuan Pendidikan / Sekolah: ${profile.namaSekolah || '[Nama Sekolah]'}`,
    ...(profile.npsn ? [`- NPSN: ${profile.npsn}`] : []),
    ...(profile.alamat ? [`- Alamat Sekolah: ${profile.alamat}`] : []),
    '- Mata Pelajaran: Bahasa Inggris',
    `- Tahun Ajaran: ${profile.tahunAjaran || '-'}`,
    `- Nama Guru Penyusun: ${profile.namaGuru || '[Nama Guru]'}${profile.nipGuru ? ` (NIP: ${profile.nipGuru})` : ''}`,
    `- Kepala Sekolah: ${profile.namaKepsek || '[Nama Kepala Sekolah]'}${profile.nipKepsek ? ` (NIP: ${profile.nipKepsek})` : ''}`,
    `- Tempat & Tanggal Pengesahan: ${profile.kotaTtd || 'Kota'}, ${profile.tanggalTtd || '[Tanggal]'}`,
  ];
  return ['Identitas Sekolah & Guru (WAJIB dicantumkan persis di dokumen):', ...lines, ''];
}

function buildSignatureInstruction(profile?: SchoolProfile): string[] {
  if (!profile) return [];
  return [
    '',
    'Blok Tanda Tangan / Pengesahan di bagian paling akhir dokumen:',
    `- Kolom Kiri: Mengetahui, Kepala ${profile.namaSekolah || 'Sekolah'} — ${profile.namaKepsek || '..............................'} (NIP. ${profile.nipKepsek || '-'})`,
    `- Kolom Kanan: ${profile.kotaTtd || 'Kota'}, ${profile.tanggalTtd || '[Tanggal]'} — Guru Mata Pelajaran Bahasa Inggris — ${profile.namaGuru || '..............................'} (NIP. ${profile.nipGuru || '-'})`,
  ];
}

function buildExportReadyInstruction(
  docLabel: string,
  kelas: string,
  orientation: 'portrait' | 'landscape' = 'portrait',
): string[] {
  const safeName = docLabel
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 50);
  const fileBase = `${safeName}_Kelas_${kelas}`;
  const orientLabel = orientation === 'landscape' ? 'A4 Landscape' : 'A4 Portrait';
  return [
    '',
    'Instruksi Tata Letak & Unduhan File Word / PDF Siap Pakai (WAJIB):',
    `- Tata hasil dokumen dengan rapi dan siap cetak (${orientLabel}, margin standar 2 cm, font formal Times New Roman / Calibri 11 pt, spasi rapi 1.15, heading bernomor tegas, tabel berbingkai lengkap dengan header tebal, hindari baris/tabel terpotong, serta blok tanda tangan dua kolom tetap utuh di halaman terakhir).`,
    `- Buat agar hasil generate ini **langsung dapat diunduh sebagai file jadi Word (.docx) dan PDF (.pdf)** dengan nama file "${fileBase}.docx" dan "${fileBase}.pdf".`,
    '- Jika platform/fitur AI mendukung pembuatan atau ekspor file secara langsung (misalnya pembuatan dokumen .docx/.pdf, Canvas, atau Export ke Google Docs), segera siapkan dan tampilkan tautan/opsi unduhan file Word (.docx) dan PDF (.pdf) yang sudah tertata rapi tersebut.',
    '- Tampilkan isi dokumen secara utuh, bersih, dan terstruktur tanpa kalimat basa-basi pembuka/penutup di dalam isi dokumen, agar bila disalin atau diekspor ke Microsoft Word / Google Docs / PDF hasilnya langsung siap dipakai dan dicetak.',
  ];
}

export interface ModulPromptInput {
  profile?: SchoolProfile;
  kelas: string;
  semester: string;
  genre: string;
  topik: string;
  jumlahPertemuan: number;
  durasiPerPertemuan: string;
  materiTerkait?: string;
  tujuanPembelajaran?: string[];
  pendekatanPembelajaran?: string;
  modelPembelajaran?: string;
  integrasiSsk?: boolean;
  temaSsk?: string;
  fokusSsk?: string;
  rubrikSkill?: string;
  profilPelajar?: string[];
  lkpdList?: string[];
  rencanaPertemuan?: Array<{ pertemuanKe: number; fokusMateri?: string; lkpd?: string }>;
  catatanTambahan?: string;
}

export interface SoalPromptInput {
  profile?: SchoolProfile;
  jenisAsesmen: string;
  kelas: string;
  semester: string;
  topik: string;
  jumlahSoal: number;
  levelKognitif?: string;
  tipeSoal?: string[];
  waktuPengerjaan?: string;
  tujuanPembelajaran?: string[];
  catatanTambahan?: string;
}

export interface LkpdPromptInput {
  profile?: SchoolProfile;
  kelas: string;
  semester: string;
  topik: string;
  bahasa?: string;
  jenisAktivitas?: string;
  tujuanPembelajaran?: string[];
  catatanTambahan?: string;
}

export interface PerangkatPromptInput {
  profile?: SchoolProfile;
  kelas: string;
  tahunAjaran?: string;
  jpPerPekan?: number;
  jpGanjil?: number;
  jpGenap?: number;
  fokusBagian?: string;
  hanyaCp?: boolean;
  catatanTambahan?: string;
}

export interface VocabPromptInput {
  profile?: SchoolProfile;
  kelas: string;
  topik: string;
  cefrLevel?: string;
  jumlahKosakata?: number;
  catatanTambahan?: string;
}

export interface RubrikPromptInput {
  profile?: SchoolProfile;
  kelas: string;
  skill: string;
  judulTugas: string;
  skala?: string;
  catatanTambahan?: string;
}

export interface EditingPromptInput {
  profile?: SchoolProfile;
  kelas: string;
  jenisDokumen: string;
  tujuanRevisi: string;
  drafTeks: string;
  catatanTambahan?: string;
}

export function buildModulPrompt(input: ModulPromptInput): string {
  const tpBlock =
    input.tujuanPembelajaran && input.tujuanPembelajaran.length > 0
      ? input.tujuanPembelajaran.map((tp, i) => `   ${i + 1}. ${tp}`).join('\n')
      : '   (Susun 2–3 Tujuan Pembelajaran yang selaras dengan CP Fase D Bahasa Inggris SMP)';

  const pertemuanBlock =
    input.rencanaPertemuan && input.rencanaPertemuan.length > 0
      ? input.rencanaPertemuan
          .map(
            (r) =>
              `   - Pertemuan ${r.pertemuanKe}: Fokus materi "${r.fokusMateri || 'perkaya otomatis'}" | LKPD: "${r.lkpd || 'sesuaikan otomatis'}"`,
          )
          .join('\n')
      : `   - Bagi secara proporsional ke dalam ${input.jumlahPertemuan} pertemuan (${input.durasiPerPertemuan} per pertemuan).`;

  const lkpdBlock =
    input.lkpdList && input.lkpdList.length > 0
      ? input.lkpdList.map((l, i) => `   ${i + 1}. ${l}`).join('\n')
      : '';

  return [
    'Peran: Anda adalah guru penggerak dan penyusun Modul Ajar MGMP Bahasa Inggris SMP (Kurikulum Merdeka Fase D).',
    '',
    ...buildIdentityBlock(input.profile),
    'Tugas: Buatkan MODUL AJAR Bahasa Inggris lengkap, aplikatif, menarik, dan siap diedit/cetak dengan rincian berikut:',
    `- Kelas / Semester: Kelas ${input.kelas} / ${input.semester} (Fase D)`,
    `- Genre Teks: ${input.genre}`,
    `- Topik Utama: ${input.topik || '[Isi topik utama]'}`,
    `- Jumlah Pertemuan: ${input.jumlahPertemuan} Pertemuan (${input.durasiPerPertemuan} per pertemuan)`,
    `- Pendekatan Pembelajaran: ${input.pendekatanPembelajaran || 'Pembelajaran Mendalam (Deep Learning)'}`,
    `- Model Pembelajaran: ${input.modelPembelajaran || 'Problem Based Learning (PBL)'}`,
    `- 8 Dimensi Profil Lulusan: ${(input.profilPelajar || ['Penalaran Kritis', 'Kolaborasi', 'Kreativitas', 'Komunikasi']).join(', ')} (jangan gunakan istilah Profil Pelajar Pancasila)`,
    `- Fokus Rubrik Asesmen: ${input.rubrikSkill || 'Writing'}`,
    input.integrasiSsk
      ? `- Integrasi SSK (Sekolah Siaga Kependudukan): YA — Tema "${input.temaSsk || 'Dinamika & Kependudukan Dasar'}"${input.fokusSsk ? ` (Fokus: ${input.fokusSsk})` : ''}`
      : '- Integrasi SSK: Tidak wajib',
    '',
    'Cakupan Materi Terkait yang Lebih Luas:',
    input.materiTerkait?.trim()
      ? input.materiTerkait.trim()
      : 'Perluas materi mencakup kosakata tematik, language features/grammar, contoh teks autentik kontekstual SMP, media visual/audio, dan keterkaitan kehidupan nyata.',
    '',
    'Tujuan Pembelajaran (TP) Acuan:',
    tpBlock,
    '',
    'Rincian per Pertemuan:',
    pertemuanBlock,
    ...(lkpdBlock ? ['', 'Daftar LKPD yang Digunakan:', lkpdBlock] : []),
    '',
    'Format Output yang Diharapkan (Kerangka Modul Ajar / Pembelajaran Mendalam Terbaru Kemendikdasmen):',
    'I. IDENTIFIKASI (Identitas Modul: Satuan Pendidikan, Mata Pelajaran, Nama Guru, Tahun Ajaran, Kelas/Fase D/Semester, Alokasi Waktu/Jumlah Pertemuan; Peserta Didik & Kesiapan Awal; Materi Pelajaran; 8 Dimensi Profil Lulusan)',
    'II. DESAIN PEMBELAJARAN (Capaian Pembelajaran Fase D, Lintas Disiplin Ilmu' + (input.integrasiSsk ? ' + Integrasi SSK' : '') + ', Tujuan Pembelajaran, Pemahaman Bermakna, Pertanyaan Pemantik, Praktik Pedagogis [Pendekatan & Model], Kemitraan Pembelajaran, Lingkungan Pembelajaran, Pemanfaatan Digital/Sarana Media, serta LKPD yang Digunakan)',
    `III. PENGALAMAN BELAJAR (${input.jumlahPertemuan} pertemuan terpisah: Judul, Materi Pertemuan, LKPD, Awal/Pendahuluan, Tabel Kegiatan Inti [Tahap & Alokasi | Aktivitas Guru | Aktivitas Siswa] dengan alur Memahami–Mengaplikasi–Merefleksi berprinsip Berkesadaran/Bermakna/Menggembirakan atau sintaks STEM, dan Penutup)`,
    `IV. ASESMEN PEMBELAJARAN (Asesmen pada Awal/Diagnostik, Asesmen pada Proses/Formatif, Asesmen pada Akhir/Sumatif, Tabel Rubrik Analitik ${input.rubrikSkill || 'Writing'} Skor 4–1 lengkap bobot %, serta Program Remedial & Pengayaan)`,
    'V. PENGESAHAN (Tanda tangan dua kolom: kiri "Mengetahui, Kepala Sekolah" + NIP; kanan "Kota, Tanggal / Guru Mata Pelajaran Bahasa Inggris" + NIP)',
    ...buildSignatureInstruction(input.profile),
    ...(input.catatanTambahan?.trim() ? ['', `Catatan / Instruksi Tambahan Guru:\n${input.catatanTambahan.trim()}`] : []),
    ...buildExportReadyInstruction(`Modul_Ajar_${input.genre || 'Bahasa_Inggris'}`, input.kelas, 'portrait'),
  ].join('\n');
}

export function buildSoalPrompt(input: SoalPromptInput): string {
  const tpBlock =
    input.tujuanPembelajaran && input.tujuanPembelajaran.length > 0
      ? input.tujuanPembelajaran.map((tp, i) => `   ${i + 1}. ${tp}`).join('\n')
      : '   (Susun indikator dan TP yang sesuai CP Fase D Bahasa Inggris SMP)';

  return [
    'Peran: Anda adalah penyusun soal asesmen profesional MGMP Bahasa Inggris SMP (Kurikulum Merdeka Fase D).',
    '',
    ...buildIdentityBlock(input.profile),
    'Tugas: Buatkan paket NASKAH SOAL, KISI-KISI, KUNCI JAWABAN, PEMBAHASAN, dan PEDOMAN PENSKORAN dengan ketentuan:',
    `- Jenis Asesmen: ${input.jenisAsesmen}`,
    `- Kelas / Semester: Kelas ${input.kelas} / ${input.semester} (Fase D)`,
    `- Materi / Topik: ${input.topik || '[Isi materi/topik]'}`,
    `- Jumlah Soal: ${input.jumlahSoal} butir`,
    `- Tingkat Kognitif / Kesulitan: ${input.levelKognitif || 'Campuran C1–C6 (Proporsional HOTS)'}`,
    `- Bentuk / Tipe Soal: ${(input.tipeSoal && input.tipeSoal.length > 0 ? input.tipeSoal : ['Pilihan Ganda']).join(', ')}`,
    `- Alokasi Waktu: ${input.waktuPengerjaan || '60 menit'}`,
    '',
    'Tujuan Pembelajaran (TP) yang Diujikan:',
    tpBlock,
    '',
    'Format Output yang Diharapkan:',
    '1. Identitas Naskah (mencantumkan nama sekolah, guru, kelas, tahun ajaran) & Petunjuk Umum Pengerjaan',
    '2. Tabel Kisi-Kisi Soal (No | TP | Materi | Indikator Soal | Level Kognitif | Bentuk Soal | No Soal)',
    '3. Naskah Soal lengkap dengan stimulus teks Bahasa Inggris autentik (teks bacaan/dialog/pengumuman/infografis yang relevan dengan usia SMP) dan opsi A–D yang jelas (hindari pengecoh asal-asalan)',
    '4. Tabel Kunci Jawaban, Skor tiap butir, dan Pembahasan singkat dalam Bahasa Indonesia',
    '5. Pedoman Penskoran & Rumus Nilai Akhir (skala 0–100)',
    ...buildSignatureInstruction(input.profile),
    ...(input.catatanTambahan?.trim() ? ['', `Catatan / Instruksi Tambahan Guru:\n${input.catatanTambahan.trim()}`] : []),
    '',
    'Pastikan setiap butir soal tidak ambigu, bebas bias, dan rapi dalam format tabel/daftar agar mudah diedit.',
    ...buildExportReadyInstruction(`Soal_${input.jenisAsesmen || 'Asesmen'}`, input.kelas, 'portrait'),
  ].join('\n');
}

export function buildLkpdPrompt(input: LkpdPromptInput): string {
  const tpBlock =
    input.tujuanPembelajaran && input.tujuanPembelajaran.length > 0
      ? input.tujuanPembelajaran.map((tp, i) => `   ${i + 1}. ${tp}`).join('\n')
      : '   (Susun 2–3 Tujuan Belajar yang jelas bagi peserta didik)';

  return [
    'Peran: Anda adalah perancang bahan ajar dan LKPD kreatif untuk mata pelajaran Bahasa Inggris SMP (Kurikulum Merdeka Fase D).',
    '',
    ...buildIdentityBlock(input.profile),
    'Tugas: Buatkan MATERI AJAR & LKPD (Lembar Kerja Peserta Didik) yang siap cetak & ramah siswa:',
    `- Kelas / Semester: Kelas ${input.kelas} / ${input.semester} (Fase D)`,
    `- Topik / Materi: ${input.topik || '[Isi topik/materi]'}`,
    `- Bahasa Pengantar: ${input.bahasa || 'Bilingual (Inggris - Indonesia)'}`,
    `- Bentuk Aktivitas Interaktif: ${input.jenisAktivitas || 'Roleplay & Reading Comprehension'}`,
    '',
    'Tujuan Belajar / TP Acuan:',
    tpBlock,
    '',
    'Format Output yang Diharapkan:',
    '1. Identitas LKPD (Sekolah, Guru, Nama Siswa, Kelas, Tanggal, Tujuan Belajar)',
    '2. Vocabulary Box (8–12 kosakata kunci dalam tabel: Word | IPA/Pronunciation | Kelas Kata | Arti | Contoh Kalimat)',
    '3. Grammar / Language Focus (Penjelasan singkat, rumus, dan 3–4 contoh kalimat kontekstual)',
    '4. Teks Bacaan / Dialog Autentik beserta terjemahan/glosarium singkat',
    '5. Ice Breaking singkat (2–3 menit, menyenangkan)',
    '6. 3 Bagian Aktivitas Siswa bertahap (mis. Warm-Up/Vocabulary → Comprehension/Grammar → Roleplay/Creative Task) lengkap ruang jawaban/instruksi',
    '7. Kunci Jawaban & Panduan Guru di bagian akhir',
    ...buildSignatureInstruction(input.profile),
    ...(input.catatanTambahan?.trim() ? ['', `Catatan / Instruksi Tambahan Guru:\n${input.catatanTambahan.trim()}`] : []),
    ...buildExportReadyInstruction(`LKPD_${input.topik || 'Bahasa_Inggris'}`, input.kelas, 'portrait'),
  ].join('\n');
}

export function buildPerangkatPrompt(input: PerangkatPromptInput): string {
  if (input.hanyaCp) {
    return [
      'Peran: Anda adalah konsultan kurikulum dan pengurus MGMP Bahasa Inggris SMP (Kurikulum Merdeka Fase D).',
      '',
      ...buildIdentityBlock(input.profile),
      `Tugas: Susun dokumen **Capaian Pembelajaran (CP) Bahasa Inggris Fase D (Kelas ${input.kelas})** sesuai ketetapan pemerintah terbaru yaitu **Keputusan Kepala BSKAP Kemendikdasmen Nomor 046/H/KR/2025** tentang Capaian Pembelajaran pada Pendidikan Anak Usia Dini, Jenjang Pendidikan Dasar, dan Jenjang Pendidikan Menengah.`,
      `- Kelas / Fase: Kelas ${input.kelas} / Fase D (SMP/MTs/Program Paket B)`,
      `- Tahun Ajaran: ${input.tahunAjaran || input.profile?.tahunAjaran || '2026/2027'}`,
      '- Jangan mencantumkan beban jam mengajar (JP/pekan), fokus topik tertentu, maupun daftar 8 Dimensi Profil Lulusan di dalam dokumen CP.',
      '',
      'Format Output yang Diharapkan (gunakan tabel markdown rapi):',
      '1. Cantumkan dasar hukum resmi (Keputusan Kepala BSKAP Kemendikdasmen Nomor 046/H/KR/2025) dan paragraf pengantar singkat Fase D.',
      '2. Tabel CP berisi tepat 3 elemen resmi:',
      '   - Menyimak - Berbicara (Listening - Speaking)',
      '   - Membaca - Memirsa (Reading - Viewing)',
      '   - Menulis - Mempresentasikan (Writing - Presenting)',
      '   Gunakan rumusan resmi terbaru BSKAP No. 046/H/KR/2025 secara akurat dan utuh.',
      ...buildSignatureInstruction(input.profile),
      ...(input.catatanTambahan?.trim() ? ['', `Catatan / Instruksi Tambahan Guru:\n${input.catatanTambahan.trim()}`] : []),
      ...buildExportReadyInstruction(`CP_Bahasa_Inggris_Fase_D_Kelas_${input.kelas}`, input.kelas, 'portrait'),
    ].join('\n');
  }

  return [
    'Peran: Anda adalah konsultan kurikulum dan pengurus MGMP Bahasa Inggris SMP (Kurikulum Merdeka Fase D).',
    '',
    ...buildIdentityBlock(input.profile),
    `Tugas: Susun dokumen ${input.fokusBagian || 'CP, ATP, Prota, Promes, Rincian Pekan Efektif & KKTP'} Bahasa Inggris lengkap dengan rincian:`,
    `- Kelas: Kelas ${input.kelas} (Fase D)`,
    `- Tahun Ajaran: ${input.tahunAjaran || input.profile?.tahunAjaran || '2026/2027'}`,
    ...(typeof input.jpGanjil === 'number' && typeof input.jpGenap === 'number'
      ? [
          `- Total JP Semester Ganjil: ${input.jpGanjil} JP`,
          `- Total JP Semester Genap: ${input.jpGenap} JP`,
          `- Total JP 1 Tahun: ${input.jpGanjil + input.jpGenap} JP`,
        ]
      : [`- Alokasi JP per Pekan: ${input.jpPerPekan || 4} JP`]),
    '- Gunakan acuan CP terbaru **Keputusan Kepala BSKAP Kemendikdasmen Nomor 046/H/KR/2025**. (Pengaturan fokus topik dan 8 Dimensi Profil Lulusan cukup di Modul Ajar).',
    '',
    'Format Output yang Diharapkan (gunakan tabel markdown rapi):',
    '1. Capaian Pembelajaran (CP) per elemen resmi BSKAP No. 046/H/KR/2025 (Menyimak–Berbicara, Membaca–Memirsa, Menulis–Mempresentasikan)',
    '2. Rincian Pekan Efektif (Semester Ganjil & Genap)',
    '3. Alur Tujuan Pembelajaran (ATP) sebagai turunan dari CP: Semester | Kode TP | Elemen | CP (Turunan) | Tujuan Pembelajaran | Materi Pokok | Alokasi JP',
    '4. Tujuan Pembelajaran (TP) sebagai turunan dari ATP (dipisah Semester Ganjil & Genap): Kode TP | Elemen | Rumusan TP | Indikator Ketercapaian (IKTP) | Materi Pokok | JP',
    '5. Program Tahunan (Prota) dan distribusi Semester (Promes)',
    '6. Kriteria Ketercapaian Tujuan Pembelajaran (KKTP) dalam bentuk rubrik 4 interval (Perlu Bimbingan, Cukup, Baik, Sangat Baik)',
    ...buildSignatureInstruction(input.profile),
    ...(input.catatanTambahan?.trim() ? ['', `Catatan / Instruksi Tambahan Guru:\n${input.catatanTambahan.trim()}`] : []),
    ...buildExportReadyInstruction(
      `Perangkat_${input.fokusBagian || 'CP_ATP_Prota_Promes_KKTP'}`,
      input.kelas,
      'landscape',
    ),
  ].join('\n');
}

export function buildVocabPrompt(input: VocabPromptInput): string {
  return [
    'Peran: Anda adalah penyusun materi leksikal dan tata bahasa Bahasa Inggris SMP.',
    '',
    ...buildIdentityBlock(input.profile),
    `Tugas: Buatkan Vocabulary & Grammar Bank untuk topik "${input.topik || '[Isi topik]'}" (Kelas ${input.kelas}, Level CEFR ${input.cefrLevel || 'A2'}).`,
    `- Jumlah kosakata: ${input.jumlahKosakata || 15} kata/frasa utama.`,
    '- Format output:',
    '  1. Tabel Kosakata (Word | IPA | Part of Speech | Synonym | Arti Bahasa Indonesia | Contoh Kalimat SMP)',
    '  2. Catatan Grammar Terkait (fungsi, pola kalimat, contoh, dan kesalahan umum siswa Indonesia)',
    '  3. Daftar 6–10 Collocations / Ungkapan Sehari-hari yang berguna untuk Speaking & Writing',
    ...buildSignatureInstruction(input.profile),
    ...(input.catatanTambahan?.trim() ? ['', `Catatan Tambahan Guru:\n${input.catatanTambahan.trim()}`] : []),
    ...buildExportReadyInstruction(`Vocab_Grammar_${input.topik || 'Bahasa_Inggris'}`, input.kelas, 'portrait'),
  ].join('\n');
}

export function buildRubrikPrompt(input: RubrikPromptInput): string {
  return [
    'Peran: Anda adalah evaluator asesmen Bahasa Inggris SMP (Kurikulum Merdeka Fase D).',
    '',
    ...buildIdentityBlock(input.profile),
    'Tugas: Buatkan Rubrik Penilaian Analitik dan contoh kalimat umpan balik siswa (feedback bank):',
    `- Kelas: Kelas ${input.kelas}`,
    `- Keterampilan (Skill): ${input.skill}`,
    `- Judul Tugas / Proyek: ${input.judulTugas || '[Isi judul tugas]'}`,
    `- Skala Penilaian: ${input.skala || '1–4 (Sangat Baik, Baik, Cukup, Perlu Bimbingan)'}`,
    '',
    'Format output:',
    '1. Tabel Rubrik Analitik lengkap bobot persen (%) dan deskriptor perilaku terukur di setiap level skor',
    '2. Rumus konversi nilai akhir (0–100) & kriteria predikat',
    '3. Contoh 4–6 kalimat umpan balik konstruktif dalam Bahasa Inggris + terjemahan Bahasa Indonesia (kategori: Sangat Baik, Berkembang, Perlu Pendampingan)',
    ...buildSignatureInstruction(input.profile),
    ...(input.catatanTambahan?.trim() ? ['', `Catatan Tambahan Guru:\n${input.catatanTambahan.trim()}`] : []),
    ...buildExportReadyInstruction(`Rubrik_${input.skill || 'Penilaian'}`, input.kelas, 'portrait'),
  ].join('\n');
}

export function buildEditingPrompt(input: EditingPromptInput): string {
  return [
    'Peran: Anda adalah editor profesional perangkat ajar Bahasa Inggris SMP (Kurikulum Merdeka Fase D).',
    '',
    ...buildIdentityBlock(input.profile),
    `Tugas: Tolong REVISI dan SEMPURNAKAN draf "${input.jenisDokumen}" untuk Kelas ${input.kelas} di bawah ini.`,
    `- Tujuan Revisi Utama: ${input.tujuanRevisi || 'Perbaiki tata bahasa, kejelasan instruksi, dan sesuaikan dengan tingkat kemampuan siswa SMP.'}`,
    ...(input.catatanTambahan?.trim() ? [`- Catatan Tambahan: ${input.catatanTambahan.trim()}`] : []),
    '',
    'Permintaan Output:',
    '1. Tampilkan versi hasil revisi yang rapi dan siap digunakan/dicetak.',
    '2. Di bagian paling bawah, buat daftar singkat "Ringkasan Perubahan" agar saya tahu bagian apa saja yang diperbaiki.',
    ...buildSignatureInstruction(input.profile),
    ...buildExportReadyInstruction(`Revisi_${input.jenisDokumen || 'Dokumen'}`, input.kelas, 'portrait'),
    '',
    '--- MULAI DRAF ASLI ---',
    input.drafTeks?.trim() || '[Tempel hasil Modul Ajar / Soal / LKPD / teks Anda di sini]',
    '--- AKHIR DRAF ASLI ---',
  ].join('\n');
}

export const PROMPT_TYPE_META: Array<{
  id: PromptTemplateType;
  label: string;
  desc: string;
  color: string;
}> = [
  { id: 'modul', label: 'Modul Ajar', desc: 'Multi-pertemuan, Pembelajaran Mendalam / STEM, SSK & LKPD', color: 'from-indigo-500 to-violet-600' },
  { id: 'soal', label: 'Soal & Kisi-Kisi', desc: 'PG, Esai, HOTS, stimulus teks, kunci & penskoran', color: 'from-cyan-500 to-sky-600' },
  { id: 'lkpd', label: 'Materi & LKPD', desc: 'Kosakata, grammar, bacaan & lembar kerja interaktif', color: 'from-orange-500 to-amber-500' },
  { id: 'perangkat', label: 'Perangkat Tahunan', desc: 'CP, ATP, Prota, Promes, Pekan Efektif & KKTP', color: 'from-emerald-500 to-teal-600' },
  { id: 'editing', label: 'Revisi / Edit Draf', desc: 'Sempurnakan hasil generate lama sesuai kebutuhan', color: 'from-fuchsia-500 to-purple-600' },
];
