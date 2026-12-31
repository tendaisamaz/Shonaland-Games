import { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppScreen } from '@/components/AppScreen';
import { Button, Card } from '@/components/ui';
import {
  isValidEmail,
  normalizeEmail,
  sendEmailCode,
  signOut,
  useAuthSession,
  verifyEmailCode,
} from '@/lib/auth';
import { markWelcomeDone } from '@/lib/flags';
import { colors, fonts, radii, spacing, type as typography } from '@/theme/theme';

type Step = 'email' | 'code';
type Message = { kind: 'error' | 'success'; text: string };

const RESEND_SECONDS = 60;

/** S-03 Sign In: one-time email code with Supabase, plus Play as Guest. */
export default function SignInScreen() {
  const router = useRouter();
  const { session, loading, configured } = useAuthSession();
  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [message, setMessage] = useState<Message | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((seconds) => Math.max(0, seconds - 1)), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const playAsGuest = async () => {
    try {
      await markWelcomeDone();
    } catch {
      // Guest play still works for this session.
    }
    router.replace('/home');
  };

  const sendCode = async (resend = false) => {
    const cleanEmail = normalizeEmail(email);
    if (!isValidEmail(cleanEmail)) {
      setMessage({ kind: 'error', text: 'Enter a valid email address.' });
      return;
    }
    setBusy(true);
    setMessage(null);
    const result = await sendEmailCode(cleanEmail);
    setBusy(false);
    if (!result.ok) {
      setMessage({ kind: 'error', text: result.error ?? 'Could not send the code. Try again.' });
      return;
    }
    setEmail(cleanEmail);
    setCode('');
    setStep('code');
    setCooldown(RESEND_SECONDS);
    setMessage({
      kind: 'success',
      text: resend
        ? `We sent a new 6-digit code to ${cleanEmail}.`
        : `We sent a 6-digit code to ${cleanEmail}. Check your inbox and spam folder.`,
    });
  };

  const checkCode = async () => {
    const cleanCode = code.replace(/\D/g, '');
    if (cleanCode.length !== 6) {
      setMessage({ kind: 'error', text: 'Enter the 6-digit code.' });
      return;
    }
    setBusy(true);
    setMessage(null);
    const result = await verifyEmailCode(email, cleanCode);
    setBusy(false);
    if (!result.ok) {
      setMessage({ kind: 'error', text: result.error ?? 'Could not check the code. Try again.' });
      return;
    }
    try {
      await markWelcomeDone();
    } catch {
      // The session is still valid for this run.
    }
    router.replace('/home');
  };

  const useDifferentEmail = () => {
    setStep('email');
    setCode('');
    setCooldown(0);
    setMessage(null);
  };

  const handleSignOut = async () => {
    setBusy(true);
    await signOut();
    setBusy(false);
    setMessage(null);
    router.replace('/home');
  };

  if (loading) {
    return (
      <AppScreen title="Sign in or sign up" subtitle="Your account">
        <Card style={styles.card}>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>Email code</Text>
          </View>
          <Text style={styles.title}>Checking your account…</Text>
          <Text style={styles.text}>This takes a moment.</Text>
        </Card>
        <View style={styles.actions}>
          <Button label="Play as Guest" variant="secondary" size="lg" onPress={() => void playAsGuest()} />
        </View>
      </AppScreen>
    );
  }

  if (!configured) {
    return (
      <AppScreen title="Sign in or sign up" subtitle="Your account">
        <Card style={styles.card}>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>Setup needed</Text>
          </View>
          <Text style={styles.title}>Connect Supabase to turn on sign-in</Text>
          <Text style={styles.text}>
            Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY to apps/mobile/.env. Then restart the app.
          </Text>
          <Text style={styles.textSmall}>
            Until then, Play as Guest works as before. Local games, settings and learned words stay on this device.
          </Text>
        </Card>
        <View style={styles.actions}>
          <Button label="Play as Guest" size="lg" onPress={() => void playAsGuest()} />
          <Button label="Back" variant="secondary" size="lg" onPress={() => router.back()} />
        </View>
      </AppScreen>
    );
  }

  if (session) {
    const signedInEmail = session.user.email ?? 'your account';
    return (
      <AppScreen title="Sign in or sign up" subtitle="Your account">
        <Card style={styles.card}>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>Signed in</Text>
          </View>
          <Text style={styles.title}>You are signed in</Text>
          <Text style={styles.emailText}>{signedInEmail}</Text>
          <Text style={styles.text}>
            Online games and cloud saving arrive later. Local games stay on this device. You can sign out and play as a
            guest at any time.
          </Text>
        </Card>
        <View style={styles.actions}>
          <Button label="Go to Home" size="lg" onPress={() => router.replace('/home')} />
          <Button
            label={busy ? 'Signing out…' : 'Sign out'}
            variant="secondary"
            size="lg"
            disabled={busy}
            onPress={() => void handleSignOut()}
          />
        </View>
      </AppScreen>
    );
  }

  return (
    <AppScreen title="Sign in or sign up" subtitle="Your account">
      <Card style={styles.card}>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>Email code</Text>
        </View>
        <Text style={styles.title}>{step === 'email' ? 'Sign in or sign up with email' : 'Enter your code'}</Text>

        {step === 'email' ? (
          <>
            <Text style={styles.text}>
              Enter your email. We send a 6-digit code. No password needed. New emails make a new account.
            </Text>
            <Text style={styles.label}>Email</Text>
            <TextInput
              value={email}
              onChangeText={setEmail}
              placeholder="you@example.com"
              placeholderTextColor={colors.inkSoft}
              style={styles.input}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              textContentType="emailAddress"
              inputMode="email"
              returnKeyType="send"
              editable={!busy}
              onSubmitEditing={() => void sendCode()}
              accessibilityLabel="Email address"
            />
          </>
        ) : (
          <>
            <View style={styles.sentRow}>
              <View style={styles.sentTextWrap}>
                <Text style={styles.sentLabel}>Code sent to</Text>
                <Text style={styles.sentEmail} numberOfLines={1}>
                  {email}
                </Text>
              </View>
              <Button
                label="Change"
                variant="ghost"
                size="sm"
                fullWidth={false}
                disabled={busy}
                onPress={useDifferentEmail}
                style={styles.changeButton}
              />
            </View>
            <Text style={styles.label}>6-digit code</Text>
            <TextInput
              value={code}
              onChangeText={(text) => setCode(text.replace(/\D/g, '').slice(0, 6))}
              placeholder="1 2 3 4 5 6"
              placeholderTextColor={colors.inkSoft}
              style={[styles.input, styles.codeInput]}
              keyboardType="number-pad"
              autoComplete="one-time-code"
              textContentType="oneTimeCode"
              inputMode="numeric"
              maxLength={6}
              editable={!busy}
              autoFocus
              onSubmitEditing={() => void checkCode()}
              accessibilityLabel="6-digit email code"
            />
            <Text style={styles.textSmall}>
              Check your inbox and spam folder. The code works once and expires soon.
            </Text>
          </>
        )}

        {message ? (
          <View
            style={[styles.message, message.kind === 'error' ? styles.messageError : styles.messageSuccess]}
            accessibilityLiveRegion="polite"
          >
            <Text style={[styles.messageText, message.kind === 'error' ? styles.messageTextError : null]}>
              {message.text}
            </Text>
          </View>
        ) : null}

        {step === 'email' ? (
          <Button
            label={busy ? 'Sending code…' : 'Send code'}
            size="lg"
            disabled={busy || email.trim().length === 0}
            onPress={() => void sendCode()}
            style={styles.primaryButton}
          />
        ) : (
          <>
            <Button
              label={busy ? 'Checking code…' : 'Verify code'}
              size="lg"
              disabled={busy || code.length !== 6}
              onPress={() => void checkCode()}
              style={styles.primaryButton}
            />
            <Button
              label={cooldown > 0 ? `Send a new code in ${cooldown}s` : 'Send a new code'}
              variant="secondary"
              size="lg"
              disabled={busy || cooldown > 0}
              onPress={() => void sendCode(true)}
              style={styles.secondaryButton}
            />
          </>
        )}
      </Card>

      <View style={styles.actions}>
        <Button label="Play as Guest" variant="secondary" size="lg" disabled={busy} onPress={() => void playAsGuest()} />
        <Text style={styles.note}>Guest play needs no account. Local games stay on this device.</Text>
        <Button label="Back" variant="ghost" disabled={busy} onPress={() => router.back()} />
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 28,
    padding: spacing.xl,
    gap: spacing.md,
  },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: colors.zambeziSoft,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  badgeText: {
    fontFamily: fonts.body,
    color: colors.zambeziDeep,
    fontSize: 12,
    lineHeight: 14,
    letterSpacing: 0.2,
  },
  title: {
    ...typography.headlineMd,
    color: colors.ink,
  },
  text: {
    ...typography.bodyMd,
    color: colors.inkSoft,
  },
  textSmall: {
    ...typography.bodyMd,
    color: colors.inkSoft,
  },
  emailText: {
    ...typography.titleMd,
    color: colors.ink,
  },
  label: {
    fontFamily: fonts.body,
    color: colors.inkSoft,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    marginBottom: spacing.xs,
  },
  input: {
    minHeight: 52,
    borderRadius: radii.pill,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surfaceLow,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    color: colors.ink,
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 22,
  },
  codeInput: {
    fontFamily: fonts.mono,
    fontSize: 20,
    lineHeight: 24,
    letterSpacing: 6,
    textAlign: 'center',
  },
  sentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  sentTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  sentLabel: {
    ...typography.bodyMd,
    color: colors.inkSoft,
  },
  sentEmail: {
    ...typography.titleMd,
    color: colors.ink,
    marginTop: 2,
  },
  changeButton: {
    paddingHorizontal: spacing.sm,
  },
  message: {
    borderRadius: radii.card,
    borderWidth: 1.5,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  messageError: {
    backgroundColor: colors.dangerSoft,
    borderColor: '#EFB6AE',
  },
  messageSuccess: {
    backgroundColor: colors.zambeziSoft,
    borderColor: colors.border,
  },
  messageText: {
    fontFamily: fonts.body,
    color: colors.zambeziDeep,
    fontSize: 13,
    lineHeight: 19,
  },
  messageTextError: {
    color: colors.dangerPressed,
  },
  primaryButton: {
    marginTop: spacing.xs,
  },
  secondaryButton: {
    marginTop: 0,
  },
  actions: {
    gap: spacing.md,
    alignItems: 'stretch',
  },
  note: {
    ...typography.bodyMd,
    color: colors.inkSoft,
    textAlign: 'center',
  },
});
