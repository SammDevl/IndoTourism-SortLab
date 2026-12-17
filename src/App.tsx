import { useCallback, useEffect, useRef, useState } from 'react';
import { BenchmarkLab } from './components/BenchmarkLab';
import { ColumnMappingModal } from './components/ColumnMappingModal';
import { DatasetWorkspace } from './components/DatasetWorkspace';
import { MoonIcon, SortLabLogoMark, SunIcon } from './components/Icons';
import { PdfExportStudio } from './components/PdfExportStudio';
import { StackVisualizer } from './components/StackVisualizer';
import {
  createEmptyDatasetState,
  mergeDatasetState,
  parseCsvWithMapping,
  processUploadedCsvFile,
} from './core/csvDetector';
import type { PdfReportType } from './core/pdfExporter';
import type {
  BatchSweepPoint,
  BenchmarkConfig,
  BenchmarkRun,
  CsvMappingPending,
  DatasetState,
  ManualColumnMapping,
} from './types/sortlab';
import type { WorkerRequest, WorkerResponse } from './workers/benchmark.worker';

type ActiveTab = 'dataset' | 'benchmark' | 'visualizer' | 'export';

const DEFAULT_CONFIG: BenchmarkConfig = {
  target: 'destinations',
  sortKey: 'dest_rating',
  sortOrder: 'desc',
  tieBreaker: 'place_id_asc',
  useSyntheticScaling: false,
  targetSize: 5000,
  scenario: 'shuffled',
  perturbationPct: 5,
  seed: 42,
  partitionScheme: 'lomuto',
  pivotStrategy: 'median_of_three',
  smallerFirstOptimization: true,
  trials: 3,
  warmupRuns: 1,
  timeoutMs: 15000,
};

