import type { AnalysisDataset, ItemConfig, StudentRow } from '../types';

export interface StudentScoreSummary {
  student: StudentRow;
  totalRaw: number;
  maxTotal: number;
  finalScore: number; // 0-100
  status: 'Tuntas (Pengayaan)' | 'Belum Tuntas (Remedial)';
  recommendation: string;
  group: 'Atas' | 'Tengah' | 'Bawah';
}

export interface DistractorStat {
  option: string;
  countAll: number;
  pctAll: number;
  countUpper: number;
  countLower: number;
  isKey: boolean;
  quality: 'Kunci' | 'Berfungsi Baik' | 'Kurang Berfungsi (0%)' | 'Perlu Revisi (<5%)';
}

export interface ItemStatResult {
  item: ItemConfig;
  correctOrAvgRatio: number; // Difficulty Index P (0..1)
  difficultyLabel: 'Sukar' | 'Sedang' | 'Mudah';
  discriminationIndex: number; // D (-1..1)
  discriminationLabel: 'Baik Sekali' | 'Baik' | 'Cukup' | 'Jelek / Revisi';
  distractors: DistractorStat[];
  distractorSummary: string;
}

export interface ScoreDistributionBucket {
  range: string;
  count: number;
}

export interface AnalysisSummary {
  maxTotal: number;
  classAvg: number;
  highest: number;
  lowest: number;
  stdDev: number;
  passCount: number;
  remedialCount: number;
  passRate: number;
  students: StudentScoreSummary[];
  items: ItemStatResult[];
  distribution: ScoreDistributionBucket[];
}

export function scoreStudentItem(item: ItemConfig, rawResponse: string): number {
  const val = (rawResponse ?? '').trim();
  if (item.type === 'PG') {
    if (!val || !item.key) return 0;
    return val.toUpperCase() === item.key.trim().toUpperCase() ? item.maxScore : 0;
  }
  const num = Number(val.replace(',', '.'));
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.min(item.maxScore, num);
}

