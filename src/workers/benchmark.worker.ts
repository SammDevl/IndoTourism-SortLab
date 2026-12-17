import {
  runQuickSortIterative,
  runQuickSortRecursive,
} from '../core/quicksort';
import { prepareBenchmarkDataset } from '../core/scenarios';
import type {
  AlgorithmRunResult,
  BatchSweepPoint,
  BenchmarkConfig,
  BenchmarkRun,
  DatasetState,
  ScenarioType,
  SortableItem,
} from '../types/sortlab';

export type WorkerRequest =
  | {
      type: 'run_single';
      requestId: string;
      dataset: DatasetState;
      config: BenchmarkConfig;
      datasetSource: string;
      userAgent: string;
    }
  | {
      type: 'run_batch_sweep';
      requestId: string;
      dataset: DatasetState;
      config: BenchmarkConfig;
      sizes: number[];
      scenarios: ScenarioType[];
    };

export type WorkerResponse =
  | {
      type: 'single_progress';
      requestId: string;
      stage: string;
    }
  | {
      type: 'single_complete';
      requestId: string;
      run: BenchmarkRun;
    }
  | {
      type: 'sweep_progress';
      requestId: string;
      completed: number;
      total: number;
      point: BatchSweepPoint;
    }
  | {
      type: 'sweep_complete';
      requestId: string;
      points: BatchSweepPoint[];
    }
  | {
      type: 'error';
      requestId: string;
      message: string;
    };

function computeMedian(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = values.slice().sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

function executeMultiTrial(
  input: SortableItem[],
  variant: 'recursive' | 'iterative',
  config: BenchmarkConfig
): { result: AlgorithmRunResult; sample: SortableItem[] } {
  const runner =
    variant === 'recursive' ? runQuickSortRecursive : runQuickSortIterative;
  const opts = {
    order: config.sortOrder,
    partitionScheme: config.partitionScheme,
    pivotStrategy: config.pivotStrategy,
    smallerFirstOptimization: config.smallerFirstOptimization,
    seed: config.seed,
    timeoutMs: config.timeoutMs,
  };

  // Warm-up passes (unmeasured)
  for (let w = 0; w < config.warmupRuns; w++) {
    const warm = runner(input, opts);
    if (warm.result.status !== 'success') {
      return { result: warm.result, sample: [] };
    }
  }

  const trialTimes: number[] = [];
  let lastValid = runner(input, opts);
  if (lastValid.result.status !== 'success') {
    return { result: lastValid.result, sample: [] };
  }
  if (lastValid.result.medianTimeMs !== null) {
    trialTimes.push(lastValid.result.medianTimeMs);
  }

  const totalTrials = Math.max(1, config.trials);
  for (let t = 1; t < totalTrials; t++) {
    const run = runner(input, opts);
    if (run.result.status !== 'success') {
      return { result: run.result, sample: [] };
    }
    if (run.result.medianTimeMs !== null) {
      trialTimes.push(run.result.medianTimeMs);
    }
    lastValid = run;
  }

  const median = computeMedian(trialTimes);
  return {
    sample: lastValid.sorted.slice(0, 50),
    result: {
      ...lastValid.result,
      medianTimeMs: median,
      trialTimesMs: trialTimes,
    },
  };
}

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data;

  try {
    if (msg.type === 'run_single') {
      self.postMessage({
        type: 'single_progress',
        requestId: msg.requestId,
        stage: 'Menyiapkan skenario dataset...',
      } satisfies WorkerResponse);

      const prepared = prepareBenchmarkDataset(msg.dataset, msg.config);

      self.postMessage({
        type: 'single_progress',
        requestId: msg.requestId,
        stage: 'Menjalankan Quick Sort Rekursif...',
      } satisfies WorkerResponse);

      const rec = executeMultiTrial(prepared, 'recursive', msg.config);

      self.postMessage({
        type: 'single_progress',
        requestId: msg.requestId,
        stage: 'Menjalankan Quick Sort Iteratif (Explicit Stack)...',
      } satisfies WorkerResponse);

      const iter = executeMultiTrial(prepared, 'iterative', msg.config);

      const topSample =
        iter.sample.length > 0
          ? iter.sample
          : rec.sample.length > 0
          ? rec.sample
          : prepared.slice(0, 50);

      const runId = `exp-${new Date()
        .toISOString()
        .slice(0, 10)
        .replace(/-/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`;

      const run: BenchmarkRun = {
        runId,
        timestamp: new Date().toISOString(),
        datasetSource: msg.datasetSource,
        recordCount: prepared.length,
        isSyntheticScaled: msg.config.useSyntheticScaling,
        config: msg.config,
        userAgent: msg.userAgent,
        recursive: rec.result,
        iterative: iter.result,
        topSample,
      };

      self.postMessage({
        type: 'single_complete',
        requestId: msg.requestId,
        run,
      } satisfies WorkerResponse);
      return;
    }

    if (msg.type === 'run_batch_sweep') {
      const points: BatchSweepPoint[] = [];
      const total = msg.sizes.length * msg.scenarios.length;
      let completed = 0;

      for (const scenario of msg.scenarios) {
        for (const size of msg.sizes) {
          const sweepConfig: BenchmarkConfig = {
            ...msg.config,
            scenario,
            useSyntheticScaling: true,
            targetSize: size,
            warmupRuns: Math.min(1, msg.config.warmupRuns),
            trials: Math.min(3, msg.config.trials),
          };
          const prepared = prepareBenchmarkDataset(msg.dataset, sweepConfig);
          const rec = executeMultiTrial(prepared, 'recursive', sweepConfig);
          const iter = executeMultiTrial(prepared, 'iterative', sweepConfig);

          const point: BatchSweepPoint = {
            size: prepared.length,
            scenario,
            pivotStrategy: sweepConfig.pivotStrategy,
            recursiveTimeMs: rec.result.medianTimeMs,
            iterativeTimeMs: iter.result.medianTimeMs,
            recursiveStackDepth: rec.result.maxStackDepth,
            iterativeStackDepth: iter.result.maxStackDepth,
            recursiveStatus: rec.result.status,
            iterativeStatus: iter.result.status,
            recursiveComparisons: rec.result.comparisons,
            iterativeComparisons: iter.result.comparisons,
          };

          points.push(point);
          completed += 1;

          self.postMessage({
            type: 'sweep_progress',
            requestId: msg.requestId,
            completed,
            total,
            point,
          } satisfies WorkerResponse);
        }
      }

      self.postMessage({
        type: 'sweep_complete',
        requestId: msg.requestId,
        points,
      } satisfies WorkerResponse);
    }
  } catch (err) {
    self.postMessage({
      type: 'error',
      requestId: msg.requestId,
      message: err instanceof Error ? err.message : String(err),
    } satisfies WorkerResponse);
  }
};
