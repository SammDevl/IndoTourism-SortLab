import { describe, expect, it } from 'vitest';
import {
  createEmptyDatasetState,
  detectCsvSignature,
  detectDelimiter,
  mergeDatasetState,
  parseCsvWithMapping,
  processUploadedCsvFile,
  stripUtf8Bom,
} from '../csvDetector';
import {
  runQuickSortIterative,
  runQuickSortRecursive,
  verifySortedResult,
} from '../quicksort';
import { prepareBenchmarkDataset } from '../scenarios';
import { buildPdfDocument } from '../pdfExporter';
import { exportRunsToCsv, exportRunsToJson } from '../dataExporter';
import type { BenchmarkConfig, BenchmarkRun, SortableItem } from '../../types/sortlab';

function makeItems(values: number[]): SortableItem[] {
  return values.map((v, i) => ({
    id: i + 1,
    primary: v,
    secondary: i + 1,
    tertiary: 0,
    label: `Place #${i + 1}`,
    category: 'Alam',
    city: 'Bandung',
    rating: v,
    avgUserRating: v,
    visitCount: i + 10,
  }));
}

describe('Quick Sort Engines (Recursive vs Iterative)', () => {
  const strategies = ['first', 'last', 'middle', 'median_of_three', 'random'] as const;
  const schemes = ['lomuto', 'hoare'] as const;

  it('TC-01: sorts shuffled dataset identically across all pivot & partition schemes', () => {
    const input = makeItems([4.5, 3.2, 4.9, 4.1, 3.8, 4.5, 2.7, 5.0, 3.9, 4.2]);
    for (const partitionScheme of schemes) {
      for (const pivotStrategy of strategies) {
        const rec = runQuickSortRecursive(input, {
          order: 'desc',
          partitionScheme,
          pivotStrategy,
          smallerFirstOptimization: false,
          seed: 42,
          timeoutMs: 5000,
        });
        const iter = runQuickSortIterative(input, {
          order: 'desc',
          partitionScheme,
          pivotStrategy,
          smallerFirstOptimization: true,
          seed: 42,
          timeoutMs: 5000,
        });

        expect(rec.result.status).toBe('success');
        expect(iter.result.status).toBe('success');
        expect(rec.result.isSortedVerified).toBe(true);
        expect(iter.result.isSortedVerified).toBe(true);
        expect(rec.sorted.map((x) => x.id)).toEqual(iter.sorted.map((x) => x.id));
      }
    }
  });

  it('TC-05: handles all-equal duplicates without infinite loop in Lomuto and Hoare', () => {
    const input = makeItems(Array.from({ length: 120 }, () => 4.4));
    for (const partitionScheme of schemes) {
      for (const pivotStrategy of strategies) {
        const rec = runQuickSortRecursive(input, {
          order: 'asc',
          partitionScheme,
          pivotStrategy,
          smallerFirstOptimization: false,
          seed: 7,
          timeoutMs: 5000,
        });
        const iter = runQuickSortIterative(input, {
          order: 'asc',
          partitionScheme,
          pivotStrategy,
          smallerFirstOptimization: true,
          seed: 7,
          timeoutMs: 5000,
        });
        expect(rec.result.status).toBe('success');
        expect(iter.result.status).toBe('success');
        expect(verifySortedResult(input, rec.sorted, 'asc')).toBe(true);
        expect(verifySortedResult(input, iter.sorted, 'asc')).toBe(true);
      }
    }
  });

  it('TC-06: smaller-first optimization bounds explicit stack depth to O(log n) on skewed partitions', () => {
    // Pattern [3, 1, 2, 6, 4, 5, ...] produces 2-element left and (N-3)-element right under 'first' pivot
    const skewed: number[] = [];
    for (let base = 1; base <= 1200; base += 3) {
      skewed.push(base + 2, base, base + 1);
    }
    const input = makeItems(skewed);

    const standardIter = runQuickSortIterative(input, {
      order: 'asc',
      partitionScheme: 'lomuto',
      pivotStrategy: 'first',
      smallerFirstOptimization: false,
      seed: 42,
      timeoutMs: 5000,
    });

    const optimizedIter = runQuickSortIterative(input, {
      order: 'asc',
      partitionScheme: 'lomuto',
      pivotStrategy: 'first',
      smallerFirstOptimization: true,
      seed: 42,
      timeoutMs: 5000,
    });

    expect(standardIter.result.status).toBe('success');
    expect(optimizedIter.result.status).toBe('success');
    expect(standardIter.result.maxStackDepth).toBeGreaterThan(200);
    expect(optimizedIter.result.maxStackDepth).toBeLessThanOrEqual(20);
  });

  it('TC-02: detects stack_overflow gracefully when recursive depth exceeds call stack', () => {
    // 25,000 sorted elements with worst-case last pivot in Lomuto exceeds V8 call stack
    const largeSorted = makeItems(Array.from({ length: 25000 }, (_, i) => i + 1));
    const rec = runQuickSortRecursive(largeSorted, {
      order: 'asc',
      partitionScheme: 'lomuto',
      pivotStrategy: 'last',
      smallerFirstOptimization: false,
      seed: 42,
      timeoutMs: 10000,
    });
    expect(['stack_overflow', 'timeout']).toContain(rec.result.status);
    expect(rec.result.isSortedVerified).toBe(false);
  });
});