export function computeItemAnalysis(dataset: AnalysisDataset): AnalysisSummary {
  const { items, students, kktp } = dataset;
  const maxTotal = items.reduce((acc, it) => acc + Math.max(0, Number(it.maxScore) || 0), 0);
  const n = students.length;

  const rawSummaries = students.map((student) => {
    const totalRaw = items.reduce((acc, it) => acc + scoreStudentItem(it, student.responses[it.id] || ''), 0);
    const finalScore = maxTotal > 0 ? Math.round((totalRaw / maxTotal) * 1000) / 10 : 0;
    return { student, totalRaw, finalScore };
  });

  // Sort copy descending to determine Upper (27% or 50% for small class) and Lower groups
  const sorted = [...rawSummaries].sort((a, b) => b.finalScore - a.finalScore);
  const groupSize = n <= 2 ? Math.max(1, Math.floor(n / 2)) : n <= 20 ? Math.floor(n / 2) : Math.max(1, Math.round(n * 0.27));
  const upperIds = new Set(sorted.slice(0, groupSize).map((s) => s.student.id));
  const lowerIds = new Set(sorted.slice(n - groupSize).map((s) => s.student.id));

  const studentSummaries: StudentScoreSummary[] = rawSummaries.map(({ student, totalRaw, finalScore }) => {
    const tuntas = finalScore >= kktp;
    const group: 'Atas' | 'Tengah' | 'Bawah' = upperIds.has(student.id)
      ? 'Atas'
      : lowerIds.has(student.id)
        ? 'Bawah'
        : 'Tengah';
    return {
      student,
      totalRaw: Math.round(totalRaw * 100) / 100,
      maxTotal,
      finalScore,
      status: tuntas ? 'Tuntas (Pengayaan)' : 'Belum Tuntas (Remedial)',
      recommendation: tuntas
        ? finalScore >= 90
          ? 'Pengayaan mandiri & tutor sebaya'
          : 'Pengayaan materi tingkat lanjut'
        : finalScore < kktp - 20
          ? 'Remedial bimbingan khusus & tes ulang'
          : 'Remedial tugas terstruktur & latihan soal',
      group,
    };
  });

  const scores = studentSummaries.map((s) => s.finalScore);
  const classAvg = n > 0 ? Math.round((scores.reduce((a, b) => a + b, 0) / n) * 10) / 10 : 0;
  const highest = n > 0 ? Math.max(...scores) : 0;
  const lowest = n > 0 ? Math.min(...scores) : 0;
  const variance = n > 0 ? scores.reduce((acc, s) => acc + (s - classAvg) ** 2, 0) / n : 0;
  const stdDev = Math.round(Math.sqrt(variance) * 10) / 10;
  const passCount = studentSummaries.filter((s) => s.finalScore >= kktp).length;
  const remedialCount = n - passCount;
  const passRate = n > 0 ? Math.round((passCount / n) * 1000) / 10 : 0;

  const upperList = studentSummaries.filter((s) => upperIds.has(s.student.id));
  const lowerList = studentSummaries.filter((s) => lowerIds.has(s.student.id));

  const itemStats: ItemStatResult[] = items.map((item) => {
    const totalScoreSum = students.reduce((acc, st) => acc + scoreStudentItem(item, st.responses[item.id] || ''), 0);
    const maxPossibleSum = n * Math.max(0.0001, item.maxScore);
    const p = n > 0 ? Math.round((totalScoreSum / maxPossibleSum) * 100) / 100 : 0;

    let difficultyLabel: 'Sukar' | 'Sedang' | 'Mudah' = 'Sedang';
    if (p < 0.31) difficultyLabel = 'Sukar';
    else if (p > 0.7) difficultyLabel = 'Mudah';

    const upperSum = upperList.reduce((acc, s) => acc + scoreStudentItem(item, s.student.responses[item.id] || ''), 0);
    const lowerSum = lowerList.reduce((acc, s) => acc + scoreStudentItem(item, s.student.responses[item.id] || ''), 0);
    const pa = upperList.length > 0 ? upperSum / (upperList.length * Math.max(0.0001, item.maxScore)) : 0;
    const pb = lowerList.length > 0 ? lowerSum / (lowerList.length * Math.max(0.0001, item.maxScore)) : 0;
    const d = Math.round((pa - pb) * 100) / 100;

    let discriminationLabel: 'Baik Sekali' | 'Baik' | 'Cukup' | 'Jelek / Revisi' = 'Cukup';
    if (d >= 0.7) discriminationLabel = 'Baik Sekali';
    else if (d >= 0.4) discriminationLabel = 'Baik';
    else if (d >= 0.2) discriminationLabel = 'Cukup';
    else discriminationLabel = 'Jelek / Revisi';

    const distractors: DistractorStat[] = [];
    let distractorSummary = 'Esai (dinilai dari skor parsial)';

    if (item.type === 'PG') {
      const hasE = students.some((st) => (st.responses[item.id] || '').trim().toUpperCase() === 'E') || item.key.toUpperCase() === 'E';
      const opts = hasE ? ['A', 'B', 'C', 'D', 'E'] : ['A', 'B', 'C', 'D'];
      const key = item.key.trim().toUpperCase();
      let goodDistractors = 0;

      for (const opt of opts) {
        const countAll = students.filter((st) => (st.responses[item.id] || '').trim().toUpperCase() === opt).length;
        const countUpper = upperList.filter((s) => (s.student.responses[item.id] || '').trim().toUpperCase() === opt).length;
        const countLower = lowerList.filter((s) => (s.student.responses[item.id] || '').trim().toUpperCase() === opt).length;
        const pctAll = n > 0 ? Math.round((countAll / n) * 1000) / 10 : 0;
        const isKey = opt === key;
        let quality: DistractorStat['quality'] = 'Berfungsi Baik';
        if (isKey) {
          quality = 'Kunci';
        } else if (countAll === 0) {
          quality = 'Kurang Berfungsi (0%)';
        } else if (pctAll < 5) {
          quality = 'Perlu Revisi (<5%)';
        } else {
          goodDistractors += 1;
        }
        distractors.push({ option: opt, countAll, pctAll, countUpper, countLower, isKey, quality });
      }
      const totalDistractors = opts.length - 1;
      distractorSummary =
        goodDistractors === totalDistractors
          ? `Sangat Baik (${goodDistractors}/${totalDistractors} pengecoh aktif)`
          : `${goodDistractors}/${totalDistractors} pengecoh aktif`;
    }

    return {
      item,
      correctOrAvgRatio: p,
      difficultyLabel,
      discriminationIndex: d,
      discriminationLabel,
      distractors,
      distractorSummary,
    };
  });

  const distribution: ScoreDistributionBucket[] = [
    { range: '0-49', count: scores.filter((s) => s < 50).length },
    { range: '50-59', count: scores.filter((s) => s >= 50 && s < 60).length },
    { range: '60-69', count: scores.filter((s) => s >= 60 && s < 70).length },
    { range: '70-79', count: scores.filter((s) => s >= 70 && s < 80).length },
    { range: '80-89', count: scores.filter((s) => s >= 80 && s < 90).length },
    { range: '90-100', count: scores.filter((s) => s >= 90).length },
  ];

  return {
    maxTotal,
    classAvg,
    highest,
    lowest,
    stdDev,
    passCount,
    remedialCount,
    passRate,
    students: studentSummaries,
    items: itemStats,
    distribution,
  };
}

