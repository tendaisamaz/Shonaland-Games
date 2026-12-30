import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppScreen } from '@/components/AppScreen';
import { Card, Toast } from '@/components/ui';
import { colors, spacing, type as typography } from '@/theme/theme';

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
      contentStyle={styles.content}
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
        <Card>
          <Text style={[typography.body, styles.title]}>Short, clear, never blocking</Text>
          <Text style={typography.small}>
            The toast sits above the action bar. It names the problem and closes after a few seconds or when tapped.
            Invalid tiles stay on the board and no turn is lost.
          </Text>
        </Card>
        <Card style={styles.listCard}>
          <Text style={[typography.label, styles.label]}>Copy strings (WF-7)</Text>
          {EXAMPLES.map((example, index) => (
            <Text key={example} style={[typography.small, styles.example, index === EXAMPLES.length - 1 && styles.last]}>
              • {example}
            </Text>
          ))}
        </Card>
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: 0,
  },
  body: {
    paddingHorizontal: spacing.xl,
    gap: spacing.lg,
  },
  title: {
    fontWeight: '800',
    marginBottom: spacing.xs,
  },
  listCard: {
    paddingBottom: spacing.md,
  },
  label: {
    marginBottom: spacing.xs,
  },
  example: {
    paddingVertical: 5,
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
  },
  hiddenText: {
    color: 'rgba(255,255,255,0.86)',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
  },
  showLink: {
    color: '#FFD27A',
    fontWeight: '900',
  },
});
