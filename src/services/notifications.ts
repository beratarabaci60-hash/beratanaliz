export interface LiveAlertEvent {
  id: string;
  title: string;
  body: string;
  kind: 'goal' | 'penalty' | 'redcard' | 'start';
  matchId?: string;
  leagueSlug?: string;
  timestamp: string;
}

export function getNotificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') return 'granted';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export function playAlertChime(kind: LiveAlertEvent['kind'] = 'goal'): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const baseFreq = kind === 'goal' ? 660 : kind === 'penalty' ? 520 : 420;
    osc.frequency.setValueAtTime(baseFreq, ctx.currentTime);
    if (kind === 'goal') {
      osc.frequency.setValueAtTime(880, ctx.currentTime + 0.12);
    }
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
  } catch {
    // Ignore autoplay / audio context restrictions silently
  }
}

export async function sendBrowserNotification(event: LiveAlertEvent): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && 'showNotification' in reg) {
        await reg.showNotification(event.title, {
          body: event.body,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          tag: event.id,
        });
        return true;
      }
    }
    new Notification(event.title, {
      body: event.body,
      icon: '/pwa-192x192.png',
      tag: event.id,
    });
    return true;
  } catch {
    return false;
  }
}
