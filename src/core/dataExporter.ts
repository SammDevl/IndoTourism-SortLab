import type { BenchmarkRun, DatasetState } from '../types/sortlab';
import {
  PARTITION_LABELS,
  PIVOT_LABELS,
  SCENARIO_LABELS,
  STATUS_LABELS,
} from '../utils/formatters';

function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  const s = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n;]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function exportRunsToJson(
  runs: BenchmarkRun[],
  dataset: DatasetState
): string {
  const payload = {
    exported_at: new Date().toISOString(),
    product: 'IndoTourism SortLab v1.2',
    dataset_files: {
      places_file: dataset.placesFileName,
      places_valid_rows: dataset.placesStats?.validRows ?? 0,
      ratings_file: dataset.ratingsFileName,
      ratings_valid_rows: dataset.ratingsStats?.validRows ?? 0,
    },
    runs: runs.map((r) => ({
      run_id: r.runId,
      timestamp: r.timestamp,
      dataset_source: r.datasetSource,
      record_count: r.recordCount,
      is_synthetic_scaled: r.isSyntheticScaled,
      sort_key: r.config.sortKey,
      sort_order: r.config.sortOrder,
      tie_breaker: r.config.tieBreaker,
      scenario: r.config.scenario,
      perturbation_pct: r.config.perturbationPct,
      seed: r.config.seed,
      partition_scheme: r.config.partitionScheme,
      pivot_strategy: r.config.pivotStrategy,
      trials: r.config.trials,
      user_agent: r.userAgent,
      results: {
        recursive: {
          status: r.recursive.status,
          median_time_ms: r.recursive.medianTimeMs,
          comparisons: r.recursive.comparisons,
          swaps: r.recursive.swaps,
          max_stack_depth: r.recursive.maxStackDepth,
          is_sorted_verified: r.recursive.isSortedVerified,
          error_message: r.recursive.errorMessage,
        },
        iterative: {
          status: r.iterative.status,
          smaller_first_optimization: Boolean(
            r.iterative.smallerFirstOptimization
          ),
          median_time_ms: r.iterative.medianTimeMs,
          comparisons: r.iterative.comparisons,
          swaps: r.iterative.swaps,
          max_stack_depth: r.iterative.maxStackDepth,
          is_sorted_verified: r.iterative.isSortedVerified,
          error_message: r.iterative.errorMessage,
        },
      },
    })),
  };

  return JSON.stringify(payload, null, 2);
}

export function exportRunsToCsv(
  runs: BenchmarkRun[],
  dataset: DatasetState
): string {
  const headers = [
    'run_id',
    'timestamp',
    'places_file',
    'ratings_file',
    'record_count',
    'is_synthetic_scaled',
    'sort_key',
    'sort_order',
    'scenario',
    'pivot_strategy',
    'partition_scheme',
    'smaller_first_opt',
    'seed',
    'rec_status',
    'rec_median_ms',
    'rec_comparisons',
    'rec_swaps',
    'rec_max_stack_depth',
    'rec_verified',
    'iter_status',
    'iter_median_ms',
    'iter_comparisons',
    'iter_swaps',
    'iter_max_stack_depth',
    'iter_verified',
  ];

  const lines = [headers.join(',')];
  for (const r of runs) {
    lines.push(
      [
        r.runId,
        r.timestamp,
        dataset.placesFileName ?? '',
        dataset.ratingsFileName ?? '',
        r.recordCount,
        r.isSyntheticScaled,
        r.config.sortKey,
        r.config.sortOrder,
        SCENARIO_LABELS[r.config.scenario],
        PIVOT_LABELS[r.config.pivotStrategy],
        PARTITION_LABELS[r.config.partitionScheme],
        r.config.smallerFirstOptimization,
        r.config.seed,
        STATUS_LABELS[r.recursive.status],
        r.recursive.medianTimeMs !== null
          ? r.recursive.medianTimeMs.toFixed(4)
          : '',
        r.recursive.comparisons,
        r.recursive.swaps,
        r.recursive.maxStackDepth,
        r.recursive.isSortedVerified,
        STATUS_LABELS[r.iterative.status],
        r.iterative.medianTimeMs !== null
          ? r.iterative.medianTimeMs.toFixed(4)
          : '',
        r.iterative.comparisons,
        r.iterative.swaps,
        r.iterative.maxStackDepth,
        r.iterative.isSortedVerified,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  return lines.join('\r\n');
}

export function triggerFileDownload(
  content: string,
  fileName: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
