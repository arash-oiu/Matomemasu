import type {
  IChartApiBase,
  IPrimitivePaneRenderer,
  IPrimitivePaneView,
  ISeriesApi,
  ISeriesPrimitive,
  ISeriesPrimitiveAxisView,
  Logical,
  PrimitivePaneViewZOrder,
  SeriesAttachedParameter,
  SeriesType,
  Time,
} from 'lightweight-charts';

export type DrawingToolType =
  | 'cursor'
  | 'trendline'
  | 'ray'
  | 'hline'
  | 'vline'
  | 'rect'
  | 'fib'
  | 'measure'
  | 'riskreward'
  | 'brush'
  | 'text';

export type DrawingLineStyle = 'solid' | 'dashed' | 'dotted';

export interface DrawingAnchor {
  /** Exact candle time if on a bar; kept as string (YYYY-MM-DD) or unix seconds */
  time: string | number;
  /** Optional logical bar index offset beyond last candle when drawn in future whitespace */
  futureBarOffset?: number;
  price: number;
}

export interface ChartDrawing {
  id: string;
  type: Exclude<DrawingToolType, 'cursor'>;
  color: string;
  lineWidth: number;
  lineStyle?: DrawingLineStyle;
  locked?: boolean;
  points: DrawingAnchor[];
  text?: string;
}

export interface ScreenPoint {
  x: number;
  y: number;
}

function getLineDashPattern(style?: DrawingLineStyle, isDraft?: boolean): number[] {
  if (style === 'dashed') return [7, 5];
  if (style === 'dotted') return [2, 4];
  if (isDraft) return [5, 4];
  return [];
}

const FIB_LEVELS: Array<{ ratio: number; label: string; color: string; fill?: string }> = [
  { ratio: 0, label: '0', color: '#94A3B8' },
  { ratio: 0.236, label: '0.236', color: '#F43F5E', fill: 'rgba(244, 63, 94, 0.06)' },
  { ratio: 0.382, label: '0.382', color: '#F59E0B', fill: 'rgba(245, 158, 11, 0.07)' },
  { ratio: 0.5, label: '0.5', color: '#10B981', fill: 'rgba(16, 185, 129, 0.08)' },
  { ratio: 0.618, label: '0.618', color: '#38BDF8', fill: 'rgba(56, 189, 248, 0.09)' },
  { ratio: 0.786, label: '0.786', color: '#A855F7', fill: 'rgba(168, 85, 247, 0.07)' },
  { ratio: 1, label: '1', color: '#94A3B8' },
];

export const DRAWING_COLORS = [
  { id: 'sky', value: '#38BDF8', label: 'Biru Langit' },
  { id: 'amber', value: '#FBBF24', label: 'Kuning Emas' },
  { id: 'emerald', value: '#10B981', label: 'Hijau' },
  { id: 'rose', value: '#F43F5E', label: 'Merah' },
  { id: 'purple', value: '#C084FC', label: 'Ungu' },
  { id: 'white', value: '#F8FAFC', label: 'Putih' },
] as const;

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(56, 189, 248, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) {
    return `rgba(56, 189, 248, ${alpha})`;
  }
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function getContrastTextColor(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#09090B';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return '#09090B';
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.54 ? '#09090B' : '#FFFFFF';
}

/**
 * Official JCI'S / IDX Fraksi Harga (tick size) rounding:
 * < 200       -> Rp 1
 * 200 - <500  -> Rp 2
 * 500 - <2000 -> Rp 5
 * 2000 - <5000 -> Rp 10
 * >= 5000     -> Rp 25
 */
export function roundToIdxTickSize(price: number): number {
  if (!Number.isFinite(price)) return 0;
  if (price <= 0) return Math.round(price);
  if (price < 200) return Math.max(1, Math.round(price));
  if (price < 500) return Math.round(price / 2) * 2;
  if (price < 2000) return Math.round(price / 5) * 5;
  if (price < 5000) return Math.round(price / 10) * 10;
  return Math.round(price / 25) * 25;
}

function formatPriceBadge(value: number): string {
  if (!Number.isFinite(value)) return '';
  return Math.round(value).toLocaleString('id-ID', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });
}

function normalizeTimeToEpochSec(t: string | number): number {
  if (typeof t === 'number') return t;
  // Align daily/weekly/monthly YYYY-MM-DD bars to 09:00 (+7h shifted WIB open) so they match intraday timestamps on the same date
  const parsed = Date.parse(`${t}T09:00:00Z`);
  return Number.isFinite(parsed) ? Math.floor(parsed / 1000) : 0;
}

function extractIsoDateFromTime(t: string | number): string | null {
  if (typeof t === 'string') {
    return /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : null;
  }
  if (typeof t === 'number' && Number.isFinite(t)) {
    // Intraday chart timestamps are already shifted +7h WIB, so UTC ISO date equals the WIB trading date
    return new Date(t * 1000).toISOString().slice(0, 10);
  }
  return null;
}

function distToSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function distToRay(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, ((px - x1) * dx + (py - y1) * dy) / lenSq);
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function drawInlineLabelBadge(
  ctx: CanvasRenderingContext2D,
  label: string,
  x: number,
  y: number,
  color: string,
  maxWidth: number
): void {
  const trimmed = label.trim();
  if (!trimmed) return;
  ctx.save();
  ctx.setLineDash([]);
  ctx.font = '600 10.5px "Plus Jakarta Sans", sans-serif';
  const tw = ctx.measureText(trimmed).width;
  const padX = 6;
  const boxW = tw + padX * 2;
  const boxH = 18;
  const clampedX = Math.max(4, Math.min(maxWidth - boxW - 4, x));
  const clampedY = Math.max(4, y);
  ctx.fillStyle = 'rgba(9, 9, 11, 0.88)';
  ctx.strokeStyle = hexToRgba(color, 0.8);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(clampedX, clampedY, boxW, boxH, 4);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(trimmed, clampedX + padX, clampedY + boxH / 2 + 0.5);
  ctx.restore();
}

interface ResolvedDrawing {
  drawing: ChartDrawing;
  screenPoints: ScreenPoint[];
  barSpan: number;
  selected: boolean;
  isDraft: boolean;
}

class ChartDrawingRenderer implements IPrimitivePaneRenderer {
  private _items: ResolvedDrawing[] = [];

  setItems(items: ResolvedDrawing[]): void {
    this._items = items;
  }

