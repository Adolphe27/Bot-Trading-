import { Injectable } from '@angular/core';
import { OHLCV } from '../models/market.model';

@Injectable({ providedIn: 'root' })
export class IndicatorService {

  /**
   * Calculates the Simple Moving Average (SMA).
   * @param data - Array of numbers (e.g., closing prices).
   * @param period - The window size for the moving average.
   * @returns The latest SMA value, or undefined if data is insufficient.
   */
  calculateSMA(data: number[], period: number): number | undefined {
    if (data.length < period) {
      return undefined;
    }
    const sum = data.slice(-period).reduce((acc, val) => acc + val, 0);
    return sum / period;
  }
  
  /**
   * Calculates the Exponential Moving Average (EMA).
   * @param data - Array of numbers (e.g., closing prices).
   * @param period - The smoothing period.
   * @returns The latest EMA value, or undefined if data is insufficient.
   */
  calculateEMA(data: number[], period: number): number | undefined {
    if (data.length < period) {
      return undefined;
    }
    const emaArray = this.calculateEMAArray(data, period);
    return emaArray[emaArray.length - 1];
  }

  /**
   * Calculates the Exponential Moving Average (EMA) for a full dataset.
   * @param data - Array of numbers.
   * @param period - The smoothing period.
   * @returns An array of EMA values, same length as input data with NaNs for initial values.
   */
  private calculateEMAArray(data: number[], period: number): number[] {
    const multiplier = 2 / (period + 1);
    const emaArray = new Array(data.length).fill(NaN);

    // The first EMA is an SMA
    let sum = 0;
    for (let i = 0; i < period; i++) {
      sum += data[i];
    }
    emaArray[period - 1] = sum / period;

    // Calculate subsequent EMAs
    for (let i = period; i < data.length; i++) {
      emaArray[i] = (data[i] - emaArray[i - 1]) * multiplier + emaArray[i - 1];
    }

    return emaArray;
  }

  /**
   * Calculates the Relative Strength Index (RSI).
   * @param data - Array of numbers (e.g., closing prices).
   * @param period - The lookback period for RSI.
   * @returns The latest RSI value, or undefined if data is insufficient.
   */
  calculateRSI(data: number[], period: number): number | undefined {
    if (data.length <= period) {
      return undefined;
    }

    let gains = 0;
    let losses = 0;

    // Calculate initial average gains and losses
    for (let i = 1; i <= period; i++) {
      const change = data[i] - data[i - 1];
      if (change > 0) {
        gains += change;
      } else {
        losses -= change; // losses are positive values
      }
    }

    let avgGain = gains / period;
    let avgLoss = losses / period;

    // Smooth subsequent averages
    for (let i = period + 1; i < data.length; i++) {
      const change = data[i] - data[i - 1];
      let currentGain = 0;
      let currentLoss = 0;

      if (change > 0) {
        currentGain = change;
      } else {
        currentLoss = -change;
      }

      avgGain = (avgGain * (period - 1) + currentGain) / period;
      avgLoss = (avgLoss * (period - 1) + currentLoss) / period;
    }

    if (avgLoss === 0) {
      return 100; // RSI is 100 if average loss is zero
    }
    
    const rs = avgGain / avgLoss;
    const rsi = 100 - (100 / (1 + rs));

    return rsi;
  }

  /**
   * Calculates the Moving Average Convergence Divergence (MACD).
   * @param data - Array of numbers (e.g., closing prices).
   * @param fastPeriod - The shorter period for EMA (typically 12).
   * @param slowPeriod - The longer period for EMA (typically 26).
   * @param signalPeriod - The period for the signal line EMA (typically 9).
   * @returns An object with the latest MACD, signal, and histogram values, or undefined.
   */
  calculateMACD(
    data: number[],
    fastPeriod: number,
    slowPeriod: number,
    signalPeriod: number
  ): { macd: number; signal: number; histogram: number } | undefined {
    
    if (data.length < slowPeriod + signalPeriod) {
        return undefined;
    }

    const emaFast = this.calculateEMAArray(data, fastPeriod);
    const emaSlow = this.calculateEMAArray(data, slowPeriod);
    
    const macdLine = emaFast.map((value, index) => value - emaSlow[index]).filter(v => !isNaN(v));

    if (macdLine.length < signalPeriod) {
        return undefined;
    }

    const signalLine = this.calculateEMAArray(macdLine, signalPeriod);
    
    const lastMacd = macdLine[macdLine.length - 1];
    const lastSignal = signalLine.filter(v => !isNaN(v)).pop();

    if (lastMacd === undefined || lastSignal === undefined || isNaN(lastMacd) || isNaN(lastSignal)) {
        return undefined;
    }

    return {
      macd: lastMacd,
      signal: lastSignal,
      histogram: lastMacd - lastSignal,
    };
  }
  
