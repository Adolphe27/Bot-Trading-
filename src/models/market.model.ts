export interface Tick {
  bid: number;
  ask: number;
  volume: number;
  timestamp: number;
}

export interface OHLCV {
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface IndicatorValues {
  sma?: { [period: string]: number };
  ema?: { [period: string]: number };
  rsi?: { [period: string]: number };
  macd?: {
    [key: string]: { // key like "12_26_9"
      macd: number;
      signal: number;
      histogram: number;
    };
  };
  stochastic?: {
    [key: string]: { // key like "14_3_3"
      k: number;
      d: number;
    }
  };
  bollingerBands?: {
    [key: string]: { // key like "20_2"
      upper: number;
      middle: number;
      lower: number;
    }
  };
  parabolicSAR?: {
    [key: string]: number; // key like "0.02_0.2"
  };
  cci?: {
    [period: string]: number;
  };
  atr?: {
    [period: string]: number;
  };
  obv?: number;
  ichimokuCloud?: {
     [key: string]: { // key like "9_26_52"
        tenkanSen: number;
        kijunSen: number;
        senkouSpanA: number;
        senkouSpanB: number;
        chikouSpan: number;
     }
  }
}

export interface MarketData {
  symbol: string;
  price: number;
  bid: number;
  ask: number;
  spread: number;
  lastPrice: number;
  hourlyHistory: OHLCV[];
  rateOfChange: number;
  volatility: number;
  pressureScore: number; // -100 (bear) to 100 (bull)
  minPrice: number;
  maxPrice: number;
  lastHourVolume: number;
  indicators: IndicatorValues;
}

// FIX: Define and export Alert-related models used by AlertService and SettingsComponent.
export type AlertableMetric = 'price' | 'rateOfChange' | 'volatility' | 'lastHourVolume' | 'pressureScore';
export type AlertDirection = 'above' | 'below';

export interface Alert {
  id: string;
  symbol: string;
  metric: AlertableMetric;
  direction: AlertDirection;
  threshold: number;
  active: boolean;
}

export interface TriggeredAlert {
  id: string;
  alert: Alert;
  triggeredValue: number;
  timestamp: number;
}

export interface TradeSignal {
  signal: 'CALL' | 'PUT' | 'NEUTRE';
  confidence: number;
  message: string;
}

export interface SignalHistoryItem extends TradeSignal {
    timestamp: number;
    price: number;
    symbol: string;
    indicators: IndicatorValues;
}

export interface Trade {
  id: string;
  symbol: string;
  entrySignal: SignalHistoryItem;
  exitPrice?: number;
  exitTimestamp?: number;
  status: 'open' | 'closed';
  result?: 'win' | 'loss';
  pnlPips?: number;
  isRecovery?: boolean;
}