  draw(target: Parameters<IPrimitivePaneRenderer['draw']>[0]): void {
    if (this._items.length === 0) return;

    target.useMediaCoordinateSpace(({ context: ctx, mediaSize }) => {
      const { width, height } = mediaSize;
      ctx.save();

      for (const item of this._items) {
        const { drawing, screenPoints, selected, isDraft, barSpan } = item;
        if (screenPoints.length === 0) continue;

        ctx.save();
        ctx.strokeStyle = drawing.color;
        ctx.fillStyle = drawing.color;
        ctx.lineWidth = selected ? drawing.lineWidth + 0.8 : drawing.lineWidth;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        const dashPattern = getLineDashPattern(drawing.lineStyle, isDraft);
        ctx.setLineDash(dashPattern);

        if (drawing.type === 'hline') {
          const p = screenPoints[0];
          ctx.beginPath();
          ctx.moveTo(0, p.y);
          ctx.lineTo(width, p.y);
          ctx.stroke();

          // Optional user label on horizontal line
          if (drawing.text?.trim()) {
            drawInlineLabelBadge(
              ctx,
              drawing.text,
              10,
              Math.max(4, p.y - 21),
              drawing.color,
              width - 16
            );
          }
        } else if (drawing.type === 'vline') {
          const p = screenPoints[0];
          ctx.beginPath();
          ctx.moveTo(p.x, 0);
          ctx.lineTo(p.x, height);
          ctx.stroke();
          if (drawing.text?.trim()) {
            drawInlineLabelBadge(ctx, drawing.text, p.x + 6, 10, drawing.color, width);
          }
        } else if (drawing.type === 'trendline' && screenPoints.length >= 2) {
          const [p1, p2] = screenPoints;
          ctx.beginPath();
          ctx.moveTo(p1.x, p1.y);
          ctx.lineTo(p2.x, p2.y);
          ctx.stroke();
          if (drawing.text?.trim()) {
            drawInlineLabelBadge(
              ctx,
              drawing.text,
              (p1.x + p2.x) / 2 - 20,
              Math.min(p1.y, p2.y) - 22,
              drawing.color,
              width
            );
          }
        } else if (drawing.type === 'ray' && screenPoints.length >= 2) {
          const [p1, p2] = screenPoints;
          const dx = p2.x - p1.x;
          const dy = p2.y - p1.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 0.5) {
            const scale = (Math.max(width, height) * 2.5) / dist;
            ctx.beginPath();
            ctx.moveTo(p1.x, p1.y);
            ctx.lineTo(p1.x + dx * scale, p1.y + dy * scale);
            ctx.stroke();
          }
          if (drawing.text?.trim()) {
            drawInlineLabelBadge(
              ctx,
              drawing.text,
              p1.x + 8,
              p1.y - 22,
              drawing.color,
              width
            );
          }
        } else if (drawing.type === 'rect' && screenPoints.length >= 2) {
          const [p1, p2] = screenPoints;
          const rx = Math.min(p1.x, p2.x);
          const ry = Math.min(p1.y, p2.y);
          const rw = Math.abs(p2.x - p1.x);
          const rh = Math.abs(p2.y - p1.y);
          ctx.fillStyle = hexToRgba(drawing.color, 0.14);
          ctx.fillRect(rx, ry, rw, rh);
          ctx.strokeRect(rx, ry, rw, rh);
          if (drawing.text?.trim()) {
            drawInlineLabelBadge(ctx, drawing.text, rx + 6, ry + 6, drawing.color, width);
          }
        } else if (drawing.type === 'fib' && screenPoints.length >= 2) {
          const [p1, p2] = screenPoints;
          const a1 = drawing.points[0];
          const a2 = drawing.points[1];
          const leftX = Math.min(p1.x, p2.x);
          const rightX = Math.max(p1.x, p2.x);
          const spanX = Math.max(48, rightX - leftX);
          const endX = leftX + spanX;
          const priceDiff = a2.price - a1.price;

          // Subtle diagonal guide between anchors
          ctx.save();
          ctx.strokeStyle = 'rgba(212, 212, 216, 0.45)';
          ctx.lineWidth = 1;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(p1.x, p1.y);
          ctx.lineTo(p2.x, p2.y);
          ctx.stroke();
          ctx.restore();

          // Compute Y coordinates for each Fib level linearly in screen space (handles log & normal cleanly)
          const levelYs = FIB_LEVELS.map((lv) => ({
            ...lv,
            y: p2.y - lv.ratio * (p2.y - p1.y),
            price: a2.price - lv.ratio * priceDiff,
          }));

          // Draw translucent fills between adjacent Fib levels
          ctx.setLineDash([]);
          for (let i = 0; i < levelYs.length - 1; i += 1) {
            const curr = levelYs[i];
            const next = levelYs[i + 1];
            const fill = next.fill ?? curr.fill;
            if (!fill) continue;
            const top = Math.min(curr.y, next.y);
            const bandH = Math.abs(next.y - curr.y);
            ctx.fillStyle = fill;
            ctx.fillRect(leftX, top, spanX, bandH);
          }

          // Draw Fib lines & labels (honors solid / dashed / dotted lineStyle)
          ctx.setLineDash(dashPattern);
          ctx.font = '600 10px "IBM Plex Mono", ui-monospace, monospace';
          ctx.textBaseline = 'middle';
          for (const lv of levelYs) {
            ctx.strokeStyle = lv.color;
            ctx.lineWidth = lv.ratio === 0.5 || lv.ratio === 0.618 ? 1.5 : 1.1;
            ctx.beginPath();
            ctx.moveTo(leftX, lv.y);
            ctx.lineTo(endX, lv.y);
            ctx.stroke();

            const txt = `${lv.label} (${formatPriceBadge(lv.price)})`;
            ctx.fillStyle = lv.color;
            ctx.fillText(txt, leftX + 6, lv.y - 7);
          }
        } else if (drawing.type === 'measure' && screenPoints.length >= 2) {
          const [p1, p2] = screenPoints;
          const a1 = drawing.points[0];
          const a2 = drawing.points[1];
          const deltaPrice = a2.price - a1.price;
          const pct = a1.price > 0 ? (deltaPrice / a1.price) * 100 : 0;
          const isUp = deltaPrice >= 0;
          const accent = isUp ? '#10B981' : '#F43F5E';

          const rx = Math.min(p1.x, p2.x);
          const ry = Math.min(p1.y, p2.y);
          const rw = Math.abs(p2.x - p1.x);
          const rh = Math.abs(p2.y - p1.y);

          ctx.setLineDash([]);
          ctx.fillStyle = isUp ? 'rgba(16, 185, 129, 0.16)' : 'rgba(244, 63, 94, 0.16)';
          ctx.strokeStyle = accent;
          ctx.lineWidth = 1.3;
          ctx.fillRect(rx, ry, rw, rh);
          ctx.strokeRect(rx, ry, rw, rh);

          // Center cross-arrows inside measurement box
          const midX = rx + rw / 2;
          const midY = ry + rh / 2;
          ctx.save();
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          ctx.moveTo(rx, midY);
          ctx.lineTo(rx + rw, midY);
          ctx.moveTo(midX, ry);
          ctx.lineTo(midX, ry + rh);
          ctx.stroke();
          ctx.restore();

          // Info pill box
          const sign = deltaPrice >= 0 ? '+' : '';
          const line1 = `${sign}${formatPriceBadge(Math.round(deltaPrice))} (${sign}${pct.toFixed(2)}%)`;
          const line2 = `${Math.abs(barSpan)} bar`;
          ctx.font = '600 11px "IBM Plex Mono", ui-monospace, monospace';
          const w1 = ctx.measureText(line1).width;
          ctx.font = '500 10px "IBM Plex Mono", ui-monospace, monospace';
          const w2 = ctx.measureText(line2).width;
          const pillW = Math.max(w1, w2) + 18;
          const pillH = 36;
          const pillX = Math.max(6, Math.min(width - pillW - 6, midX - pillW / 2));
          const pillY = isUp
            ? Math.max(6, ry - pillH - 6)
            : Math.min(height - pillH - 6, ry + rh + 6);

          ctx.fillStyle = isUp ? 'rgba(6, 78, 59, 0.94)' : 'rgba(136, 19, 55, 0.94)';
          ctx.strokeStyle = accent;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.roundRect(pillX, pillY, pillW, pillH, 6);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#FFFFFF';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.font = '600 11px "IBM Plex Mono", ui-monospace, monospace';
          ctx.fillText(line1, pillX + pillW / 2, pillY + 13);
          ctx.fillStyle = 'rgba(228, 228, 231, 0.9)';
          ctx.font = '500 10px "IBM Plex Mono", ui-monospace, monospace';
          ctx.fillText(line2, pillX + pillW / 2, pillY + 26);
          ctx.textAlign = 'left';
        } else if (drawing.type === 'riskreward' && screenPoints.length >= 3) {
          const [pEntry, pTarget, pStop] = screenPoints;
          const aEntry = drawing.points[0];
          const aTarget = drawing.points[1];
          const aStop = drawing.points[2];

          const leftX = Math.min(pEntry.x, pTarget.x, pStop.x);
          const rightX = Math.max(leftX + 56, Math.max(pEntry.x, pTarget.x, pStop.x));
          const boxW = rightX - leftX;
          const entryY = pEntry.y;
          const targetY = pTarget.y;
          const stopY = pStop.y;

          const rewardDiff = aTarget.price - aEntry.price;
          const riskDiff = aStop.price - aEntry.price;
          const rewardAbs = Math.abs(rewardDiff);
          const riskAbs = Math.abs(riskDiff);
          const rewardPct = aEntry.price > 0 ? (rewardDiff / aEntry.price) * 100 : 0;
          const riskPct = aEntry.price > 0 ? (riskDiff / aEntry.price) * 100 : 0;
          const rrRatio = riskAbs > 0 ? rewardAbs / riskAbs : 0;

          ctx.setLineDash([]);

          // 1. Reward / Take Profit zone (Emerald green)
          const rwTop = Math.min(entryY, targetY);
          const rwH = Math.abs(targetY - entryY);
          ctx.fillStyle = 'rgba(16, 185, 129, 0.22)';
          ctx.strokeStyle = '#10B981';
          ctx.lineWidth = selected ? 1.6 : 1.2;
          ctx.fillRect(leftX, rwTop, boxW, rwH);
          ctx.strokeRect(leftX, rwTop, boxW, rwH);

          // 2. Risk / Stop Loss zone (Rose red)
          const rkTop = Math.min(entryY, stopY);
          const rkH = Math.abs(stopY - entryY);
          ctx.fillStyle = 'rgba(239, 68, 68, 0.22)';
          ctx.strokeStyle = '#EF4444';
          ctx.lineWidth = selected ? 1.6 : 1.2;
          ctx.fillRect(leftX, rkTop, boxW, rkH);
          ctx.strokeRect(leftX, rkTop, boxW, rkH);

          // 3. Entry horizontal divider line
          ctx.strokeStyle = '#F4F4F5';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(leftX, entryY);
          ctx.lineTo(rightX, entryY);
          ctx.stroke();

          // 4. Target pill label (outer edge of green box)
          const drawEdgePill = (
            text: string,
            bgColor: string,
            borderColor: string,
            anchorY: number,
            placeAbove: boolean
          ) => {
            ctx.font = '600 10px "IBM Plex Mono", ui-monospace, monospace';
            const tw = ctx.measureText(text).width;
            const pw = tw + 14;
            const ph = 18;
            const px = Math.max(4, Math.min(width - pw - 4, leftX + boxW / 2 - pw / 2));
            const py = placeAbove
              ? Math.max(4, anchorY - ph - 4)
              : Math.min(height - ph - 4, anchorY + 4);

            ctx.fillStyle = bgColor;
            ctx.strokeStyle = borderColor;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.roundRect(px, py, pw, ph, 4);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = '#FFFFFF';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(text, px + pw / 2, py + ph / 2 + 0.5);
          };

          const tpSign = rewardPct >= 0 ? '+' : '';
          const slSign = riskPct >= 0 ? '+' : '';
          const targetLabel = `Target: ${formatPriceBadge(aTarget.price)} (${tpSign}${rewardPct.toFixed(2)}%)`;
          const stopLabel = `Stop: ${formatPriceBadge(aStop.price)} (${slSign}${riskPct.toFixed(2)}%)`;

          drawEdgePill(
            targetLabel,
            'rgba(6, 78, 59, 0.94)',
            '#10B981',
            targetY,
            targetY <= entryY
          );
          drawEdgePill(
            stopLabel,
            'rgba(127, 29, 29, 0.94)',
            '#EF4444',
            stopY,
            stopY < entryY
          );

          // 5. Center Entry + R:R ratio pill
          const rrText = `R:R 1 : ${rrRatio > 0 ? rrRatio.toFixed(2) : '—'} · Entry ${formatPriceBadge(aEntry.price)} · ${Math.abs(barSpan)} bar`;
          ctx.font = '600 10.5px "IBM Plex Mono", ui-monospace, monospace';
          const rrW = ctx.measureText(rrText).width + 16;
          const rrH = 20;
          const rrX = Math.max(4, Math.min(width - rrW - 4, leftX + boxW / 2 - rrW / 2));
          const rrY = Math.max(4, Math.min(height - rrH - 4, entryY - rrH / 2));

          ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
          ctx.strokeStyle = '#E4E4E7';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.roundRect(rrX, rrY, rrW, rrH, 5);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#F8FAFC';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(rrText, rrX + rrW / 2, rrY + rrH / 2 + 0.5);
          ctx.textAlign = 'left';
        } else if (drawing.type === 'brush' && screenPoints.length >= 2) {
          ctx.beginPath();
          ctx.moveTo(screenPoints[0].x, screenPoints[0].y);
          for (let i = 1; i < screenPoints.length; i += 1) {
            ctx.lineTo(screenPoints[i].x, screenPoints[i].y);
          }
          ctx.stroke();
        } else if (drawing.type === 'text') {
          const p = screenPoints[0];
          const label = drawing.text || 'Catatan';
          ctx.setLineDash([]);
          ctx.font = '600 12px "Plus Jakarta Sans", Inter, sans-serif';
          const textW = ctx.measureText(label).width;
          const padX = 8;
          const boxW = textW + padX * 2;
          const boxH = 24;
          const boxX = p.x;
          const boxY = p.y - boxH / 2;

          ctx.fillStyle = 'rgba(9, 9, 11, 0.88)';
          ctx.strokeStyle = selected ? '#FFFFFF' : drawing.color;
          ctx.lineWidth = selected ? 1.6 : 1.1;
          ctx.beginPath();
          ctx.roundRect(boxX, boxY, boxW, boxH, 5);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = drawing.color;
          ctx.textBaseline = 'middle';
          ctx.fillText(label, boxX + padX, boxY + boxH / 2 + 0.5);
        }

        // Render interactive anchor handles when selected or actively drafting
        if ((selected || isDraft) && drawing.type !== 'brush') {
          ctx.setLineDash([]);
          for (let h = 0; h < screenPoints.length; h += 1) {
            const pt = screenPoints[h];
            if (drawing.locked && !isDraft) {
              // Compact amber lock diamond indicator for locked drawings
              const r = 4.2;
              ctx.beginPath();
              ctx.moveTo(pt.x, pt.y - r);
              ctx.lineTo(pt.x + r, pt.y);
              ctx.lineTo(pt.x, pt.y + r);
              ctx.lineTo(pt.x - r, pt.y);
              ctx.closePath();
              ctx.fillStyle = '#09090B';
              ctx.fill();
              ctx.lineWidth = 1.8;
              ctx.strokeStyle = '#F59E0B';
              ctx.stroke();
            } else {
              ctx.beginPath();
              ctx.arc(pt.x, pt.y, drawing.type === 'riskreward' ? 5.5 : 4.5, 0, Math.PI * 2);
              ctx.fillStyle = '#09090B';
              ctx.fill();
              ctx.lineWidth = 2.2;
              if (drawing.type === 'riskreward') {
                ctx.strokeStyle = h === 1 ? '#10B981' : h === 2 ? '#EF4444' : '#FFFFFF';
              } else {
                ctx.strokeStyle = selected ? '#FFFFFF' : drawing.color;
              }
              ctx.stroke();
            }
          }
        }

        ctx.restore();
      }

      ctx.restore();
    });
  }
}