export function parseCsvToAnalysis(csvText: string, existingKktp: number): AnalysisDataset {
  const rawLines = csvText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (rawLines.length < 2) {
    throw new Error('File CSV minimal harus memiliki baris header, baris kunci/bobot, dan data siswa.');
  }

  const splitRow = (line: string): string[] => {
    const out: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };

  const headers = splitRow(rawLines[0]);
  if (headers.length < 2) {
    throw new Error('Format CSV harus memiliki kolom Nama diikuti kolom soal (misal: Nama,PG 1,PG 2,Esai 1).');
  }

  const secondRow = splitRow(rawLines[1]);
  const hasKeyRow = secondRow[0].toLowerCase().includes('kunci') || secondRow[0].toLowerCase().includes('key');

  const itemCols = headers.slice(1);
  const items: ItemConfig[] = itemCols.map((label, idx) => {
    const isEssay = label.toLowerCase().includes('esai') || label.toLowerCase().includes('essay') || label.toLowerCase().includes('uraian');
    const keyVal = hasKeyRow ? (secondRow[idx + 1] || '') : '';
    const numericKey = Number(keyVal);
    if (isEssay || (hasKeyRow && keyVal !== '' && Number.isFinite(numericKey) && !/^[A-E]$/i.test(keyVal))) {
      return {
        id: `c${idx + 1}`,
        label: label || `Esai ${idx + 1}`,
        type: 'Esai',
        key: '',
        maxScore: Number.isFinite(numericKey) && numericKey > 0 ? numericKey : 4,
      };
    }
    return {
      id: `c${idx + 1}`,
      label: label || `PG ${idx + 1}`,
      type: 'PG',
      key: (keyVal || 'A').toUpperCase().slice(0, 1),
      maxScore: 1,
    };
  });

  const dataStart = hasKeyRow ? 2 : 1;
  const students: StudentRow[] = rawLines.slice(dataStart).map((line, rIdx) => {
    const cols = splitRow(line);
    const responses: Record<string, string> = {};
    items.forEach((it, idx) => {
      responses[it.id] = cols[idx + 1] ?? '';
    });
    return {
      id: `csv_s_${Date.now()}_${rIdx}`,
      name: cols[0] || `Siswa ${rIdx + 1}`,
      responses,
    };
  });

  if (students.length === 0) {
    throw new Error('Tidak ada baris data siswa yang ditemukan dalam file CSV.');
  }

  return {
    title: 'Hasil Impor CSV Analisis Butir Soal',
    kelas: 'VIII',
    subject: 'Bahasa Inggris',
    date: new Date().toISOString().slice(0, 10),
    kktp: existingKktp,
    items,
    students,
  };
}
