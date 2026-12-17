import type {
  BenchmarkConfig,
  DatasetState,
  DestinationRecord,
  RawRatingRecord,
  SortableItem,
  TieBreaker,
} from '../types/sortlab';
import { createSeededRng, shuffleWithRng } from '../utils/prng';
import { compareSortableItems } from './quicksort';

function computeTieBreakers(
  tieBreaker: TieBreaker,
  placeId: number,
  visitCount: number,
  rating: number
): { secondary: number; tertiary: number } {
  switch (tieBreaker) {
    case 'visit_count_desc':
      return { secondary: -visitCount, tertiary: placeId };
    case 'rating_desc':
      return { secondary: -rating, tertiary: placeId };
    case 'place_id_asc':
      return { secondary: placeId, tertiary: 0 };
    case 'none':
    default:
      return { secondary: 0, tertiary: 0 };
  }
}

function getPrimaryValue(
  dest: DestinationRecord,
  sortKey: BenchmarkConfig['sortKey']
): number {
  switch (sortKey) {
    case 'dest_rating':
      return dest.rating;
    case 'avg_user_rating':
      return dest.avgUserRating ?? dest.rating;
    case 'visit_count':
      return dest.visitCount;
    case 'place_id':
    default:
      return dest.placeId;
  }
}

function buildDestinationItems(
  destinations: DestinationRecord[],
  config: BenchmarkConfig,
  rng: () => number
): SortableItem[] {
  let source = destinations;

  if (config.useSyntheticScaling && config.targetSize > 0 && destinations.length > 0) {
    const scaled: DestinationRecord[] = [];
    const baseLen = destinations.length;
    for (let i = 0; i < config.targetSize; i++) {
      const template = destinations[i % baseLen];
      // Deterministic slight jitter only on synthetic copies beyond the real set? No: preserve exact distribution from dataset!
      // Assign unique synthetic Place_Id so multiset & tie-breakers remain deterministic.
      const syntheticId =
        i < baseLen ? template.placeId : baseLen * 1000 + i + 1;
      scaled.push({
        ...template,
        placeId: syntheticId,
        placeName:
          i < baseLen
            ? template.placeName
            : `${template.placeName} [Sampel #${i + 1}]`,
        isSynthetic: i >= baseLen,
      });
    }
    // Shuffle scaled copies when not keeping original so periodic wrap isn't patterned
    source = config.scenario === 'original' ? scaled : shuffleWithRng(scaled, rng);
  }

  return source.map((dest) => {
    const primary = getPrimaryValue(dest, config.sortKey);
    const { secondary, tertiary } = computeTieBreakers(
      config.tieBreaker,
      dest.placeId,
      dest.visitCount,
      dest.rating
    );
    return {
      id: dest.placeId,
      primary,
      secondary,
      tertiary,
      label: dest.placeName,
      category: dest.category,
      city: dest.city,
      rating: dest.rating,
      avgUserRating: dest.avgUserRating,
      visitCount: dest.visitCount,
    };
  });
}

function buildRawRatingItems(
  rawRatings: RawRatingRecord[],
  config: BenchmarkConfig,
  rng: () => number
): SortableItem[] {
  let source = rawRatings;

  if (config.useSyntheticScaling && config.targetSize > 0 && rawRatings.length > 0) {
    const scaled: RawRatingRecord[] = [];
    const baseLen = rawRatings.length;
    for (let i = 0; i < config.targetSize; i++) {
      const template = rawRatings[i % baseLen];
      scaled.push({
        ...template,
        rowIndex: i + 1,
      });
    }
    source = config.scenario === 'original' ? scaled : shuffleWithRng(scaled, rng);
  }

  return source.map((row) => {
    const primary =
      config.sortKey === 'place_id' ? row.placeId : row.placeRatings;
    const secondary =
      config.tieBreaker === 'place_id_asc' ? row.placeId : row.rowIndex;
    return {
      id: row.rowIndex,
      primary,
      secondary,
      tertiary: row.userId,
      label: `${row.placeName} (User #${row.userId})`,
      category: 'Log Kunjungan',
      city: `Place #${row.placeId}`,
      rating: row.placeRatings,
      avgUserRating: row.placeRatings,
      visitCount: 1,
    };
  });
}

export function applyDistributionScenario(
  items: SortableItem[],
  config: BenchmarkConfig
): SortableItem[] {
  const rng = createSeededRng(config.seed + 101);
  let result = items.slice();

  switch (config.scenario) {
    case 'original':
      return result;

    case 'shuffled':
      return shuffleWithRng(result, rng);

    case 'already_sorted_asc':
      return result.sort((a, b) => compareSortableItems(a, b, 'asc'));

    case 'reverse_sorted':
      return result.sort((a, b) => compareSortableItems(a, b, 'desc'));

    case 'nearly_sorted': {
      result.sort((a, b) => compareSortableItems(a, b, config.sortOrder));
      const pct = Math.max(0, Math.min(100, config.perturbationPct));
      const swapCount = Math.max(
        1,
        Math.round((result.length * pct) / 100 / 2)
      );
      if (result.length >= 2) {
        for (let k = 0; k < swapCount; k++) {
          const idxA = Math.floor(rng() * result.length);
          const idxB = Math.floor(rng() * result.length);
          if (idxA !== idxB) {
            const tmp = result[idxA];
            result[idxA] = result[idxB];
            result[idxB] = tmp;
          }
        }
      }
      return result;
    }

    case 'high_duplicates': {
      if (result.length === 0) return result;
      // Collapse keys to 1 uniform value (or 3 discrete tiers if >10 elements, here uniform mode tests worst-case ties cleanly)
      // We use the median primary value across all items so tie-breaking & partition resilience are stressed directly.
      const sorted = result
        .slice()
        .sort((a, b) => a.primary - b.primary);
      const uniformPrimary = sorted[Math.floor(sorted.length / 2)].primary;
      result = result.map((item) => ({
        ...item,
        primary: uniformPrimary,
        secondary: 0,
        tertiary: 0,
      }));
      return shuffleWithRng(result, rng);
    }
  }
}

export function prepareBenchmarkDataset(
  dataset: DatasetState,
  config: BenchmarkConfig
): SortableItem[] {
  const rng = createSeededRng(config.seed);
  const base =
    config.target === 'raw_ratings' && dataset.hasRatings
      ? buildRawRatingItems(dataset.rawRatings, config, rng)
      : buildDestinationItems(dataset.destinations, config, rng);

  return applyDistributionScenario(base, config);
}