class ChartDrawingPaneView implements IPrimitivePaneView {
  private _source: ChartDrawingPrimitive;
  private _renderer = new ChartDrawingRenderer();

  constructor(source: ChartDrawingPrimitive) {
    this._source = source;
  }

  zOrder(): PrimitivePaneViewZOrder {
    return 'top';
  }

  update(): void {
    this._renderer.setItems(this._source.resolveAllDrawings());
  }

  renderer(): IPrimitivePaneRenderer | null {
    return this._renderer;
  }
}

class DrawingPriceAxisView implements ISeriesPrimitiveAxisView {
  private _getSeries: () => ISeriesApi<SeriesType, Time> | null;
  private _price: number;
  private _backColor: string;
  private _textColor: string;

  constructor(
    getSeries: () => ISeriesApi<SeriesType, Time> | null,
    price: number,
    backColor: string
  ) {
    this._getSeries = getSeries;
    this._price = price;
    this._backColor = backColor;
    this._textColor = getContrastTextColor(backColor);
  }

  coordinate(): number {
    const series = this._getSeries();
    if (!series) return -10000;
    const y = series.priceToCoordinate(this._price);
    return y === null || !Number.isFinite(y) ? -10000 : y;
  }

  text(): string {
    return formatPriceBadge(this._price);
  }

