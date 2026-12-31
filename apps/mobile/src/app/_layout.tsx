import { useEffect } from 'react';
import { Stack, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Platform, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { isOnlineGameId } from '@/lib/online-core';
import { configurePushNotifications } from '@/lib/push';
import { colors, layout } from '@/theme/theme';
import { useAppFonts } from '@/theme/use-app-fonts';

const MODAL_ROUTES = [
  'handoff',
  'exchange',
  'pause',
  'blank-picker',
  'post-play',
  'boosts',
  'boost-offer',
  'hint-spy',
  'tiles-remaining',
  'resume',
  'version-warning',
  'rejection-toast',
];

export default function RootLayout() {
  const fontsLoaded = useAppFonts();
  const router = useRouter();

  // Turn notice taps open the online game. Push is for phones only.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    let cancelled = false;
    let subscription: { remove: () => void } | null = null;
    void (async () => {
      await configurePushNotifications();
      if (cancelled) return;
      try {
        const Notifications = await import('expo-notifications');
        const openGame = (data: unknown) => {
          const gameId = (data as { gameId?: unknown } | null | undefined)?.gameId;
          if (typeof gameId === 'string' && isOnlineGameId(gameId)) {
            router.push({ pathname: '/game', params: { gameId } });
          }
        };
        const last = await Notifications.getLastNotificationResponseAsync();
        // Clear the saved tap so an old notice does not open the game again on the next start.
        if (last) {
          try {
            Notifications.clearLastNotificationResponse();
          } catch {
            // Older builds may not have this call. Ignore it.
          }
        }
        if (!cancelled && last) openGame(last.notification.request.content.data);
        if (cancelled) return;
        subscription = Notifications.addNotificationResponseReceivedListener((response) => {
          try {
            Notifications.clearLastNotificationResponse();
          } catch {
            // Older builds may not have this call. Ignore it.
          }
          openGame(response.notification.request.content.data);
        });
      } catch {
        // Push is optional. The app works without it.
      }
    })();
    return () => {
      cancelled = true;
      subscription?.remove();
    };
  }, [router]);

  if (!fontsLoaded) return null;

  return (
    <SafeAreaProvider>
      <View style={styles.outer}>
        <View style={styles.app}>
          <StatusBar style="light" />
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: colors.page },
              animation: 'fade',
            }}
          >
            <Stack.Screen name="index" options={{ animation: 'fade' }} />
            <Stack.Screen name="welcome" options={{ animation: 'fade' }} />
            <Stack.Screen name="home" options={{ animation: 'fade' }} />
            {MODAL_ROUTES.map((name) => (
              <Stack.Screen
                key={name}
                name={name}
                options={{ presentation: 'modal', animation: 'slide_from_bottom' }}
              />
            ))}
          </Stack>
        </View>
      </View>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  outer: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  app: {
    flex: 1,
    width: '100%',
    maxWidth: layout.maxAppWidth,
    alignSelf: 'center',
    backgroundColor: colors.page,
  },
});
