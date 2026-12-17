import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type {
  BatchSweepPoint,
  BenchmarkRun,
  DatasetState,
  DestinationRecord,
  RunStatus,
} from '../types/sortlab';
import {
  formatInteger,
  formatMs,
  formatTimestampId,
  PARTITION_LABELS,
  PIVOT_LABELS,
  SCENARIO_LABELS,
  SORT_KEY_LABELS,
  SORT_ORDER_LABELS,
  type ThousandsSeparator,
} from '../utils/formatters';

export type PdfReportType = 'benchmark_summary' | 'batch_sweep' | 'top_k';
export type PdfPaperSize = 'a4' | 'letter';
export type PdfOrientation = 'portrait' | 'landscape';

export interface PdfExportOptions {
  reportType: PdfReportType;
  paperSize: PdfPaperSize;
  orientation: PdfOrientation;
  title: string;
  subtitle: string;
  author: string;
  includeCharts: boolean;
  decimals: 2 | 3 | 4;
  thousandsSeparator: ThousandsSeparator;
  topKCount: 10 | 20 | 50;
  topKSortMetric: 'rating' | 'visit_count';
}

function statusBadgeText(status: RunStatus): string {
  switch (status) {
    case 'success':
      return '[OK] Sukses';
    case 'stack_overflow':
      return '[!] Stack Overflow (SO)';
    case 'timeout':
      return '[!] Timeout (TO)';
    case 'error':
      return '[X] Galat';
  }
}