  textColor(): string {
    return this._textColor;
  }

  backColor(): string {
    return this._backColor;
  }

  visible(): boolean {
    const series = this._getSeries();
    if (!series) return false;
    const y = series.priceToCoordinate(this._price);
    return y !== null && Number.isFinite(y);
  }

  tickVisible(): boolean {
    return true;
  }
}

/**
 * Lightweight Charts v5 Series Primitive rendering interactive user chart drawings
 * (Trendline, Ray, H-Line, V-Line, Rectangle, Fibonacci Retracement, Price/Bar Measure,
 * Freehand Brush, and Text Callout) synced 1:1 with price/time axes & Linear/Log scaling.
 */
export class ChartDrawingPrimitive implements ISeriesPrimitive<Time> {
  private _chart: IChartApiBase<Time> | null = null;
  private _series: ISeriesApi<SeriesType, Time> | null = null;
  private _requestUpdate: (() => void) | null = null;
  private _drawings: ChartDrawing[] = [];
  private _draft: ChartDrawing | null = null;
  private _selectedId: string | null = null;
  private _visible = true;
  private _hoverPreview: { price: number; color: string } | null = null;
  private _candleTimes: Array<{ time: string | number; epoch: number }> = [];
  private _paneView: ChartDrawingPaneView;
  private _priceAxisViews: DrawingPriceAxisView[] = [];
  private _priceAxisSignature = '';

  constructor() {
    this._paneView = new ChartDrawingPaneView(this);
  }

  attached(param: SeriesAttachedParameter<Time>): void {
    this._chart = param.chart;
    this._series = param.series;
    this._requestUpdate = param.requestUpdate;
    this.updateAllViews();
  }

