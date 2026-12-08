import type {
  IChartApiBase,
  IPrimitivePaneRenderer,
  IPrimitivePaneView,
  ISeriesApi,
  ISeriesPrimitive,
  Logical,
  PrimitivePaneViewZOrder,
  SeriesAttachedParameter,
  SeriesType,
  Time,
} from 'lightweight-charts';

export interface BandPoint {
  logicalIndex: number;
  upper: number;
  lower: number;
}

export interface BandSegment {
  startIdx: number;
  endIdx: number;
  points: BandPoint[];
}

export interface VwapFillBand {
  segments: BandSegment[];
  fillColor: string;
}

interface ScreenBandPoint {
  x: number;
  yUpper: number;
  yLower: number;
}

interface RenderBand {
  fillColor: string;
  segments: ScreenBandPoint[][];
}

class VwapBandFillRenderer implements IPrimitivePaneRenderer {
  private _renderBands: RenderBand[] = [];

  setRenderBands(bands: RenderBand[]): void {
    this._renderBands = bands;
  }

  draw(target: Parameters<IPrimitivePaneRenderer['draw']>[0]): void {
    if (this._renderBands.length === 0) return;

    target.useMediaCoordinateSpace(({ context }) => {
      context.save();
      for (const band of this._renderBands) {
        context.fillStyle = band.fillColor;
        for (const segment of band.segments) {
          if (segment.length < 2) continue;
          context.beginPath();
          context.moveTo(segment[0].x, segment[0].yUpper);
          for (let i = 1; i < segment.length; i += 1) {
            context.lineTo(segment[i].x, segment[i].yUpper);
          }
          for (let i = segment.length - 1; i >= 0; i -= 1) {
            context.lineTo(segment[i].x, segment[i].yLower);
          }
          context.closePath();
          context.fill();
        }
      }
      context.restore();
    });
  }
}

class VwapBandFillPaneView implements IPrimitivePaneView {
  private _source: VwapBandFillPrimitive;
  private _renderer = new VwapBandFillRenderer();

  constructor(source: VwapBandFillPrimitive) {
    this._source = source;
  }

  zOrder(): PrimitivePaneViewZOrder {
    return 'bottom';
  }

  update(): void {
    this._renderer.setRenderBands(this._source.computeRenderBands());
  }

  renderer(): IPrimitivePaneRenderer | null {
    return this._renderer;
  }
}

/**
 * High-performance Lightweight Charts v5 Series Primitive that renders shaded translucent areas
 * between Anchored VWAP Standard Deviation bands (+1/-1 SD and +2/-2 SD) behind candlesticks.
 *
 * Uses O(1) visible logical range culling, O(1) logicalToCoordinate projection, and automatic
 * vertex decimation when zoomed far out so pan/zoom remains locked at 60 FPS even across 20+ years
 * of daily candles.
 */
export class VwapBandFillPrimitive implements ISeriesPrimitive<Time> {
  private _chart: IChartApiBase<Time> | null = null;
  private _series: ISeriesApi<SeriesType, Time> | null = null;
  private _requestUpdate: (() => void) | null = null;
  private _bands: VwapFillBand[] = [];
  private _paneView: VwapBandFillPaneView;

  constructor() {
    this._paneView = new VwapBandFillPaneView(this);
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

  setBands(bands: VwapFillBand[]): void {
    this._bands = bands;
    this.updateAllViews();
    this._requestUpdate?.();
  }

  updateAllViews(): void {
    this._paneView.update();
  }

  paneViews(): readonly IPrimitivePaneView[] {
    return [this._paneView];
  }

  computeRenderBands(): RenderBand[] {
    if (!this._chart || !this._series || this._bands.length === 0) return [];
    const timeScale = this._chart.timeScale();
    const visibleRange = timeScale.getVisibleLogicalRange();
    if (!visibleRange) return [];

    const series = this._series;
    const minVisible = Math.floor(visibleRange.from) - 2;
    const maxVisible = Math.ceil(visibleRange.to) + 2;
    if (maxVisible < 0) return [];

    // Cap total vertices per band when zoomed way out (e.g. 20 years visible at once)
    const visibleBarSpan = Math.max(1, maxVisible - minVisible + 1);
    const step = visibleBarSpan > 480 ? Math.max(1, Math.floor(visibleBarSpan / 480)) : 1;

    const result: RenderBand[] = [];
    for (const band of this._bands) {
      const screenSegments: ScreenBandPoint[][] = [];
      for (const seg of band.segments) {
        // O(1) viewport culling: skip entire quarters/years completely off-screen
        if (seg.endIdx < minVisible || seg.startIdx > maxVisible) {
          continue;
        }

        const pts = seg.points;
        const localStart = Math.max(0, minVisible - seg.startIdx);
        const localEnd = Math.min(pts.length - 1, maxVisible - seg.startIdx);
        if (localEnd - localStart < 1) continue;

        const run: ScreenBandPoint[] = [];
        for (let i = localStart; i <= localEnd; i += step) {
          const pt = pts[i];
          const x = timeScale.logicalToCoordinate(pt.logicalIndex as Logical);
          const yUpper = series.priceToCoordinate(pt.upper);
          const yLower = series.priceToCoordinate(pt.lower);
          if (x !== null && yUpper !== null && yLower !== null) {
            run.push({ x, yUpper, yLower });
          }
        }

        // Always include the exact segment end point when decimated so band edges stay crisp
        if (step > 1 && (localEnd - localStart) % step !== 0) {
          const pt = pts[localEnd];
          const x = timeScale.logicalToCoordinate(pt.logicalIndex as Logical);
          const yUpper = series.priceToCoordinate(pt.upper);
          const yLower = series.priceToCoordinate(pt.lower);
          if (x !== null && yUpper !== null && yLower !== null) {
            run.push({ x, yUpper, yLower });
          }
        }

        if (run.length >= 2) {
          screenSegments.push(run);
        }
      }

      if (screenSegments.length > 0) {
        result.push({
          fillColor: band.fillColor,
          segments: screenSegments,
        });
      }
    }
    return result;
  }
}
