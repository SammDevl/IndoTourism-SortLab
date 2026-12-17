import React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  AlgorithmRunResult,
  BatchSweepPoint,
  BenchmarkConfig,
  BenchmarkRun,
  DatasetState,
  PartitionScheme,
  PivotStrategy,
  ScenarioType,
  SortKey,
  SortOrder,
  SortTarget,
  TieBreaker,
} from '../types/sortlab';
import {
  formatInteger,
  formatMs,
  PARTITION_LABELS,
  PIVOT_LABELS,
  SCENARIO_LABELS,
  SORT_KEY_LABELS,
  STATUS_LABELS,
} from '../utils/formatters';
import { PdfReportIcon } from './Icons';

interface BenchmarkLabProps {
  dataset: DatasetState;
  config: BenchmarkConfig;
  onChangeConfig: (next: BenchmarkConfig) => void;
  isRunning: boolean;
  runningStage: string;
  sweepProgress: { completed: number; total: number } | null;
  latestRun: BenchmarkRun | null;
  runs: BenchmarkRun[];
  sweepPoints: BatchSweepPoint[];
  workerError: string | null;
  onRunSingle: () => void;
  onRunBatchSweep: () => void;
  onAbort: () => void;
  onOpenPdfModal: (defaultType: 'benchmark_summary' | 'batch_sweep') => void;
}

const SCALING_PRESETS = [1000, 5000, 10000, 25000, 50000];

const StatusPill: React.FC<{ status: AlgorithmRunResult['status'] }> = ({ status }) => {
  const styles =
    status === 'success'
      ? { bg: 'var(--status-ok-bg)', fg: 'var(--status-ok)' }
      : { bg: 'var(--status-danger-bg)', fg: 'var(--status-danger)' };

  return (
    <span
      className="inline-flex items-center rounded px-2 py-0.5 text-xs font-semibold"
      style={{ backgroundColor: styles.bg, color: styles.fg }}
    >
      {STATUS_LABELS[status]}
    </span>
  );
};

