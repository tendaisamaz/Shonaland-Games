// Shared server helper for "Your turn" push notices (online play Phase 5).
// No Deno or Supabase imports, so Node tests can load this file.

export interface TurnPushData {
  gameId: string;
  url: string;
}

export interface ExpoPushMessage {
  to: string;
  sound: 'default';
  title: string;
  body: string;
  data: TurnPushData;
}

export interface TurnPushPayload {
  title: string;
  body: string;
  data: TurnPushData;
}

export interface SendPushResult {
  sent: number;
  /** Tokens Expo says are no longer registered. The caller deletes these rows. */
  invalidTokens: string[];
  failed: boolean;
}

export const TURN_PUSH_TITLE = 'Your turn';
export const TURN_PUSH_BODY = 'Your move is next in Shona Word Wars.';
export const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

/** App link that opens one online game. Tapping the notice uses this link. */
export function pushDeepLink(gameId: string): string {
  return `shonawordwars://game?gameId=${gameId}`;
}

export function buildTurnPush(gameId: string): TurnPushPayload {
  return {
    title: TURN_PUSH_TITLE,
    body: TURN_PUSH_BODY,
    data: { gameId, url: pushDeepLink(gameId) },
  };
}

/** One Expo message per device token. Duplicate tokens are sent once. */
export function expoMessagesFor(tokens: readonly string[], gameId: string): ExpoPushMessage[] {
  const payload = buildTurnPush(gameId);
  const seen = new Set<string>();
  const messages: ExpoPushMessage[] = [];
  for (const token of tokens) {
    if (typeof token !== 'string' || token.length === 0 || seen.has(token)) continue;
    seen.add(token);
    messages.push({
      to: token,
      sound: 'default',
      title: payload.title,
      body: payload.body,
      data: payload.data,
    });
  }
  return messages;
}

interface ExpoTicket {
  status?: string;
  details?: { error?: string };
}

/**
 * Sends messages to the Expo push service. Never throws: a push failure must not fail a saved move.
 * Returns how many tickets were accepted and which tokens should be removed.
 */
export async function sendExpoPush(
  messages: readonly ExpoPushMessage[],
  fetchImpl: typeof fetch = fetch,
): Promise<SendPushResult> {
  if (messages.length === 0) return { sent: 0, invalidTokens: [], failed: false };
  try {
    const response = await fetchImpl(EXPO_PUSH_URL, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify(messages),
    });
    if (!response.ok) return { sent: 0, invalidTokens: [], failed: true };
    const body = (await response.json()) as { data?: ExpoTicket[] } | null;
    const tickets = Array.isArray(body?.data) ? body.data : [];
    const invalidTokens: string[] = [];
    let sent = 0;
    tickets.forEach((ticket, index) => {
      if (ticket?.status === 'ok') {
        sent += 1;
        return;
      }
      if (ticket?.details?.error === 'DeviceNotRegistered') {
        const message = messages[index];
        if (message) invalidTokens.push(message.to);
      }
    });
    return { sent, invalidTokens, failed: false };
  } catch {
    return { sent: 0, invalidTokens: [], failed: true };
  }
}
