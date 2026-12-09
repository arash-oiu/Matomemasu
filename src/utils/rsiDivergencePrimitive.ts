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
import type { RsiDivergenceSignal } from './chartIndicators';

export type DivergenceRenderPane = 'price' | 'rsi';

interface ScreenDivergence {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  type: 'bullish' | 'bearish';
  label: string;
  isRecent: boolean;
}

class RsiDivergenceRenderer implements IPrimitivePaneRenderer {
  private _items: ScreenDivergence[] = [];

  setItems(items: ScreenDivergence[]): void {
    this._items = items;
  }

  draw(target: Parameters<IPrimitivePaneRenderer['draw']>[0]): void {
    if (this._items.length === 0) return;

    target.useMediaCoordinateSpace(({ context }) => {
      context.save();
      context.font = '600 10px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
      context.textAlign = 'center';
      context.textBaseline = 'middle';

      for (const item of this._items) {
        const isBull = item.type === 'bullish';
        const strokeColor = isBull ? '#10B981' : '#F43F5E';
        const pillBg = isBull ? 'rgba(16, 185, 129, 0.92)' : 'rgba(244, 63, 94, 0.92)';

        // Draw TradingView-style solid connecting line between pivot 1 and pivot 2
        context.beginPath();
        context.strokeStyle = strokeColor;
        context.lineWidth = item.isRecent ? 2.2 : 1.75;
        context.setLineDash([]);
        context.moveTo(item.x1, item.y1);
        context.lineTo(item.x2, item.y2);
        context.stroke();

        // Draw crisp anchor dots at both pivots
        context.fillStyle = strokeColor;
        for (const [px, py] of [
          [item.x1, item.y1],
          [item.x2, item.y2],
        ]) {
          context.beginPath();
          context.arc(px, py, item.isRecent ? 3.2 : 2.6, 0, Math.PI * 2);
          context.fill();
        }

        // Draw compact TradingView-style "Bull" / "Bear" pill label at the 2nd pivot
        const textWidth = context.measureText(item.label).width;
        const padX = 5;
        const pillW = Math.max(28, textWidth + padX * 2);
        const pillH = 15;
        const offsetY = isBull ? 13 : -13;
        const pillX = item.x2 - pillW / 2;
        const pillY = item.y2 + offsetY - pillH / 2;
        const radius = 4;

        context.fillStyle = pillBg;
        context.beginPath();
        context.moveTo(pillX + radius, pillY);
        context.lineTo(pillX + pillW - radius, pillY);
        context.quadraticCurveTo(pillX + pillW, pillY, pillX + pillW, pillY + radius);
        context.lineTo(pillX + pillW, pillY + pillH - radius);
        context.quadraticCurveTo(
          pillX + pillW,
          pillY + pillH,
          pillX + pillW - radius,
          pillY + pillH
        );
        context.lineTo(pillX + radius, pillY + pillH);
        context.quadraticCurveTo(pillX, pillY + pillH, pillX, pillY + pillH - radius);
        context.lineTo(pillX, pillY + radius);
        context.quadraticCurveTo(pillX, pillY, pillX + radius, pillY);
        context.closePath();
        context.fill();

        context.fillStyle = '#FFFFFF';
        context.fillText(item.label, item.x2, pillY + pillH / 2 + 0.5);
      }

      context.restore();
    });
  }
}

class RsiDivergencePaneView implements IPrimitivePaneView {
  private _source: RsiDivergencePrimitive;
  private _renderer = new RsiDivergenceRenderer();

  constructor(source: RsiDivergencePrimitive) {
    this._source = source;
  }

  zOrder(): PrimitivePaneViewZOrder {
    return 'top';
  }

  update(): void {
    this._renderer.setItems(this._source.computeScreenDivergences());
  }

  renderer(): IPrimitivePaneRenderer | null {
    return this._renderer;
  }
}

/**
 * Lightweight Charts v5 Series Primitive that draws TradingView-style RSI Bullish & Bearish
 * divergence connecting lines and compact Bull/Bear tags on either the Price or RSI pane.
 */
export class RsiDivergencePrimitive implements ISeriesPrimitive<Time> {
  private _chart: IChartApiBase<Time> | null = null;
  private _series: ISeriesApi<SeriesType, Time> | null = null;
  private _requestUpdate: (() => void) | null = null;
  private _pane: DivergenceRenderPane;
  private _divergences: RsiDivergenceSignal[] = [];
  private _paneView: RsiDivergencePaneView;

  constructor(pane: DivergenceRenderPane) {
    this._pane = pane;
    this._paneView = new RsiDivergencePaneView(this);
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

  setDivergences(divergences: RsiDivergenceSignal[]): void {
    this._divergences = divergences;
    this.updateAllViews();
    this._requestUpdate?.();
  }

  updateAllViews(): void {
    this._paneView.update();
  }

  paneViews(): readonly IPrimitivePaneView[] {
    return [this._paneView];
  }

  computeScreenDivergences(): ScreenDivergence[] {
    if (!this._chart || !this._series || this._divergences.length === 0) return [];
    const timeScale = this._chart.timeScale();
    const visibleRange = timeScale.getVisibleLogicalRange();
    if (!visibleRange) return [];

    const minVisible = Math.floor(visibleRange.from) - 5;
    const maxVisible = Math.ceil(visibleRange.to) + 5;

    const result: ScreenDivergence[] = [];
    for (const div of this._divergences) {
      if (div.endIndex < minVisible || div.startIndex > maxVisible) continue;

      const x1 = timeScale.logicalToCoordinate(div.startIndex as Logical);
      const x2 = timeScale.logicalToCoordinate(div.endIndex as Logical);
      const v1 = this._pane === 'rsi' ? div.startRsi : div.startPrice;
      const v2 = this._pane === 'rsi' ? div.endRsi : div.endPrice;
      const y1 = this._series.priceToCoordinate(v1);
      const y2 = this._series.priceToCoordinate(v2);

      if (x1 === null || x2 === null || y1 === null || y2 === null) continue;

      result.push({
        x1,
        y1,
        x2,
        y2,
        type: div.type,
        label: div.type === 'bullish' ? 'Bull' : 'Bear',
        isRecent: div.confirmedBarsAgo <= 15,
      });
    }
    return result;
  }
}
