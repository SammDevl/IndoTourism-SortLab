import type {
  PartitionScheme,
  PivotStrategy,
  RunStatus,
  ScenarioType,
  SortKey,
  SortOrder,
  TieBreaker,
} from '../types/sortlab';

export type ThousandsSeparator = 'id' | 'intl';

export function formatInteger(
  value: number,
  separator: ThousandsSeparator = 'id'
): string {
  const rounded = Math.round(value);
  return rounded.toLocaleString(separator === 'id' ? 'id-ID' : 'en-US');
}

export function formatMs(
  value: number | null,
  decimals: 2 | 3 | 4 = 2,
  separator: ThousandsSeparator = 'id'
): string {
  if (value === null || !Number.isFinite(value)) return '-';
  return value.toLocaleString(separator === 'id' ? 'id-ID' : 'en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatTimestampId(iso: string): string {
  try {
    return new Date(iso).toLocaleString('id-ID', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return iso;
  }
}

export const SCENARIO_LABELS: Record<ScenarioType, string> = {
  original: 'Urutan Asli (CSV)',
  shuffled: 'Acak (Fisher-Yates)',
  already_sorted_asc: 'Sudah Terurut Naik',
  reverse_sorted: 'Terurut Terbalik (Turun)',
  nearly_sorted: 'Hampir Terurut',
  high_duplicates: 'Banyak Duplikat / Seragam',
};

export const PIVOT_LABELS: Record<PivotStrategy, string> = {
  first: 'Elemen Pertama',
  last: 'Elemen Terakhir',
  middle: 'Elemen Tengah',
  median_of_three: 'Median-of-Three',
  random: 'Acak (Random)',
};

export const PARTITION_LABELS: Record<PartitionScheme, string> = {
  lomuto: 'Skema Lomuto',
  hoare: 'Skema Hoare',
};

export const SORT_KEY_LABELS: Record<SortKey, string> = {
  dest_rating: 'Rating Destinasi',
  avg_user_rating: 'Rata-rata Rating Ulasan',
  visit_count: 'Jumlah Kunjungan (visit_count)',
  raw_visit_rating: 'Rating Kunjungan Individual',
  place_id: 'Place ID',
};

export const SORT_ORDER_LABELS: Record<SortOrder, string> = {
  asc: 'Menaik (Ascending)',
  desc: 'Menurun (Descending)',
};

export const TIE_BREAKER_LABELS: Record<TieBreaker, string> = {
  place_id_asc: 'Place_Id Terkecil',
  visit_count_desc: 'Jumlah Kunjungan Tertinggi',
  rating_desc: 'Rating Tertinggi',
  none: 'Tanpa Tie-Breaker',
};

export const STATUS_LABELS: Record<RunStatus, string> = {
  success: 'Sukses',
  stack_overflow: 'Stack Overflow (SO)',
  timeout: 'Timeout (TO)',
  error: 'Galat',
};
