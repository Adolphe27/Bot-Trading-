import { Injectable, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class NotificationService {
  notificationsEnabled = signal(true);
  notificationMessage = signal<string | null>(null);

  private audioContext: AudioContext | null = null;

  toggleNotifications(): void {
    this.notificationsEnabled.update(enabled => !enabled);
  }

  triggerNotification(message: string, force: boolean = false): void {
    if (!this.notificationsEnabled() && !force) return;

    this.notificationMessage.set(message);
    this.playAlertSound();
    this.triggerVibration();

    setTimeout(() => {
      this.notificationMessage.set(null);
    }, 5000); // Masquer la notification après 5 secondes
  }

  private playAlertSound(): void {
    if (!this.audioContext) {
      try {
        // Use `new AudioContext()` which is the standard and preferred syntax.
        this.audioContext = new AudioContext();
      } catch (e) {
        console.error('Could not create AudioContext:', e);
        return;
      }
    }
    // Resume the context in case it was suspended by browser autoplay policy
    if (this.audioContext.state === 'suspended') {
      this.audioContext.resume();
    }
    
    const now = this.audioContext.currentTime;
    
    // First oscillator for the main "ting"
    const oscillator1 = this.audioContext.createOscillator();
    const gainNode1 = this.audioContext.createGain();
    
    oscillator1.connect(gainNode1);
    gainNode1.connect(this.audioContext.destination);
    
    oscillator1.type = 'triangle'; // Triangle sounds a bit softer, like a bell
    oscillator1.frequency.setValueAtTime(2200, now); // High pitch
    gainNode1.gain.setValueAtTime(0.4, now);
    gainNode1.gain.exponentialRampToValueAtTime(0.0001, now + 0.4);

    // Second oscillator for a harmonic overtone
    const oscillator2 = this.audioContext.createOscillator();
    const gainNode2 = this.audioContext.createGain();

    oscillator2.connect(gainNode2);
    gainNode2.connect(this.audioContext.destination);

    oscillator2.type = 'sine';
    oscillator2.frequency.setValueAtTime(3300, now); // Higher harmonic
    gainNode2.gain.setValueAtTime(0.2, now);
    gainNode2.gain.exponentialRampToValueAtTime(0.0001, now + 0.5);

    oscillator1.start(now);
    oscillator2.start(now);
    oscillator1.stop(now + 0.4);
    oscillator2.stop(now + 0.5);
  }

  private triggerVibration(): void {
    if ('vibrate' in navigator) {
      navigator.vibrate([200, 100, 200]);
    }
  }
}