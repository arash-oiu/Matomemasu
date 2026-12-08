import writeXlsxFile, { type Row, type SheetData } from 'write-excel-file/browser';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { ComputedTrade } from '../types';
import {
  formatPct,
  formatRupiah,
  formatSignedRupiah,
  getWibTodayDateString,
  type PortfolioSummary,
} from './portfolioEngine';

/**
 * Prevents spreadsheet formula injection (Excel DDE) in free-text cells
 */
function sanitizeCellText(value: string | undefined | null): string {
  const str = String(value ?? '').trim();
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

function headerRow(labels: string[]): Row {
  return labels.map((label) => ({
    value: label,
    fontWeight: 'bold' as const,
    backgroundColor: '#E2E8F0',
    color: '#0F172A',
  }));
}

export async function exportToExcel(
  summary: PortfolioSummary,
  tradesToExport?: ComputedTrade[],
  filePrefix = 'Matomemasu_Recap'
): Promise<void> {
  const todayWib = getWibTodayDateString();
  const trades = tradesToExport ?? summary.computedTrades;

  // Sheet 1: Ringkasan
  const summarySheet: SheetData = [
    [{ value: 'LAPORAN JURNAL & PORTOFOLIO SAHAM INDONESIA (MATOMEMASU)', fontWeight: 'bold' }],
    [{ value: 'Tanggal Ekspor (WIB)' }, { value: todayWib }],
    [],
    headerRow(['Metrik Utama', 'Nilai']),
    [{ value: 'Total Ekuitas Portofolio' }, { value: summary.totalEquity, type: Number }],
    [{ value: 'Modal Awal (RDN)' }, { value: summary.initialCapital, type: Number }],
    [{ value: 'Kas Tersedia (RDN)' }, { value: summary.cashBalance, type: Number }],
    [{ value: 'Nilai Pasar Saham Aktif' }, { value: summary.totalMarketValue, type: Number }],
    [{ value: 'Total Modal Saham Aktif' }, { value: summary.totalCostBasis, type: Number }],
    [{ value: 'Floating P&L (Unrealized)' }, { value: summary.totalUnrealizedPnl, type: Number }],
    [{ value: 'Floating P&L (%)' }, { value: `${summary.totalUnrealizedPnlPct.toFixed(2)}%` }],
    [{ value: 'Realized P&L (Terealisasi)' }, { value: summary.totalRealizedPnl, type: Number }],
    [
      { value: 'Total P&L Gabungan' },
      { value: summary.totalRealizedPnl + summary.totalUnrealizedPnl, type: Number },
    ],
    [{ value: 'Total Biaya Broker Dibayar' }, { value: summary.totalFeesPaid, type: Number }],
    [{ value: 'Jumlah Transaksi Jual (Closed)' }, { value: summary.closedSellCount, type: Number }],
    [{ value: 'Win Rate (%)' }, { value: `${summary.winRatePct.toFixed(1)}%` }],
    [{ value: 'Profit Factor' }, { value: summary.profitFactor, type: Number }],
  ];

  // Sheet 2: Portofolio Aktif
  const holdingsSheet: SheetData = [
    headerRow([
      'Emiten',
      'Nama Perusahaan',
      'Sektor',
      'Grup Konglomerasi',
      'Lot',
      'Lembar',
      'Harga Avg (Rp)',
      'Harga Kini (Rp)',
      'Harian (%)',
      'Modal (Rp)',
      'Nilai Pasar (Rp)',
      'Floating P&L (Rp)',
      'Floating (%)',
      'Bobot (%)',
    ]),
    ...(summary.holdings.length > 0
      ? summary.holdings.map<Row>((h) => [
          { value: h.ticker, fontWeight: 'bold' },
          { value: sanitizeCellText(h.name) },
          { value: h.sector },
          { value: sanitizeCellText(h.group) },
          { value: h.lots, type: Number },
          { value: h.shares, type: Number },
          { value: h.avgPrice, type: Number },
          { value: h.currentPrice, type: Number },
          { value: h.dailyChangePct, type: Number },
          { value: h.costBasis, type: Number },
          { value: h.marketValue, type: Number },
          { value: h.unrealizedPnl, type: Number },
          { value: h.unrealizedPnlPct, type: Number },
          { value: h.weightPct, type: Number },
        ])
      : [[{ value: 'Belum ada posisi saham aktif saat ini.' }]]),
  ];

  // Sheet 3: Jurnal Transaksi
  const tradesSheet: SheetData = [
    headerRow([
      'Tanggal',
      'Waktu',
      'Emiten',
      'Nama Emiten',
      'Sektor',
      'Grup',
      'Aksi',
      'Lot',
      'Lembar',
      'Harga (Rp)',
      'Bruto (Rp)',
      'Fee (%)',
      'Biaya Fee (Rp)',
      'Bersih (Rp)',
      'Avg Akhir (Rp)',
      'Sisa Lot',
      'Realized P&L (Rp)',
      'Realized (%)',
      'Strategi',
      'Psikologi',
      'Tag',
      'Catatan',
    ]),
    ...(trades.length > 0
      ? [...trades].reverse().map<Row>((t) => [
          { value: t.date },
          { value: t.time },
          { value: t.ticker, fontWeight: 'bold' },
          { value: sanitizeCellText(t.emitenName) },
          { value: t.sector },
          { value: sanitizeCellText(t.group) },
          { value: t.action, fontWeight: 'bold' },
          { value: t.lots, type: Number },
          { value: t.shares, type: Number },
          { value: t.price, type: Number },
          { value: t.grossValue, type: Number },
          { value: t.feePct, type: Number },
          { value: t.feeAmount, type: Number },
          { value: t.netValue, type: Number },
          { value: Math.round(t.avgCostAfter), type: Number },
          { value: t.positionLotsAfter, type: Number },
          t.realizedPnl !== null ? { value: t.realizedPnl, type: Number } : { value: '' },
          t.realizedPnlPct !== null ? { value: t.realizedPnlPct, type: Number } : { value: '' },
          { value: t.strategy },
          { value: t.psychology },
          { value: sanitizeCellText((t.tags ?? []).join(', ')) },
          { value: sanitizeCellText(t.notes) },
        ])
      : [[{ value: 'Belum ada riwayat transaksi.' }]]),
  ];

  // Sheet 4: Alokasi Sektor & Grup
  const allocSheet: SheetData = [
    [{ value: 'ALOKASI PORTOFOLIO PER SEKTOR (IDX-IC)', fontWeight: 'bold' }],
    headerRow(['Sektor', 'Nilai Pasar (Rp)', 'Modal (Rp)', 'Floating P&L (Rp)', 'Bobot (%)', 'Emiten']),
    ...summary.sectorAllocations.map<Row>((s) => [
      { value: s.label },
      { value: s.marketValue, type: Number },
      { value: s.costBasis, type: Number },
      { value: s.unrealizedPnl, type: Number },
      { value: s.weightPct, type: Number },
      { value: s.tickers.join(', ') },
    ]),
    [],
    [{ value: 'ALOKASI PORTOFOLIO PER GRUP KONGLOMERASI', fontWeight: 'bold' }],
    headerRow(['Grup', 'Nilai Pasar (Rp)', 'Modal (Rp)', 'Floating P&L (Rp)', 'Bobot (%)', 'Emiten']),
    ...summary.groupAllocations.map<Row>((g) => [
      { value: sanitizeCellText(g.label) },
      { value: g.marketValue, type: Number },
      { value: g.costBasis, type: Number },
      { value: g.unrealizedPnl, type: Number },
      { value: g.weightPct, type: Number },
      { value: g.tickers.join(', ') },
    ]),
  ];

  await writeXlsxFile([
    {
      sheet: 'Ringkasan',
      data: summarySheet,
      columns: [{ width: 34 }, { width: 22 }],
    },
    {
      sheet: 'Portofolio Aktif',
      data: holdingsSheet,
      columns: [
        { width: 10 },
        { width: 32 },
        { width: 22 },
        { width: 22 },
        { width: 8 },
        { width: 10 },
        { width: 16 },
        { width: 16 },
        { width: 12 },
        { width: 18 },
        { width: 18 },
        { width: 18 },
        { width: 14 },
        { width: 12 },
      ],
    },
    {
      sheet: 'Jurnal Transaksi',
      data: tradesSheet,
      columns: [
        { width: 12 },
        { width: 8 },
        { width: 10 },
        { width: 28 },
        { width: 20 },
        { width: 20 },
        { width: 8 },
        { width: 8 },
        { width: 10 },
        { width: 14 },
        { width: 16 },
        { width: 9 },
        { width: 14 },
        { width: 16 },
        { width: 16 },
        { width: 10 },
        { width: 16 },
        { width: 12 },
        { width: 16 },
        { width: 14 },
        { width: 22 },
        { width: 42 },
      ],
    },
    {
      sheet: 'Alokasi Sektor & Grup',
      data: allocSheet,
      columns: [
        { width: 28 },
        { width: 18 },
        { width: 18 },
        { width: 18 },
        { width: 12 },
        { width: 28 },
      ],
    },
  ]).toFile(`${filePrefix}_${todayWib}.xlsx`);
}

export function exportToPdf(
  summary: PortfolioSummary,
  tradesToExport?: ComputedTrade[],
  filePrefix = 'Matomemasu_Laporan'
): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const todayWib = getWibTodayDateString();
  const trades = tradesToExport ?? summary.computedTrades;

  // Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text('Matomemasu — Laporan Portofolio & Jurnal Trading Saham Indonesia', 40, 42);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Tanggal Ekspor: ${todayWib} WIB  |  Total Posisi Aktif: ${summary.holdings.length} Emiten  |  Total Transaksi: ${trades.length} Eksekusi`,
    40,
    58
  );

  // KPI Summary Table
  autoTable(doc, {
    startY: 72,
    head: [[
      'Total Ekuitas',
      'Nilai Saham / Kas RDN',
      'Floating P&L',
      'Realized P&L',
      'Win Rate',
      'Total Fee Broker',
    ]],
    body: [[
      `${formatRupiah(summary.totalEquity)} (${formatPct(summary.totalEquityPnlPct)})`,
      `${formatRupiah(summary.totalMarketValue, true)} / ${formatRupiah(summary.cashBalance, true)}`,
      `${formatSignedRupiah(summary.totalUnrealizedPnl)} (${formatPct(summary.totalUnrealizedPnlPct)})`,
      formatSignedRupiah(summary.totalRealizedPnl),
      `${summary.winRatePct.toFixed(1)}% (${summary.winCount}W / ${summary.lossCount}L)`,
      formatRupiah(summary.totalFeesPaid),
    ]],
    theme: 'grid',
    headStyles: { fillColor: [91, 33, 182], textColor: 255, fontSize: 9, fontStyle: 'bold' },
    bodyStyles: { fontSize: 9, textColor: [15, 23, 42] },
    margin: { left: 40, right: 40 },
  });

  const afterKpiY =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 130;

  // Active Holdings Table
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('1. Portofolio Aktif', 40, afterKpiY + 24);

  autoTable(doc, {
    startY: afterKpiY + 32,
    head: [[
      'Emiten',
      'Sektor / Grup',
      'Lot',
      'Avg Beli',
      'Harga Kini',
      'Modal',
      'Nilai Pasar',
      'Floating P&L',
      'Bobot',
    ]],
    body:
      summary.holdings.length > 0
        ? summary.holdings.map((h) => [
            h.ticker,
            `${h.sector} · ${h.group}`,
            `${h.lots} lot`,
            formatRupiah(h.avgPrice),
            formatRupiah(h.currentPrice),
            formatRupiah(h.costBasis),
            formatRupiah(h.marketValue),
            `${formatSignedRupiah(h.unrealizedPnl)} (${formatPct(h.unrealizedPnlPct)})`,
            `${h.weightPct.toFixed(1)}%`,
          ])
        : [['-', 'Belum ada posisi saham aktif', '-', '-', '-', '-', '-', '-', '-']],
    theme: 'striped',
    headStyles: { fillColor: [30, 41, 59], textColor: 255, fontSize: 8.5 },
    bodyStyles: { fontSize: 8.5, textColor: [15, 23, 42] },
    margin: { left: 40, right: 40 },
  });

  // New page for Buy/Sell Recap Ledger
  doc.addPage('a4', 'landscape');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('2. Jurnal Transaksi per Aksi (Beli / Jual)', 40, 42);

  autoTable(doc, {
    startY: 52,
    head: [[
      'Tanggal',
      'Emiten',
      'Aksi',
      'Lot',
      'Harga',
      'Nilai Bersih',
      'Realized P&L',
      'Strategi / Psikologi',
      'Catatan',
    ]],
    body:
      trades.length > 0
        ? [...trades].reverse().map((t) => [
            `${t.date} ${t.time}`,
            t.ticker,
            t.action,
            String(t.lots),
            formatRupiah(t.price),
            formatRupiah(t.netValue),
            t.realizedPnl !== null
              ? `${formatSignedRupiah(t.realizedPnl)} (${formatPct(t.realizedPnlPct ?? 0)})`
              : '-',
            `${t.strategy} · ${t.psychology}${t.tags && t.tags.length > 0 ? `\n[${t.tags.map((tg) => `#${tg}`).join(' ')}]` : ''}`,
            t.notes.length > 68 ? `${t.notes.slice(0, 65)}...` : t.notes || '-',
          ])
        : [['-', '-', '-', '-', '-', '-', '-', '-', 'Belum ada riwayat transaksi.']],
    theme: 'striped',
    headStyles: { fillColor: [91, 33, 182], textColor: 255, fontSize: 8.5 },
    bodyStyles: { fontSize: 8, textColor: [15, 23, 42] },
    columnStyles: {
      8: { cellWidth: 180 },
    },
    margin: { left: 40, right: 40 },
  });

  doc.save(`${filePrefix}_${todayWib}.pdf`);
}