function drawBarChartToDataUrl(
  title: string,
  yLabel: string,
  labels: string[],
  recValues: (number | null)[],
  iterValues: (number | null)[],
  decimals: 2 | 3 | 4
): string {
  if (typeof document === 'undefined') return '';
  const width = 1100;
  const height = 420;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Crisp academic white background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = '#D4CFC3';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(1, 1, width - 2, height - 2);

  // Title
  ctx.fillStyle = '#161B26';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText(title, 28, 36);

  // Legend
  ctx.fillStyle = '#C2410C';
  ctx.fillRect(width - 330, 20, 16, 16);
  ctx.fillStyle = '#161B26';
  ctx.font = '14px sans-serif';
  ctx.fillText('Rekursif', width - 306, 33);

  ctx.fillStyle = '#1D4ED8';
  ctx.fillRect(width - 210, 20, 16, 16);
  ctx.fillStyle = '#161B26';
  ctx.fillText('Iteratif (Explicit Stack)', width - 186, 33);

  const padLeft = 86;
  const padRight = 32;
  const padTop = 64;
  const padBottom = 86;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const allVals = [...recValues, ...iterValues].filter(
    (v): v is number => v !== null && Number.isFinite(v)
  );
  const maxVal = Math.max(1, ...allVals) * 1.15;

  // Grid lines
  ctx.strokeStyle = '#E6E1D6';
  ctx.lineWidth = 1;
  ctx.fillStyle = '#4B5565';
  ctx.font = '12px monospace';
  const gridSteps = 4;
  for (let g = 0; g <= gridSteps; g++) {
    const y = padTop + plotH - (g / gridSteps) * plotH;
    const val = (g / gridSteps) * maxVal;
    ctx.beginPath();
    ctx.moveTo(padLeft, y);
    ctx.lineTo(padLeft + plotW, y);
    ctx.stroke();

    const labelStr = val >= 100 ? Math.round(val).toString() : val.toFixed(decimals === 4 ? 2 : 1);
    ctx.textAlign = 'right';
    ctx.fillText(labelStr, padLeft - 10, y + 4);
  }

  // Y axis label
  ctx.save();
  ctx.translate(22, padTop + plotH / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.textAlign = 'center';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillStyle = '#334155';
  ctx.fillText(yLabel, 0, 0);
  ctx.restore();

  const visibleCount = Math.min(labels.length, 8);
  const startIdx = Math.max(0, labels.length - visibleCount);
  const sliceLabels = labels.slice(startIdx);
  const sliceRec = recValues.slice(startIdx);
  const sliceIter = iterValues.slice(startIdx);

  const groupW = plotW / Math.max(1, sliceLabels.length);
  const barW = Math.min(34, Math.max(12, groupW * 0.28));
  const gap = 6;

  for (let i = 0; i < sliceLabels.length; i++) {
    const cx = padLeft + i * groupW + groupW / 2;
    const rVal = sliceRec[i];
    const iVal = sliceIter[i];

    // Recursive bar
    if (rVal !== null && Number.isFinite(rVal)) {
      const h = (rVal / maxVal) * plotH;
      ctx.fillStyle = '#C2410C';
      ctx.fillRect(cx - barW - gap / 2, padTop + plotH - h, barW, h);
    } else {
      // Mark SO/TO indicator at baseline
      ctx.fillStyle = '#991B1B';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('SO/TO', cx - barW / 2 - gap / 2, padTop + plotH - 8);
    }

    // Iterative bar
    if (iVal !== null && Number.isFinite(iVal)) {
      const h = (iVal / maxVal) * plotH;
      ctx.fillStyle = '#1D4ED8';
      ctx.fillRect(cx + gap / 2, padTop + plotH - h, barW, h);
    } else {
      ctx.fillStyle = '#991B1B';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('TO', cx + barW / 2 + gap / 2, padTop + plotH - 8);
    }

    // X label (wrap or truncate cleanly)
    ctx.fillStyle = '#161B26';
    ctx.font = '12px sans-serif';
    ctx.textAlign = 'center';
    const rawLbl = sliceLabels[i];
    const shortLbl = rawLbl.length > 18 ? `${rawLbl.slice(0, 16)}..` : rawLbl;
    ctx.fillText(shortLbl, cx, padTop + plotH + 22);
  }

  return canvas.toDataURL('image/png', 1.0);
}

function drawSweepLineChartToDataUrl(
  title: string,
  yLabel: string,
  points: BatchSweepPoint[],
  metric: 'time' | 'stack'
): string {
  if (typeof document === 'undefined') return '';
  const width = 1100;
  const height = 400;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = '#D4CFC3';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(1, 1, width - 2, height - 2);

  ctx.fillStyle = '#161B26';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText(title, 28, 36);

  ctx.fillStyle = '#C2410C';
  ctx.fillRect(width - 330, 20, 16, 16);
  ctx.fillStyle = '#161B26';
  ctx.font = '14px sans-serif';
  ctx.fillText('Rekursif', width - 306, 33);

  ctx.fillStyle = '#1D4ED8';
  ctx.fillRect(width - 210, 20, 16, 16);
  ctx.fillStyle = '#161B26';
  ctx.fillText('Iteratif (Explicit Stack)', width - 186, 33);

  const padLeft = 86;
  const padRight = 40;
  const padTop = 64;
  const padBottom = 72;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const uniqueSizes = Array.from(new Set(points.map((p) => p.size))).sort(
    (a, b) => a - b
  );
  // Aggregate by size (average across scenarios if multiple) or plot first scenario cleanly
  const firstScenario = points[0]?.scenario;
  const filtered = points.filter((p) => p.scenario === firstScenario);

  const recVals = filtered.map((p) =>
    metric === 'time' ? p.recursiveTimeMs : p.recursiveStackDepth
  );
  const iterVals = filtered.map((p) =>
    metric === 'time' ? p.iterativeTimeMs : p.iterativeStackDepth
  );
  const allVals = [...recVals, ...iterVals].filter(
    (v): v is number => v !== null && Number.isFinite(v)
  );
  const maxVal = Math.max(1, ...allVals) * 1.15;

  ctx.strokeStyle = '#E6E1D6';
  ctx.lineWidth = 1;
  ctx.fillStyle = '#4B5565';
  ctx.font = '12px monospace';
  for (let g = 0; g <= 4; g++) {
    const y = padTop + plotH - (g / 4) * plotH;
    const val = (g / 4) * maxVal;
    ctx.beginPath();
    ctx.moveTo(padLeft, y);
    ctx.lineTo(padLeft + plotW, y);
    ctx.stroke();
    ctx.textAlign = 'right';
    ctx.fillText(
      val >= 100 ? Math.round(val).toString() : val.toFixed(1),
      padLeft - 10,
      y + 4
    );
  }

  ctx.save();
  ctx.translate(22, padTop + plotH / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.textAlign = 'center';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillStyle = '#334155';
  ctx.fillText(yLabel, 0, 0);
  ctx.restore();

  const xForIdx = (i: number) =>
    filtered.length <= 1
      ? padLeft + plotW / 2
      : padLeft + (i / (filtered.length - 1)) * plotW;

  const drawSeries = (vals: (number | null)[], color: string) => {
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    let started = false;
    for (let i = 0; i < vals.length; i++) {
      const v = vals[i];
      if (v === null || !Number.isFinite(v)) {
        started = false;
        continue;
      }
      const x = xForIdx(i);
      const y = padTop + plotH - (v / maxVal) * plotH;
      if (!started) {
        ctx.moveTo(x, y);
        started = true;
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.stroke();

    for (let i = 0; i < vals.length; i++) {
      const v = vals[i];
      if (v === null || !Number.isFinite(v)) continue;
      const x = xForIdx(i);
      const y = padTop + plotH - (v / maxVal) * plotH;
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  drawSeries(recVals, '#C2410C');
  drawSeries(iterVals, '#1D4ED8');

  ctx.fillStyle = '#161B26';
  ctx.font = '12px monospace';
  ctx.textAlign = 'center';
  for (let i = 0; i < filtered.length; i++) {
    const x = xForIdx(i);
    ctx.fillText(`N=${uniqueSizes[i] ?? filtered[i].size}`, x, padTop + plotH + 24);
  }

  return canvas.toDataURL('image/png', 1.0);
}

export function buildPdfDocument(
  options: PdfExportOptions,
  dataset: DatasetState,
  runs: BenchmarkRun[],
  sweepPoints: BatchSweepPoint[],
  sortedDestinations: DestinationRecord[]
): jsPDF {
  const doc = new jsPDF({
    orientation: options.orientation,
    unit: 'mm',
    format: options.paperSize,
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  let cursorY = 16;

  // Report Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(22, 27, 38);
  doc.text(options.title || 'Laporan Benchmark IndoTourism SortLab', marginX, cursorY);
  cursorY += 6;

  if (options.subtitle.trim()) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(75, 85, 101);
    doc.text(options.subtitle.trim(), marginX, cursorY);
    cursorY += 5;
  }

  // Metadata Box (FR-17)
  const metaLines: string[] = [
    `Tanggal Ekspor: ${formatTimestampId(new Date().toISOString())}${
      options.author.trim() ? `  |  Penyusun: ${options.author.trim()}` : ''
    }`,
    `Berkas Dataset: ${dataset.placesFileName ?? '(Master tidak dimuat)'} & ${
      dataset.ratingsFileName ?? '(Log Kunjungan tidak dimuat)'
    }`,
  ];
  const latestRun = runs[0];
  if (latestRun) {
    metaLines.push(
      `Konfigurasi Terakhir: N=${formatInteger(
        latestRun.recordCount,
        options.thousandsSeparator
      )}, Pivot=${PIVOT_LABELS[latestRun.config.pivotStrategy]}, Partisi=${
        PARTITION_LABELS[latestRun.config.partitionScheme]
      }, Seed=${latestRun.config.seed}`
    );
  }
  metaLines.push(
    `Lingkungan Browser: ${
      typeof navigator !== 'undefined' ? navigator.userAgent : 'Browser Client'
    }`
  );

  doc.setFillColor(245, 243, 238);
  doc.setDrawColor(212, 207, 195);
  const wrappedMeta = doc.splitTextToSize(
    metaLines.join('\n'),
    pageWidth - marginX * 2 - 6
  );
  const boxHeight = wrappedMeta.length * 4.2 + 5;
  doc.roundedRect(marginX, cursorY, pageWidth - marginX * 2, boxHeight, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  doc.text(wrappedMeta, marginX + 3, cursorY + 4.5);
  cursorY += boxHeight + 6;

  // Report Body by Type
  if (options.reportType === 'benchmark_summary') {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(22, 27, 38);
    doc.text('1. Tabel Perbandingan Quick Sort Rekursif vs Iteratif', marginX, cursorY);
    cursorY += 3;

    const rows = runs.map((r, idx) => [
      String(idx + 1),
      `${SCENARIO_LABELS[r.config.scenario]}\n(${PIVOT_LABELS[r.config.pivotStrategy]} / ${
        r.config.partitionScheme === 'lomuto' ? 'Lomuto' : 'Hoare'
      })`,
      formatInteger(r.recordCount, options.thousandsSeparator),
      `${SORT_KEY_LABELS[r.config.sortKey]}\n(${SORT_ORDER_LABELS[r.config.sortOrder]})`,
      `${statusBadgeText(r.recursive.status)}\n${formatMs(
        r.recursive.medianTimeMs,
        options.decimals,
        options.thousandsSeparator
      )} ms`,
      `${formatInteger(
        r.recursive.comparisons,
        options.thousandsSeparator
      )} / ${formatInteger(r.recursive.swaps, options.thousandsSeparator)}`,
      formatInteger(r.recursive.maxStackDepth, options.thousandsSeparator),
      `${statusBadgeText(r.iterative.status)}\n${formatMs(
        r.iterative.medianTimeMs,
        options.decimals,
        options.thousandsSeparator
      )} ms`,
      `${formatInteger(
        r.iterative.comparisons,
        options.thousandsSeparator
      )} / ${formatInteger(r.iterative.swaps, options.thousandsSeparator)}`,
      `${formatInteger(r.iterative.maxStackDepth, options.thousandsSeparator)}${
        r.config.smallerFirstOptimization ? ' (Opt)' : ''
      }`,
    ]);

    autoTable(doc, {
      startY: cursorY,
      margin: { left: marginX, right: marginX, bottom: 18 },
      showHead: 'everyPage',
      head: [
        [
          '#',
          'Skenario & Pivot',
          'N',
          'Kunci & Arah',
          'Rekursif\nStatus / Waktu',
          'Rekursif\nCmp / Swap',
          'Stack\nRek',
          'Iteratif\nStatus / Waktu',
          'Iteratif\nCmp / Swap',
          'Stack\nIter',
        ],
      ],
      body:
        rows.length > 0
          ? rows
          : [['-', 'Belum ada riwayat benchmark pada sesi ini.', '-', '-', '-', '-', '-', '-', '-', '-']],
      styles: {
        fontSize: 7.5,
        cellPadding: 2.2,
        overflow: 'linebreak',
        valign: 'middle',
        textColor: [22, 27, 38],
        lineColor: [215, 210, 200],
        lineWidth: 0.2,
      },
      headStyles: {
        fillColor: [22, 27, 38],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        halign: 'left',
      },
      alternateRowStyles: {
        fillColor: [249, 248, 245],
      },
      didParseCell: (data) => {
        if (data.section === 'body' && (data.column.index === 4 || data.column.index === 7)) {
          const text = String(data.cell.raw ?? '');
          if (text.includes('Stack Overflow') || text.includes('Timeout')) {
            data.cell.styles.fillColor = [254, 226, 226];
            data.cell.styles.textColor = [153, 27, 27];
            data.cell.styles.fontStyle = 'bold';
          }
        }
      },
    });

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    cursorY = ((doc as any).lastAutoTable?.finalY ?? cursorY + 20) + 8;

    if (options.includeCharts && runs.length > 0) {
      const labels = runs.map(
        (r, i) => `#${i + 1} ${SCENARIO_LABELS[r.config.scenario].split(' ')[0]} (N=${r.recordCount})`
      );
      const timeImg = drawBarChartToDataUrl(
        'Perbandingan Waktu Eksekusi Median (ms)',
        'Waktu (ms)',
        labels,
        runs.map((r) => r.recursive.medianTimeMs),
        runs.map((r) => r.iterative.medianTimeMs),
        options.decimals
      );
      const stackImg = drawBarChartToDataUrl(
        'Perbandingan Kedalaman Maksimum Stack (Frames)',
        'Kedalaman Stack',
        labels,
        runs.map((r) => r.recursive.maxStackDepth),
        runs.map((r) => r.iterative.maxStackDepth),
        options.decimals
      );

      const chartW = pageWidth - marginX * 2;
      const chartH = chartW * (420 / 1100);

      if (cursorY + chartH > pageHeight - 20) {
        doc.addPage();
        cursorY = 16;
      }
      if (timeImg) {
        doc.addImage(timeImg, 'PNG', marginX, cursorY, chartW, chartH);
        cursorY += chartH + 6;
      }
      if (cursorY + chartH > pageHeight - 20) {
        doc.addPage();
        cursorY = 16;
      }
      if (stackImg) {
        doc.addImage(stackImg, 'PNG', marginX, cursorY, chartW, chartH);
        cursorY += chartH + 6;
      }
    }
  } else if (options.reportType === 'batch_sweep') {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(22, 27, 38);
    doc.text('1. Tabel Hasil Batch Sweep (Kurva Skalabilitas N)', marginX, cursorY);
    cursorY += 3;

    const rows = sweepPoints.map((pt) => [
      formatInteger(pt.size, options.thousandsSeparator),
      SCENARIO_LABELS[pt.scenario],
      PIVOT_LABELS[pt.pivotStrategy],
      statusBadgeText(pt.recursiveStatus),
      formatMs(pt.recursiveTimeMs, options.decimals, options.thousandsSeparator),
      formatInteger(pt.recursiveStackDepth, options.thousandsSeparator),
      statusBadgeText(pt.iterativeStatus),
      formatMs(pt.iterativeTimeMs, options.decimals, options.thousandsSeparator),
      formatInteger(pt.iterativeStackDepth, options.thousandsSeparator),
    ]);

    autoTable(doc, {
      startY: cursorY,
      margin: { left: marginX, right: marginX, bottom: 18 },
      showHead: 'everyPage',
      head: [
        [
          'Ukuran N',
          'Skenario',
          'Pivot',
          'Status Rekursif',
          'Waktu Rek (ms)',
          'Stack Rek',
          'Status Iteratif',
          'Waktu Iter (ms)',
          'Stack Iter',
        ],
      ],
      body:
        rows.length > 0
          ? rows
          : [['-', 'Belum ada hasil Batch Sweep.', '-', '-', '-', '-', '-', '-', '-']],
      styles: {
        fontSize: 8,
        cellPadding: 2.3,
        overflow: 'linebreak',
        textColor: [22, 27, 38],
      },
      headStyles: {
        fillColor: [22, 27, 38],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
      },
      alternateRowStyles: {
        fillColor: [249, 248, 245],
      },
      didParseCell: (data) => {
        if (data.section === 'body' && (data.column.index === 3 || data.column.index === 6)) {
          const text = String(data.cell.raw ?? '');
          if (text.includes('Stack Overflow') || text.includes('Timeout')) {
            data.cell.styles.fillColor = [254, 226, 226];
            data.cell.styles.textColor = [153, 27, 27];
            data.cell.styles.fontStyle = 'bold';
          }
        }
      },
    });

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    cursorY = ((doc as any).lastAutoTable?.finalY ?? cursorY + 20) + 8;

    if (options.includeCharts && sweepPoints.length > 0) {
      const chartW = pageWidth - marginX * 2;
      const chartH = chartW * (400 / 1100);
      const timeCurve = drawSweepLineChartToDataUrl(
        'Kurva Waktu Eksekusi vs Ukuran N (ms)',
        'Waktu (ms)',
        sweepPoints,
        'time'
      );
      const stackCurve = drawSweepLineChartToDataUrl(
        'Kurva Kedalaman Stack Maksimum vs Ukuran N',
        'Kedalaman Stack',
        sweepPoints,
        'stack'
      );
      if (cursorY + chartH > pageHeight - 20) {
        doc.addPage();
        cursorY = 16;
      }
      if (timeCurve) {
        doc.addImage(timeCurve, 'PNG', marginX, cursorY, chartW, chartH);
        cursorY += chartH + 6;
      }
      if (cursorY + chartH > pageHeight - 20) {
        doc.addPage();
        cursorY = 16;
      }
      if (stackCurve) {
        doc.addImage(stackCurve, 'PNG', marginX, cursorY, chartW, chartH);
        cursorY += chartH + 6;
      }
    }
  } else {
    // Top-K Destinations
    const metricLabel =
      options.topKSortMetric === 'visit_count'
        ? 'Jumlah Kunjungan (visit_count)'
        : 'Rating Destinasi';
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(22, 27, 38);
    doc.text(
      `1. Daftar Top-${options.topKCount} Destinasi Wisata Berdasarkan ${metricLabel}`,
      marginX,
      cursorY
    );
    cursorY += 3;

    const sorted = sortedDestinations
      .slice()
      .sort((a, b) => {
        if (options.topKSortMetric === 'visit_count') {
          if (b.visitCount !== a.visitCount) return b.visitCount - a.visitCount;
          if (b.rating !== a.rating) return b.rating - a.rating;
          return a.placeId - b.placeId;
        }
        if (b.rating !== a.rating) return b.rating - a.rating;
        if (b.visitCount !== a.visitCount) return b.visitCount - a.visitCount;
        return a.placeId - b.placeId;
      })
      .slice(0, options.topKCount);

    const rows = sorted.map((d, idx) => [
      String(idx + 1),
      String(d.placeId),
      d.placeName,
      d.city,
      d.category,
      d.rating.toFixed(2),
      d.avgUserRating !== null ? d.avgUserRating.toFixed(2) : '-',
      formatInteger(d.visitCount, options.thousandsSeparator),
    ]);

    autoTable(doc, {
      startY: cursorY,
      margin: { left: marginX, right: marginX, bottom: 18 },
      showHead: 'everyPage',
      head: [
        [
          'Peringkat',
          'ID',
          'Nama Destinasi',
          'Kota',
          'Kategori',
          'Rating Master',
          'Rata-rata Ulasan',
          'Kunjungan',
        ],
      ],
      body:
        rows.length > 0
          ? rows
          : [['-', '-', 'Tidak ada data destinasi dimuat.', '-', '-', '-', '-', '-']],
      styles: {
        fontSize: 8.5,
        cellPadding: 2.5,
        overflow: 'linebreak',
        textColor: [22, 27, 38],
      },
      columnStyles: {
        0: { cellWidth: 16, halign: 'center' },
        1: { cellWidth: 14, halign: 'center' },
        2: { cellWidth: 'auto' },
        5: { halign: 'right' },
        6: { halign: 'right' },
        7: { halign: 'right' },
      },
      headStyles: {
        fillColor: [22, 27, 38],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
      },
      alternateRowStyles: {
        fillColor: [249, 248, 245],
      },
    });
  }

  // Page numbering & Academic Footnote on every page
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(212, 207, 195);
    doc.line(marginX, pageHeight - 13, pageWidth - marginX, pageHeight - 13);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(75, 85, 101);
    doc.text(
      'Catatan: visit_count = frekuensi kemunculan Place_Id pada tourism_rating.csv; SO = Stack Overflow; TO = Timeout.',
      marginX,
      pageHeight - 8.5
    );
    doc.setFont('helvetica', 'bold');
    doc.text(
      `Halaman ${p} dari ${totalPages}`,
      pageWidth - marginX,
      pageHeight - 8.5,
      { align: 'right' }
    );
  }

  return doc;
}
