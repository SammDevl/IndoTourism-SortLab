import React, { useEffect, useMemo, useState } from 'react';
import { generateVisualizerTrace } from '../core/quicksort';
import { prepareBenchmarkDataset } from '../core/scenarios';
import type {
  BenchmarkConfig,
  DatasetState,
  PartitionScheme,
  PivotStrategy,
  ScenarioType,
  SortOrder,
} from '../types/sortlab';
import {
  PARTITION_LABELS,
  PIVOT_LABELS,
  SCENARIO_LABELS,
} from '../utils/formatters';
import {
  PauseIcon,
  PlayIcon,
  ResetIcon,
  StepBackIcon,
  StepForwardIcon,
} from './Icons';

interface StackVisualizerProps {
  dataset: DatasetState;
}

export const StackVisualizer: React.FC<StackVisualizerProps> = ({ dataset }) => {
  const [subsetSize, setSubsetSize] = useState(16);
  const [scenario, setScenario] = useState<ScenarioType>('shuffled');
  const [pivotStrategy, setPivotStrategy] = useState<PivotStrategy>('last');
  const [partitionScheme, setPartitionScheme] = useState<PartitionScheme>('lomuto');
  const [sortOrder, setSortOrder] = useState<SortOrder>('asc');
  const [smallerFirst, setSmallerFirst] = useState(true);
  const [seed, setSeed] = useState(42);

  const [stepIdx, setStepIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speedMs, setSpeedMs] = useState(450);

  const steps = useMemo(() => {
    const baseCfg: BenchmarkConfig = {
      target: 'destinations',
      sortKey: dataset.hasPlaces ? 'dest_rating' : 'visit_count',
      sortOrder,
      tieBreaker: 'place_id_asc',
      useSyntheticScaling: true,
      targetSize: subsetSize,
      scenario,
      perturbationPct: 10,
      seed,
      partitionScheme,
      pivotStrategy,
      smallerFirstOptimization: smallerFirst,
      trials: 1,
      warmupRuns: 0,
      timeoutMs: 5000,
    };

    const items = prepareBenchmarkDataset(dataset, baseCfg).slice(0, subsetSize);
    return generateVisualizerTrace(items, {
      order: sortOrder,
      pivotStrategy,
      partitionScheme,
      smallerFirstOptimization: smallerFirst,
      seed,
    });
  }, [dataset, subsetSize, scenario, pivotStrategy, partitionScheme, sortOrder, smallerFirst, seed]);

  useEffect(() => {
    setStepIdx(0);
    setIsPlaying(false);
  }, [steps]);

  useEffect(() => {
    if (!isPlaying) return;
    if (stepIdx >= steps.length - 1) {
      setIsPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setStepIdx((prev) => Math.min(steps.length - 1, prev + 1));
    }, speedMs);
    return () => window.clearTimeout(timer);
  }, [isPlaying, stepIdx, steps.length, speedMs]);

  const current = steps[Math.min(stepIdx, Math.max(0, steps.length - 1))];
  if (!current) {
    return (
      <div className="rounded-lg border p-6 text-center" style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
        Data tidak mencukupi untuk visualisasi.
      </div>
    );
  }

  const maxVal = Math.max(1, ...current.array);
  const sortedSet = new Set(current.sortedIndices);

  return (
    <div className="space-y-6">
      {/* Controls Bar */}
      <section
        aria-labelledby="visualizer-heading"
        className="rounded-lg border p-5 space-y-4"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b pb-4" style={{ borderColor: 'var(--border-subtle)' }}>
          <div>
            <h1 id="visualizer-heading" className="font-display text-2xl font-semibold">
              Visualizer Partisi &amp; Perilaku Stack
            </h1>
            <p className="mt-1 text-xs" style={{ color: 'var(--ink-secondary)' }}>
              Amati pergerakan pointer partisi dan perbandingan isi <strong>Call Stack (Rekursif)</strong> vs <strong>Explicit Stack (Iteratif)</strong> pada subset kecil (10 s.d. 50 elemen).
            </p>
          </div>

          {/* Playback Transport */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setStepIdx(0);
              }}
              aria-label="Reset visualisasi ke langkah awal"
              className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-md border px-3 text-sm font-medium"
              style={{ borderColor: 'var(--border-strong)' }}
            >
              <ResetIcon />
            </button>
            <button
              type="button"
              disabled={stepIdx <= 0}
              onClick={() => {
                setIsPlaying(false);
                setStepIdx((s) => Math.max(0, s - 1));
              }}
              aria-label="Langkah sebelumnya"
              className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-md border px-3 text-sm font-medium disabled:opacity-40"
              style={{ borderColor: 'var(--border-strong)' }}
            >
              <StepBackIcon />
            </button>
            <button
              type="button"
              onClick={() => {
                if (stepIdx >= steps.length - 1) setStepIdx(0);
                setIsPlaying((p) => !p);
              }}
              className="inline-flex items-center gap-2 min-h-[44px] rounded-md px-4 text-sm font-semibold text-white"
              style={{ backgroundColor: isPlaying ? 'var(--brand-recursive)' : 'var(--accent-teal)' }}
            >
              {isPlaying ? <PauseIcon /> : <PlayIcon />}
              <span>{isPlaying ? 'Jeda' : 'Putar'}</span>
            </button>
            <button
              type="button"
              disabled={stepIdx >= steps.length - 1}
              onClick={() => {
                setIsPlaying(false);
                setStepIdx((s) => Math.min(steps.length - 1, s + 1));
              }}
              aria-label="Langkah berikutnya"
              className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-md border px-3 text-sm font-medium disabled:opacity-40"
              style={{ borderColor: 'var(--border-strong)' }}
            >
              <StepForwardIcon />
            </button>
          </div>
        </div>

        {/* Parameters Row */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">
          <div>
            <label htmlFor="vis-n" className="block text-xs font-semibold mb-1">
              Subset N ({subsetSize})
            </label>
            <input
              id="vis-n"
              type="range"
              min={10}
              max={50}
              value={subsetSize}
              onChange={(e) => setSubsetSize(Number(e.target.value))}
              className="w-full min-h-[44px]"
            />
          </div>

          <div>
            <label htmlFor="vis-scenario" className="block text-xs font-semibold mb-1">Skenario</label>
            <select
              id="vis-scenario"
              value={scenario}
              onChange={(e) => setScenario(e.target.value as ScenarioType)}
              className="w-full min-h-[44px] rounded-md border px-2 text-xs"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
            >
              {(Object.keys(SCENARIO_LABELS) as ScenarioType[]).map((s) => (
                <option key={s} value={s}>{SCENARIO_LABELS[s]}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="vis-pivot" className="block text-xs font-semibold mb-1">Pivot</label>
            <select
              id="vis-pivot"
              value={pivotStrategy}
              onChange={(e) => setPivotStrategy(e.target.value as PivotStrategy)}
              className="w-full min-h-[44px] rounded-md border px-2 text-xs"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
            >
              {(Object.keys(PIVOT_LABELS) as PivotStrategy[]).map((p) => (
                <option key={p} value={p}>{PIVOT_LABELS[p]}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="vis-part" className="block text-xs font-semibold mb-1">Partisi</label>
            <select
              id="vis-part"
              value={partitionScheme}
              onChange={(e) => setPartitionScheme(e.target.value as PartitionScheme)}
              className="w-full min-h-[44px] rounded-md border px-2 text-xs"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
            >
              {(Object.keys(PARTITION_LABELS) as PartitionScheme[]).map((p) => (
                <option key={p} value={p}>{PARTITION_LABELS[p]}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="vis-order" className="block text-xs font-semibold mb-1">Arah</label>
            <select
              id="vis-order"
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value as SortOrder)}
              className="w-full min-h-[44px] rounded-md border px-2 text-xs"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
            >
              <option value="asc">Ascending</option>
              <option value="desc">Descending</option>
            </select>
          </div>

          <div>
            <label htmlFor="vis-speed" className="block text-xs font-semibold mb-1">
              Jeda ({speedMs} ms)
            </label>
            <input
              id="vis-speed"
              type="range"
              min={80}
              max={1200}
              step={40}
              value={speedMs}
              onChange={(e) => setSpeedMs(Number(e.target.value))}
              className="w-full min-h-[44px]"
            />
          </div>

          <div className="flex flex-col justify-end">
            <label
              htmlFor="vis-opt"
              className="flex items-center gap-2 min-h-[44px] rounded-md border px-2.5 text-xs font-medium"
              style={{ backgroundColor: 'var(--bg-recessed)', borderColor: 'var(--border-subtle)' }}
            >
              <input
                id="vis-opt"
                type="checkbox"
                checked={smallerFirst}
                onChange={(e) => setSmallerFirst(e.target.checked)}
              />
              <span>Smaller-First</span>
            </label>
          </div>
        </div>

        {/* Step Scrubber & Status */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-medium">{current.description}</span>
            <div className="flex items-center gap-4 font-mono-tabular" style={{ color: 'var(--ink-secondary)' }}>
              <span>Langkah: {stepIdx + 1} / {steps.length}</span>
              <span>Cmp: {current.comparisonsSoFar}</span>
              <span>Swap: {current.swapsSoFar}</span>
              <button
                type="button"
                onClick={() => setSeed((s) => s + 1)}
                className="underline font-sans font-medium"
                style={{ color: 'var(--brand-iterative)' }}
              >
                Acak Seed ({seed})
              </button>
            </div>
          </div>
          <label htmlFor="vis-scrubber" className="sr-only">Pilih langkah visualisasi</label>
          <input
            id="vis-scrubber"
            type="range"
            min={0}
            max={Math.max(0, steps.length - 1)}
            value={stepIdx}
            onChange={(e) => {
              setIsPlaying(false);
              setStepIdx(Number(e.target.value));
            }}
            className="w-full"
          />
        </div>
      </section>

      {/* Bar Array Visualization */}
      <section
        aria-label="Visualisasi Array Batang"
        className="rounded-lg border p-5 space-y-4"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <span className="font-semibold">
            Rentang Partisi Aktif: <span className="font-mono-tabular">[{current.low}..{current.high}]</span>
          </span>
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block w-3 h-3 rounded-sm" style={{ backgroundColor: 'var(--brand-recursive)' }} />
              Pivot
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block w-3 h-3 rounded-sm" style={{ backgroundColor: 'var(--accent-teal)' }} />
              Ditukar / Terurut
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block w-3 h-3 rounded-sm" style={{ backgroundColor: 'var(--brand-iterative)' }} />
              Dalam Rentang Aktif
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block w-3 h-3 rounded-sm" style={{ backgroundColor: 'var(--border-strong)' }} />
              Di Luar Rentang
            </span>
          </div>
        </div>

        <div className="h-64 flex items-end gap-1 pt-6 pb-2 border-b overflow-x-auto" style={{ borderColor: 'var(--border-subtle)' }}>
          {current.array.map((val, idx) => {
            const pct = Math.max(10, Math.round((val / maxVal) * 100));
            const isPivot = current.pivotIndex === idx;
            const isSwapped =
              current.swappedIndices !== null &&
              (current.swappedIndices[0] === idx || current.swappedIndices[1] === idx);
            const isCompared =
              current.comparedIndices !== null &&
              (current.comparedIndices[0] === idx || current.comparedIndices[1] === idx);
            const isInRange = idx >= current.low && idx <= current.high;
            const isSorted = sortedSet.has(idx);

            let barColor = 'var(--border-strong)';
            if (isPivot) barColor = 'var(--brand-recursive)';
            else if (isSwapped || isSorted) barColor = 'var(--accent-teal)';
            else if (isCompared) barColor = '#D97706';
            else if (isInRange) barColor = 'var(--brand-iterative)';

            const pointerTag =
              isPivot
                ? 'P'
                : current.iPointer === idx && current.jPointer === idx
                ? 'i,j'
                : current.iPointer === idx
                ? 'i'
                : current.jPointer === idx
                ? 'j'
                : '';

            return (
              <div
                key={idx}
                className="flex-1 min-w-[14px] h-full flex flex-col items-center justify-end"
                title={`${current.labels[idx]}: ${val}`}
              >
                <span className="text-[10px] font-mono-tabular font-semibold mb-1" style={{ color: 'var(--ink-secondary)' }}>
                  {subsetSize <= 24 ? val.toFixed(1) : ''}
                </span>
                <div
                  className="w-full rounded-t transition-all duration-150"
                  style={{
                    height: `${pct}%`,
                    backgroundColor: barColor,
                    opacity: isInRange || isSorted ? 1 : 0.45,
                  }}
                />
                <span className="mt-1 h-4 text-[10px] font-mono-tabular font-bold" style={{ color: isPivot ? 'var(--brand-recursive)' : 'var(--ink-primary)' }}>
                  {pointerTag}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Parallel Call Stack vs Explicit Stack */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div
          className="rounded-lg border p-5 space-y-3"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
            borderLeftWidth: '4px',
            borderLeftColor: 'var(--brand-recursive)',
          }}
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold" style={{ color: 'var(--brand-recursive)' }}>
              Call Stack (Quick Sort Rekursif)
            </h2>
            <span className="font-mono-tabular text-xs font-semibold px-2 py-0.5 rounded" style={{ backgroundColor: 'var(--brand-recursive-soft)' }}>
              Kedalaman: {current.callStack.length}
            </span>
          </div>
          <p className="text-xs" style={{ color: 'var(--ink-secondary)' }}>
            Frame fungsi aktif yang tersimpan di <em>call stack</em> runtime browser hingga cabang rekursi selesai.
          </p>
          <div className="space-y-1.5 max-h-60 overflow-y-auto">
            {current.callStack.length === 0 ? (
              <p className="text-xs italic py-4 text-center" style={{ color: 'var(--ink-muted)' }}>
                Call stack kosong (selesai)
              </p>
            ) : (
              [...current.callStack].reverse().map((frame, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between rounded border px-3 py-2 text-xs font-mono-tabular"
                  style={{
                    backgroundColor: i === 0 ? 'var(--brand-recursive-soft)' : 'var(--bg-recessed)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <span>quickSort(low={frame.low}, high={frame.high})</span>
                  <span className="uppercase text-[10px] font-semibold" style={{ color: 'var(--ink-secondary)' }}>
                    {frame.phase}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div
          className="rounded-lg border p-5 space-y-3"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
            borderLeftWidth: '4px',
            borderLeftColor: 'var(--brand-iterative)',
          }}
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold" style={{ color: 'var(--brand-iterative)' }}>
              Explicit Stack (Quick Sort Iteratif)
            </h2>
            <span className="font-mono-tabular text-xs font-semibold px-2 py-0.5 rounded" style={{ backgroundColor: 'var(--brand-iterative-soft)' }}>
              Antrean Stack: {current.explicitStack.length}
            </span>
          </div>
          <p className="text-xs" style={{ color: 'var(--ink-secondary)' }}>
            Rentang sub-array tertunda yang dikelola manual di memori heap ({smallerFirst ? 'Smaller-First aktif' : 'Push Standar'}).
          </p>
          <div className="space-y-1.5 max-h-60 overflow-y-auto">
            {current.explicitStack.length === 0 ? (
              <p className="text-xs italic py-4 text-center" style={{ color: 'var(--ink-muted)' }}>
                Explicit stack kosong
              </p>
            ) : (
              [...current.explicitStack].reverse().map((frame, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between rounded border px-3 py-2 text-xs font-mono-tabular"
                  style={{
                    backgroundColor: i === 0 ? 'var(--brand-iterative-soft)' : 'var(--bg-recessed)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <span>push([{frame.low}..{frame.high}])</span>
                  <span className="text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
                    panjang: {frame.high - frame.low + 1}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
