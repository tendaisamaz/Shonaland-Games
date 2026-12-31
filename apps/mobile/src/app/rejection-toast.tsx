import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppScreen } from '@/components/AppScreen';
import { Card, Toast } from '@/components/ui';
import { colors, fonts, spacing, type as typography } from '@/theme/theme';

const EXAMPLES = [
  "'zzz' isn't in our word list",
  'Tiles must be in one row or column',
  "There's a gap between your tiles",
  'The first word must cover the centre star',
  'Your word must connect to tiles on the board',
  'Words need at least 2 tiles',
];

/** S-33 Rejection Toast shell. */
export default function RejectionToastScreen() {
  const router = useRouter();
  const [visible, setVisible] = useState(true);
  return (
    <AppScreen
      title="Rejection Toast"
      subtitle="S-33 state example"
      scroll={false}
      footer={
        visible ? (
          <Toast
            message="'zzz' isn't in our word list"
            actionLabel="Suggest this word"
            onAction={() => router.push('/suggest?word=zzz')}
            onDismiss={() => setVisible(false)}
          />
        ) : (
          <View style={styles.hiddenNote}>
            <Text style={styles.hiddenText}>Toast dismissed. Tap below to show it again.</Text>
            <Text onPress={() => setVisible(true)} style={styles.showLink}>
              Show toast
            </Text>
          </View>
        )
      }
    >
      <View style={styles.body}>
        <Card style={styles.behaviourCard}>
          <Text style={styles.title}>Short, clear, never blocking</Text>
          <Text style={styles.copy}>
            The toast sits above the action bar. It names the problem and closes after a few seconds or when tapped.
            Invalid tiles stay on the board and no turn is lost.
          </Text>
        </Card>
        <Card style={styles.listCard}>
          <Text style={styles.label}>Copy strings (WF-7)</Text>
          <View style={styles.list}>
            {EXAMPLES.map((example, index) => (
              <Text key={example} style={[styles.example, index === EXAMPLES.length - 1 && styles.last]}>
                • {example}
              </Text>
            ))}
          </View>
        </Card>
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  body: {
    gap: spacing.lg,
  },
  behaviourCard: {
    paddingVertical: spacing.lg,
  },
  title: {
    fontFamily: fonts.display,
    color: colors.ink,
    fontSize: 24,
    lineHeight: 28,
    marginBottom: spacing.xs,
  },
  copy: {
    ...typography.bodyMd,
    color: colors.inkSoft,
  },
  listCard: {
    paddingVertical: spacing.lg,
  },
  label: {
    fontFamily: fonts.display,
    color: colors.zambezi,
    fontSize: 20,
    lineHeight: 24,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    marginBottom: spacing.sm,
  },
  list: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  example: {
    fontFamily: fonts.body,
    color: colors.ink,
    fontSize: 13,
    lineHeight: 19,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  last: {
    borderBottomWidth: 0,
  },
  hiddenNote: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  hiddenText: {
    flex: 1,
    fontFamily: fonts.body,
    color: colors.inkSoft,
    fontSize: 12,
    lineHeight: 17,
  },
  showLink: {
    fontFamily: fonts.body,
    color: colors.zambezi,
    fontSize: 13,
    lineHeight: 18,
  },
});
