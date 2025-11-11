import { ChangeDetectionStrategy, Component, inject, signal, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { DashboardComponent } from './components/dashboard/dashboard.component';
import { MarketDataService } from './services/market-data.service';
import { NotificationComponent } from './components/notification/notification.component';
import { NotificationService } from './services/notification.service';
import { SidebarComponent } from './components/sidebar/sidebar.component';
import { HeatmapComponent } from './components/heatmap/heatmap.component';
import { SettingsComponent } from './components/settings/settings.component';

// This is a global type, but we declare it to ensure TypeScript is aware of it.
// FIX: Correctly define WakeLock-related interfaces to avoid conflicts with built-in types.
declare global {
  interface WakeLockSentinel extends EventTarget {
    release(): Promise<void>;
    readonly released: boolean;
    readonly type: 'screen';
  }

  interface WakeLock {
    request(type: 'screen'): Promise<WakeLockSentinel>;
  }

  interface Navigator {
    // FIX: Add `readonly` modifier to match built-in DOM type definition.
    // The property is made non-optional to exactly match the built-in DOM type, resolving the modifier conflict.
    readonly wakeLock: WakeLock;
  }
}

type View = 'dashboard' | 'heatmap' | 'settings';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    CommonModule,
    DashboardComponent,
    NotificationComponent,
    SidebarComponent,
    HeatmapComponent,
    SettingsComponent,
  ],
  templateUrl: './app.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppComponent implements OnInit, OnDestroy {
  private marketDataService = inject(MarketDataService);
  notificationService = inject(NotificationService);
  
  marketSymbols = this.marketDataService.marketSymbols;
  selectedSymbol = signal(this.marketSymbols()[0] || 'XAU/USD');
  activeView = signal<View>('dashboard');
  isSidebarOpen = signal(false);

  private wakeLock: WakeLockSentinel | null = null;

  constructor() {
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  async ngOnInit(): Promise<void> {
    await this.requestWakeLock();
  }

  ngOnDestroy(): void {
    this.releaseWakeLock();
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
  }
  
  private handleVisibilityChange = async (): Promise<void> => {
    if (this.wakeLock !== null && document.visibilityState === 'visible') {
      await this.requestWakeLock();
    }
  };

  private async requestWakeLock(): Promise<void> {
    if ('wakeLock' in navigator && navigator.wakeLock) {
      try {
        this.wakeLock = await navigator.wakeLock.request('screen');
        this.wakeLock.addEventListener('release', () => {
          // The wake lock was released, for example, because the user switched tabs.
          // It will be re-acquired automatically when the tab becomes visible again
          // via the 'visibilitychange' event handler.
        });
      } catch (err: any) {
        console.error(`Wake Lock request failed: ${err.name}, ${err.message}`);
      }
    } else {
      console.warn('Wake Lock API is not supported by this browser.');
    }
  }

  private releaseWakeLock(): void {
    if (this.wakeLock) {
      this.wakeLock.release().then(() => {
        this.wakeLock = null;
      });
    }
  }

  toggleSidebar(): void {
    this.isSidebarOpen.update(open => !open);
  }

  selectSymbol(symbol: string): void {
    this.selectedSymbol.set(symbol);
    this.activeView.set('dashboard');
    this.isSidebarOpen.set(false); // Auto-close for mobile
  }

  changeView(view: View): void {
    this.activeView.set(view);
    this.isSidebarOpen.set(false); // Auto-close for mobile
  }
}