export function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [activeTab, setActiveTab] = useState<ActiveTab>('dataset');
  const [dataset, setDataset] = useState<DatasetState>(() => createEmptyDatasetState());
  const [config, setConfig] = useState<BenchmarkConfig>(DEFAULT_CONFIG);

  const [isParsing, setIsParsing] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [mappingQueue, setMappingQueue] = useState<CsvMappingPending[]>([]);

  const [runs, setRuns] = useState<BenchmarkRun[]>([]);
  const [sweepPoints, setSweepPoints] = useState<BatchSweepPoint[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [runningStage, setRunningStage] = useState('');
  const [sweepProgress, setSweepProgress] = useState<{ completed: number; total: number } | null>(null);
  const [workerError, setWorkerError] = useState<string | null>(null);

  const [pdfModalReportType, setPdfModalReportType] = useState<PdfReportType | null>(null);

  const workerRef = useRef<Worker | null>(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    return () => {
      workerRef.current?.terminate();
    };
  }, []);

  useEffect(() => {
    if (!pdfModalReportType) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPdfModalReportType(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pdfModalReportType]);

  const hasAnyData = dataset.hasPlaces || dataset.hasRatings;

  const syncDefaultConfigForDataset = useCallback((nextDs: DatasetState) => {
    setConfig((prev) => {
      let nextSortKey = prev.sortKey;
      let nextTarget = prev.target;
      if (!nextDs.hasRatings && nextTarget === 'raw_ratings') {
        nextTarget = 'destinations';
      }
      if (nextTarget === 'destinations') {
        if (!nextDs.hasPlaces && nextDs.hasRatings) {
          if (nextSortKey === 'dest_rating') nextSortKey = 'visit_count';
        } else if (nextDs.hasPlaces && !nextDs.hasRatings) {
          if (nextSortKey === 'visit_count' || nextSortKey === 'avg_user_rating') {
            nextSortKey = 'dest_rating';
          }
        }
      }
      return {
        ...prev,
        target: nextTarget,
        sortKey: nextSortKey,
        tieBreaker:
          !nextDs.hasRatings && prev.tieBreaker === 'visit_count_desc'
            ? 'place_id_asc'
            : prev.tieBreaker,
      };
    });
  }, []);

  const handleUploadFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    setIsParsing(true);
    setUploadError(null);
    const pendingMappings: CsvMappingPending[] = [];

    try {
      let nextDs = dataset;
      for (const file of files) {
        const res = await processUploadedCsvFile(file);
        if (res.kind === 'needs_mapping') {
          pendingMappings.push(res.pending);
        } else {
          nextDs = mergeDatasetState(nextDs, res);
        }
      }
      setDataset(nextDs);
      syncDefaultConfigForDataset(nextDs);
      if (pendingMappings.length > 0) {
        setMappingQueue((prev) => [...prev, ...pendingMappings]);
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsParsing(false);
    }
  };

  const handleConfirmMapping = async (mapping: ManualColumnMapping) => {
    const current = mappingQueue[0];
    if (!current) return;
    setIsParsing(true);
    setUploadError(null);
    try {
      const raw = await current.file.text();
      const clean = raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw;
      const outcome = parseCsvWithMapping(
        clean,
        current.file.name,
        current.file.size,
        current.delimiter,
        current.hadUtf8Bom,
        mapping
      );
      const nextDs = mergeDatasetState(dataset, outcome);
      setDataset(nextDs);
      syncDefaultConfigForDataset(nextDs);
      setMappingQueue((prev) => prev.slice(1));
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : String(err));
      setMappingQueue((prev) => prev.slice(1));
    } finally {
      setIsParsing(false);
    }
  };

  const handleResetSession = () => {
    workerRef.current?.terminate();
    workerRef.current = null;
    setIsRunning(false);
    setRunningStage('');
    setSweepProgress(null);
    setWorkerError(null);
    setDataset(createEmptyDatasetState());
    setRuns([]);
    setSweepPoints([]);
    setConfig(DEFAULT_CONFIG);
    setUploadError(null);
    setActiveTab('dataset');
  };

  const startWorker = () => {
    workerRef.current?.terminate();
    const w = new Worker(new URL('./workers/benchmark.worker.ts', import.meta.url), {
      type: 'module',
    });
    workerRef.current = w;
    return w;
  };

  const handleAbortWorker = () => {
    workerRef.current?.terminate();
    workerRef.current = null;
    setIsRunning(false);
    setRunningStage('');
    setSweepProgress(null);
    setWorkerError('Eksekusi benchmark dibatalkan oleh pengguna.');
  };

  const handleRunSingle = () => {
    if (!hasAnyData) return;
    setWorkerError(null);
    setSweepProgress(null);
    setIsRunning(true);
    setRunningStage('Menginisialisasi Web Worker...');

    const worker = startWorker();
    const requestId = `req-${Date.now()}`;
    const datasetSource =
      dataset.hasPlaces && dataset.hasRatings
        ? 'tourism_with_id + tourism_rating'
        : dataset.hasPlaces
        ? 'tourism_with_id_only'
        : 'tourism_rating_only';

    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const msg = event.data;
      if (msg.requestId !== requestId) return;
      if (msg.type === 'single_progress') {
        setRunningStage(msg.stage);
      } else if (msg.type === 'single_complete') {
        setRuns((prev) => [msg.run, ...prev]);
        setIsRunning(false);
        setRunningStage('');
      } else if (msg.type === 'error') {
        setWorkerError(msg.message);
        setIsRunning(false);
        setRunningStage('');
      }
    };

    worker.onerror = (err) => {
      setWorkerError(err.message || 'Terjadi kesalahan pada Web Worker');
      setIsRunning(false);
      setRunningStage('');
    };

    const req: WorkerRequest = {
      type: 'run_single',
      requestId,
      dataset,
      config,
      datasetSource,
      userAgent: navigator.userAgent,
    };
    worker.postMessage(req);
  };

  const handleRunBatchSweep = () => {
    if (!hasAnyData) return;
    setWorkerError(null);
    setSweepPoints([]);
    setIsRunning(true);
    setRunningStage('Menjalankan Batch Sweep...');
    const sizes = [1000, 2500, 5000, 10000, 15000];
    setSweepProgress({ completed: 0, total: sizes.length });

    const worker = startWorker();
    const requestId = `sweep-${Date.now()}`;

    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const msg = event.data;
      if (msg.requestId !== requestId) return;
      if (msg.type === 'sweep_progress') {
        setSweepProgress({ completed: msg.completed, total: msg.total });
        setSweepPoints((prev) => [...prev, msg.point]);
        setRunningStage(`Mengukur skala N = ${msg.point.size}...`);
      } else if (msg.type === 'sweep_complete') {
        setSweepPoints(msg.points);
        setIsRunning(false);
        setRunningStage('');
        setSweepProgress(null);
      } else if (msg.type === 'error') {
        setWorkerError(msg.message);
        setIsRunning(false);
        setRunningStage('');
        setSweepProgress(null);
      }
    };

    worker.onerror = (err) => {
      setWorkerError(err.message || 'Terjadi kesalahan pada Batch Sweep Worker');
      setIsRunning(false);
      setRunningStage('');
      setSweepProgress(null);
    };

    const req: WorkerRequest = {
      type: 'run_batch_sweep',
      requestId,
      dataset,
      config,
      sizes,
      scenarios: [config.scenario],
    };
    worker.postMessage(req);
  };

  const navItems: { id: ActiveTab; label: string; lockedWhenEmpty: boolean }[] = [
    { id: 'dataset', label: 'Unggah & Eksplorasi', lockedWhenEmpty: false },
    { id: 'benchmark', label: 'Benchmark Lab', lockedWhenEmpty: true },
    { id: 'visualizer', label: 'Visualizer Stack', lockedWhenEmpty: true },
    { id: 'export', label: 'Riwayat & Ekspor PDF', lockedWhenEmpty: true },
  ];

  const isLockedView =
    !hasAnyData && activeTab !== 'dataset';

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Instrument Bar */}
      <header
        className="sticky top-0 z-30 border-b"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <SortLabLogoMark className="w-8 h-8 shrink-0" />
            <div>
              <span className="font-display text-lg font-bold tracking-tight block leading-none">
                IndoTourism SortLab
              </span>
              <span className="text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
                Quick Sort Iteratif vs Rekursif (100% Client-Side)
              </span>
            </div>
          </div>

          <nav aria-label="Navigasi Utama" className="flex flex-wrap items-center gap-1.5">
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              const isLocked = item.lockedWhenEmpty && !hasAnyData;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => setActiveTab(item.id)}
                  className="inline-flex items-center gap-2 min-h-[44px] rounded-md px-3.5 py-2 text-xs sm:text-sm font-medium transition-colors"
                  style={{
                    backgroundColor: isActive ? 'var(--bg-recessed)' : 'transparent',
                    color: isActive ? 'var(--ink-primary)' : 'var(--ink-secondary)',
                    borderBottom: isActive ? '2px solid var(--accent-teal)' : '2px solid transparent',
                  }}
                >
                  <span>{item.label}</span>
                  {isLocked && (
                    <span
                      className="rounded px-1.5 py-0.5 text-[10px] font-semibold"
                      style={{ backgroundColor: 'var(--bg-recessed)', color: 'var(--ink-muted)' }}
                    >
                      Terkunci
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
            aria-pressed={theme === 'dark'}
            aria-label={theme === 'light' ? 'Aktifkan Mode Gelap' : 'Aktifkan Mode Terang'}
            className="inline-flex items-center gap-2 min-h-[44px] rounded-md border px-3 text-xs font-semibold"
            style={{
              borderColor: 'var(--border-strong)',
              backgroundColor: 'var(--bg-canvas)',
              color: 'var(--ink-primary)',
            }}
          >
            {theme === 'light' ? <MoonIcon /> : <SunIcon />}
            <span className="hidden sm:inline">{theme === 'light' ? 'Mode Gelap' : 'Mode Terang'}</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 py-6 sm:py-8">
        {isLockedView ? (
          <section
            className="rounded-lg border p-8 text-center max-w-xl mx-auto space-y-4"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <h1 className="font-display text-2xl font-semibold">
              Dataset CSV Belum Diunggah
            </h1>
            <p className="text-sm" style={{ color: 'var(--ink-secondary)' }}>
              Modul <strong>{navItems.find((n) => n.id === activeTab)?.label}</strong> membutuhkan minimal satu berkas CSV dari dataset <em>Indonesia Tourism Destination</em>. Unggah berkas terlebih dahulu untuk membuka fitur ini.
            </p>
            <button
              type="button"
              onClick={() => setActiveTab('dataset')}
              className="min-h-[44px] rounded-md px-5 py-2.5 text-sm font-semibold text-white"
              style={{ backgroundColor: 'var(--brand-iterative)' }}
            >
              Kembali ke Unggah Dataset Uji
            </button>
          </section>
        ) : activeTab === 'dataset' ? (
          <DatasetWorkspace
            dataset={dataset}
            isLoading={isParsing}
            uploadError={uploadError}
            onUploadFiles={handleUploadFiles}
            onResetSession={handleResetSession}
            onNavigateToBenchmark={() => setActiveTab('benchmark')}
          />
        ) : activeTab === 'benchmark' ? (
          <BenchmarkLab
            dataset={dataset}
            config={config}
            onChangeConfig={setConfig}
            isRunning={isRunning}
            runningStage={runningStage}
            sweepProgress={sweepProgress}
            latestRun={runs[0] ?? null}
            runs={runs}
            sweepPoints={sweepPoints}
            workerError={workerError}
            onRunSingle={handleRunSingle}
            onRunBatchSweep={handleRunBatchSweep}
            onAbort={handleAbortWorker}
            onOpenPdfModal={(reportType) => setPdfModalReportType(reportType)}
          />
        ) : activeTab === 'visualizer' ? (
          <StackVisualizer dataset={dataset} />
        ) : (
          <PdfExportStudio
            dataset={dataset}
            runs={runs}
            sweepPoints={sweepPoints}
          />
        )}
      </main>

      {/* Footer */}
      <footer
        className="border-t py-5 text-xs"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
          color: 'var(--ink-secondary)',
        }}
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
          <span>
            <strong>IndoTourism SortLab v1.2</strong> | Seluruh parsing CSV, eksekusi Quick Sort, dan pembuatan laporan PDF diproses lokal di browser.
          </span>
          <span>
            Definisi: <code className="font-mono-tabular">visit_count</code> = frekuensi Place_Id pada tourism_rating.csv.
          </span>
        </div>
      </footer>

      {/* Column Mapping Fallback Modal */}
      {mappingQueue.length > 0 && (
        <ColumnMappingModal
          pending={mappingQueue[0]}
          onConfirm={handleConfirmMapping}
          onCancel={() => setMappingQueue((prev) => prev.slice(1))}
        />
      )}

      {/* Quick PDF Export Modal */}
      {pdfModalReportType && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Ekspor Laporan PDF"
        >
          <div
            className="w-full max-w-6xl max-h-[92vh] overflow-y-auto rounded-lg border p-5 sm:p-6 shadow-2xl space-y-4"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              borderColor: 'var(--border-strong)',
            }}
          >
            <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: 'var(--border-subtle)' }}>
              <h2 className="font-display text-xl font-semibold">
                Ekspor Laporan Akademik PDF (.pdf)
              </h2>
              <button
                type="button"
                onClick={() => setPdfModalReportType(null)}
                className="min-h-[44px] rounded-md border px-4 text-sm font-semibold"
                style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-surface)' }}
              >
                Tutup Modal
              </button>
            </div>
            <PdfExportStudio
              dataset={dataset}
              runs={runs}
              sweepPoints={sweepPoints}
              initialReportType={pdfModalReportType}
            />
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
