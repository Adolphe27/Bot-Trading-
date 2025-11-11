import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MarketDataService } from '../../services/market-data.service';
import { AlertService } from '../../services/alert.service';
import { Alert } from '../../models/market.model';
import { LearningService, IndicatorWeights } from '../../services/learning.service';

@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [CommonModule, FormsModule, DatePipe],
  templateUrl: './settings.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SettingsComponent {
  marketDataService = inject(MarketDataService);
  alertService = inject(AlertService);
  learningService = inject(LearningService);

  allSymbols = this.marketDataService.getAvailableSymbols();
  activeSymbols = computed(() => new Set(this.marketDataService.getMarketSymbols()));

  newAlert: Omit<Alert, 'id' | 'active'> = {
    symbol: 'XAU/USD',
    metric: 'price',
    direction: 'above',
    threshold: 0,
  };
  
  // Properties for learning module display
  activeSymbolsForWeights = this.marketDataService.marketSymbols;
  selectedSymbolForWeights = signal(this.activeSymbolsForWeights()[0] ?? '');
  
  currentWeights = computed(() => {
    const symbol = this.selectedSymbolForWeights();
    if (!symbol) return null;
    return this.learningService.getWeights(symbol);
  });

  indicatorNames: { [key in keyof IndicatorWeights]: string } = {
    rsi: 'RSI',
    macd: 'MACD',
    stochastic: 'Stochastic',
    ema: 'EMA Cross',
    psar: 'Parabolic SAR',
    ichimoku: 'Ichimoku Cloud'
  };

  get maxMarketsReached(): boolean {
      return this.marketDataService.getMarketSymbols().length >= 10;
  }

  onMarketToggle(symbol: string, event: Event): void {
    const isChecked = (event.target as HTMLInputElement).checked;
    if (isChecked) {
      if (!this.maxMarketsReached) {
        this.marketDataService.addMarket(symbol);
      } else {
        // Prevent checking if limit is reached
        (event.target as HTMLInputElement).checked = false;
      }
    } else {
      this.marketDataService.removeMarket(symbol);
    }
  }

  createAlert(): void {
    if (this.newAlert.threshold > 0) {
        this.alertService.addAlert(this.newAlert);
    }
  }

  removeAlert(id: string): void {
    this.alertService.removeAlert(id);
  }
  
  toggleAlert(id: string): void {
      this.alertService.toggleAlert(id);
  }
  
  onSymbolSelectForWeights(event: Event): void {
    const selectedValue = (event.target as HTMLSelectElement).value;
    this.selectedSymbolForWeights.set(selectedValue);
  }

  // To iterate over object keys in template
  objectKeys(obj: object | null): string[] {
    if (!obj) return [];
    return Object.keys(obj);
  }
}