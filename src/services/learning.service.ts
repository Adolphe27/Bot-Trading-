import { Injectable, signal } from '@angular/core';
import { Trade, IndicatorValues } from '../models/market.model';

export interface IndicatorWeights {
    rsi: number;
    macd: number;
    stochastic: number;
    ema: number;
    psar: number;
    ichimoku: number;
}

const DEFAULT_WEIGHTS: IndicatorWeights = {
    rsi: 20,
    macd: 25,
    stochastic: 15,
    ema: 20,
    psar: 10,
    ichimoku: 10,
};

const MIN_WEIGHT = 5;
const MAX_WEIGHT = 40;
const ADJUSTMENT_FACTOR = 0.1; // 10% adjustment

@Injectable({ providedIn: 'root' })
export class LearningService {
    private weights = signal(new Map<string, IndicatorWeights>());

    constructor() {}

    initializeWeights(symbols: string[]): void {
        this.weights.update(w => {
            const newMap = new Map<string, IndicatorWeights>();
            symbols.forEach(symbol => {
                newMap.set(symbol, { ...DEFAULT_WEIGHTS });
            });
            return newMap;
        });
    }

    addSymbol(symbol: string): void {
        this.weights.update(w => {
            if (w.has(symbol)) return w;
            const newMap = new Map(w);
            newMap.set(symbol, { ...DEFAULT_WEIGHTS });
            return newMap;
        });
    }

    removeSymbol(symbol: string): void {
        this.weights.update(w => {
            if (!w.has(symbol)) return w;
            const newMap = new Map(w);
            newMap.delete(symbol);
            return newMap;
        });
    }

    getWeights(symbol: string): IndicatorWeights {
        return this.weights().get(symbol) || { ...DEFAULT_WEIGHTS };
    }

    adjustWeightsAfterLoss(trade: Trade): void {
        const { symbol, entrySignal } = trade;
        const indicators = entrySignal.indicators;

        if (!indicators) return;

        const currentWeights = this.getWeights(symbol);
        const newWeights = { ...currentWeights };

        const wasBullishTrade = entrySignal.signal === 'CALL';

        // Helper to adjust weight
        const adjust = (key: keyof IndicatorWeights, indicatorGaveBullishSignal: boolean | null) => {
            if (indicatorGaveBullishSignal === null) return; // Indicator was neutral, no adjustment.

            // If trade signal and indicator signal match, the indicator was wrong. Decrease weight.
            if (wasBullishTrade === indicatorGaveBullishSignal) {
                newWeights[key] = Math.max(MIN_WEIGHT, newWeights[key] * (1 - ADJUSTMENT_FACTOR));
            } else {
            // If they don't match, indicator was right. Increase weight.
                newWeights[key] = Math.min(MAX_WEIGHT, newWeights[key] * (1 + ADJUSTMENT_FACTOR));
            }
        };

        // 1. RSI
        const rsi = indicators.rsi?.['14'];
        if (rsi !== undefined) {
            adjust('rsi', rsi > 55 ? true : rsi < 45 ? false : null);
        }

        // 2. MACD
        const macd = indicators.macd?.['12_26_9'];
        if (macd?.histogram !== undefined) {
            adjust('macd', macd.histogram > 0);
        }
        
        // 3. Stochastic
        const stochastic = indicators.stochastic?.['14_3_3'];
        if (stochastic !== undefined) {
             adjust('stochastic', stochastic.k > 55 ? true : stochastic.k < 45 ? false : null);
        }
        
        // 4. EMA
        const ema20 = indicators.ema?.['20'];
        const ema50 = indicators.ema?.['50'];
        if (ema20 !== undefined && ema50 !== undefined) {
            adjust('ema', ema20 > ema50);
        }

        // 5. Parabolic SAR
        const psar = indicators.parabolicSAR?.['0.02_0.2'];
        if (psar !== undefined) {
            adjust('psar', entrySignal.price > psar);
        }

        // 6. Ichimoku Cloud
        const ichimoku = indicators.ichimokuCloud?.['9_26_52'];
        if (ichimoku !== undefined) {
            const cloudTop = Math.max(ichimoku.senkouSpanA, ichimoku.senkouSpanB);
            const cloudBottom = Math.min(ichimoku.senkouSpanA, ichimoku.senkouSpanB);
            let ichimokuSignal: boolean | null = null;
            if(entrySignal.price > cloudTop) ichimokuSignal = true;
            else if(entrySignal.price < cloudBottom) ichimokuSignal = false;
            
            adjust('ichimoku', ichimokuSignal);
        }

        this.weights.update(w => {
            const newMap = new Map(w);
            newMap.set(symbol, newWeights);
            return newMap;
        });
    }
}
