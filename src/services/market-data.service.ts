import { Injectable, signal, WritableSignal, inject } from '@angular/core';
import { MarketData, OHLCV, IndicatorValues } from '../models/market.model';
import { Subscription, interval } from 'rxjs';
import { AlertService } from './alert.service';
import { IndicatorService } from './indicator.service';
import { TradeService } from './trade.service';
import { LearningService } from './learning.service';

const HISTORY_LENGTH = 200; // 200 hours

@Injectable({ providedIn: 'root' })
export class MarketDataService {
  private alertService = inject(AlertService);
  private indicatorService = inject(IndicatorService);
  private tradeService = inject(TradeService);
  private learningService = inject(LearningService);
  private marketData = new Map<string, WritableSignal<MarketData>>();
  public marketStatus = signal<'Open' | 'Closed'>('Closed');

  private _activeSymbols = signal<string[]>(['XAU/USD', 'EUR/USD', 'USD/JPY', 'GBP/USD', 'USD/CHF', 'AUD/USD', 'USD/CAD', 'NZD/USD']);
  public marketSymbols = this._activeSymbols.asReadonly();

  private basePrices: Record<string, number> = {
    'XAU/USD': 2325.5,
    'EUR/USD': 1.0725,
    'USD/JPY': 157.20,
    'GBP/USD': 1.2650,
    'USD/CHF': 0.9150,
    'AUD/USD': 0.6650,
    'USD/CAD': 1.3750,
    'NZD/USD': 0.6150,
  };

  private tickSubscription: Subscription | null = null;
  private currentHourData = new Map<string, { high: number; low: number; open: number; volume: number; }>();

  constructor() {
    this.learningService.initializeWeights(this.marketSymbols());
    this.marketSymbols().forEach(symbol => this.setupMarket(symbol));
    
    this.checkMarketStatus();
    setInterval(() => this.checkMarketStatus(), 60000); // Check market status every minute

    // Slower interval for adding a new hour candle to the history, built from aggregated ticks
    setInterval(() => this.generateNewHourCandle(), 5000);
    // Faster, real-time data feed simulation
    this.connectToTickStream();
  }

  getMarket(symbol: string): WritableSignal<MarketData> | undefined {
    return this.marketData.get(symbol);
  }

  getAvailableSymbols(): string[] {
    return Object.keys(this.basePrices);
  }

  getMarketSymbols(): string[] {
    return this.marketSymbols();
  }

  addMarket(symbol: string): void {
    if (this.basePrices[symbol] && !this.marketData.has(symbol)) {
      this.setupMarket(symbol);
      this._activeSymbols.update(symbols => [...symbols, symbol]);
      this.learningService.addSymbol(symbol);
    }
  }

  removeMarket(symbol: string): void {
    if (this.marketData.has(symbol)) {
      this._activeSymbols.update(symbols => symbols.filter(s => s !== symbol));
      this.marketData.delete(symbol);
      this.currentHourData.delete(symbol);
      this.learningService.removeSymbol(symbol);
    }
  }

  private checkMarketStatus(): void {
    const now = new Date();
    const dayUTC = now.getUTCDay(); // 0=Sunday, 5=Friday, 6=Saturday
    const hourUTC = now.getUTCHours();

    // Market is generally open from Sunday 21:00 UTC to Friday 21:00 UTC
    if (dayUTC === 5 && hourUTC >= 21) {
      this.marketStatus.set('Closed');
    } else if (dayUTC === 6) {
      this.marketStatus.set('Closed');
    } else if (dayUTC === 0 && hourUTC < 21) {
      this.marketStatus.set('Closed');
    } else {
      this.marketStatus.set('Open');
    }
  }

  private setupMarket(symbol: string): void {
    const basePrice = this.basePrices[symbol];
    const initialHistory = this.generateInitialHistory(basePrice, HISTORY_LENGTH);
    const initialData: MarketData = {
      symbol,
      price: initialHistory[initialHistory.length - 1].close,
      bid: initialHistory[initialHistory.length - 1].close - 0.0001,
      ask: initialHistory[initialHistory.length - 1].close + 0.0001,
      spread: 0.0002,
      lastPrice: initialHistory[initialHistory.length - 2].close,
      hourlyHistory: initialHistory,
      rateOfChange: 0,
      volatility: 0,
      pressureScore: 0,
      minPrice: Math.min(...initialHistory.slice(-24).map(p => p.low)),
      maxPrice: Math.max(...initialHistory.slice(-24).map(p => p.high)),
      lastHourVolume: initialHistory[initialHistory.length - 1].volume,
      indicators: {},
    };
    this.marketData.set(symbol, signal(initialData));
    this.currentHourData.set(symbol, {
      open: initialData.price,
      high: initialData.price,
      low: initialData.price,
      volume: 0,
    });
  }