  detached(): void {
    this._chart = null;
    this._series = null;
    this._requestUpdate = null;
  }

  setCandleTimes(times: Array<string | number>): void {
    this._candleTimes = times.map((t) => ({ time: t, epoch: normalizeTimeToEpochSec(t) }));
    this.updateAllViews();
    this._requestUpdate?.();
  }

  setHoverPricePreview(preview: { price: number; color: string } | null): void {
    const nextPrice = preview ? Math.round(preview.price) : null;
    const nextColor = preview?.color ?? null;
    const curPrice = this._hoverPreview ? Math.round(this._hoverPreview.price) : null;
    const curColor = this._hoverPreview?.color ?? null;
    if (nextPrice === curPrice && nextColor === curColor) return;
    this._hoverPreview = preview;
    this._rebuildPriceAxisViews();
    this._requestUpdate?.();
  }

  setState(
    drawings: ChartDrawing[],
    draft: ChartDrawing | null,
    selectedId: string | null,
    visible: boolean
  ): void {
    this._drawings = drawings;
    this._draft = draft;
    this._selectedId = selectedId;
    this._visible = visible;
    this.updateAllViews();
    this._requestUpdate?.();
  }

  private _collectAxisEntriesForDrawing(
    drawing: ChartDrawing,
    isDraftOrSelected: boolean
  ): Array<{ price: number; color: string }> {
    if (drawing.points.length === 0 || drawing.type === 'vline') return [];
    if (drawing.type === 'hline' || drawing.type === 'text') {
      return [{ price: drawing.points[0].price, color: drawing.color }];
    }
    if (drawing.type === 'riskreward' && drawing.points.length >= 3) {
      return [
        { price: drawing.points[0].price, color: '#E4E4E7' },
        { price: drawing.points[1].price, color: '#10B981' },
        { price: drawing.points[2].price, color: '#EF4444' },
      ];
    }
    if (drawing.type === 'measure' && drawing.points.length >= 2) {
      const accent = drawing.points[1].price >= drawing.points[0].price ? '#10B981' : '#F43F5E';
      return [
        { price: drawing.points[1].price, color: accent },
        { price: drawing.points[0].price, color: accent },
      ];
    }
    if (drawing.type === 'brush') {
      const lastPt = drawing.points[drawing.points.length - 1];
      if (!isDraftOrSelected) return [];
      if (drawing.points.length >= 2 && drawing.id === this._selectedId) {
        return [
          { price: lastPt.price, color: drawing.color },
          { price: drawing.points[0].price, color: drawing.color },
        ];
      }
      return [{ price: lastPt.price, color: drawing.color }];
    }
    if (drawing.points.length >= 2) {
      // Put active end point first so its price takes priority if equal
      return [
        { price: drawing.points[1].price, color: drawing.color },
        { price: drawing.points[0].price, color: drawing.color },
      ];
    }
    return [];
  }

  private _rebuildPriceAxisViews(): void {
    const rawEntries: Array<{ price: number; color: string }> = [];

    if (this._draft) {
      rawEntries.push(...this._collectAxisEntriesForDrawing(this._draft, true));
    } else if (this._hoverPreview) {
      rawEntries.push(this._hoverPreview);
    }

    if (this._visible) {
      if (this._selectedId) {
        const selected = this._drawings.find((d) => d.id === this._selectedId);
        if (selected) {
          rawEntries.push(...this._collectAxisEntriesForDrawing(selected, true));
        }
      }
      for (const drawing of this._drawings) {
        if (drawing.type === 'hline' && drawing.points.length > 0) {
          rawEntries.push({ price: drawing.points[0].price, color: drawing.color });
        }
      }
    }

    const deduped: Array<{ price: number; color: string }> = [];
    const seenPrices = new Set<number>();
    for (const entry of rawEntries) {
      if (!Number.isFinite(entry.price)) continue;
      const key = Math.round(entry.price);
      if (seenPrices.has(key)) continue;
      seenPrices.add(key);
      deduped.push(entry);
    }

    const sig = deduped.map((e) => `${Math.round(e.price)}:${e.color}`).join(';');
    if (sig === this._priceAxisSignature) return;

    this._priceAxisSignature = sig;
    this._priceAxisViews = deduped.map(
      (e) => new DrawingPriceAxisView(() => this._series, e.price, e.color)
    );
  }

  updateAllViews(): void {
    this._paneView.update();
    this._rebuildPriceAxisViews();
  }

  paneViews(): readonly IPrimitivePaneView[] {
    return [this._paneView];
  }

  priceAxisViews(): readonly ISeriesPrimitiveAxisView[] {
    return this._priceAxisViews;
  }

