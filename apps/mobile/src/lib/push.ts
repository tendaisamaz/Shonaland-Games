// Turn push notices for online play (Phase 5).
//
// Phones (iOS, Android) can receive "Your turn" notices through Expo push.
// The web preview cannot show push; every function here does nothing on web.
// Push needs a development build on a real phone and an EAS project id
// (EXPO_PUBLIC_EAS_PROJECT_ID or expo.extra.eas.projectId in app config).

import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { registerPushToken } from './online';
import { getSupabaseClient } from './supabase';

function easProjectId(): string {
  const extra = Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined;
  const fromConfig = extra?.eas?.projectId;
  const fromEnv = process.env.EXPO_PUBLIC_EAS_PROJECT_ID;
  return (typeof fromConfig === 'string' && fromConfig) || (typeof fromEnv === 'string' ? fromEnv.trim() : '');
}

/** True on phones only. Push does not work in the web preview. */
export function pushSupported(): boolean {
  return Platform.OS === 'ios' || Platform.OS === 'android';
}

/** Shows notices while the app is open. Safe to call more than once. */
export async function configurePushNotifications(): Promise<void> {
  if (!pushSupported()) return;
  try {
    const Notifications = await import('expo-notifications');
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
  } catch {
    // Push is optional. The app still works without it.
  }
}

/**
 * Asks for notice permission (once) and saves this phone's token on the server.
 * Never creates an online account by itself: a local-only player is left alone.
 */
export async function syncPushToken(): Promise<void> {
  if (!pushSupported()) return;
  const client = getSupabaseClient();
  if (!client) return;
  try {
    const current = await client.auth.getSession();
    if (!current.data.session) return;
    const projectId = easProjectId();
    if (!projectId) return;
    const Notifications = await import('expo-notifications');
    const Device = await import('expo-device');
    if (!Device.isDevice) return;
    const existing = await Notifications.getPermissionsAsync();
    let status = existing.status;
    if (status !== 'granted') {
      const asked = await Notifications.requestPermissionsAsync();
      status = asked.status;
    }
    if (status !== 'granted') return;
    const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    if (typeof token !== 'string' || token.length === 0) return;
    await registerPushToken(token, Platform.OS === 'ios' ? 'ios' : 'android');
  } catch {
    // Push is optional. Ignore permission and network failures here.
  }
}