describe('CSV Detection, Normalization, Partial Mode & Scenarios', () => {
  it('TC-08: strips UTF-8 BOM, auto-detects semicolon delimiter, skips NaN rows', () => {
    const raw =
      '\uFEFFPlace_Id;Place_Name;Category;City;Price;Rating\r\n' +
      '1;Monumen Nasional;Budaya;Jakarta;20000;4.6\r\n' +
      '2;Taman Mini;Taman Hiburan;Jakarta;25000;NaN\r\n' +
      '3;Pantai Kuta;Bahari;Bali;0;4.7\r\n';

    const { clean, hadBom } = stripUtf8Bom(raw);
    expect(hadBom).toBe(true);
    const delimiter = detectDelimiter(clean);
    expect(delimiter).toBe(';');

    const sig = detectCsvSignature([
      'Place_Id',
      'Place_Name',
      'Category',
      'City',
      'Price',
      'Rating',
    ]);
    expect(sig.role).toBe('places');
    if (sig.role !== 'places') throw new Error('Expected places role');

    const parsed = parseCsvWithMapping(
      clean,
      'custom.csv',
      raw.length,
      delimiter,
      hadBom,
      sig.mapping
    );
    expect(parsed.stats.validRows).toBe(2);
    expect(parsed.stats.skippedRows).toBe(1);
    expect(parsed.places?.[0].placeName).toBe('Monumen Nasional');
  });

  it('TC-07: triggers needs_mapping for unrecognized headers and rejects empty files', async () => {
    const emptyFile = new File([''], 'empty.csv', { type: 'text/csv' });
    await expect(processUploadedCsvFile(emptyFile)).rejects.toThrow();

    const customCsv = 'id_objek,judul,skor\n10,Kawah Putih,4.8\n';
    const customFile = new File([customCsv], 'olah_excel.csv', {
      type: 'text/csv',
    });
    const res = await processUploadedCsvFile(customFile);
    expect(res.kind).toBe('needs_mapping');
  });

  it('TC-09 & scenarios: supports ratings-only partial mode and synthetic scaling', () => {
    const ratingsCsv =
      'User_Id,Place_Id,Place_Ratings\n1,101,5\n2,101,4\n3,102,3\n';
    const sig = detectCsvSignature(['User_Id', 'Place_Id', 'Place_Ratings']);
    expect(sig.role).toBe('ratings');
    if (sig.role !== 'ratings') throw new Error('Expected ratings role');

    const outcome = parseCsvWithMapping(
      ratingsCsv,
      'tourism_rating.csv',
      ratingsCsv.length,
      ',',
      false,
      sig.mapping
    );
    const state = mergeDatasetState(createEmptyDatasetState(), outcome);
    expect(state.hasPlaces).toBe(false);
    expect(state.hasRatings).toBe(true);
    expect(state.destinations.length).toBe(2);
    expect(state.destinations[0].placeName).toBe('Place #101');
    expect(state.destinations[0].visitCount).toBe(2);
    expect(state.destinations[0].avgUserRating).toBe(4.5);

    const cfg: BenchmarkConfig = {
      target: 'destinations',
      sortKey: 'visit_count',
      sortOrder: 'desc',
      tieBreaker: 'place_id_asc',
      useSyntheticScaling: true,
      targetSize: 1000,
      scenario: 'nearly_sorted',
      perturbationPct: 5,
      seed: 42,
      partitionScheme: 'lomuto',
      pivotStrategy: 'median_of_three',
      smallerFirstOptimization: true,
      trials: 3,
      warmupRuns: 1,
      timeoutMs: 10000,
    };
    const prepared = prepareBenchmarkDataset(state, cfg);
    expect(prepared.length).toBe(1000);
  });

  it('TC-11 & FR-14: generates multi-page Top-50 PDF and valid CSV/JSON exports', () => {
    const destinations = Array.from({ length: 50 }, (_, i) => ({
      placeId: i + 1,
      placeName: `Destinasi Wisata Panjang Sekali Untuk Uji Pembungkusan Teks Nomor ${i + 1} di Nusantara`,
      description: 'Deskripsi',
      category: 'Budaya',
      city: 'Yogyakarta',
      price: 25000,
      rating: Number((4.0 + (i % 10) * 0.1).toFixed(2)),
      avgUserRating: 4.5,
      visitCount: 100 - i,
    }));

    const state = {
      ...createEmptyDatasetState(),
      placesFileName: 'tourism_with_id.csv',
      ratingsFileName: 'tourism_rating.csv',
      hasPlaces: true,
      hasRatings: true,
      destinations,
    };

    const run: BenchmarkRun = {
      runId: 'exp-20261217-001',
      timestamp: '2026-12-17T12:00:00.000Z',
      datasetSource: 'tourism_with_id + tourism_rating',
      recordCount: 50,
      isSyntheticScaled: false,
      config: {
        target: 'destinations',
        sortKey: 'visit_count',
        sortOrder: 'desc',
        tieBreaker: 'place_id_asc',
        useSyntheticScaling: false,
        targetSize: 50,
        scenario: 'shuffled',
        perturbationPct: 5,
        seed: 42,
        partitionScheme: 'lomuto',
        pivotStrategy: 'median_of_three',
        smallerFirstOptimization: true,
        trials: 3,
        warmupRuns: 1,
        timeoutMs: 15000,
      },
      userAgent: 'Vitest',
      recursive: {
        status: 'success',
        medianTimeMs: 0.42,
        trialTimesMs: [0.42],
        comparisons: 210,
        swaps: 84,
        maxStackDepth: 7,
        isSortedVerified: true,
        errorMessage: null,
      },
      iterative: {
        status: 'success',
        medianTimeMs: 0.39,
        trialTimesMs: [0.39],
        comparisons: 210,
        swaps: 84,
        maxStackDepth: 5,
        isSortedVerified: true,
        errorMessage: null,
        smallerFirstOptimization: true,
      },
      topSample: [],
    };

    const pdf = buildPdfDocument(
      {
        reportType: 'top_k',
        paperSize: 'a4',
        orientation: 'portrait',
        title: 'Uji Laporan Top-50',
        subtitle: 'Subjudul Uji',
        author: 'Tim Riset',
        includeCharts: false,
        decimals: 2,
        thousandsSeparator: 'id',
        topKCount: 50,
        topKSortMetric: 'visit_count',
      },
      state,
      [run],
      [],
      destinations
    );
    expect(pdf.getNumberOfPages()).toBeGreaterThanOrEqual(2);
    const arrBuf = pdf.output('arraybuffer');
    expect(arrBuf.byteLength).toBeGreaterThan(2000);

    const csv = exportRunsToCsv([run], state);
    expect(csv).toContain('exp-20261217-001');
    const json = JSON.parse(exportRunsToJson([run], state));
    expect(json.runs[0].run_id).toBe('exp-20261217-001');
  });
});