  private _findNearestIndex(targetTime: string | number): number {
    const list = this._candleTimes;
    if (list.length === 0) return -1;

    // When crossing between Daily/Weekly/Monthly (string) and Intraday (number), match exact WIB trading date first
    const chartIsIntraday = typeof list[0].time === 'number';
    const anchorIsIntraday = typeof targetTime === 'number';
    if (chartIsIntraday !== anchorIsIntraday) {
      const targetDate = extractIsoDateFromTime(targetTime);
      if (targetDate) {
        for (let i = 0; i < list.length; i += 1) {
          if (extractIsoDateFromTime(list[i].time) === targetDate) {
            return i;
          }
        }
      }
    }

    const targetEpoch = normalizeTimeToEpochSec(targetTime);
    let lo = 0;
    let hi = list.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const e = list[mid].epoch;
      if (e === targetEpoch) return mid;
      if (e < targetEpoch) lo = mid + 1;
      else hi = mid - 1;
    }
    if (lo <= 0) return 0;
    if (lo >= list.length) return list.length - 1;
    return Math.abs(list[lo].epoch - targetEpoch) < Math.abs(list[lo - 1].epoch - targetEpoch)
      ? lo
      : lo - 1;
  }

  anchorToScreen(anchor: DrawingAnchor): { pt: ScreenPoint; logicalIdx: number } | null {
    if (!this._chart || !this._series) return null;
    const timeScale = this._chart.timeScale();
    const y = this._series.priceToCoordinate(anchor.price);
    if (y === null) return null;

    let x: number | null = null;
    let logicalIdx = this._findNearestIndex(anchor.time);

    if (anchor.futureBarOffset && anchor.futureBarOffset > 0 && this._candleTimes.length > 0) {
      logicalIdx = this._candleTimes.length - 1 + anchor.futureBarOffset;
      x = timeScale.logicalToCoordinate(logicalIdx as Logical);
    } else {
      const sameTimeFormat =
        this._candleTimes.length > 0 && typeof anchor.time === typeof this._candleTimes[0].time;
      if (sameTimeFormat) {
        try {
          x = timeScale.timeToCoordinate(anchor.time as Time);
        } catch {
          x = null;
        }
      }
      if (x === null && logicalIdx >= 0) {
        x = timeScale.logicalToCoordinate(logicalIdx as Logical);
      }
    }

    if (x === null) return null;
    return { pt: { x, y }, logicalIdx };
  }

  screenToRawPosition(x: number, y: number): { logical: number; price: number } | null {
    if (!this._chart || !this._series || this._candleTimes.length === 0) return null;
    const price = this._series.coordinateToPrice(y);
    const logical = this._chart.timeScale().coordinateToLogical(x);
    if (price === null || !Number.isFinite(price) || logical === null || !Number.isFinite(logical)) {
      return null;
    }
    return { logical, price };
  }

  getAnchorLogicalIndex(anchor: DrawingAnchor): number {
    const lastIdx = this._candleTimes.length - 1;
    if (lastIdx < 0) return 0;
    if (anchor.futureBarOffset && anchor.futureBarOffset > 0) {
      return lastIdx + anchor.futureBarOffset;
    }
    return Math.max(0, this._findNearestIndex(anchor.time));
  }

  shiftAnchorByDelta(
    anchor: DrawingAnchor,
    deltaLogical: number,
    deltaPrice: number,
    options?: { lockPrice?: boolean; lockTime?: boolean }
  ): DrawingAnchor {
    const lastIdx = this._candleTimes.length - 1;
    const nextPrice = options?.lockPrice
      ? anchor.price
      : Math.max(1, roundToIdxTickSize(anchor.price + deltaPrice));

    if (options?.lockTime || lastIdx < 0) {
      return {
        ...anchor,
        price: nextPrice,
      };
    }

    const baseLogical = this.getAnchorLogicalIndex(anchor);
    const nextLogical = Math.max(0, Math.round(baseLogical + deltaLogical));
    if (nextLogical > lastIdx) {
      return {
        time: this._candleTimes[lastIdx].time,
        futureBarOffset: nextLogical - lastIdx,
        price: nextPrice,
      };
    }
    return {
      time: this._candleTimes[nextLogical].time,
      price: nextPrice,
    };
  }

  screenToAnchor(x: number, y: number): DrawingAnchor | null {
    if (!this._chart || !this._series) return null;
    const price = this._series.coordinateToPrice(y);
    if (price === null || !Number.isFinite(price)) return null;

    const timeScale = this._chart.timeScale();
    const logical = timeScale.coordinateToLogical(x);
    if (logical === null || this._candleTimes.length === 0) return null;

    const roundedLogical = Math.round(logical);
    const lastIdx = this._candleTimes.length - 1;

    const snappedPrice = roundToIdxTickSize(price);

    if (roundedLogical > lastIdx) {
      return {
        time: this._candleTimes[lastIdx].time,
        futureBarOffset: roundedLogical - lastIdx,
        price: snappedPrice,
      };
    }

    const clampedIdx = Math.max(0, Math.min(lastIdx, roundedLogical));
    return {
      time: this._candleTimes[clampedIdx].time,
      price: snappedPrice,
    };
  }

  resolveAllDrawings(): ResolvedDrawing[] {
    if (!this._visible && !this._draft) return [];
    const list: ChartDrawing[] = this._visible ? [...this._drawings] : [];
    if (this._draft) list.push(this._draft);

    const out: ResolvedDrawing[] = [];
    for (const drawing of list) {
      const screenPoints: ScreenPoint[] = [];
      let idx0 = 0;
      let idx1 = 0;
      for (let i = 0; i < drawing.points.length; i += 1) {
        const res = this.anchorToScreen(drawing.points[i]);
        if (res) {
          screenPoints.push(res.pt);
          if (i === 0) idx0 = res.logicalIdx;
          if (i === 1) idx1 = res.logicalIdx;
        }
      }
      if (screenPoints.length === drawing.points.length && screenPoints.length > 0) {
        out.push({
          drawing,
          screenPoints,
          barSpan: idx1 - idx0,
          selected: drawing.id === this._selectedId,
          isDraft: this._draft?.id === drawing.id,
        });
      }
    }
    return out;
  }

  /**
   * Hit-test pointer coordinates against anchor handles first, then drawing bodies.
   */
  hitTestDrawing(x: number, y: number): { drawingId: string; handleIndex: number | null } | null {
    if (!this._visible) return null;
    const resolved = this.resolveAllDrawings();

    // 1. Check handles of unlocked drawings first (prefer currently selected drawing)
    for (let i = resolved.length - 1; i >= 0; i -= 1) {
      const item = resolved[i];
      if (item.isDraft || item.drawing.type === 'brush' || item.drawing.locked) continue;
      for (let h = 0; h < item.screenPoints.length; h += 1) {
        const pt = item.screenPoints[h];
        if (Math.hypot(x - pt.x, y - pt.y) <= 9) {
          return { drawingId: item.drawing.id, handleIndex: h };
        }
      }
    }

    // 2. Check bodies from top-most to bottom-most
    const threshold = 8;
    for (let i = resolved.length - 1; i >= 0; i -= 1) {
      const item = resolved[i];
      if (item.isDraft) continue;
      const { drawing, screenPoints } = item;

      if (drawing.type === 'hline') {
        if (Math.abs(y - screenPoints[0].y) <= threshold) {
          return { drawingId: drawing.id, handleIndex: null };
        }
      } else if (drawing.type === 'vline') {
        if (Math.abs(x - screenPoints[0].x) <= threshold) {
          return { drawingId: drawing.id, handleIndex: null };
        }
      } else if (drawing.type === 'trendline' && screenPoints.length >= 2) {
        if (
          distToSegment(
            x,
            y,
            screenPoints[0].x,
            screenPoints[0].y,
            screenPoints[1].x,
            screenPoints[1].y
          ) <= threshold
        ) {
          return { drawingId: drawing.id, handleIndex: null };
        }
      } else if (drawing.type === 'ray' && screenPoints.length >= 2) {
        if (
          distToRay(
            x,
            y,
            screenPoints[0].x,
            screenPoints[0].y,
            screenPoints[1].x,
            screenPoints[1].y
          ) <= threshold
        ) {
          return { drawingId: drawing.id, handleIndex: null };
        }
      } else if ((drawing.type === 'rect' || drawing.type === 'measure') && screenPoints.length >= 2) {
        const [p1, p2] = screenPoints;
        const rx = Math.min(p1.x, p2.x);
        const ry = Math.min(p1.y, p2.y);
        const rw = Math.abs(p2.x - p1.x);
        const rh = Math.abs(p2.y - p1.y);
        if (x >= rx - 5 && x <= rx + rw + 5 && y >= ry - 5 && y <= ry + rh + 5) {
          return { drawingId: drawing.id, handleIndex: null };
        }
      } else if (drawing.type === 'riskreward' && screenPoints.length >= 3) {
        const [p0, p1, p2] = screenPoints;
        const leftX = Math.min(p0.x, p1.x, p2.x);
        const rightX = Math.max(leftX + 56, Math.max(p0.x, p1.x, p2.x));
        const topY = Math.min(p0.y, p1.y, p2.y);
        const bottomY = Math.max(p0.y, p1.y, p2.y);
        if (x >= leftX - 6 && x <= rightX + 6 && y >= topY - 6 && y <= bottomY + 6) {
          return { drawingId: drawing.id, handleIndex: null };
        }
      } else if (drawing.type === 'fib' && screenPoints.length >= 2) {
        const [p1, p2] = screenPoints;
        const leftX = Math.min(p1.x, p2.x);
        const rightX = Math.max(leftX + 48, Math.max(p1.x, p2.x));
        if (x >= leftX - 4 && x <= rightX + 4) {
          for (const lv of FIB_LEVELS) {
            const ly = p2.y - lv.ratio * (p2.y - p1.y);
            if (Math.abs(y - ly) <= threshold) {
              return { drawingId: drawing.id, handleIndex: null };
            }
          }
        }
      } else if (drawing.type === 'brush' && screenPoints.length >= 2) {
        for (let k = 0; k < screenPoints.length - 1; k += 1) {
          if (
            distToSegment(
              x,
              y,
              screenPoints[k].x,
              screenPoints[k].y,
              screenPoints[k + 1].x,
              screenPoints[k + 1].y
            ) <= threshold
          ) {
            return { drawingId: drawing.id, handleIndex: null };
          }
        }
      } else if (drawing.type === 'text') {
        const p = screenPoints[0];
        const estW = Math.max(64, (drawing.text?.length ?? 7) * 7.5 + 18);
        if (x >= p.x - 4 && x <= p.x + estW && y >= p.y - 14 && y <= p.y + 14) {
          return { drawingId: drawing.id, handleIndex: null };
        }
      }
    }

    return null;
  }
}
