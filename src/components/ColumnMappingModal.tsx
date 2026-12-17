import React, { useEffect, useState } from 'react';
import type { CsvMappingPending, ManualColumnMapping } from '../types/sortlab';

interface ColumnMappingModalProps {
  pending: CsvMappingPending;
  onConfirm: (mapping: ManualColumnMapping) => void;
  onCancel: () => void;
}

export const ColumnMappingModal: React.FC<ColumnMappingModalProps> = ({
  pending,
  onConfirm,
  onCancel,
}) => {
  const [role, setRole] = useState<'places' | 'ratings'>(pending.suggestedRole);
  const headers = pending.headers;

  const [placeId, setPlaceId] = useState(headers[0] ?? '');
  const [placeName, setPlaceName] = useState(headers[1] ?? headers[0] ?? '');
  const [rating, setRating] = useState(headers[2] ?? headers[0] ?? '');
  const [category, setCategory] = useState('');
  const [city, setCity] = useState('');
  const [price, setPrice] = useState('');

  const [userId, setUserId] = useState(headers[0] ?? '');
  const [ratingPlaceId, setRatingPlaceId] = useState(headers[1] ?? headers[0] ?? '');
  const [placeRatings, setPlaceRatings] = useState(headers[2] ?? headers[0] ?? '');

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onCancel]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (role === 'places') {
      onConfirm({
        role: 'places',
        placeId,
        placeName,
        rating,
        category: category || undefined,
        city: city || undefined,
        price: price || undefined,
      });
    } else {
      onConfirm({
        role: 'ratings',
        userId,
        placeId: ratingPlaceId,
        placeRatings,
      });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mapping-modal-title"
    >
      <div
        className="w-full max-w-2xl rounded-lg border p-6 shadow-xl max-h-[90vh] overflow-y-auto"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
          color: 'var(--ink-primary)',
        }}
      >
        <div className="flex items-start justify-between gap-4 border-b pb-4" style={{ borderColor: 'var(--border-subtle)' }}>
          <div>
            <h2 id="mapping-modal-title" className="font-display text-xl font-semibold">
              Pemetaan Kolom Manual
            </h2>
            <p className="mt-1 text-sm" style={{ color: 'var(--ink-secondary)' }}>
              Header pada berkas <span className="font-mono-tabular font-medium">{pending.file.name}</span> tidak cocok dengan format standar. Pilih kolom yang sesuai sebelum melanjutkan.
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[44px] min-w-[44px] rounded-md border px-3 text-sm font-medium transition-colors hover:opacity-80"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--ink-secondary)' }}
          >
            Tutup
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-5">
          <div>
            <span className="block text-sm font-semibold mb-2">Peran Berkas CSV</span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label
                htmlFor="role-places"
                className="flex items-center gap-3 rounded-md border p-3 min-h-[44px]"
                style={{
                  borderColor: role === 'places' ? 'var(--brand-iterative)' : 'var(--border-subtle)',
                  backgroundColor: role === 'places' ? 'var(--brand-iterative-soft)' : 'var(--bg-recessed)',
                }}
              >
                <input
                  id="role-places"
                  type="radio"
                  name="csvRole"
                  checked={role === 'places'}
                  onChange={() => setRole('places')}
                />
                <span className="text-sm font-medium">Data Master Destinasi (tourism_with_id)</span>
              </label>

              <label
                htmlFor="role-ratings"
                className="flex items-center gap-3 rounded-md border p-3 min-h-[44px]"
                style={{
                  borderColor: role === 'ratings' ? 'var(--brand-iterative)' : 'var(--border-subtle)',
                  backgroundColor: role === 'ratings' ? 'var(--brand-iterative-soft)' : 'var(--bg-recessed)',
                }}
              >
                <input
                  id="role-ratings"
                  type="radio"
                  name="csvRole"
                  checked={role === 'ratings'}
                  onChange={() => setRole('ratings')}
                />
                <span className="text-sm font-medium">Log Kunjungan / Rating (tourism_rating)</span>
              </label>
            </div>
          </div>

          {role === 'places' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="map-place-id" className="block text-xs font-semibold mb-1">
                  Kolom ID Destinasi (Wajib)
                </label>
                <select
                  id="map-place-id"
                  value={placeId}
                  onChange={(e) => setPlaceId(e.target.value)}
                  className="w-full min-h-[44px] rounded-md border px-3 text-sm"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
                >
                  {headers.map((h) => (
                    <option key={h} value={h}>{h}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="map-place-name" className="block text-xs font-semibold mb-1">
                  Kolom Nama Destinasi (Wajib)
                </label>
                <select
                  id="map-place-name"
                  value={placeName}
                  onChange={(e) => setPlaceName(e.target.value)}
                  className="w-full min-h-[44px] rounded-md border px-3 text-sm"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
                >
                  {headers.map((h) => (
                    <option key={h} value={h}>{h}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="map-rating" className="block text-xs font-semibold mb-1">
                  Kolom Rating Numerik (Wajib)
                </label>
                <select
                  id="map-rating"
                  value={rating}
                  onChange={(e) => setRating(e.target.value)}
                  className="w-full min-h-[44px] rounded-md border px-3 text-sm"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
                >
                  {headers.map((h) => (
                    <option key={h} value={h}>{h}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="map-city" className="block text-xs font-semibold mb-1">
                  Kolom Kota (Opsional)
                </label>
                <select
                  id="map-city"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full min-h-[44px] rounded-md border px-3 text-sm"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
                >
                  <option value="">(Tidak dipetakan)</option>
                  {headers.map((h) => (
                    <option key={h} value={h}>{h}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="map-category" className="block text-xs font-semibold mb-1">
                  Kolom Kategori (Opsional)
                </label>
                <select
                  id="map-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full min-h-[44px] rounded-md border px-3 text-sm"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
                >
                  <option value="">(Tidak dipetakan)</option>
                  {headers.map((h) => (
                    <option key={h} value={h}>{h}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="map-price" className="block text-xs font-semibold mb-1">
                  Kolom Harga Tiket (Opsional)
                </label>
                <select
                  id="map-price"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  className="w-full min-h-[44px] rounded-md border px-3 text-sm"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
                >
                  <option value="">(Tidak dipetakan)</option>
                  {headers.map((h) => (
                    <option key={h} value={h}>{h}</option>
                  ))}
                </select>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="map-user-id" className="block text-xs font-semibold mb-1">
                  Kolom User_Id (Wajib)
                </label>
                <select
                  id="map-user-id"
                  value={userId}
                  onChange={(e) => setUserId(e.target.value)}
                  className="w-full min-h-[44px] rounded-md border px-3 text-sm"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
                >
                  {headers.map((h) => (
                    <option key={h} value={h}>{h}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="map-r-place-id" className="block text-xs font-semibold mb-1">
                  Kolom Place_Id (Wajib)
                </label>
                <select
                  id="map-r-place-id"
                  value={ratingPlaceId}
                  onChange={(e) => setRatingPlaceId(e.target.value)}
                  className="w-full min-h-[44px] rounded-md border px-3 text-sm"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
                >
                  {headers.map((h) => (
                    <option key={h} value={h}>{h}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="map-r-rating" className="block text-xs font-semibold mb-1">
                  Kolom Place_Ratings (Wajib)
                </label>
                <select
                  id="map-r-rating"
                  value={placeRatings}
                  onChange={(e) => setPlaceRatings(e.target.value)}
                  className="w-full min-h-[44px] rounded-md border px-3 text-sm"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
                >
                  {headers.map((h) => (
                    <option key={h} value={h}>{h}</option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {pending.previewRows.length > 0 && (
            <div>
              <p className="text-xs font-semibold mb-2" style={{ color: 'var(--ink-secondary)' }}>
                Pratinjau 3 Baris Pertama (Delimiter: &quot;{pending.delimiter}&quot;)
              </p>
              <div className="overflow-x-auto rounded-md border" style={{ borderColor: 'var(--border-subtle)' }}>
                <table className="w-full text-left text-xs">
                  <thead style={{ backgroundColor: 'var(--bg-recessed)' }}>
                    <tr>
                      {headers.slice(0, 6).map((h) => (
                        <th key={h} className="px-3 py-2 font-semibold whitespace-nowrap">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {pending.previewRows.slice(0, 3).map((row, idx) => (
                      <tr key={idx} className="border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                        {headers.slice(0, 6).map((h) => (
                          <td key={h} className="px-3 py-1.5 font-mono-tabular whitespace-nowrap">
                            {row[h] ?? ''}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <button
              type="button"
              onClick={onCancel}
              className="min-h-[44px] rounded-md border px-4 text-sm font-medium"
              style={{ borderColor: 'var(--border-strong)' }}
            >
              Batalkan
            </button>
            <button
              type="submit"
              className="min-h-[44px] rounded-md px-5 text-sm font-semibold text-white"
              style={{ backgroundColor: 'var(--accent-teal)' }}
            >
              Terapkan Pemetaan &amp; Muat Data
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
