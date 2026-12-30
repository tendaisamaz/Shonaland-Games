import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { FeltBackground } from './FeltBackground';

/** Green felt backdrop behind modal routes when a sheet route is opened directly. */
export function OverlayBackground({ children }: { children: ReactNode }) {
  return (
    <View style={styles.root}>
      <FeltBackground />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
