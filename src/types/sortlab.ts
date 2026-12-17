export type SortTarget = 'destinations' | 'raw_ratings';

export type SortKey =
  | 'dest_rating'
  | 'avg_user_rating'
  | 'visit_count'
  | 'raw_visit_rating'
  | 'place_id';

export type SortOrder = 'asc' | 'desc';

export type TieBreaker = 'place_id_asc' | 'visit_count_desc' | 'rating_desc' | 'none';

export type ScenarioType =
  | 'original'
  | 'shuffled'
  | 'already_sorted_asc'
  | 'reverse_sorted'
  | 'nearly_sorted'
  | 'high_duplicates';

export type PivotStrategy =
  | 'first'
  | 'last'
  | 'middle'
  | 'median_of_three'
  | 'random';

export type PartitionScheme = 'lomuto' | 'hoare';

export interface ParseQualityStats {
  fileName: string;
  fileSizeBytes: number;
  delimiter: ',' | ';';
  hadUtf8Bom: boolean;
  totalRows: number;
  validRows: number;
  skippedRows: number;
  sampleWarnings: string[];
  detectedRole: 'places' | 'ratings' | 'unknown';
}

export interface DestinationRecord {
  placeId: number;
  placeName: string;
  description: string;
  category: string;
  city: string;
  price: number | null;
  rating: number;
  avgUserRating: number | null;
  visitCount: number;
  isSynthetic?: boolean;
}

export interface RawRatingRecord {
  rowIndex: number;
  userId: number;
  placeId: number;
  placeRatings: number;
  placeName: string;
}

export interface DatasetState {
  placesFileName: string | null;
  ratingsFileName: string | null;
  hasPlaces: boolean;
  hasRatings: boolean;
  placesStats: ParseQualityStats | null;
  ratingsStats: ParseQualityStats | null;
  destinations: DestinationRecord[];
  rawRatings: RawRatingRecord[];
  cities: string[];
  categories: string[];
}

export interface SortableItem {
  id: number;
  primary: number;
  secondary: number;
  tertiary: number;
  label: string;
  category: string;
  city: string;
  rating: number;
  avgUserRating: number | null;
  visitCount: number;
}

export interface BenchmarkConfig {
  target: SortTarget;
  sortKey: SortKey;
  sortOrder: SortOrder;
  tieBreaker: TieBreaker;
  useSyntheticScaling: boolean;
  targetSize: number;
  scenario: ScenarioType;
  perturbationPct: number;
  seed: number;
  partitionScheme: PartitionScheme;
  pivotStrategy: PivotStrategy;
  smallerFirstOptimization: boolean;
  trials: number;
  warmupRuns: number;
  timeoutMs: number;
}

export type RunStatus = 'success' | 'stack_overflow' | 'timeout' | 'error';

export interface AlgorithmRunResult {
  status: RunStatus;
  medianTimeMs: number | null;
  trialTimesMs: number[];
  comparisons: number;
  swaps: number;
  maxStackDepth: number;
  isSortedVerified: boolean;
  errorMessage: string | null;
  smallerFirstOptimization?: boolean;
}

export interface BenchmarkRun {
  runId: string;
  timestamp: string;
  datasetSource: string;
  recordCount: number;
  isSyntheticScaled: boolean;
  config: BenchmarkConfig;
  userAgent: string;
  recursive: AlgorithmRunResult;
  iterative: AlgorithmRunResult;
  topSample: SortableItem[];
}

export interface BatchSweepPoint {
  size: number;
  scenario: ScenarioType;
  pivotStrategy: PivotStrategy;
  recursiveTimeMs: number | null;
  iterativeTimeMs: number | null;
  recursiveStackDepth: number;
  iterativeStackDepth: number;
  recursiveStatus: RunStatus;
  iterativeStatus: RunStatus;
  recursiveComparisons: number;
  iterativeComparisons: number;
}

export interface VisualizerStackFrame {
  low: number;
  high: number;
  pivotIndex?: number;
  phase: 'pending' | 'partitioning' | 'left' | 'right' | 'done';
}

export interface VisualizerStep {
  stepIndex: number;
  array: number[];
  labels: string[];
  low: number;
  high: number;
  pivotIndex: number | null;
  pivotValue: number | null;
  iPointer: number | null;
  jPointer: number | null;
  swappedIndices: [number, number] | null;
  comparedIndices: [number, number] | null;
  sortedIndices: number[];
  callStack: VisualizerStackFrame[];
  explicitStack: VisualizerStackFrame[];
  description: string;
  comparisonsSoFar: number;
  swapsSoFar: number;
}

export interface CsvMappingPending {
  file: File;
  headers: string[];
  delimiter: ',' | ';';
  hadUtf8Bom: boolean;
  previewRows: Record<string, string>[];
  suggestedRole: 'places' | 'ratings';
}

export interface PlacesColumnMapping {
  role: 'places';
  placeId: string;
  placeName: string;
  rating: string;
  category?: string;
  city?: string;
  price?: string;
  description?: string;
}

export interface RatingsColumnMapping {
  role: 'ratings';
  userId: string;
  placeId: string;
  placeRatings: string;
}

export type ManualColumnMapping = PlacesColumnMapping | RatingsColumnMapping;
