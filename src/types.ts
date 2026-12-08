export type TradeAction = 'BELI' | 'JUAL';

export type IdxSector =
  | 'Keuangan'
  | 'Energi'
  | 'Barang Baku'
  | 'Barang Konsumen Primer'
  | 'Barang Konsumen Non-Primer'
  | 'Infrastruktur'
  | 'Teknologi'
  | 'Properti & Real Estat'
  | 'Perindustrian'
  | 'Kesehatan'
  | 'Transportasi & Logistik';

export type TradeStrategy =
  | 'Swing Trade'
  | 'BSJP'
  | 'Scalping'
  | 'Breakout'
  | 'Value Investing'
  | 'Dividend Play'
  | 'Average Down'
  | 'Trend Following';

export type TradePsychology =
  | 'Disiplin'
  | 'Sabar'
  | 'Percaya Diri'
  | 'FOMO'
  | 'Greed'
  | 'Fear'
  | 'Revenge Trade';

export interface Emiten {
  ticker: string;
  name: string;
  sector: IdxSector;
  subsector: string;
  group: string;
  board: 'Utama' | 'Pengembangan' | 'Pemantauan Khusus';
  lastPrice: number;
  prevClose: number;
  changePct: number;
  marketCap?: number;
  priceUpdatedAt?: string;
  priceSource?: 'live' | 'cache' | 'referensi' | 'manual';
  isCustom?: boolean;
}

export interface TradeOrderFill {
  id: string;
  lots: number; // 1 lot = 100 shares
  price: number; // Rp per share
  time?: string; // Optional HH:mm per individual fill
}

export interface TradeRecord {
  id: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  ticker: string;
  action: TradeAction;
  lots: number; // 1 lot = 100 shares (total across orders when multi-order)
  price: number; // Rp per share (weighted average when multi-order)
  orders?: TradeOrderFill[]; // Optional breakdown of individual fills on the same day
  feePct: number; // e.g. 0.15 for BUY, 0.25 for SELL
  strategy: TradeStrategy;
  psychology: TradePsychology;
  notes: string;
  tags?: string[];
  targetPrice?: number;
  stopLoss?: number;
}

export interface ComputedTrade extends TradeRecord {
  shares: number;
  grossValue: number;
  feeAmount: number;
  netValue: number; // Buy: gross + fee, Sell: gross - fee
  avgCostBefore: number;
  avgCostAfter: number;
  positionLotsAfter: number;
  realizedPnl: number | null; // Non-null only for JUAL
  realizedPnlPct: number | null;
  emitenName: string;
  sector: IdxSector;
  group: string;
}

export interface PortfolioHolding {
  ticker: string;
  name: string;
  sector: IdxSector;
  group: string;
  lots: number;
  shares: number;
  avgPrice: number; // Including buy fee cost basis per share
  costBasis: number;
  currentPrice: number;
  prevClose: number;
  dailyChangePct: number;
  marketValue: number;
  unrealizedPnl: number;
  unrealizedPnlPct: number;
  weightPct: number;
  realizedPnlTotal: number;
  priceUpdatedAt?: string;
  priceSource?: 'live' | 'cache' | 'referensi' | 'manual';
}

export interface AllocationBucket {
  label: string;
  marketValue: number;
  costBasis: number;
  unrealizedPnl: number;
  weightPct: number;
  tickers: string[];
}

export interface EquityPoint {
  date: string;
  label: string;
  cumulativeRealizedPnl: number;
  investedCapital: number;
  totalEquity: number;
  floatingPnl: number;
  tradeCount: number;
}

export interface DailyReflection {
  id: string;
  date: string; // YYYY-MM-DD
  ihsgMood: 'Bullish' | 'Sideways' | 'Bearish';
  followedPlan: boolean;
  managedRisk: boolean;
  noFomo: boolean;
  note: string;
  createdAt: string;
}

export interface ReminderSettings {
  enabled: boolean;
  timeWib: string; // e.g. "16:15"
  days: number[]; // 1=Sen, 2=Sel, 3=Rab, 4=Kam, 5=Jum, 6=Sab, 0=Min
  browserNotifications: boolean;
  lastDismissedDate: string;
}

export interface BrokerSettings {
  buyFeePct: number;
  sellFeePct: number;
  initialCapital: number;
  autoUpdatePricesDaily: boolean;
}

export type WatchlistCategory = 'S' | 'A' | 'B' | 'C' | 'D' | 'E' | 'F';

export interface WatchlistItem {
  id: string;
  ticker: string;
  category: WatchlistCategory;
  note: string;
  createdAt: string;
  updatedAt: string;
}

export interface DailyWatchlist {
  date: string; // YYYY-MM-DD
  items: WatchlistItem[];
  updatedAt: string;
}

export type UniverseColor = 'blue' | 'emerald' | 'amber' | 'indigo' | 'rose' | 'slate';

export interface StockUniverseCategory {
  id: string;
  name: string;
  description: string;
  color: UniverseColor;
  items: WatchlistItem[];
  createdAt: string;
  updatedAt: string;
}

export interface StudyCaseEntry {
  id: string;
  ticker: string;
  tickers?: string[];
  title: string;
  date: string; // YYYY-MM-DD
  content: string;
  tags?: string[];
  createdAt: string;
  updatedAt: string;
}

export type ThesisHorizon = 'Short' | 'Swing' | 'Invest';

export interface ThesisEntry {
  id: string;
  tickers: string[];
  title: string;
  date: string; // YYYY-MM-DD
  horizon?: ThesisHorizon;
  content: string;
  tags?: string[];
  createdAt: string;
  updatedAt: string;
}

export type EquityAdjustmentType = 'DEPOSIT' | 'WITHDRAW' | 'EXPENSE';

export type ExpenseCategory =
  | 'Bea Materai'
  | 'Biaya RDN / Bank'
  | 'Biaya Transfer'
  | 'Pajak / Administrasi'
  | 'Biaya Lainnya';

export interface EquityAdjustment {
  id: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  type: EquityAdjustmentType;
  amount: number; // Always positive Rp
  category?: string;
  notes: string;
}

export type AutoStampDutyMode = 'PER_TRADE' | 'DAILY_TOTAL';

export interface AutoStampDutyConfig {
  enabled: boolean;
  thresholdAmount: number; // Trigger when trade/daily gross value > thresholdAmount
  feeAmount: number; // Default Rp 10.000
  mode: AutoStampDutyMode;
}

export interface AutoStampDutyItem {
  id: string;
  date: string;
  time: string;
  amount: number;
  tradeValue: number;
  ticker?: string;
  mode: AutoStampDutyMode;
  description: string;
}

export type AppLanguage = 'id' | 'en';

export type ActiveTab =
  | 'home'
  | 'dashboard'
  | 'journal'
  | 'adjustments'
  | 'emitens'
  | 'chart'
  | 'screening'
  | 'calculator'
  | 'journaling'
  | 'settings';