  private generateInitialHistory(basePrice: number, length: number): OHLCV[] {
    const history: OHLCV[] = [];
    let currentPrice = basePrice;
    const now = Date.now();

    for (let i = 0; i < length; i++) {
      const open = currentPrice;
      const change = (Math.random() - 0.5) * (basePrice * 0.005);
      const high = open + Math.random() * (basePrice * 0.002);
      const low = open - Math.random() * (basePrice * 0.002);
      const close = open + change;
      currentPrice = close;
      history.push({
        timestamp: now - (length - i) * 3600000,
        open,
        high,
        low,
        close,
        volume: Math.random() * 1000 + 50,
      });
    }
    return history;
  }

  private connectToTickStream(): void {
    this.tickSubscription = interval(500).subscribe(() => {
      if (this.marketStatus() === 'Closed') return;

      const now = Date.now();
      const oneMinute = 60 * 1000;

      this.marketSymbols().forEach(symbol => {
        const marketSignal = this.marketData.get(symbol);
        if (!marketSignal) return;
        const data = marketSignal();

        const basePrice = this.basePrices[symbol];
        const volatilityFactor = symbol.includes('JPY') ? 0.1 : 0.0001;

        const priceChange = (Math.random() - 0.5) * volatilityFactor * (2 + data.volatility);
        let newPrice = data.price + priceChange;

        const spread = (Math.random() * 0.5 + 0.5) * volatilityFactor * 5; // Dynamic spread
        const newBid = newPrice - spread / 2;
        const newAsk = newPrice + spread / 2;

        const hourData = this.currentHourData.get(symbol)!;
        hourData.high = Math.max(hourData.high, newPrice);
        hourData.low = Math.min(hourData.low, newPrice);
        hourData.volume += Math.random() * 5;

        marketSignal.update(d => ({
          ...d,
          price: newPrice,
          bid: newBid,
          ask: newAsk,
          spread,
          lastPrice: d.price,
        }));
        
        // --- Check for trade closures ---
        const openTradesForSymbol = this.tradeService.openTrades().filter(t => t.symbol === symbol);
        openTradesForSymbol.forEach(trade => {
            if (now - trade.entrySignal.timestamp >= oneMinute) {
                this.tradeService.closeTrade(trade.id, newPrice);
            }
        });

        this.checkAlerts(marketSignal());
      });
    });
  }

  private generateNewHourCandle(): void {
    if (this.marketStatus() === 'Closed') return;
      
    this.marketSymbols().forEach(symbol => {
      const marketSignal = this.marketData.get(symbol);
      if (!marketSignal) return;
      const data = marketSignal();

      const currentHour = this.currentHourData.get(symbol)!;
      const newCandle: OHLCV = {
        timestamp: Date.now(),
        open: currentHour.open,
        high: currentHour.high,
        low: currentHour.low,
        close: data.price,
        volume: currentHour.volume,
      };

      const newHistory = [...data.hourlyHistory.slice(1), newCandle];
      
      // Update metrics
      const last24h = newHistory.slice(-24);
      const minPrice = Math.min(...last24h.map(p => p.low));
      const maxPrice = Math.max(...last24h.map(p => p.high));

      const priceAtStart = newHistory[newHistory.length - 2].close;
      const rateOfChange = ((data.price - priceAtStart) / priceAtStart) * 100;
      
      const changes = newHistory.slice(-14).map((c, i, arr) => i > 0 ? Math.abs(c.close - arr[i-1].close) / arr[i-1].close : 0);
      const avgChange = changes.reduce((a, b) => a + b, 0) / changes.length;
      const volatility = Math.sqrt(changes.reduce((a, b) => a + Math.pow(b - avgChange, 2), 0) / changes.length) * 1000;

      // --- Calculate Indicators ---
      const closePrices = newHistory.map(c => c.close);
      
      const ema20 = this.indicatorService.calculateEMA(closePrices, 20);
      const ema50 = this.indicatorService.calculateEMA(closePrices, 50);
      const rsi14 = this.indicatorService.calculateRSI(closePrices, 14);
      const macdResult = this.indicatorService.calculateMACD(closePrices, 12, 26, 9);
      const stochastic = this.indicatorService.calculateStochastic(newHistory, 14, 3);
      const bollinger = this.indicatorService.calculateBollingerBands(closePrices, 20, 2);
      const pSAR = this.indicatorService.calculateParabolicSAR(newHistory, 0.02, 0.2);
      const cci = this.indicatorService.calculateCCI(newHistory, 20);
      const atr = this.indicatorService.calculateATR(newHistory, 14);
      const obv = this.indicatorService.calculateOBV(newHistory);
      const ichimoku = this.indicatorService.calculateIchimokuCloud(newHistory, 9, 26, 52);

      const indicators: IndicatorValues = {
        ema: (ema20 !== undefined && ema50 !== undefined) ? { '20': ema20, '50': ema50 } : {},
        rsi: rsi14 !== undefined ? { '14': rsi14 } : {},
        macd: macdResult ? { '12_26_9': macdResult } : {},
        stochastic: stochastic ? { '14_3_3': stochastic } : {},
        bollingerBands: bollinger ? { '20_2': bollinger } : {},
        parabolicSAR: pSAR !== undefined ? { '0.02_0.2': pSAR } : {},
        cci: cci !== undefined ? { '20': cci } : {},
        atr: atr !== undefined ? { '14': atr } : {},
        obv: obv,
        ichimokuCloud: ichimoku ? { '9_26_52': ichimoku } : {}
      };

      const pressureScore = this.calculatePressureScore(newHistory, indicators, data.price, symbol);
      
      marketSignal.update(d => ({
        ...d,
        hourlyHistory: newHistory,
        minPrice,
        maxPrice,
        rateOfChange,
        volatility,
        pressureScore,
        lastHourVolume: newCandle.volume,
        indicators,
      }));

      // Reset for next hour
      this.currentHourData.set(symbol, {
        open: data.price,
        high: data.price,
        low: data.price,
        volume: 0,
      });
    });
  }
  
