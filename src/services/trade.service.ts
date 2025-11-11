import { Injectable, signal, inject } from '@angular/core';
import { Trade, SignalHistoryItem } from '../models/market.model';
import { LearningService } from './learning.service';

@Injectable({ providedIn: 'root' })
export class TradeService {
  private learningService = inject(LearningService);
  public openTrades = signal<Trade[]>([]);
  public closedTrades = signal<Trade[]>([]);
  public lossRecoverySymbols = signal<Set<string>>(new Set());
  private nextTradeId = 0;

  openTrade(signal: SignalHistoryItem): void {
    // Avoid opening a new trade if one is already open for the same symbol
    if (this.openTrades().some(t => t.symbol === signal.symbol)) {
      return;
    }

    const isRecovery = this.lossRecoverySymbols().has(signal.symbol);

    const newTrade: Trade = {
      id: `trade-${this.nextTradeId++}`,
      symbol: signal.symbol,
      entrySignal: signal,
      status: 'open',
      isRecovery: isRecovery,
    };
    this.openTrades.update(trades => [...trades, newTrade]);
  }

  closeTrade(tradeId: string, exitPrice: number): void {
    const trade = this.openTrades().find(t => t.id === tradeId);
    if (!trade) return;

    const pnl = trade.entrySignal.signal === 'CALL' 
      ? exitPrice - trade.entrySignal.price 
      : trade.entrySignal.price - exitPrice;
    
    const pipsMultiplier = trade.symbol.includes('JPY') ? 100 : 10000;
    const pnlPips = pnl * pipsMultiplier;
    
    const result = pnlPips > 0 ? 'win' : 'loss';

    const closedTrade: Trade = {
      ...trade,
      status: 'closed',
      exitPrice,
      exitTimestamp: Date.now(),
      result,
      pnlPips,
    };
    
    this.openTrades.update(trades => trades.filter(t => t.id !== tradeId));
    this.closedTrades.update(trades => [closedTrade, ...trades].slice(0, 50)); // Keep last 50

    // Update loss recovery status
    if (result === 'loss') {
      this.lossRecoverySymbols.update(currentSet => {
        const newSet = new Set(currentSet);
        newSet.add(trade.symbol);
        return newSet;
      });
      this.learningService.adjustWeightsAfterLoss(closedTrade);
    } else if (result === 'win') {
      // Any win clears recovery mode for that symbol
      if (this.lossRecoverySymbols().has(trade.symbol)) {
        this.lossRecoverySymbols.update(currentSet => {
          const newSet = new Set(currentSet);
          newSet.delete(trade.symbol);
          return newSet;
        });
      }
    }
  }
}