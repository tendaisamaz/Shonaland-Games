import { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { Button, Sheet } from '@/components/ui';
import { addEmailToGuest, isValidEmail, normalizeEmail, verifyGuestEmailCode } from '@/lib/auth';
import { colors, fonts, radii, spacing, type as typography } from '@/theme/theme';

type Step = 'email' | 'code';
type Message = { kind: 'error' | 'success'; text: string };

const RESEND_SECONDS = 60;

/** After a finished online game, offers a guest player an email so their games stay safe. */
export function AddEmailSheet({
  visible,
  onClose,
  onDone,
}: {
  visible: boolean;
  onClose: () => void;
  onDone: () => void;
}) {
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

  useEffect(() => {
    if (!visible) return;
    setStep('email');
    setEmail('');
    setCode('');
    setBusy(false);
    setCooldown(0);
    setMessage(null);
  }, [visible]);

  const sendCode = async (resend = false) => {
    const cleanEmail = normalizeEmail(email);
    if (!isValidEmail(cleanEmail)) {
      setMessage({ kind: 'error', text: 'Enter a valid email address.' });
      return;
    }
    setBusy(true);
    setMessage(null);
    const result = await addEmailToGuest(cleanEmail);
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
    const result = await verifyGuestEmailCode(email, cleanCode);
    setBusy(false);
    if (!result.ok) {
      setMessage({ kind: 'error', text: result.error ?? 'Could not check the code. Try again.' });
      return;
    }
    onDone();
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="Keep your online games"
      subtitle="Add an email to your guest account"
      footer={<Button label="Not now" variant="ghost" disabled={busy} onPress={onClose} />}
    >
      <Text style={styles.text}>
        Your guest account has no email. If you delete the app or lose this phone, your online games and progress are
        gone. Add an email to keep them.
      </Text>
      <Text style={styles.note}>Your games, scores and name stay as they are.</Text>

      {step === 'email' ? (
        <>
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
          <Text style={styles.sentLabel}>Code sent to</Text>
          <Text style={styles.sentEmail} numberOfLines={1}>
            {email}
          </Text>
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
          disabled={busy || email.trim().length === 0}
          onPress={() => void sendCode()}
        />
      ) : (
        <>
          <Button
            label={busy ? 'Checking code…' : 'Verify code'}
            disabled={busy || code.length !== 6}
            onPress={() => void checkCode()}
          />
          <Button
            label={cooldown > 0 ? `Send a new code in ${cooldown}s` : 'Send a new code'}
            variant="secondary"
            disabled={busy || cooldown > 0}
            onPress={() => void sendCode(true)}
          />
          <Button
            label="Use a different email"
            variant="ghost"
            disabled={busy}
            onPress={() => {
              setStep('email');
              setCode('');
              setCooldown(0);
              setMessage(null);
            }}
          />
        </>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  text: {
    ...typography.body,
    color: colors.ink,
    marginBottom: spacing.sm,
  },
  note: {
    ...typography.caption,
    color: colors.inkSoft,
    marginBottom: spacing.md,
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
    marginBottom: spacing.md,
  },
  codeInput: {
    fontFamily: fonts.mono,
    fontSize: 20,
    lineHeight: 24,
    letterSpacing: 6,
    textAlign: 'center',
  },
  sentLabel: {
    ...typography.caption,
    color: colors.inkSoft,
  },
  sentEmail: {
    fontFamily: fonts.body,
    color: colors.ink,
    fontSize: 16,
    lineHeight: 22,
    marginBottom: spacing.md,
  },
  message: {
    borderRadius: radii.card,
    borderWidth: 1.5,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginBottom: spacing.md,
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
});