  private calculatePressureScore(history: OHLCV[], indicators: IndicatorValues, currentPrice: number, symbol: string): number {
    let totalScore = 0;
    const weights = this.learningService.getWeights(symbol);
    
    let totalWeight = 0;

    // 1. RSI
    const rsi = indicators.rsi?.['14'];
    if (rsi !== undefined) {
        totalScore += ((rsi - 50) * 2) * weights.rsi;
        totalWeight += weights.rsi;
    }

    // 2. MACD Histogram
    const macd = indicators.macd?.['12_26_9'];
    if (macd?.histogram !== undefined) {
        const atr = indicators.atr?.['14'];
        if (atr && atr > 0) {
            const normalizedHistogram = macd.histogram / atr;
            // Scale by 50, a factor that maps a typical normalized histogram value to a reasonable score contribution
            const macdScore = Math.max(-100, Math.min(100, normalizedHistogram * 50)); 
            totalScore += macdScore * weights.macd;
            totalWeight += weights.macd;
        }
    }

    // 3. Stochastic Oscillator %K
    const stochastic = indicators.stochastic?.['14_3_3'];
    if (stochastic !== undefined) {
        totalScore += ((stochastic.k - 50) * 2) * weights.stochastic;
        totalWeight += weights.stochastic;
    }

    // 4. EMA cross
    const ema20 = indicators.ema?.['20'];
    const ema50 = indicators.ema?.['50'];
    if (ema20 !== undefined && ema50 !== undefined) {
        const atr = indicators.atr?.['14'];
        if (atr && atr > 0) {
            const diff = ema20 - ema50;
            const normalizedDiff = diff / atr;
            const emaScore = Math.max(-100, Math.min(100, normalizedDiff * 50));
            totalScore += emaScore * weights.ema;
            totalWeight += weights.ema;
        }
    }

    // 5. Parabolic SAR
    const psar = indicators.parabolicSAR?.['0.02_0.2'];
    if (psar !== undefined) {
        const psarScore = currentPrice > psar ? 100 : -100;
        totalScore += psarScore * weights.psar;
        totalWeight += weights.psar;
    }

    // 6. Ichimoku Cloud
    const ichimoku = indicators.ichimokuCloud?.['9_26_52'];
    if (ichimoku !== undefined) {
        const cloudTop = Math.max(ichimoku.senkouSpanA, ichimoku.senkouSpanB);
        const cloudBottom = Math.min(ichimoku.senkouSpanA, ichimoku.senkouSpanB);
        let ichimokuScore = 0;
        if (currentPrice > cloudTop) {
            ichimokuScore = 100;
        } else if (currentPrice < cloudBottom) {
            ichimokuScore = -100;
        }
        // Add a smaller score for Tenkan/Kijun cross
        if (ichimoku.tenkanSen > ichimoku.kijunSen) {
            ichimokuScore += 20;
        } else {
            ichimokuScore -= 20;
        }
        totalScore += Math.max(-100, Math.min(100, ichimokuScore)) * weights.ichimoku;
        totalWeight += weights.ichimoku;
    }

    if (totalWeight === 0) {
        return 0;
    }

    const finalScore = totalScore / totalWeight;
    return isNaN(finalScore) ? 0 : Math.max(-100, Math.min(100, finalScore));
}
  
  private checkAlerts(data: MarketData) {
      this.alertService.alerts().forEach(alert => {
          if (alert.active && alert.symbol === data.symbol) {
              const currentValue = data[alert.metric];
              if (currentValue === undefined) return;

              const hasTriggered = (alert.direction === 'above' && currentValue > alert.threshold) ||
                                 (alert.direction === 'below' && currentValue < alert.threshold);

              if (hasTriggered) {
                  this.alertService.notifyTrigger(alert, currentValue);
                  // Deactivate to prevent spamming, user must re-enable
                  this.alertService.toggleAlert(alert.id);
              }
          }
      });
  }
}