  /**
   * Calculates the Standard Deviation.
   * @param data - Array of numbers.
   * @param period - The lookback period.
   * @returns The latest Standard Deviation, or undefined.
   */
  private calculateStdDev(data: number[], period: number): number | undefined {
    if (data.length < period) return undefined;
    const slice = data.slice(-period);
    const mean = slice.reduce((a, b) => a + b, 0) / period;
    const variance = slice.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / period;
    return Math.sqrt(variance);
  }

  /**
   * Calculates Bollinger Bands.
   * @param data - Closing prices.
   * @param period - Lookback period (e.g., 20).
   * @param stdDevMultiplier - Multiplier for Std Dev (e.g., 2).
   * @returns Object with upper, middle, and lower band values.
   */
  calculateBollingerBands(data: number[], period: number, stdDevMultiplier: number): { upper: number; middle: number; lower: number } | undefined {
    const middle = this.calculateSMA(data, period);
    const stdDev = this.calculateStdDev(data, period);

    if (middle === undefined || stdDev === undefined) return undefined;

    return {
      middle,
      upper: middle + (stdDev * stdDevMultiplier),
      lower: middle - (stdDev * stdDevMultiplier),
    };
  }

  /**
   * Calculates the Stochastic Oscillator.
   * @param history - OHLCV data.
   * @param kPeriod - Lookback for %K (e.g., 14).
   * @param kSlowing - Slowing period for %K, becomes %D (e.g., 3).
   * @param dPeriod - Smoothing for %D (e.g., 3). Not used in this simplified version for dashboard.
   * @returns Object with %K and %D values.
   */
  calculateStochastic(history: OHLCV[], kPeriod: number, dPeriod: number): { k: number; d: number } | undefined {
    if (history.length < kPeriod + dPeriod) return undefined;
    
    const kValues: number[] = [];
    for (let i = kPeriod - 1; i < history.length; i++) {
        const slice = history.slice(i - kPeriod + 1, i + 1);
        const lowestLow = Math.min(...slice.map(c => c.low));
        const highestHigh = Math.max(...slice.map(c => c.high));
        const currentClose = slice[slice.length - 1].close;
        const k = ((currentClose - lowestLow) / (highestHigh - lowestLow)) * 100;
        kValues.push(isNaN(k) ? 0 : k);
    }

    if (kValues.length < dPeriod) return undefined;

    const d = this.calculateSMA(kValues, dPeriod);
    const k = kValues[kValues.length - 1];

    if (k === undefined || d === undefined) return undefined;
    
    return { k, d };
  }

  /**
   * Calculates Parabolic SAR.
   * @param history - OHLCV data.
   * @param step - Acceleration factor step (e.g., 0.02).
   * @param maxStep - Max acceleration factor (e.g., 0.2).
   * @returns The latest Parabolic SAR value.
   */
  calculateParabolicSAR(history: OHLCV[], step: number, maxStep: number): number | undefined {
    if (history.length < 2) return undefined;

    let sar = history[0].low;
    let isRising = true;
    let ep = history[0].high;
    let af = step;

    for (let i = 1; i < history.length; i++) {
        const prev = history[i-1];
        const current = history[i];

        sar = sar + af * (ep - sar);

        if (isRising) {
            sar = Math.min(sar, prev.low, current.low);
            if (current.high > ep) {
                ep = current.high;
                af = Math.min(af + step, maxStep);
            }
        } else { // isFalling
            sar = Math.max(sar, prev.high, current.high);
            if (current.low < ep) {
                ep = current.low;
                af = Math.min(af + step, maxStep);
            }
        }
        
        if ((isRising && current.low < sar) || (!isRising && current.high > sar)) {
            isRising = !isRising;
            sar = ep;
            af = step;
            ep = isRising ? current.high : current.low;
        }
    }
    return sar;
  }
  
