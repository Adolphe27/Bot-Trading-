import { ChangeDetectionStrategy, Component, computed, inject, input, Signal, effect, signal, WritableSignal } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { MarketDataService } from '../../services/market-data.service';
import { MarketData, TradeSignal, SignalHistoryItem, Trade } from '../../models/market.model';
import { NotificationService } from '../../services/notification.service';
import { TradeService } from '../../services/trade.service';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, DatePipe],
  templateUrl: './dashboard.component.html',
  // FIX: Corrected typo from Change.DetectionStrategy to ChangeDetectionStrategy
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardComponent {
  marketSymbol = input.required<string>();
  private marketDataService = inject(MarketDataService);
  private notificationService = inject(NotificationService);
  private tradeService = inject(TradeService);

  marketStatus = this.marketDataService.marketStatus;

  marketData: Signal<MarketData | undefined>;
  
  priceDirection: Signal<number>;
  pressureScoreAbs: Signal<number>;
  pressureRotation: Signal<number>;
  
  trendState: Signal<'bull' | 'bear' | 'neutral'>;
  backgroundClasses: Signal<string>;
  panelBackgroundClass: Signal<string>;

  tradeSignal: Signal<TradeSignal>;
  shortTermTrend: Signal<string>;
  closedTrades: Signal<Trade[]>;

  // New signals for active trade and recovery mode
  isRecoveryMode: Signal<boolean>;
  openTrade: Signal<Trade | undefined>;
  currentPnlPips: Signal<number>;
  tradeTimeRemaining: WritableSignal<number> = signal(0);
  tradeTimeRemainingFormatted: Signal<string>;
  private timerInterval: any;

  tradeStats = computed(() => {
    const trades = this.closedTrades();
    if (trades.length === 0) {
      return { winRate: 0, wins: 0, losses: 0, totalPips: 0 };
    }
    const wins = trades.filter(t => t.result === 'win').length;
    const losses = trades.length - wins;
    const winRate = (wins / trades.length) * 100;
    const totalPips = trades.reduce((sum, t) => sum + (t.pnlPips ?? 0), 0);
    return { winRate, wins, losses, totalPips };
  });

  private lastSignal: TradeSignal | null = null;
  private previousPressureScore = 0;
  private lastZeroCrossingAlertTimestamp = 0;

  constructor() {
    this.marketData = computed(() => {
        const symbol = this.marketSymbol();
        return this.marketDataService.getMarket(symbol)?.();
    });

    // Filter closed trades for the current symbol
    this.closedTrades = computed(() => {
      const symbol = this.marketSymbol();
      return this.tradeService.closedTrades().filter(t => t.symbol === symbol);
    });

    this.isRecoveryMode = computed(() => {
      const symbol = this.marketSymbol();
      return this.tradeService.lossRecoverySymbols().has(symbol);
    });

    this.openTrade = computed(() => {
      const symbol = this.marketSymbol();
      return this.tradeService.openTrades().find(t => t.symbol === symbol);
    });
    
    this.currentPnlPips = computed(() => {
        const trade = this.openTrade();
        const data = this.marketData();
        if (!trade || !data || data.price === 0) return 0;

        const pnl = trade.entrySignal.signal === 'CALL'
          ? data.price - trade.entrySignal.price
          : trade.entrySignal.price - data.price;
        
        const pipsMultiplier = trade.symbol.includes('JPY') ? 100 : 10000;
        return pnl * pipsMultiplier;
    });

    this.tradeTimeRemainingFormatted = computed(() => {
        const totalSeconds = Math.ceil(this.tradeTimeRemaining() / 1000);
        const minutes = Math.floor(totalSeconds / 60).toString().padStart(2, '0');
        const seconds = (totalSeconds % 60).toString().padStart(2, '0');
        return `${minutes}:${seconds}`;
    });

    this.trendState = computed(() => {
      const score = this.marketData()?.pressureScore ?? 0;
      if (score > 20) {
        return 'bull';
      }
      if (score < -20) {
        return 'bear';
      }
      return 'neutral';
    });

    this.backgroundClasses = computed(() => {
      const state = this.trendState();
      const baseClasses = 'p-4 md:p-6 rounded-lg shadow-lg h-full flex flex-col transition-colors duration-1000';
      
      switch(state) {
        case 'bull':
          return `${baseClasses} bg-gradient-to-b from-gray-800 via-gray-900 to-green-900`;
        case 'bear':
          return `${baseClasses} bg-gradient-to-b from-gray-800 via-gray-900 to-red-900`;
        default:
          return `${baseClasses} bg-gray-800`;
      }
    });

    this.panelBackgroundClass = computed(() => {
      const state = this.trendState();
      switch(state) {
        case 'bull':
          return 'bg-green-950/40 border-green-800/50';
        case 'bear':
          return 'bg-red-950/40 border-red-800/50';
        default:
          return 'bg-gray-900/50 border-transparent';
      }
    });
    
    this.priceDirection = computed(() => {
        const data = this.marketData();
        if (!data || this.marketStatus() === 'Closed') return 0;
        return Math.sign(data.price - data.lastPrice);
    });
    
    this.pressureScoreAbs = computed(() => {
        return Math.abs(this.marketData()?.pressureScore ?? 0);
    });

    this.pressureRotation = computed(() => {
      const score = this.marketData()?.pressureScore ?? 0;
      return score * 0.9;
    });

    this.tradeSignal = computed(() => {
        const score = this.marketData()?.pressureScore ?? 0;
        
        if (score > 80) {
            return { signal: 'CALL', confidence: 90, message: 'Forte Pression Haussière' };
        }
        if (score >= 20) {
            return { signal: 'CALL', confidence: 70, message: 'Pression Haussière Modérée' };
        }
        if (score <= -80) {
            return { signal: 'PUT', confidence: 90, message: 'Forte Pression Baissière' };
        }
        if (score <= -20) {
            return { signal: 'PUT', confidence: 70, message: 'Pression Baissière Modérée' };
        }
        return { signal: 'NEUTRE', confidence: 0, message: 'Zone Neutre - Pas de signal' };
    });

    this.shortTermTrend = computed(() => {
        const history = this.marketData()?.hourlyHistory;
        if (!history || history.length < 5) {
            return 'Indéterminée';
        }
        const last5 = history.slice(-5);
        const startPrice = last5[0].close;
        const endPrice = last5[4].close;
        const change = ((endPrice - startPrice) / startPrice) * 100;

        if (change > 0.05) return 'Haussière'; // Use a small threshold to avoid noise
        if (change < -0.05) return 'Baissière';
        return 'Plate';
    });

    // Effect for handling notifications and trade opening
    effect(() => {
      const data = this.marketData();
      if (!data) return;

      const currentScore = data.pressureScore;
      const now = Date.now();
      const cooldown = 30000;
      const crossesZero = Math.sign(currentScore) !== Math.sign(this.previousPressureScore) && this.previousPressureScore !== 0;

      if (
        crossesZero &&
        Math.abs(currentScore) < 1 &&
        (now - this.lastZeroCrossingAlertTimestamp > cooldown)
      ) {
        const message = `Alerte: Pression neutre sur ${data.symbol}. Point d'équilibre atteint.`;
        this.notificationService.triggerNotification(message, true);
        this.lastZeroCrossingAlertTimestamp = now;
      }
      this.previousPressureScore = currentScore;
      
      const currentSignal = this.tradeSignal();
      const previousSignal = this.lastSignal;

      const isNewSignal = currentSignal.signal !== 'NEUTRE' && previousSignal?.signal !== currentSignal.signal;

      if (isNewSignal) {
        const isRecovery = this.tradeService.lossRecoverySymbols().has(data.symbol);
        const canOpenNormalTrade = !isRecovery;
        const canOpenRecoveryTrade = isRecovery && currentSignal.confidence === 90;

        if (canOpenNormalTrade || canOpenRecoveryTrade) {
           const newSignalHistoryItem: SignalHistoryItem = {
              ...currentSignal,
              timestamp: Date.now(),
              price: data.price,
              symbol: data.symbol,
              indicators: data.indicators,
          };
          this.tradeService.openTrade(newSignalHistoryItem);
        }
      }
      
      // Trigger notification for new high confidence signals
      if (
        currentSignal.confidence === 90 &&
        previousSignal?.confidence !== 90 &&
        this.notificationService.notificationsEnabled()
      ) {
          const message = `Signal Fort: ${currentSignal.signal} sur ${data.symbol} (Confiance: 90%)`;
          this.notificationService.triggerNotification(message);
      }
      
      this.lastSignal = currentSignal;
    }, { allowSignalWrites: true });

    // Effect for managing the active trade countdown timer
    effect((onCleanup) => {
        const trade = this.openTrade();

        if (trade) {
            const updateTimer = () => {
                const elapsed = Date.now() - trade.entrySignal.timestamp;
                const remaining = Math.max(0, 60000 - elapsed);
                this.tradeTimeRemaining.set(remaining);
            };

            updateTimer();
            this.timerInterval = setInterval(updateTimer, 1000);

            onCleanup(() => {
                clearInterval(this.timerInterval);
            });
        } else {
            this.tradeTimeRemaining.set(0);
            if (this.timerInterval) {
                clearInterval(this.timerInterval);
            }
        }
    });
  }

  formatPrice(price: number | undefined): string {
      if(price === undefined) return '-';
      const symbol = this.marketSymbol();
      const decimals = symbol.includes('JPY') ? 3 : 5;
      return price.toFixed(decimals);
  }
   
  formatIndicator(value: number | undefined, decimals = 2): string {
    if (value === undefined || isNaN(value)) return '-';
    return value.toFixed(decimals);
  }
  
  formatOBV(value: number | undefined): string {
    if (value === undefined) return '-';
    return new Intl.NumberFormat('fr-FR', {
      notation: 'compact',
      compactDisplay: 'short'
    }).format(value);
  }

  formatSpread(spread: number | undefined): string {
      if(spread === undefined) return '-';
      const symbol = this.marketSymbol();
      const pips = spread * (symbol.includes('JPY') ? 100 : 10000);
      return pips.toFixed(1);
  }
}