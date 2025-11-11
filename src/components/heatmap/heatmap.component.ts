import { ChangeDetectionStrategy, Component, computed, inject, signal, Signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MarketDataService } from '../../services/market-data.service';
import { MarketData } from '../../models/market.model';

// Use hourly volume instead of high-frequency ticks.
type HeatmapMetric = 'volatility' | 'lastHourVolume';

interface HeatmapCell {
    symbol: string;
    value: number;
    color: string;
}

@Component({
  selector: 'app-heatmap',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './heatmap.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HeatmapComponent {
  private marketDataService = inject(MarketDataService);
  
  marketSymbols = computed(() => this.marketDataService.getMarketSymbols());

  selectedMetric = signal<HeatmapMetric>('volatility');

  heatmapCells: Signal<HeatmapCell[]> = computed(() => {
    const metric = this.selectedMetric();
    const symbols = this.marketSymbols();
    const values: number[] = symbols.map(symbol => {
      const data = this.marketDataService.getMarket(symbol)?.();
      return data ? data[metric] : 0;
    });

    const min = Math.min(...values);
    const max = Math.max(...values);
    const range = max - min;

    return symbols.map(symbol => {
      const data = this.marketDataService.getMarket(symbol)?.();
      const value = data ? data[metric] : 0;
      const normalizedValue = range > 0 ? (value - min) / range : 0;
      
      return {
        symbol,
        value,
        color: this.getColorForValue(normalizedValue),
      };
    });
  });

  setMetric(metric: HeatmapMetric) {
    this.selectedMetric.set(metric);
  }
  
  private getColorForValue(value: number): string {
    // A simple green to red scale
    const hue = ((1 - value) * 120).toString(10);
    return `hsl(${hue}, 80%, 40%)`;
  }
}