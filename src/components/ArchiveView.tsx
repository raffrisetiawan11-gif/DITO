import React, { useRef, useState } from 'react';
import { Search, Download, FolderUp, Trash2, Copy, FolderOpen } from 'lucide-react';
import type { DocCategory, SavedDocument } from '../types';
import { MASCOT_IMAGE_URL } from '../utils/teachersData';

const LABEL: Record<DocCategory, string> = {
  perangkat: 'Perangkat Ajar',
  modul: 'Modul Ajar',
  lkpd: 'Materi & LKPD',
  soal: 'Soal & Kisi-Kisi',
  vocab: 'Vocab Bank',
  prompt: 'Prompt Gemini',
  game: 'Game Interaktif',
};

interface ArchiveViewProps {
  documents: SavedDocument[];
  onOpen: (doc: SavedDocument) => void;
  onDuplicate: (doc: SavedDocument) => void;
  onDelete: (id: string) => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => Promise<void>;
}

export function ArchiveView({
  documents,
  onOpen,
  onDuplicate,
  onDelete,
  onExportBackup,
  onImportBackup,
}: ArchiveViewProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | DocCategory>('all');
  const [notice, setNotice] = useState('');
  const backupRef = useRef<HTMLInputElement>(null);

  const filtered = [...documents]
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .filter((doc) => {
      if (filter !== 'all' && doc.category !== filter) return false;
      if (!query.trim()) return true;
      const q = query.toLowerCase();
      return (
        doc.title.toLowerCase().includes(q) ||
        doc.subtitle.toLowerCase().includes(q) ||
        `kelas ${doc.kelas}`.includes(q)
      );
    });

  const handleImport = async (file?: File) => {
    if (!file) return;
    try {
      await onImportBackup(file);
      setNotice('Backup profil dan arsip dokumen berhasil dipulihkan.');
      setTimeout(() => setNotice(''), 3000);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Gagal memuat file backup JSON.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Arsip Dokumen & Backup Data
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Buka kembali, edit, gandakan, atau pindahkan seluruh profil sekolah dan dokumen ke perangkat lain lewat file JSON.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onExportBackup}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export Backup (.json)
          </button>
          <button
            type="button"
            onClick={() => backupRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md bg-[#0f1f4b] text-white hover:bg-[#19306e] cursor-pointer whitespace-nowrap"
          >
            <FolderUp className="w-3.5 h-3.5 text-amber-300" />
            Import Backup (.json)
          </button>
          <input
            ref={backupRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              handleImport(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </div>
      </div>

      {notice && (
        <div className="px-4 py-2.5 rounded-md border border-emerald-200 bg-emerald-50 text-emerald-800 text-sm">
          {notice}
        </div>
      )}

      {/* Search & Category Filter */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
          {[
            { id: 'all', label: `Semua (${documents.length})` },
            { id: 'perangkat', label: 'Perangkat' },
            { id: 'modul', label: 'Modul Ajar' },
            { id: 'lkpd', label: 'LKPD' },
            { id: 'soal', label: 'Soal' },
            { id: 'vocab', label: 'Vocab' },
            { id: 'prompt', label: 'Prompt' },
            { id: 'game', label: 'Game' },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id as 'all' | DocCategory)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                filter === f.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari judul atau kelas..."
            className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-[#0f1f4b]/20"
          />
        </div>
      </div>

      {/* Document Table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {filtered.length === 0 ? (
          <div className="px-6 py-12 flex flex-col items-center text-center gap-3">
            <div className="w-24 h-24 rounded-2xl bg-slate-50 border border-slate-200 p-2 flex items-center justify-center">
              <img
                src={MASCOT_IMAGE_URL}
                alt="Karakter DITO"
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain animate-mascot-float"
              />
            </div>
            <p className="text-sm font-medium text-slate-700 max-w-sm">
              {documents.length === 0
                ? 'Belum ada dokumen tersimpan. Yuk mulai susun perangkat ajar pertama bersama DITO!'
                : 'Tidak ada dokumen yang cocok dengan pencarian Anda.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-left text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-5 py-2.5">Judul Dokumen</th>
                  <th className="px-4 py-2.5">Kategori</th>
                  <th className="px-4 py-2.5">Kelas</th>
                  <th className="px-4 py-2.5">Diperbarui</th>
                  <th className="px-5 py-2.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((doc) => (
                  <tr key={doc.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3">
                      <div className="font-semibold text-slate-900">{doc.title}</div>
                      <div className="text-xs text-slate-500 mt-0.5">{doc.subtitle}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                      {LABEL[doc.category]}
                    </td>
                    <td className="px-4 py-3 text-xs font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      Kelas {doc.kelas}
                    </td>
                    <td className="px-4 py-3 text-xs font-mono tabular-nums text-slate-500 whitespace-nowrap">
                      {new Date(doc.updatedAt).toLocaleString('id-ID', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="px-5 py-3 text-right whitespace-nowrap space-x-2">
                      <button
                        type="button"
                        onClick={() => onOpen(doc)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded border border-slate-300 bg-white text-[#0f1f4b] hover:bg-slate-50 cursor-pointer"
                      >
                        <FolderOpen className="w-3.5 h-3.5" />
                        Buka
                      </button>
                      <button
                        type="button"
                        onClick={() => onDuplicate(doc)}
                        title="Gandakan dokumen"
                        className="p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer align-middle"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(doc.id)}
                        title="Hapus dokumen"
                        className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer align-middle"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
