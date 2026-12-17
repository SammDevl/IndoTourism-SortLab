import React, { useMemo, useRef, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { DatasetState } from '../types/sortlab';
import { formatBytes, formatInteger } from '../utils/formatters';
import { UploadSheetIcon } from './Icons';

interface DatasetWorkspaceProps {
  dataset: DatasetState;
  isLoading: boolean;
  uploadError: string | null;
  onUploadFiles: (files: FileList | File[]) => void;
  onResetSession: () => void;
  onNavigateToBenchmark: () => void;
}

export const DatasetWorkspace: React.FC<DatasetWorkspaceProps> = ({
  dataset,
  isLoading,
  uploadError,
  onUploadFiles,
  onResetSession,
  onNavigateToBenchmark,
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCity, setSelectedCity] = useState('ALL');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [tableSortBy, setTableSortBy] = useState<'rating' | 'visit_count' | 'place_id'>('rating');
  const [tableSortDir, setTableSortDir] = useState<'desc' | 'asc'>('desc');
  const [page, setPage] = useState(1);
  const pageSize = 15;

  const fileInputRef = useRef<HTMLInputElement>(null);

  const hasAnyData = dataset.hasPlaces || dataset.hasRatings;

  const filteredDestinations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = dataset.destinations.filter((d) => {
      if (selectedCity !== 'ALL' && d.city !== selectedCity) return false;
      if (selectedCategory !== 'ALL' && d.category !== selectedCategory) return false;
      if (q && !d.placeName.toLowerCase().includes(q) && !String(d.placeId).includes(q)) {
        return false;
      }
      return true;
    });

    list.sort((a, b) => {
      const dir = tableSortDir === 'asc' ? 1 : -1;
      if (tableSortBy === 'visit_count') {
        if (a.visitCount !== b.visitCount) return (a.visitCount - b.visitCount) * dir;
      } else if (tableSortBy === 'rating') {
        if (a.rating !== b.rating) return (a.rating - b.rating) * dir;
      } else {
        if (a.placeId !== b.placeId) return (a.placeId - b.placeId) * dir;
      }
      return a.placeId - b.placeId;
    });
    return list;
  }, [dataset.destinations, searchQuery, selectedCity, selectedCategory, tableSortBy, tableSortDir]);

  const totalPages = Math.max(1, Math.ceil(filteredDestinations.length / pageSize));
  const clampedPage = Math.min(page, totalPages);
  const visibleRows = filteredDestinations.slice(
    (clampedPage - 1) * pageSize,
    clampedPage * pageSize
  );

  const ratingHistogram = useMemo(() => {
    const buckets = [
      { label: '< 3.0', count: 0 },
      { label: '3.0 - 3.4', count: 0 },
      { label: '3.5 - 3.9', count: 0 },
      { label: '4.0 - 4.4', count: 0 },
      { label: '4.5 - 5.0', count: 0 },
    ];
    for (const d of dataset.destinations) {
      if (d.rating < 3.0) buckets[0].count += 1;
      else if (d.rating < 3.5) buckets[1].count += 1;
      else if (d.rating < 4.0) buckets[2].count += 1;
      else if (d.rating < 4.5) buckets[3].count += 1;
      else buckets[4].count += 1;
    }
    return buckets;
  }, [dataset.destinations]);

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onUploadFiles(e.dataTransfer.files);
    }
  };

  return (
    <div className="space-y-8">
      {/* Section 1: Manual CSV Upload Gate / Manager */}
      <section aria-labelledby="upload-section-heading" className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className="rounded-lg border-2 border-dashed p-6 sm:p-8 transition-colors"
            style={{
              backgroundColor: isDragging ? 'var(--accent-teal-soft)' : 'var(--bg-surface)',
              borderColor: isDragging ? 'var(--accent-teal)' : 'var(--border-strong)',
            }}
          >
            <div className="flex flex-col sm:flex-row sm:items-start gap-4">
              <div
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md border"
                style={{
                  backgroundColor: 'var(--bg-recessed)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--brand-iterative)',
                }}
              >
                <UploadSheetIcon className="w-6 h-6" />
              </div>

              <div className="flex-1">
                <h1 id="upload-section-heading" className="font-display text-2xl font-semibold tracking-tight">
                  Unggah Dataset Uji (CSV Manual)
                </h1>
                <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
                  Seret dan lepaskan satu atau kedua berkas dari dataset <em>Indonesia Tourism Destination</em> (<code>tourism_with_id.csv</code> dan/atau <code>tourism_rating.csv</code>). Seluruh pemrosesan berjalan 100% lokal di browser Anda tanpa mengirim data ke server.
                </p>

                <div className="mt-5 flex flex-wrap items-center gap-3">
                  <input
                    ref={fileInputRef}
                    id="csv-file-input"
                    type="file"
                    accept=".csv,text/csv"
                    multiple
                    className="sr-only"
                    onChange={(e) => {
                      if (e.target.files && e.target.files.length > 0) {
                        onUploadFiles(e.target.files);
                        e.target.value = '';
                      }
                    }}
                  />
                  <button
                    type="button"
                    disabled={isLoading}
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[44px] rounded-md px-5 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                    style={{ backgroundColor: 'var(--brand-iterative)' }}
                  >
                    {isLoading ? 'Memproses CSV...' : 'Pilih Berkas CSV dari Komputer'}
                  </button>

                  {hasAnyData && (
                    <button
                      type="button"
                      onClick={onNavigateToBenchmark}
                      className="min-h-[44px] rounded-md px-5 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90"
                      style={{ backgroundColor: 'var(--accent-teal)' }}
                    >
                      Mulai Benchmark
                    </button>
                  )}

                  {hasAnyData && (
                    <button
                      type="button"
                      onClick={onResetSession}
                      className="min-h-[44px] rounded-md border px-4 py-2.5 text-sm font-medium transition-colors"
                      style={{
                        borderColor: 'var(--border-strong)',
                        color: 'var(--ink-secondary)',
                      }}
                    >
                      Ganti Dataset / Reset Sesi
                    </button>
                  )}
                </div>

                {uploadError && (
                  <div
                    role="alert"
                    className="mt-4 rounded-md border px-4 py-3 text-sm font-medium"
                    style={{
                      backgroundColor: 'var(--status-danger-bg)',
                      borderColor: 'var(--status-danger)',
                      color: 'var(--status-danger)',
                    }}
                  >
                    {uploadError}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Dual-File Detection & Quality Card */}
        <div
          className="lg:col-span-5 rounded-lg border p-5 space-y-4"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <h2 className="font-display text-lg font-semibold">
            Status Berkas &amp; Kualitas Parsing
          </h2>

          <div className="space-y-3">
            {/* Master Places Card */}
            <div
              className="rounded-md border p-3.5"
              style={{
                backgroundColor: dataset.hasPlaces ? 'var(--accent-teal-soft)' : 'var(--bg-recessed)',
                borderColor: dataset.hasPlaces ? 'var(--accent-teal)' : 'var(--border-subtle)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold">1. Master Destinasi (tourism_with_id)</span>
                <span
                  className="rounded px-2 py-0.5 text-xs font-semibold"
                  style={{
                    backgroundColor: dataset.hasPlaces ? 'var(--status-ok-bg)' : 'var(--bg-surface)',
                    color: dataset.hasPlaces ? 'var(--status-ok)' : 'var(--ink-secondary)',
                  }}
                >
                  {dataset.hasPlaces ? 'Terpasang' : 'Belum Diunggah'}
                </span>
              </div>
              {dataset.placesStats ? (
                <div className="mt-2 text-xs space-y-1" style={{ color: 'var(--ink-secondary)' }}>
                  <p className="font-mono-tabular">
                    {dataset.placesStats.fileName} ({formatBytes(dataset.placesStats.fileSizeBytes)}, sep: &quot;{dataset.placesStats.delimiter}&quot;{dataset.placesStats.hadUtf8Bom ? ', UTF-8 BOM dibersihkan' : ''})
                  </p>
                  <p>
                    Baris valid: <strong className="font-mono-tabular">{formatInteger(dataset.placesStats.validRows)}</strong> | Dilewati: <strong className="font-mono-tabular">{formatInteger(dataset.placesStats.skippedRows)}</strong>
                  </p>
                  {dataset.placesStats.sampleWarnings.length > 0 && (
                    <p style={{ color: 'var(--status-warn)' }}>
                      Catatan: {dataset.placesStats.sampleWarnings[0]}
                    </p>
                  )}
                </div>
              ) : (
                <p className="mt-1.5 text-xs" style={{ color: 'var(--ink-secondary)' }}>
                  Menyediakan kolom Place_Id, Place_Name, City, Category, dan Rating master.
                </p>
              )}
            </div>

            {/* Ratings Log Card */}
            <div
              className="rounded-md border p-3.5"
              style={{
                backgroundColor: dataset.hasRatings ? 'var(--accent-teal-soft)' : 'var(--bg-recessed)',
                borderColor: dataset.hasRatings ? 'var(--accent-teal)' : 'var(--border-subtle)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold">2. Log Kunjungan (tourism_rating)</span>
                <span
                  className="rounded px-2 py-0.5 text-xs font-semibold"
                  style={{
                    backgroundColor: dataset.hasRatings ? 'var(--status-ok-bg)' : 'var(--bg-surface)',
                    color: dataset.hasRatings ? 'var(--status-ok)' : 'var(--ink-secondary)',
                  }}
                >
                  {dataset.hasRatings ? 'Terpasang' : 'Belum Diunggah'}
                </span>
              </div>
              {dataset.ratingsStats ? (
                <div className="mt-2 text-xs space-y-1" style={{ color: 'var(--ink-secondary)' }}>
                  <p className="font-mono-tabular">
                    {dataset.ratingsStats.fileName} ({formatBytes(dataset.ratingsStats.fileSizeBytes)}, sep: &quot;{dataset.ratingsStats.delimiter}&quot;{dataset.ratingsStats.hadUtf8Bom ? ', UTF-8 BOM dibersihkan' : ''})
                  </p>
                  <p>
                    Baris valid: <strong className="font-mono-tabular">{formatInteger(dataset.ratingsStats.validRows)}</strong> | Dilewati: <strong className="font-mono-tabular">{formatInteger(dataset.ratingsStats.skippedRows)}</strong>
                  </p>
                </div>
              ) : (
                <p className="mt-1.5 text-xs" style={{ color: 'var(--ink-secondary)' }}>
                  Mengaktifkan metrik <code className="font-mono-tabular">visit_count</code> (agregasi frekuensi Place_Id) dan uji baris mentah.
                </p>
              )}
            </div>
          </div>

          {dataset.hasPlaces && !dataset.hasRatings && (
            <p className="rounded-md border px-3 py-2 text-xs" style={{ backgroundColor: 'var(--status-warn-bg)', borderColor: 'var(--status-warn)', color: 'var(--status-warn)' }}>
              Mode Parsial Aktif: Unggah <code>tourism_rating.csv</code> untuk mengaktifkan metrik kunjungan (<code>visit_count</code>) dan pengujian log mentah.
            </p>
          )}
          {!dataset.hasPlaces && dataset.hasRatings && (
            <p className="rounded-md border px-3 py-2 text-xs" style={{ backgroundColor: 'var(--status-warn-bg)', borderColor: 'var(--status-warn)', color: 'var(--status-warn)' }}>
              Mode Parsial Aktif: Nama destinasi ditampilkan sebagai <code>Place #ID</code> hingga <code>tourism_with_id.csv</code> diunggah.
            </p>
          )}
        </div>
      </section>

      {/* Section 2: Dataset Overview & Destination Explorer (when data loaded) */}
      {hasAnyData ? (
        <section aria-labelledby="explorer-heading" className="space-y-6">
          {/* Summary Strip + Histogram */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 grid grid-cols-2 gap-4">
              <div className="rounded-lg border p-4" style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
                <span className="text-xs font-medium" style={{ color: 'var(--ink-secondary)' }}>Total Destinasi Unik</span>
                <p className="mt-1 font-mono-tabular text-2xl font-semibold">
                  {formatInteger(dataset.destinations.length)}
                </p>
              </div>
              <div className="rounded-lg border p-4" style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
                <span className="text-xs font-medium" style={{ color: 'var(--ink-secondary)' }}>Baris Log Kunjungan</span>
                <p className="mt-1 font-mono-tabular text-2xl font-semibold">
                  {dataset.hasRatings ? formatInteger(dataset.rawRatings.length) : '0 (N/A)'}
                </p>
              </div>
              <div className="rounded-lg border p-4" style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
                <span className="text-xs font-medium" style={{ color: 'var(--ink-secondary)' }}>Cakupan Kota</span>
                <p className="mt-1 font-mono-tabular text-2xl font-semibold">
                  {dataset.hasPlaces ? formatInteger(dataset.cities.length) : '-'}
                </p>
              </div>
              <div className="rounded-lg border p-4" style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
                <span className="text-xs font-medium" style={{ color: 'var(--ink-secondary)' }}>Kategori Wisata</span>
                <p className="mt-1 font-mono-tabular text-2xl font-semibold">
                  {dataset.hasPlaces ? formatInteger(dataset.categories.length) : '-'}
                </p>
              </div>
            </div>

            <div className="lg:col-span-7 rounded-lg border p-4" style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
              <h2 className="text-sm font-semibold mb-3">Distribusi Rating Destinasi</h2>
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={ratingHistogram} margin={{ top: 4, right: 12, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                    <XAxis dataKey="label" tick={{ fill: 'var(--ink-secondary)', fontSize: 12 }} />
                    <YAxis tick={{ fill: 'var(--ink-secondary)', fontSize: 12 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-strong)',
                        color: 'var(--ink-primary)',
                      }}
                    />
                    <Bar dataKey="count" name="Jumlah Destinasi" fill="var(--brand-iterative)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Filter & Table */}
          <div className="rounded-lg border p-5 space-y-4" style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <h2 id="explorer-heading" className="font-display text-xl font-semibold">
                  Eksplorasi &amp; Peringkat Destinasi Wisata
                </h2>
                <p className="text-xs mt-1" style={{ color: 'var(--ink-secondary)' }}>
                  Catatan metodologi: <code>visit_count</code> adalah frekuensi kemunculan <code>Place_Id</code> pada <code>tourism_rating.csv</code> sebagai proksi jumlah kunjungan tercatat.
                </p>
              </div>
              <span className="text-xs font-mono-tabular" style={{ color: 'var(--ink-secondary)' }}>
                Menampilkan {formatInteger(filteredDestinations.length)} dari {formatInteger(dataset.destinations.length)} destinasi
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div className="lg:col-span-2">
                <label htmlFor="dest-search" className="block text-xs font-semibold mb-1">
                  Cari Nama Destinasi / ID
                </label>
                <input
                  id="dest-search"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Contoh: Borobudur, Kuta, atau ID..."
                  className="w-full min-h-[44px] rounded-md border px-3 text-sm"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
                />
              </div>

              <div>
                <label htmlFor="filter-city" className="block text-xs font-semibold mb-1">
                  Filter Kota
                </label>
                <select
                  id="filter-city"
                  value={selectedCity}
                  disabled={!dataset.hasPlaces}
                  onChange={(e) => {
                    setSelectedCity(e.target.value);
                    setPage(1);
                  }}
                  className="w-full min-h-[44px] rounded-md border px-3 text-sm"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
                >
                  <option value="ALL">Semua Kota</option>
                  {dataset.cities.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="filter-category" className="block text-xs font-semibold mb-1">
                  Filter Kategori
                </label>
                <select
                  id="filter-category"
                  value={selectedCategory}
                  disabled={!dataset.hasPlaces}
                  onChange={(e) => {
                    setSelectedCategory(e.target.value);
                    setPage(1);
                  }}
                  className="w-full min-h-[44px] rounded-md border px-3 text-sm"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
                >
                  <option value="ALL">Semua Kategori</option>
                  {dataset.categories.map((cat) => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="table-sort" className="block text-xs font-semibold mb-1">
                  Urutkan Tabel
                </label>
                <div className="flex gap-1.5">
                  <select
                    id="table-sort"
                    value={tableSortBy}
                    onChange={(e) => setTableSortBy(e.target.value as 'rating' | 'visit_count' | 'place_id')}
                    className="flex-1 min-h-[44px] rounded-md border px-2.5 text-sm"
                    style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
                  >
                    <option value="rating">Rating</option>
                    <option value="visit_count" disabled={!dataset.hasRatings}>Kunjungan</option>
                    <option value="place_id">Place ID</option>
                  </select>
                  <button
                    type="button"
                    aria-label="Ubah arah urut tabel"
                    onClick={() => setTableSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))}
                    className="min-h-[44px] min-w-[44px] rounded-md border px-2.5 text-xs font-mono-tabular font-semibold"
                    style={{ backgroundColor: 'var(--bg-recessed)', borderColor: 'var(--border-strong)' }}
                  >
                    {tableSortDir === 'desc' ? 'DESC' : 'ASC'}
                  </button>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto rounded-md border" style={{ borderColor: 'var(--border-subtle)' }}>
              <table className="w-full text-left text-sm">
                <thead style={{ backgroundColor: 'var(--bg-recessed)' }}>
                  <tr>
                    <th className="px-3 py-2.5 font-semibold">ID</th>
                    <th className="px-3 py-2.5 font-semibold">Nama Destinasi</th>
                    <th className="px-3 py-2.5 font-semibold">Kota</th>
                    <th className="px-3 py-2.5 font-semibold">Kategori</th>
                    <th className="px-3 py-2.5 font-semibold text-right">Rating Master</th>
                    <th className="px-3 py-2.5 font-semibold text-right">Rata-rata Ulasan</th>
                    <th className="px-3 py-2.5 font-semibold text-right">visit_count</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleRows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-sm" style={{ color: 'var(--ink-secondary)' }}>
                        Tidak ada destinasi yang cocok dengan filter pencarian saat ini.
                      </td>
                    </tr>
                  ) : (
                    visibleRows.map((d) => (
                      <tr key={d.placeId} className="border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                        <td className="px-3 py-2.5 font-mono-tabular text-xs">{d.placeId}</td>
                        <td className="px-3 py-2.5 font-medium">{d.placeName}</td>
                        <td className="px-3 py-2.5" style={{ color: 'var(--ink-secondary)' }}>{d.city}</td>
                        <td className="px-3 py-2.5" style={{ color: 'var(--ink-secondary)' }}>{d.category}</td>
                        <td className="px-3 py-2.5 text-right font-mono-tabular">{d.rating.toFixed(2)}</td>
                        <td className="px-3 py-2.5 text-right font-mono-tabular">
                          {d.avgUserRating !== null ? d.avgUserRating.toFixed(2) : '-'}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-tabular font-semibold">
                          {dataset.hasRatings ? formatInteger(d.visitCount) : '-'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div className="flex items-center justify-between pt-2">
                <span className="text-xs font-mono-tabular" style={{ color: 'var(--ink-secondary)' }}>
                  Halaman {clampedPage} dari {totalPages}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={clampedPage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="min-h-[44px] rounded-md border px-3.5 text-sm font-medium disabled:opacity-40"
                    style={{ borderColor: 'var(--border-strong)' }}
                  >
                    Sebelumnya
                  </button>
                  <button
                    type="button"
                    disabled={clampedPage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="min-h-[44px] rounded-md border px-3.5 text-sm font-medium disabled:opacity-40"
                    style={{ borderColor: 'var(--border-strong)' }}
                  >
                    Berikutnya
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>
      ) : (
        <section
          className="rounded-lg border p-6 text-center"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <p className="text-sm font-medium">
            Belum ada berkas dataset yang dimuat.
          </p>
          <p className="mt-1 text-xs" style={{ color: 'var(--ink-secondary)' }}>
            Unggah minimal satu berkas CSV (<code>tourism_with_id.csv</code> atau <code>tourism_rating.csv</code>) di area di atas untuk membuka Benchmark Lab, Visualizer Stack, dan Ekspor PDF.
          </p>
        </section>
      )}
    </div>
  );
};
