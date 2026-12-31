import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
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
