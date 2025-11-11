import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MarketDataService } from '../../services/market-data.service';
import { NotificationService } from '../../services/notification.service';

type View = 'dashboard' | 'heatmap' | 'settings';

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './sidebar.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SidebarComponent {
  private marketDataService = inject(MarketDataService);
  notificationService = inject(NotificationService);
  
  marketSymbols = this.marketDataService.marketSymbols;
  selectedSymbol = input.required<string>();
  activeView = input.required<View>();

  symbolSelected = output<string>();
  viewChanged = output<View>();

  selectSymbol(symbol: string) {
    this.symbolSelected.emit(symbol);
  }

  changeView(view: View) {
    this.viewChanged.emit(view);
  }
}
