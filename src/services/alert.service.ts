import { Injectable, signal, inject } from '@angular/core';
import { Alert, TriggeredAlert, AlertableMetric } from '../models/market.model';
import { NotificationService } from './notification.service';

const MAX_TRIGGERED_ALERTS = 20;

@Injectable({ providedIn: 'root' })
export class AlertService {
  private notificationService = inject(NotificationService);
  alerts = signal<Alert[]>([]);
  triggeredAlerts = signal<TriggeredAlert[]>([]);
  
  private nextAlertId = 0;
  private nextTriggerId = 0;

  addAlert(newAlert: Omit<Alert, 'id' | 'active'>): void {
    const alert: Alert = {
      ...newAlert,
      id: `alert-${this.nextAlertId++}`,
      active: true,
    };
    this.alerts.update(alerts => [...alerts, alert]);
  }

  removeAlert(id: string): void {
    this.alerts.update(alerts => alerts.filter(a => a.id !== id));
  }

  toggleAlert(id: string): void {
    this.alerts.update(alerts =>
      alerts.map(a => (a.id === id ? { ...a, active: !a.active } : a))
    );
  }

  notifyTrigger(alert: Alert, triggeredValue: number): void {
    const newTrigger: TriggeredAlert = {
        id: `trigger-${this.nextTriggerId++}`,
        alert,
        triggeredValue,
        timestamp: Date.now(),
    };
    this.triggeredAlerts.update(triggers => 
        [newTrigger, ...triggers].slice(0, MAX_TRIGGERED_ALERTS)
    );

    const metricLabels: Record<AlertableMetric, string> = {
        price: 'Le prix',
        rateOfChange: 'Le RoC (%)',
        volatility: 'La volatilité',
        lastHourVolume: 'Le volume',
        pressureScore: 'La pression'
    };
    const metricName = metricLabels[alert.metric] || alert.metric;
    const directionText = alert.direction === 'above' ? 'a dépassé' : 'est passé sous';
    
    let valueStr: string;
    if (alert.metric === 'price') {
        const decimals = alert.symbol.includes('JPY') ? 3 : 5;
        valueStr = triggeredValue.toFixed(decimals);
    } else {
        valueStr = triggeredValue.toFixed(2);
    }
            
    const message = `${alert.symbol}: ${metricName} ${directionText} ${alert.threshold} (valeur: ${valueStr}).`;
    this.notificationService.triggerNotification(message);
  }
}