    /**
   * Calculates Commodity Channel Index (CCI).
   * @param history - OHLCV data.
   * @param period - Lookback period (e.g., 20).
   * @returns The latest CCI value.
   */
  calculateCCI(history: OHLCV[], period: number): number | undefined {
    if (history.length < period) return undefined;
    
    const slice = history.slice(-period);
    const typicalPrices = slice.map(c => (c.high + c.low + c.close) / 3);
    const smaTp = typicalPrices.reduce((a, b) => a + b, 0) / period;
    const meanDeviation = typicalPrices.reduce((a, b) => a + Math.abs(b - smaTp), 0) / period;
    
    if (meanDeviation === 0) return 0;
    
    const lastTp = typicalPrices[typicalPrices.length - 1];
    return (lastTp - smaTp) / (0.015 * meanDeviation);
  }

  /**
   * Calculates Average True Range (ATR).
   * @param history - OHLCV data.
   * @param period - Lookback period (e.g., 14).
   * @returns The latest ATR value.
   */
  calculateATR(history: OHLCV[], period: number): number | undefined {
    if (history.length < period + 1) return undefined;

    const trValues: number[] = [];
    for (let i = 1; i < history.length; i++) {
        const c = history[i];
        const p = history[i-1];
        const tr = Math.max(c.high - c.low, Math.abs(c.high - p.close), Math.abs(c.low - p.close));
        trValues.push(tr);
    }
    
    // Using EMA for smoothing ATR
    const atrArray = this.calculateEMAArray(trValues, period);
    return atrArray.pop();
  }

  /**
   * Calculates On Balance Volume (OBV).
   * @param history - OHLCV data.
   * @returns The latest OBV value.
   */
  calculateOBV(history: OHLCV[]): number | undefined {
    if (history.length === 0) return undefined;
    
    let obv = 0;
    for (let i = 1; i < history.length; i++) {
        if (history[i].close > history[i-1].close) {
            obv += history[i].volume;
        } else if (history[i].close < history[i-1].close) {
            obv -= history[i].volume;
        }
    }
    return obv;
  }

  /**
   * Calculates Ichimoku Cloud components.
   * @param history - OHLCV data.
   * @param tenkanPeriod - e.g., 9
   * @param kijunPeriod - e.g., 26
   * @param senkouBPeriod - e.g., 52
   * @returns Object with all Ichimoku components.
   */
  calculateIchimokuCloud(history: OHLCV[], tenkanPeriod: number, kijunPeriod: number, senkouBPeriod: number) {
    if (history.length < senkouBPeriod) return undefined;

    const tenkanSlice = history.slice(-tenkanPeriod);
    const tenkanSen = (Math.max(...tenkanSlice.map(c => c.high)) + Math.min(...tenkanSlice.map(c => c.low))) / 2;

    const kijunSlice = history.slice(-kijunPeriod);
    const kijunSen = (Math.max(...kijunSlice.map(c => c.high)) + Math.min(...kijunSlice.map(c => c.low))) / 2;
    
    // For Senkou Span A, we need past Tenkan and Kijun values shifted
    const pastTenkanSlice = history.slice(-tenkanPeriod - kijunPeriod, -kijunPeriod);
    const pastTenkanSen = (Math.max(...pastTenkanSlice.map(c => c.high)) + Math.min(...pastTenkanSlice.map(c => c.low))) / 2;
    const pastKijunSlice = history.slice(-kijunPeriod - kijunPeriod, -kijunPeriod);
    const pastKijunSen = (Math.max(...pastKijunSlice.map(c => c.high)) + Math.min(...pastKijunSlice.map(c => c.low))) / 2;
    const senkouSpanA = (pastTenkanSen + pastKijunSen) / 2;

    const senkouBSlice = history.slice(-senkouBPeriod - kijunPeriod, -kijunPeriod);
    const senkouSpanB = (Math.max(...senkouBSlice.map(c => c.high)) + Math.min(...senkouBSlice.map(c => c.low))) / 2;

    const chikouSpan = history[history.length - kijunPeriod].close;

    return { tenkanSen, kijunSen, senkouSpanA, senkouSpanB, chikouSpan };
  }
}
