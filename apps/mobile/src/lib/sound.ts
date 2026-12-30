import { Platform, Vibration } from 'react-native';

export type SoundEvent = 'place' | 'pickup' | 'submit' | 'error' | 'success';

/** Short original tones on web (Web Audio). Native stays silent until audio assets are added. */
export function playSound(event: SoundEvent): void {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  try {
    const AudioCtor =
      (window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext })
        .AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return;
    const context = new AudioCtor();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const frequencies: Record<SoundEvent, number> = {
      place: 520,
      pickup: 390,
      submit: 660,
      error: 190,
      success: 780,
    };
    oscillator.type = event === 'error' ? 'sawtooth' : 'sine';
    oscillator.frequency.value = frequencies[event];
    gain.gain.setValueAtTime(0.06, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.14);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + 0.15);
    oscillator.onended = () => {
      void context.close().catch(() => undefined);
    };
  } catch {
    // Sound is optional; never block play.
  }
}

export function hapticTap(strong = false): void {
  if (Platform.OS === 'web') return;
  try {
    Vibration.vibrate(strong ? 22 : 10);
  } catch {
    // Haptics are optional.
  }
}

export function timeAgo(timestamp: number): string {
  const seconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? '' : 's'} ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? '' : 's'} ago`;
}
