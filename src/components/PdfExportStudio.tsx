import React, { useEffect, useMemo, useState } from 'react';
import { exportRunsToCsv, exportRunsToJson, triggerFileDownload } from '../core/dataExporter';
import {
  buildPdfDocument,
  type PdfExportOptions,
  type PdfOrientation,
  type PdfPaperSize,
  type PdfReportType,
} from '../core/pdfExporter';
import type { BatchSweepPoint, BenchmarkRun, DatasetState } from '../types/sortlab';
import {
  formatInteger,
  formatMs,
  formatTimestampId,
  PIVOT_LABELS,
  SCENARIO_LABELS,
  STATUS_LABELS,
  type ThousandsSeparator,
} from '../utils/formatters';
import { PdfReportIcon } from './Icons';

interface PdfExportStudioProps {
  dataset: DatasetState;
  runs: BenchmarkRun[];
  sweepPoints: BatchSweepPoint[];
  initialReportType?: PdfReportType;
}

export const PdfExportStudio: React.FC<PdfExportStudioProps> = ({
  dataset,
  runs,
  sweepPoints,
  initialReportType = 'benchmark_summary',
}) => {
  const [options, setOptions] = useState<PdfExportOptions>({
    reportType: initialReportType,
    paperSize: 'a4',
    orientation: initialReportType === 'top_k' ? 'portrait' : 'landscape',
    title: 'Laporan Eksperimen IndoTourism SortLab',
    subtitle: 'Perbandingan Quick Sort Iteratif (Explicit Stack) vs Rekursif',
    author: '',
    includeCharts: true,
    decimals: 2,
    thousandsSeparator: 'id',
    topKCount: 20,
    topKSortMetric: dataset.hasRatings ? 'visit_count' : 'rating',
  });

  useEffect(() => {
    setOptions((prev) => ({
      ...prev,
      reportType: initialReportType,
      orientation: initialReportType === 'top_k' ? 'portrait' : 'landscape',
    }));
  }, [initialReportType]);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [pageCount, setPageCount] = useState<number>(1);

  const generatedDoc = useMemo(() => {
    try {
      return buildPdfDocument(
        options,
        dataset,
        runs,
        sweepPoints,
        dataset.destinations
      );
    } catch {
      return null;
    }
  }, [options, dataset, runs, sweepPoints]);

  useEffect(() => {
    if (!generatedDoc) {
      setPreviewUrl(null);
      return;
    }
    setPageCount(generatedDoc.getNumberOfPages());
    const blob = generatedDoc.output('blob');
    const url = URL.createObjectURL(blob);
    setPreviewUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [generatedDoc]);

  const handleDownloadPdf = () => {
    if (!generatedDoc) return;
    const stamp = new Date().toISOString().slice(0, 10);
    generatedDoc.save(`indotourism-sortlab-${options.reportType}-${stamp}.pdf`);
  };

  const handlePrintPdf = () => {
    if (!previewUrl) return;
    const win = window.open(previewUrl, '_blank', 'noopener');
    if (win) {
      win.addEventListener('load', () => {
        win.print();
      });
    }
  };

  const handleDownloadCsv = () => {
    const csv = exportRunsToCsv(runs, dataset);
    const stamp = new Date().toISOString().slice(0, 10);
    triggerFileDownload(csv, `indotourism-sortlab-runs-${stamp}.csv`, 'text/csv;charset=utf-8');
  };

  const handleDownloadJson = () => {
    const json = exportRunsToJson(runs, dataset);
    const stamp = new Date().toISOString().slice(0, 10);
    triggerFileDownload(json, `indotourism-sortlab-runs-${stamp}.json`, 'application/json');
  };

  return (
    <div className="space-y-8">
      {/* Section 1: Session Experiment History & CSV/JSON Export */}
      <section
        aria-labelledby="history-heading"
        className="rounded-lg border p-5 space-y-4"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 id="history-heading" className="font-display text-2xl font-semibold">
              Riwayat Eksperimen &amp; Ekspor Laporan
            </h1>
            <p className="mt-1 text-xs" style={{ color: 'var(--ink-secondary)' }}>
              Total <span className="font-mono-tabular font-semibold">{runs.length}</span> eksperimen tercatat dalam sesi aktif ini. Ekspor data mentah ke CSV/JSON atau susun laporan PDF siap cetak.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={runs.length === 0}
              onClick={handleDownloadCsv}
              className="min-h-[44px] rounded-md border px-4 text-sm font-semibold disabled:opacity-40"
              style={{ borderColor: 'var(--border-strong)' }}
            >
              Unduh Riwayat (.csv)
            </button>
            <button
              type="button"
              disabled={runs.length === 0}
              onClick={handleDownloadJson}
              className="min-h-[44px] rounded-md border px-4 text-sm font-semibold disabled:opacity-40"
              style={{ borderColor: 'var(--border-strong)' }}
            >
              Unduh Riwayat (.json)
            </button>
          </div>
        </div>

        <div className="overflow-x-auto rounded-md border" style={{ borderColor: 'var(--border-subtle)' }}>
          <table className="w-full text-left text-xs">
            <thead style={{ backgroundColor: 'var(--bg-recessed)' }}>
              <tr>
                <th className="px-3 py-2.5 font-semibold">ID Uji</th>
                <th className="px-3 py-2.5 font-semibold">Waktu</th>
                <th className="px-3 py-2.5 font-semibold">Skenario &amp; Pivot</th>
                <th className="px-3 py-2.5 font-semibold text-right">N</th>
                <th className="px-3 py-2.5 font-semibold">Rekursif (ms / Stack)</th>
                <th className="px-3 py-2.5 font-semibold">Iteratif (ms / Stack)</th>
              </tr>
            </thead>
            <tbody>
              {runs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center" style={{ color: 'var(--ink-secondary)' }}>
                    Belum ada eksperimen dijalankan. Jalankan pengujian di Benchmark Lab, atau langsung ekspor daftar Top-K Destinasi ke PDF di bawah ini.
                  </td>
                </tr>
              ) : (
                runs.map((r) => (
                  <tr key={r.runId} className="border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                    <td className="px-3 py-2 font-mono-tabular">{r.runId}</td>
                    <td className="px-3 py-2">{formatTimestampId(r.timestamp)}</td>
                    <td className="px-3 py-2">
                      {SCENARIO_LABELS[r.config.scenario]} ({PIVOT_LABELS[r.config.pivotStrategy]})
                    </td>
                    <td className="px-3 py-2 text-right font-mono-tabular">{formatInteger(r.recordCount)}</td>
                    <td className="px-3 py-2 font-mono-tabular">
                      {r.recursive.status === 'success'
                        ? `${formatMs(r.recursive.medianTimeMs, 2)} ms / ${formatInteger(r.recursive.maxStackDepth)}`
                        : `${STATUS_LABELS[r.recursive.status]} (depth ${formatInteger(r.recursive.maxStackDepth)})`}
                    </td>
                    <td className="px-3 py-2 font-mono-tabular">
                      {r.iterative.status === 'success'
                        ? `${formatMs(r.iterative.medianTimeMs, 2)} ms / ${formatInteger(r.iterative.maxStackDepth)}`
                        : STATUS_LABELS[r.iterative.status]}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Section 2: Two-Column PDF Export Studio */}
      <section
        aria-labelledby="pdf-studio-heading"
        className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
      >
        {/* Left Config */}
        <div
          className="lg:col-span-5 rounded-lg border p-5 space-y-4"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="border-b pb-3" style={{ borderColor: 'var(--border-subtle)' }}>
            <h2 id="pdf-studio-heading" className="font-display text-xl font-semibold">
              Konfigurasi Laporan PDF (.pdf)
            </h2>
            <p className="mt-1 text-xs" style={{ color: 'var(--ink-secondary)' }}>
              Dibuat 100% di browser menggunakan vektor teks tajam, pengulangan header otomatis, dan penomoran halaman.
            </p>
          </div>

          <div>
            <label htmlFor="pdf-type" className="block text-xs font-semibold mb-1">Jenis Laporan</label>
            <select
              id="pdf-type"
              value={options.reportType}
              onChange={(e) => {
                const rt = e.target.value as PdfReportType;
                setOptions((p) => ({
                  ...p,
                  reportType: rt,
                  orientation: rt === 'top_k' ? 'portrait' : 'landscape',
                }));
              }}
              className="w-full min-h-[44px] rounded-md border px-3 text-sm"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
            >
              <option value="benchmark_summary">Ringkasan Benchmark (Rekursif vs Iteratif)</option>
              <option value="batch_sweep">Laporan Batch Sweep (Kurva Skalabilitas N)</option>
              <option value="top_k">Daftar Top-K Destinasi Terurut</option>
            </select>
          </div>

          {options.reportType === 'top_k' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="pdf-topk" className="block text-xs font-semibold mb-1">Jumlah Peringkat (K)</label>
                <select
                  id="pdf-topk"
                  value={options.topKCount}
                  onChange={(e) => setOptions((p) => ({ ...p, topKCount: Number(e.target.value) as 10 | 20 | 50 }))}
                  className="w-full min-h-[44px] rounded-md border px-2.5 text-sm"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
                >
                  <option value={10}>Top 10</option>
                  <option value={20}>Top 20</option>
                  <option value={50}>Top 50</option>
                </select>
              </div>
              <div>
                <label htmlFor="pdf-topk-metric" className="block text-xs font-semibold mb-1">Dasar Peringkat</label>
                <select
                  id="pdf-topk-metric"
                  value={options.topKSortMetric}
                  onChange={(e) => setOptions((p) => ({ ...p, topKSortMetric: e.target.value as 'rating' | 'visit_count' }))}
                  className="w-full min-h-[44px] rounded-md border px-2.5 text-sm"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
                >
                  <option value="rating">Rating Destinasi</option>
                  <option value="visit_count" disabled={!dataset.hasRatings}>
                    Jumlah Kunjungan (visit_count)
                  </option>
                </select>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="pdf-paper" className="block text-xs font-semibold mb-1">Ukuran Kertas</label>
              <select
                id="pdf-paper"
                value={options.paperSize}
                onChange={(e) => setOptions((p) => ({ ...p, paperSize: e.target.value as PdfPaperSize }))}
                className="w-full min-h-[44px] rounded-md border px-2.5 text-sm"
                style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
              >
                <option value="a4">A4 (210 x 297 mm)</option>
                <option value="letter">Letter (8.5 x 11 in)</option>
              </select>
            </div>
            <div>
              <label htmlFor="pdf-orient" className="block text-xs font-semibold mb-1">Orientasi</label>
              <select
                id="pdf-orient"
                value={options.orientation}
                onChange={(e) => setOptions((p) => ({ ...p, orientation: e.target.value as PdfOrientation }))}
                className="w-full min-h-[44px] rounded-md border px-2.5 text-sm"
                style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
              >
                <option value="landscape">Landscape (Rekomendasi Tabel)</option>
                <option value="portrait">Portrait</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="pdf-title" className="block text-xs font-semibold mb-1">Judul Laporan</label>
            <input
              id="pdf-title"
              type="text"
              value={options.title}
              onChange={(e) => setOptions((p) => ({ ...p, title: e.target.value }))}
              className="w-full min-h-[44px] rounded-md border px-3 text-sm"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="pdf-subtitle" className="block text-xs font-semibold mb-1">Subjudul (Opsional)</label>
              <input
                id="pdf-subtitle"
                type="text"
                value={options.subtitle}
                onChange={(e) => setOptions((p) => ({ ...p, subtitle: e.target.value }))}
                className="w-full min-h-[44px] rounded-md border px-3 text-sm"
                style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
              />
            </div>
            <div>
              <label htmlFor="pdf-author" className="block text-xs font-semibold mb-1">Nama Penyusun (Opsional)</label>
              <input
                id="pdf-author"
                type="text"
                placeholder="Nama Mahasiswa / NIM"
                value={options.author}
                onChange={(e) => setOptions((p) => ({ ...p, author: e.target.value }))}
                className="w-full min-h-[44px] rounded-md border px-3 text-sm"
                style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="pdf-decimals" className="block text-xs font-semibold mb-1">Presisi Desimal (ms)</label>
              <select
                id="pdf-decimals"
                value={options.decimals}
                onChange={(e) => setOptions((p) => ({ ...p, decimals: Number(e.target.value) as 2 | 3 | 4 }))}
                className="w-full min-h-[44px] rounded-md border px-2.5 text-sm"
                style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
              >
                <option value={2}>2 angka (0,00)</option>
                <option value={3}>3 angka (0,000)</option>
                <option value={4}>4 angka (0,0000)</option>
              </select>
            </div>
            <div>
              <label htmlFor="pdf-sep" className="block text-xs font-semibold mb-1">Pemisah Ribuan</label>
              <select
                id="pdf-sep"
                value={options.thousandsSeparator}
                onChange={(e) => setOptions((p) => ({ ...p, thousandsSeparator: e.target.value as ThousandsSeparator }))}
                className="w-full min-h-[44px] rounded-md border px-2.5 text-sm"
                style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
              >
                <option value="id">Indonesia (1.000,50)</option>
                <option value="intl">Internasional (1,000.50)</option>
              </select>
            </div>
          </div>

          {options.reportType !== 'top_k' && (
            <label
              htmlFor="pdf-charts"
              className="flex items-center justify-between gap-3 rounded-md border p-3 min-h-[44px]"
              style={{ backgroundColor: 'var(--bg-recessed)', borderColor: 'var(--border-subtle)' }}
            >
              <span className="text-xs font-semibold">Sertakan Grafik Performa Resolusi Tinggi</span>
              <input
                id="pdf-charts"
                type="checkbox"
                checked={options.includeCharts}
                onChange={(e) => setOptions((p) => ({ ...p, includeCharts: e.target.checked }))}
              />
            </label>
          )}

          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={!generatedDoc}
              className="flex-1 inline-flex items-center justify-center gap-2 min-h-[44px] rounded-md px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-40"
              style={{ backgroundColor: 'var(--accent-teal)' }}
            >
              <PdfReportIcon />
              Unduh File .pdf
            </button>
            <button
              type="button"
              onClick={handlePrintPdf}
              disabled={!previewUrl}
              className="min-h-[44px] rounded-md border px-4 py-2.5 text-sm font-semibold disabled:opacity-40"
              style={{ borderColor: 'var(--border-strong)' }}
            >
              Cetak Langsung
            </button>
          </div>
        </div>

        {/* Right Live PDF Preview */}
        <div
          className="lg:col-span-7 rounded-lg border p-4 space-y-3"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">Pratinjau Langsung Dokumen PDF</h3>
            <span className="font-mono-tabular text-xs" style={{ color: 'var(--ink-secondary)' }}>
              {pageCount} Halaman | {options.paperSize.toUpperCase()} {options.orientation}
            </span>
          </div>

          {previewUrl ? (
            <iframe
              title="Pratinjau Dokumen PDF IndoTourism SortLab"
              src={previewUrl}
              className="w-full h-[640px] rounded border"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: '#FFFFFF' }}
            />
          ) : (
            <div className="h-[480px] flex items-center justify-center rounded border text-sm" style={{ borderColor: 'var(--border-subtle)', color: 'var(--ink-secondary)' }}>
              Menyiapkan pratinjau dokumen PDF...
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
