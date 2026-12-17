import Papa from 'papaparse';
import type {
  CsvMappingPending,
  DatasetState,
  DestinationRecord,
  ManualColumnMapping,
  ParseQualityStats,
  PlacesColumnMapping,
  RatingsColumnMapping,
  RawRatingRecord,
} from '../types/sortlab';

export const MAX_CSV_BYTES = 25 * 1024 * 1024; // 25 MB per file

export interface CsvParseOutcome {
  kind: 'places' | 'ratings';
  stats: ParseQualityStats;
  places?: Omit<DestinationRecord, 'avgUserRating' | 'visitCount'>[];
  ratings?: Omit<RawRatingRecord, 'placeName'>[];
}

export interface CsvNeedsMappingOutcome {
  kind: 'needs_mapping';
  pending: CsvMappingPending;
}

export type CsvProcessResult = CsvParseOutcome | CsvNeedsMappingOutcome;

export function stripUtf8Bom(text: string): { clean: string; hadBom: boolean } {
  if (text.charCodeAt(0) === 0xfeff) {
    return { clean: text.slice(1), hadBom: true };
  }
  return { clean: text, hadBom: false };
}

export function detectDelimiter(sampleText: string): ',' | ';' {
  const firstLines = sampleText.split(/\r?\n/).slice(0, 5).join('\n');
  let commaCount = 0;
  let semiCount = 0;
  let inQuotes = false;

  for (let i = 0; i < firstLines.length; i++) {
    const ch = firstLines[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (!inQuotes) {
      if (ch === ',') commaCount += 1;
      else if (ch === ';') semiCount += 1;
    }
  }
  return semiCount > commaCount ? ';' : ',';
}

function normalizeHeader(h: string): string {
  return h.trim().toLowerCase().replace(/[\s_-]+/g, '_');
}

function findHeader(
  headers: string[],
  candidates: string[]
): string | undefined {
  const normalizedMap = new Map<string, string>();
  for (const h of headers) {
    normalizedMap.set(normalizeHeader(h), h);
  }
  for (const cand of candidates) {
    const found = normalizedMap.get(normalizeHeader(cand));
    if (found) return found;
  }
  return undefined;
}

export function detectCsvSignature(
  headers: string[]
):
  | { role: 'places'; mapping: PlacesColumnMapping }
  | { role: 'ratings'; mapping: RatingsColumnMapping }
  | { role: 'unknown'; suggestedRole: 'places' | 'ratings' } {
  const placeId = findHeader(headers, ['Place_Id', 'place_id', 'id', 'id_tempat']);
  const placeName = findHeader(headers, [
    'Place_Name',
    'place_name',
    'nama_destinasi',
    'name',
  ]);
  const rating = findHeader(headers, ['Rating', 'rating', 'dest_rating']);

  const userId = findHeader(headers, ['User_Id', 'user_id', 'id_user']);
  const placeRatings = findHeader(headers, [
    'Place_Ratings',
    'place_ratings',
    'user_rating',
    'rating_kunjungan',
  ]);

  if (userId && placeId && placeRatings) {
    return {
      role: 'ratings',
      mapping: {
        role: 'ratings',
        userId,
        placeId,
        placeRatings,
      },
    };
  }

  if (placeId && placeName && rating) {
    return {
      role: 'places',
      mapping: {
        role: 'places',
        placeId,
        placeName,
        rating,
        category: findHeader(headers, ['Category', 'category', 'kategori']),
        city: findHeader(headers, ['City', 'city', 'kota']),
        price: findHeader(headers, ['Price', 'price', 'harga']),
        description: findHeader(headers, ['Description', 'description', 'deskripsi']),
      },
    };
  }

  const suggestedRole: 'places' | 'ratings' =
    userId || placeRatings ? 'ratings' : 'places';
  return { role: 'unknown', suggestedRole };
}

function parseStrictNumber(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  const s = String(raw).trim();
  if (!s) return null;
  const normalized = s.replace(',', '.');
  const num = Number(normalized);
  return Number.isFinite(num) ? num : null;
}

function sanitizeText(raw: unknown, fallback: string): string {
  if (raw === null || raw === undefined) return fallback;
  const s = String(raw).trim();
  return s.length > 0 ? s : fallback;
}

export function parseCsvWithMapping(
  text: string,
  fileName: string,
  fileSizeBytes: number,
  delimiter: ',' | ';',
  hadUtf8Bom: boolean,
  mapping: ManualColumnMapping
): CsvParseOutcome {
  const parsed = Papa.parse<Record<string, string>>(text, {
    header: true,
    delimiter,
    skipEmptyLines: true,
    transformHeader: (h) => h.trim(),
  });

  const rows = parsed.data ?? [];
  const warnings: string[] = [];
  let skippedRows = 0;

  if (mapping.role === 'places') {
    const places: Omit<DestinationRecord, 'avgUserRating' | 'visitCount'>[] = [];
    const seenIds = new Set<number>();

    for (let idx = 0; idx < rows.length; idx++) {
      const row = rows[idx];
      const placeId = parseStrictNumber(row[mapping.placeId]);
      const rating = parseStrictNumber(row[mapping.rating]);
      const placeName = sanitizeText(row[mapping.placeName], '');

      if (placeId === null || rating === null || !placeName) {
        skippedRows += 1;
        if (warnings.length < 5) {
          warnings.push(
            `Baris ${idx + 2}: nilai Place_Id, Place_Name, atau Rating tidak valid`
          );
        }
        continue;
      }

      const intId = Math.round(placeId);
      if (seenIds.has(intId)) {
        skippedRows += 1;
        if (warnings.length < 5) {
          warnings.push(`Baris ${idx + 2}: Place_Id duplikat (${intId}) dilewati`);
        }
        continue;
      }
      seenIds.add(intId);

      places.push({
        placeId: intId,
        placeName,
        description: mapping.description
          ? sanitizeText(row[mapping.description], '')
          : '',
        category: mapping.category
          ? sanitizeText(row[mapping.category], 'Umum')
          : 'Umum',
        city: mapping.city
          ? sanitizeText(row[mapping.city], 'Tidak Diketahui')
          : 'Tidak Diketahui',
        price: mapping.price ? parseStrictNumber(row[mapping.price]) : null,
        rating: Number(rating.toFixed(4)),
      });
    }

    if (places.length === 0) {
      throw new Error(
        `Tidak ada baris destinasi valid pada berkas "${fileName}". Periksa pemetaan kolom dan format angka.`
      );
    }

    return {
      kind: 'places',
      places,
      stats: {
        fileName,
        fileSizeBytes,
        delimiter,
        hadUtf8Bom,
        totalRows: rows.length,
        validRows: places.length,
        skippedRows,
        sampleWarnings: warnings,
        detectedRole: 'places',
      },
    };
  } else {
    const ratings: Omit<RawRatingRecord, 'placeName'>[] = [];
    for (let idx = 0; idx < rows.length; idx++) {
      const row = rows[idx];
      const userId = parseStrictNumber(row[mapping.userId]);
      const placeId = parseStrictNumber(row[mapping.placeId]);
      const placeRatings = parseStrictNumber(row[mapping.placeRatings]);

      if (userId === null || placeId === null || placeRatings === null) {
        skippedRows += 1;
        if (warnings.length < 5) {
          warnings.push(
            `Baris ${idx + 2}: nilai User_Id, Place_Id, atau Place_Ratings tidak valid`
          );
        }
        continue;
      }

      ratings.push({
        rowIndex: idx + 1,
        userId: Math.round(userId),
        placeId: Math.round(placeId),
        placeRatings: Number(placeRatings.toFixed(4)),
      });
    }

    if (ratings.length === 0) {
      throw new Error(
        `Tidak ada baris log kunjungan valid pada berkas "${fileName}". Periksa pemetaan kolom dan format angka.`
      );
    }

    return {
      kind: 'ratings',
      ratings,
      stats: {
        fileName,
        fileSizeBytes,
        delimiter,
        hadUtf8Bom,
        totalRows: rows.length,
        validRows: ratings.length,
        skippedRows,
        sampleWarnings: warnings,
        detectedRole: 'ratings',
      },
    };
  }
}

export async function processUploadedCsvFile(
  file: File
): Promise<CsvProcessResult> {
  if (file.size === 0) {
    throw new Error(`Berkas "${file.name}" kosong (0 byte).`);
  }
  if (file.size > MAX_CSV_BYTES) {
    throw new Error(
      `Ukuran berkas "${file.name}" (${(file.size / 1024 / 1024).toFixed(2)} MB) melebihi batas maksimal 25 MB.`
    );
  }
  if (!file.name.toLowerCase().endsWith('.csv')) {
    throw new Error(
      `Format berkas "${file.name}" tidak didukung. Unggah berkas berekstensi .csv.`
    );
  }

  const rawText = await file.text();
  const { clean, hadBom } = stripUtf8Bom(rawText);
  if (!clean.trim()) {
    throw new Error(`Berkas "${file.name}" tidak berisi data CSV.`);
  }

  const delimiter = detectDelimiter(clean);
  const headParse = Papa.parse<Record<string, string>>(clean, {
    header: true,
    delimiter,
    preview: 5,
    skipEmptyLines: true,
    transformHeader: (h) => h.trim(),
  });

  const headers = (headParse.meta.fields ?? []).filter((h) => h.length > 0);
  if (headers.length < 2) {
    throw new Error(
      `Header kolom pada "${file.name}" tidak terbaca dengan benar. Pastikan pemisah berupa koma (,) atau titik koma (;).`
    );
  }

  const sig = detectCsvSignature(headers);
  if (sig.role === 'unknown') {
    return {
      kind: 'needs_mapping',
      pending: {
        file,
        headers,
        delimiter,
        hadUtf8Bom: hadBom,
        previewRows: headParse.data ?? [],
        suggestedRole: sig.suggestedRole,
      },
    };
  }

  return parseCsvWithMapping(
    clean,
    file.name,
    file.size,
    delimiter,
    hadBom,
    sig.mapping
  );
}

export function mergeDatasetState(
  prev: DatasetState,
  outcome: CsvParseOutcome
): DatasetState {
  const placesList: Omit<DestinationRecord, 'avgUserRating' | 'visitCount'>[] =
    outcome.kind === 'places'
      ? outcome.places ?? []
      : prev.hasPlaces
      ? prev.destinations.map((d) => ({
          placeId: d.placeId,
          placeName: d.placeName,
          description: d.description,
          category: d.category,
          city: d.city,
          price: d.price,
          rating: d.rating,
        }))
      : [];

  const ratingsList: Omit<RawRatingRecord, 'placeName'>[] =
    outcome.kind === 'ratings'
      ? outcome.ratings ?? []
      : prev.hasRatings
      ? prev.rawRatings.map((r) => ({
          rowIndex: r.rowIndex,
          userId: r.userId,
          placeId: r.placeId,
          placeRatings: r.placeRatings,
        }))
      : [];

  const hasPlaces = outcome.kind === 'places' ? true : prev.hasPlaces;
  const hasRatings = outcome.kind === 'ratings' ? true : prev.hasRatings;

  // Aggregate visit_count and avgUserRating per Place_Id
  const agg = new Map<number, { count: number; sum: number }>();
  for (let i = 0; i < ratingsList.length; i++) {
    const r = ratingsList[i];
    const current = agg.get(r.placeId);
    if (current) {
      current.count += 1;
      current.sum += r.placeRatings;
    } else {
      agg.set(r.placeId, { count: 1, sum: r.placeRatings });
    }
  }

  const placeNameById = new Map<number, string>();
  const destinations: DestinationRecord[] = [];

  if (hasPlaces) {
    for (const p of placesList) {
      placeNameById.set(p.placeId, p.placeName);
      const stats = agg.get(p.placeId);
      destinations.push({
        ...p,
        visitCount: stats ? stats.count : 0,
        avgUserRating: stats ? Number((stats.sum / stats.count).toFixed(4)) : null,
      });
    }
  } else if (hasRatings) {
    // Partial mode: only tourism_rating.csv uploaded
    for (const [placeId, stats] of agg.entries()) {
      const avg = Number((stats.sum / stats.count).toFixed(4));
      const fallbackName = `Place #${placeId}`;
      placeNameById.set(placeId, fallbackName);
      destinations.push({
        placeId,
        placeName: fallbackName,
        description: '',
        category: 'Belum Tersedia',
        city: 'Belum Tersedia',
        price: null,
        rating: avg,
        avgUserRating: avg,
        visitCount: stats.count,
      });
    }
    destinations.sort((a, b) => a.placeId - b.placeId);
  }

  const rawRatings: RawRatingRecord[] = ratingsList.map((r) => ({
    ...r,
    placeName: placeNameById.get(r.placeId) ?? `Place #${r.placeId}`,
  }));

  const cities = Array.from(
    new Set(destinations.map((d) => d.city).filter((c) => c.length > 0))
  ).sort((a, b) => a.localeCompare(b));

  const categories = Array.from(
    new Set(destinations.map((d) => d.category).filter((c) => c.length > 0))
  ).sort((a, b) => a.localeCompare(b));

  return {
    placesFileName:
      outcome.kind === 'places' ? outcome.stats.fileName : prev.placesFileName,
    ratingsFileName:
      outcome.kind === 'ratings' ? outcome.stats.fileName : prev.ratingsFileName,
    hasPlaces,
    hasRatings,
    placesStats: outcome.kind === 'places' ? outcome.stats : prev.placesStats,
    ratingsStats: outcome.kind === 'ratings' ? outcome.stats : prev.ratingsStats,
    destinations,
    rawRatings,
    cities,
    categories,
  };
}

export function createEmptyDatasetState(): DatasetState {
  return {
    placesFileName: null,
    ratingsFileName: null,
    hasPlaces: false,
    hasRatings: false,
    placesStats: null,
    ratingsStats: null,
    destinations: [],
    rawRatings: [],
    cities: [],
    categories: [],
  };
}