export const BenchmarkLab: React.FC<BenchmarkLabProps> = ({
  dataset,
  config,
  onChangeConfig,
  isRunning,
  runningStage,
  sweepProgress,
  latestRun,
  runs,
  sweepPoints,
  workerError,
  onRunSingle,
  onRunBatchSweep,
  onAbort,
  onOpenPdfModal,
}) => {
  const update = <K extends keyof BenchmarkConfig>(key: K, value: BenchmarkConfig[K]) => {
    onChangeConfig({ ...config, [key]: value });
  };

  const effectiveSize = config.useSyntheticScaling
    ? config.targetSize
    : config.target === 'raw_ratings'
    ? dataset.rawRatings.length
    : dataset.destinations.length;

  const isWorstCaseRisk =
    (config.scenario === 'already_sorted_asc' ||
      config.scenario === 'reverse_sorted' ||
      config.scenario === 'nearly_sorted') &&
    (config.pivotStrategy === 'first' || config.pivotStrategy === 'last') &&
    effectiveSize >= 5000;

  const comparisonChartData = runs
    .slice(0, 8)
    .reverse()
    .map((r, idx) => ({
      name: `#${runs.length - Math.min(runs.length, 8) + idx + 1} ${SCENARIO_LABELS[r.config.scenario].split(' ')[0]}`,
      Rekursif: r.recursive.medianTimeMs !== null ? Number(r.recursive.medianTimeMs.toFixed(2)) : 0,
      Iteratif: r.iterative.medianTimeMs !== null ? Number(r.iterative.medianTimeMs.toFixed(2)) : 0,
      stackRek: r.recursive.maxStackDepth,
      stackIter: r.iterative.maxStackDepth,
    }));

  const sweepChartData = sweepPoints.map((pt) => ({
    label: `N=${pt.size}`,
    size: pt.size,
    RekursifMs: pt.recursiveTimeMs !== null ? Number(pt.recursiveTimeMs.toFixed(2)) : null,
    IteratifMs: pt.iterativeTimeMs !== null ? Number(pt.iterativeTimeMs.toFixed(2)) : null,
    RekursifStack: pt.recursiveStackDepth,
    IteratifStack: pt.iterativeStackDepth,
  }));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Config Rail */}
      <aside
        aria-label="Konfigurasi Benchmark"
        className="lg:col-span-4 rounded-lg border p-5 space-y-5 lg:sticky lg:top-20"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="border-b pb-3" style={{ borderColor: 'var(--border-subtle)' }}>
          <h1 className="font-display text-xl font-semibold">Parameter Eksperimen</h1>
          <p className="mt-1 text-xs" style={{ color: 'var(--ink-secondary)' }}>
            Kedua algoritma menerima salinan array identik di dalam Web Worker terpisah.
          </p>
        </div>

        {/* Data Target & Sort Key */}
        <div className="space-y-3">
          <div>
            <label htmlFor="cfg-target" className="block text-xs font-semibold mb-1">
              Target Struktur Data
            </label>
            <select
              id="cfg-target"
              value={config.target}
              onChange={(e) => {
                const nextTarget = e.target.value as SortTarget;
                onChangeConfig({
                  ...config,
                  target: nextTarget,
                  sortKey:
                    nextTarget === 'raw_ratings'
                      ? 'raw_visit_rating'
                      : dataset.hasPlaces
                      ? 'dest_rating'
                      : 'visit_count',
                });
              }}
              className="w-full min-h-[44px] rounded-md border px-3 text-sm"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
            >
              <option value="destinations">
                Destinasi Agregat ({formatInteger(dataset.destinations.length)} baris)
              </option>
              <option value="raw_ratings" disabled={!dataset.hasRatings}>
                Log Kunjungan Mentah ({dataset.hasRatings ? `${formatInteger(dataset.rawRatings.length)} baris` : 'Butuh tourism_rating.csv'})
              </option>
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="cfg-sortkey" className="block text-xs font-semibold mb-1">
                Atribut Pengurutan
              </label>
              <select
                id="cfg-sortkey"
                value={config.sortKey}
                onChange={(e) => update('sortKey', e.target.value as SortKey)}
                className="w-full min-h-[44px] rounded-md border px-2.5 text-sm"
                style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
              >
                {config.target === 'destinations' ? (
                  <>
                    <option value="dest_rating" disabled={!dataset.hasPlaces}>
                      Rating Destinasi
                    </option>
                    <option value="avg_user_rating" disabled={!dataset.hasRatings}>
                      Rata-rata Rating Ulasan
                    </option>
                    <option value="visit_count" disabled={!dataset.hasRatings}>
                      Jumlah Kunjungan (visit_count)
                    </option>
                    <option value="place_id">Place ID</option>
                  </>
                ) : (
                  <>
                    <option value="raw_visit_rating">Place_Ratings</option>
                    <option value="place_id">Place ID</option>
                  </>
                )}
              </select>
            </div>

            <div>
              <label htmlFor="cfg-order" className="block text-xs font-semibold mb-1">
                Arah Urutan
              </label>
              <select
                id="cfg-order"
                value={config.sortOrder}
                onChange={(e) => update('sortOrder', e.target.value as SortOrder)}
                className="w-full min-h-[44px] rounded-md border px-2.5 text-sm"
                style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
              >
                <option value="desc">Menurun (Descending)</option>
                <option value="asc">Menaik (Ascending)</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="cfg-tiebreaker" className="block text-xs font-semibold mb-1">
              Kunci Tie-Breaker (Saat Nilai Sama)
            </label>
            <select
              id="cfg-tiebreaker"
              value={config.tieBreaker}
              onChange={(e) => update('tieBreaker', e.target.value as TieBreaker)}
              className="w-full min-h-[44px] rounded-md border px-3 text-sm"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
            >
              <option value="place_id_asc">Place_Id Terkecil</option>
              <option value="visit_count_desc" disabled={!dataset.hasRatings}>
                Jumlah Kunjungan Tertinggi
              </option>
              <option value="rating_desc">Rating Tertinggi</option>
              <option value="none">Tanpa Tie-Breaker</option>
            </select>
          </div>
        </div>

        {/* Scaling & Scenario */}
        <div className="space-y-3 border-t pt-4" style={{ borderColor: 'var(--border-subtle)' }}>
          <label
            htmlFor="cfg-scaling"
            className="flex items-center justify-between gap-3 rounded-md border p-3 min-h-[44px]"
            style={{ backgroundColor: 'var(--bg-recessed)', borderColor: 'var(--border-subtle)' }}
          >
            <span className="text-xs font-semibold">Mode Stress-Test Scaling (N Sintetis)</span>
            <input
              id="cfg-scaling"
              type="checkbox"
              checked={config.useSyntheticScaling}
              onChange={(e) => update('useSyntheticScaling', e.target.checked)}
            />
          </label>

          {config.useSyntheticScaling && (
            <div>
              <span className="block text-xs font-semibold mb-1.5">
                Pilih Ukuran N: <span className="font-mono-tabular">{formatInteger(config.targetSize)}</span>
              </span>
              <div className="flex flex-wrap gap-1.5">
                {SCALING_PRESETS.map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => update('targetSize', n)}
                    className="min-h-[38px] rounded border px-2.5 text-xs font-mono-tabular font-semibold"
                    style={{
                      backgroundColor: config.targetSize === n ? 'var(--brand-iterative)' : 'var(--bg-canvas)',
                      borderColor: config.targetSize === n ? 'var(--brand-iterative)' : 'var(--border-strong)',
                      color: config.targetSize === n ? '#FFFFFF' : 'var(--ink-primary)',
                    }}
                  >
                    {formatInteger(n)}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <label htmlFor="cfg-scenario" className="block text-xs font-semibold mb-1">
              Skenario Distribusi Data
            </label>
            <select
              id="cfg-scenario"
              value={config.scenario}
              onChange={(e) => update('scenario', e.target.value as ScenarioType)}
              className="w-full min-h-[44px] rounded-md border px-3 text-sm"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
            >
              {(Object.keys(SCENARIO_LABELS) as ScenarioType[]).map((key) => (
                <option key={key} value={key}>{SCENARIO_LABELS[key]}</option>
              ))}
            </select>
          </div>

          {config.scenario === 'nearly_sorted' && (
            <div>
              <label htmlFor="cfg-perturbation" className="block text-xs font-semibold mb-1">
                Persentase Gangguan Swap: <span className="font-mono-tabular">{config.perturbationPct}%</span>
              </label>
              <input
                id="cfg-perturbation"
                type="range"
                min={1}
                max={30}
                value={config.perturbationPct}
                onChange={(e) => update('perturbationPct', Number(e.target.value))}
                className="w-full"
              />
            </div>
          )}
        </div>

        {/* Pivot, Partition & Stack Opt */}
        <div className="space-y-3 border-t pt-4" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="cfg-pivot" className="block text-xs font-semibold mb-1">
                Strategi Pivot
              </label>
              <select
                id="cfg-pivot"
                value={config.pivotStrategy}
                onChange={(e) => update('pivotStrategy', e.target.value as PivotStrategy)}
                className="w-full min-h-[44px] rounded-md border px-2.5 text-sm"
                style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
              >
                {(Object.keys(PIVOT_LABELS) as PivotStrategy[]).map((p) => (
                  <option key={p} value={p}>{PIVOT_LABELS[p]}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="cfg-partition" className="block text-xs font-semibold mb-1">
                Skema Partisi
              </label>
              <select
                id="cfg-partition"
                value={config.partitionScheme}
                onChange={(e) => update('partitionScheme', e.target.value as PartitionScheme)}
                className="w-full min-h-[44px] rounded-md border px-2.5 text-sm"
                style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
              >
                {(Object.keys(PARTITION_LABELS) as PartitionScheme[]).map((s) => (
                  <option key={s} value={s}>{PARTITION_LABELS[s]}</option>
                ))}
              </select>
            </div>
          </div>

          <label
            htmlFor="cfg-smaller-first"
            className="flex items-start gap-3 rounded-md border p-3"
            style={{ backgroundColor: 'var(--bg-recessed)', borderColor: 'var(--border-subtle)' }}
          >
            <input
              id="cfg-smaller-first"
              type="checkbox"
              checked={config.smallerFirstOptimization}
              onChange={(e) => update('smallerFirstOptimization', e.target.checked)}
              className="mt-1"
            />
            <span className="text-xs leading-relaxed">
              <strong className="block">Optimasi Stack Iteratif: Smaller-Side First</strong>
              Dorong partisi terbesar lebih dulu agar kedalaman explicit stack terjaga di O(log n).
            </span>
          </label>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label htmlFor="cfg-seed" className="block text-xs font-semibold mb-1">Seed</label>
              <input
                id="cfg-seed"
                type="number"
                value={config.seed}
                onChange={(e) => update('seed', Number(e.target.value) || 1)}
                className="w-full min-h-[44px] rounded-md border px-2.5 text-xs font-mono-tabular"
                style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
              />
            </div>
            <div>
              <label htmlFor="cfg-trials" className="block text-xs font-semibold mb-1">Trials</label>
              <input
                id="cfg-trials"
                type="number"
                min={1}
                max={10}
                value={config.trials}
                onChange={(e) => update('trials', Math.max(1, Math.min(10, Number(e.target.value) || 1)))}
                className="w-full min-h-[44px] rounded-md border px-2.5 text-xs font-mono-tabular"
                style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
              />
            </div>
            <div>
              <label htmlFor="cfg-warmup" className="block text-xs font-semibold mb-1">Warm-up</label>
              <input
                id="cfg-warmup"
                type="number"
                min={0}
                max={3}
                value={config.warmupRuns}
                onChange={(e) => update('warmupRuns', Math.max(0, Math.min(3, Number(e.target.value) || 0)))}
                className="w-full min-h-[44px] rounded-md border px-2.5 text-xs font-mono-tabular"
                style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
              />
            </div>
          </div>
        </div>

        {isWorstCaseRisk && (
          <div
            role="note"
            className="rounded-md border p-3 text-xs leading-relaxed"
            style={{
              backgroundColor: 'var(--status-warn-bg)',
              borderColor: 'var(--status-warn)',
              color: 'var(--status-warn)',
            }}
          >
            <strong>Peringatan Kasus Terburuk O(n^2):</strong> Pivot ujung (First/Last) pada data terurut ukuran besar berisiko memicu <em>Stack Overflow</em> pada varian Rekursif dan waktu eksekusi lambat (dilindungi timeout {config.timeoutMs / 1000} detik).
          </div>
        )}

        <div className="space-y-2.5 pt-2">
          {isRunning ? (
            <button
              type="button"
              onClick={onAbort}
              className="w-full min-h-[44px] rounded-md px-4 py-2.5 text-sm font-semibold text-white"
              style={{ backgroundColor: 'var(--status-danger)' }}
            >
              Batalkan Benchmark (Terminate Worker)
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onRunSingle}
                className="w-full min-h-[44px] rounded-md px-4 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90"
                style={{ backgroundColor: 'var(--accent-teal)' }}
              >
                Jalankan Benchmark (N = {formatInteger(effectiveSize)})
              </button>
              <button
                type="button"
                onClick={onRunBatchSweep}
                className="w-full min-h-[44px] rounded-md border px-4 py-2.5 text-sm font-semibold transition-colors"
                style={{
                  borderColor: 'var(--brand-iterative)',
                  color: 'var(--brand-iterative)',
                  backgroundColor: 'var(--brand-iterative-soft)',
                }}
              >
                Jalankan Batch Sweep (1.000 s.d. 15.000)
              </button>
            </>
          )}
        </div>
      </aside>

      {/* Right Results Observatory */}
      <div className="lg:col-span-8 space-y-6">
        {isRunning && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-lg border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            style={{ backgroundColor: 'var(--accent-teal-soft)', borderColor: 'var(--accent-teal)' }}
          >
            <div>
              <p className="text-sm font-semibold">Komputasi Web Worker Sedang Berjalan</p>
              <p className="text-xs mt-0.5" style={{ color: 'var(--ink-secondary)' }}>
                {runningStage}
                {sweepProgress ? ` (${sweepProgress.completed}/${sweepProgress.total} titik sweep)` : ''}
              </p>
            </div>
            <span className="font-mono-tabular text-xs font-semibold px-2.5 py-1 rounded" style={{ backgroundColor: 'var(--bg-surface)' }}>
              UI Tetap Responsif
            </span>
          </div>
        )}

        {workerError && (
          <div
            role="alert"
            className="rounded-lg border p-4 text-sm font-medium"
            style={{
              backgroundColor: 'var(--status-danger-bg)',
              borderColor: 'var(--status-danger)',
              color: 'var(--status-danger)',
            }}
          >
            {workerError}
          </div>
        )}

        {/* Latest Run Side-by-Side KPI Comparison */}
        {latestRun ? (
          <section aria-labelledby="latest-run-heading" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 id="latest-run-heading" className="font-display text-xl font-semibold">
                  Hasil Uji Terakhir ({latestRun.runId})
                </h2>
                <p className="text-xs mt-0.5" style={{ color: 'var(--ink-secondary)' }}>
                  {SCENARIO_LABELS[latestRun.config.scenario]} | {PIVOT_LABELS[latestRun.config.pivotStrategy]} | {PARTITION_LABELS[latestRun.config.partitionScheme]} | N = <span className="font-mono-tabular font-semibold">{formatInteger(latestRun.recordCount)}</span> | Kunci: {SORT_KEY_LABELS[latestRun.config.sortKey]}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenPdfModal('benchmark_summary')}
                className="inline-flex items-center gap-2 min-h-[44px] rounded-md px-4 py-2 text-sm font-semibold text-white"
                style={{ backgroundColor: 'var(--ink-primary)', color: 'var(--bg-canvas)' }}
              >
                <PdfReportIcon />
                Ekspor PDF (.pdf)
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Recursive Card */}
              <div
                className="rounded-lg border p-5 space-y-3"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  borderTopWidth: '3px',
                  borderTopColor: 'var(--brand-recursive)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-semibold" style={{ color: 'var(--brand-recursive)' }}>
                    Quick Sort Rekursif (Call Stack)
                  </h3>
                  <StatusPill status={latestRun.recursive.status} />
                </div>

                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div>
                    <span className="text-xs" style={{ color: 'var(--ink-secondary)' }}>Waktu Median</span>
                    <p className="font-mono-tabular text-2xl font-semibold">
                      {latestRun.recursive.medianTimeMs !== null
                        ? `${formatMs(latestRun.recursive.medianTimeMs, 2)} ms`
                        : 'Gagal'}
                    </p>
                  </div>
                  <div>
                    <span className="text-xs" style={{ color: 'var(--ink-secondary)' }}>Max Stack Depth</span>
                    <p className="font-mono-tabular text-2xl font-semibold">
                      {formatInteger(latestRun.recursive.maxStackDepth)}
                    </p>
                  </div>
                  <div>
                    <span className="text-xs" style={{ color: 'var(--ink-secondary)' }}>Perbandingan</span>
                    <p className="font-mono-tabular text-sm font-semibold">
                      {formatInteger(latestRun.recursive.comparisons)}
                    </p>
                  </div>
                  <div>
                    <span className="text-xs" style={{ color: 'var(--ink-secondary)' }}>Pertukaran (Swaps)</span>
                    <p className="font-mono-tabular text-sm font-semibold">
                      {formatInteger(latestRun.recursive.swaps)}
                    </p>
                  </div>
                </div>

                <div className="pt-2 border-t text-xs flex items-center justify-between" style={{ borderColor: 'var(--border-subtle)' }}>
                  <span>Validator Output:</span>
                  <span className="font-semibold" style={{ color: latestRun.recursive.isSortedVerified ? 'var(--status-ok)' : 'var(--status-danger)' }}>
                    {latestRun.recursive.isSortedVerified ? 'Monoton & Multiset Utuh' : latestRun.recursive.errorMessage ?? 'Tidak Terverifikasi'}
                  </span>
                </div>
              </div>

              {/* Iterative Card */}
              <div
                className="rounded-lg border p-5 space-y-3"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  borderTopWidth: '3px',
                  borderTopColor: 'var(--brand-iterative)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-semibold" style={{ color: 'var(--brand-iterative)' }}>
                    Quick Sort Iteratif (Explicit Stack)
                  </h3>
                  <StatusPill status={latestRun.iterative.status} />
                </div>

                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div>
                    <span className="text-xs" style={{ color: 'var(--ink-secondary)' }}>Waktu Median</span>
                    <p className="font-mono-tabular text-2xl font-semibold">
                      {latestRun.iterative.medianTimeMs !== null
                        ? `${formatMs(latestRun.iterative.medianTimeMs, 2)} ms`
                        : 'Gagal'}
                    </p>
                  </div>
                  <div>
                    <span className="text-xs" style={{ color: 'var(--ink-secondary)' }}>Max Stack Depth</span>
                    <p className="font-mono-tabular text-2xl font-semibold">
                      {formatInteger(latestRun.iterative.maxStackDepth)}
                      <span className="ml-1.5 text-xs font-normal" style={{ color: 'var(--ink-secondary)' }}>
                        ({latestRun.config.smallerFirstOptimization ? 'Smaller-First' : 'Standar'})
                      </span>
                    </p>
                  </div>
                  <div>
                    <span className="text-xs" style={{ color: 'var(--ink-secondary)' }}>Perbandingan</span>
                    <p className="font-mono-tabular text-sm font-semibold">
                      {formatInteger(latestRun.iterative.comparisons)}
                    </p>
                  </div>
                  <div>
                    <span className="text-xs" style={{ color: 'var(--ink-secondary)' }}>Pertukaran (Swaps)</span>
                    <p className="font-mono-tabular text-sm font-semibold">
                      {formatInteger(latestRun.iterative.swaps)}
                    </p>
                  </div>
                </div>

                <div className="pt-2 border-t text-xs flex items-center justify-between" style={{ borderColor: 'var(--border-subtle)' }}>
                  <span>Validator Output:</span>
                  <span className="font-semibold" style={{ color: latestRun.iterative.isSortedVerified ? 'var(--status-ok)' : 'var(--status-danger)' }}>
                    {latestRun.iterative.isSortedVerified ? 'Monoton & Multiset Utuh' : latestRun.iterative.errorMessage ?? 'Tidak Terverifikasi'}
                  </span>
                </div>
              </div>
            </div>
          </section>
        ) : (
          <section
            className="rounded-lg border p-8 text-center space-y-2"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <h2 className="font-display text-lg font-semibold">Siap Mengukur Performa Quick Sort</h2>
            <p className="text-sm max-w-xl mx-auto" style={{ color: 'var(--ink-secondary)' }}>
              Atur skenario data, strategi pivot, dan ukuran N pada panel kiri, lalu tekan <strong>Jalankan Benchmark</strong> untuk membandingkan waktu eksekusi, operasi, serta kedalaman stack secara empiris.
            </p>
          </section>
        )}

        {/* Comparison Charts across session runs */}
        {runs.length > 0 && (
          <section className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <div className="rounded-lg border p-4" style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
              <h3 className="text-sm font-semibold mb-3">Grafik Waktu Eksekusi Median (ms)</h3>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={comparisonChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                    <XAxis dataKey="name" tick={{ fill: 'var(--ink-secondary)', fontSize: 11 }} />
                    <YAxis tick={{ fill: 'var(--ink-secondary)', fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-strong)',
                        color: 'var(--ink-primary)',
                      }}
                    />
                    <Legend />
                    <Bar dataKey="Rekursif" fill="var(--brand-recursive)" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Iteratif" fill="var(--brand-iterative)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-lg border p-4" style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
              <h3 className="text-sm font-semibold mb-3">Grafik Kedalaman Maksimum Stack (Frames)</h3>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={comparisonChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                    <XAxis dataKey="name" tick={{ fill: 'var(--ink-secondary)', fontSize: 11 }} />
                    <YAxis tick={{ fill: 'var(--ink-secondary)', fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-strong)',
                        color: 'var(--ink-primary)',
                      }}
                    />
                    <Legend />
                    <Bar dataKey="stackRek" name="Stack Rekursif" fill="var(--brand-recursive)" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="stackIter" name="Stack Iteratif" fill="var(--brand-iterative)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </section>
        )}

        {/* Batch Sweep Scalability Results */}
        {sweepPoints.length > 0 && (
          <section className="rounded-lg border p-5 space-y-4" style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-semibold">
                  Kurva Skalabilitas Batch Sweep ({SCENARIO_LABELS[sweepPoints[0].scenario]})
                </h2>
                <p className="text-xs" style={{ color: 'var(--ink-secondary)' }}>
                  Mengukur pertumbuhan waktu dan kedalaman stack lintas ukuran N dengan strategi pivot {PIVOT_LABELS[sweepPoints[0].pivotStrategy]}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenPdfModal('batch_sweep')}
                className="inline-flex items-center gap-2 min-h-[44px] rounded-md border px-3.5 text-sm font-semibold"
                style={{ borderColor: 'var(--border-strong)' }}
              >
                <PdfReportIcon />
                Ekspor Batch Sweep (.pdf)
              </button>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={sweepChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                    <XAxis dataKey="label" tick={{ fill: 'var(--ink-secondary)', fontSize: 11 }} />
                    <YAxis tick={{ fill: 'var(--ink-secondary)', fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-strong)',
                        color: 'var(--ink-primary)',
                      }}
                    />
                    <Legend />
                    <Line type="monotone" dataKey="RekursifMs" name="Rekursif (ms)" stroke="var(--brand-recursive)" strokeWidth={2.5} dot={{ r: 4 }} />
                    <Line type="monotone" dataKey="IteratifMs" name="Iteratif (ms)" stroke="var(--brand-iterative)" strokeWidth={2.5} dot={{ r: 4 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>

              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={sweepChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                    <XAxis dataKey="label" tick={{ fill: 'var(--ink-secondary)', fontSize: 11 }} />
                    <YAxis tick={{ fill: 'var(--ink-secondary)', fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-strong)',
                        color: 'var(--ink-primary)',
                      }}
                    />
                    <Legend />
                    <Line type="monotone" dataKey="RekursifStack" name="Stack Rekursif" stroke="var(--brand-recursive)" strokeWidth={2.5} dot={{ r: 4 }} />
                    <Line type="monotone" dataKey="IteratifStack" name="Stack Iteratif" stroke="var(--brand-iterative)" strokeWidth={2.5} dot={{ r: 4 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="overflow-x-auto rounded-md border" style={{ borderColor: 'var(--border-subtle)' }}>
              <table className="w-full text-left text-xs">
                <thead style={{ backgroundColor: 'var(--bg-recessed)' }}>
                  <tr>
                    <th className="px-3 py-2 font-semibold">Ukuran N</th>
                    <th className="px-3 py-2 font-semibold">Rekursif</th>
                    <th className="px-3 py-2 font-semibold text-right">Waktu Rek (ms)</th>
                    <th className="px-3 py-2 font-semibold text-right">Stack Rek</th>
                    <th className="px-3 py-2 font-semibold">Iteratif</th>
                    <th className="px-3 py-2 font-semibold text-right">Waktu Iter (ms)</th>
                    <th className="px-3 py-2 font-semibold text-right">Stack Iter</th>
                  </tr>
                </thead>
                <tbody>
                  {sweepPoints.map((pt, i) => (
                    <tr key={i} className="border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                      <td className="px-3 py-2 font-mono-tabular font-semibold">{formatInteger(pt.size)}</td>
                      <td className="px-3 py-2"><StatusPill status={pt.recursiveStatus} /></td>
                      <td className="px-3 py-2 text-right font-mono-tabular">{formatMs(pt.recursiveTimeMs, 2)}</td>
                      <td className="px-3 py-2 text-right font-mono-tabular">{formatInteger(pt.recursiveStackDepth)}</td>
                      <td className="px-3 py-2"><StatusPill status={pt.iterativeStatus} /></td>
                      <td className="px-3 py-2 text-right font-mono-tabular">{formatMs(pt.iterativeTimeMs, 2)}</td>
                      <td className="px-3 py-2 text-right font-mono-tabular">{formatInteger(pt.iterativeStackDepth)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
