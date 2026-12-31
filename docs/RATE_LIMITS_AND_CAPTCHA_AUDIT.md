# Rate Limits and CAPTCHA Audit — Online Play (Phase 6)

Date: 2026-12-31

This audit lists what the repo limits now, what the Supabase project must set, and what is still missing before a public release. Nothing here is applied to the hosted project (`ykzkjvlipalrccrhbvks`).

## 1. Limits in the database and Edge Function

| Area | Limit | Where | Status |
|---|---|---|---|
| Invite codes (`join_game`, `preview_game`) | 10 failed tries per account in 15 minutes | Postgres, checked before any code lookup | Built and tested (Phase 1) |
| Invite codes by network | 30 failed tries per network address (first IP in `x-forwarded-for`) in 15 minutes | Postgres `join_attempts` | Built and tested (Phase 1) |
| Move submit (`submit-move`) | 30 requests per minute per verified account, counted before validation | `claim_move_slot` RPC, table `move_attempts` | Built and tested (Phase 6) |
| Move id retry | Retries reuse the same move id and return the saved result | `commit_move` move-id check first | Built and tested (Phase 2) |
| Direct table writes | Blocked for `anon` and `authenticated`; only RPCs change data | Row-level security and table grants | Built and tested |
| Hidden data | Racks, bag, seed, `rng_state`, word list and move attempts have no app access | RLS and grants | Built and tested |

Good points:

- The invite-code limit runs before the code lookup, so a blocked caller learns nothing about codes. Only failed tries are stored, so the table stays small.
- The move limit counts requests, not saved moves. Abuse with invalid moves is capped too. Attempts older than one day are pruned for that account.
- All four job functions (`expire_lobbies`, `process_forfeits`, `cleanup_online`, `claim_move_slot`) and `delete_account` helpers are blocked for `anon` and `authenticated`. Only `delete_my_account` is open to signed-in players.

Gaps in repo code:

1. **`create_game` has no rate limit.** One account can make many lobbies. The free Supabase project has limited rows and storage. Add a per-account lobby limit (for example 10 open lobbies) or a limit on new games per hour in Phase 7.
2. **`set_display_name`, `start_game`, `cancel_game`, `list_my_games`, `get_online_game` have no rate limit.** They are cheap single-row calls. The auth layer and the Supabase API gateway still apply general limits.
3. **Move limit is per account, not per network address.** A guest can make many accounts (see section 2). CAPTCHA and anonymous sign-in limits are the control for that.
4. **No limit on failed access tokens.** Supabase Auth applies its own limits.
5. **`delete_my_account` has no limit.** Deleting is a one-time action and needs a valid session, so the risk is low.

## 2. Supabase Auth settings (dashboard, not in this repo)

These live in the hosted Supabase project and must be checked or set in the dashboard. They cannot be read or changed from this VM.

| Setting | Where in Supabase | What to use |
|---|---|---|
| Anonymous sign-in rate limit | Authentication → Rate Limits | Keep the built-in limit (default is low per hour per IP). Tighten it if abuse appears. |
| Email OTP rate limit | Authentication → Rate Limits | Already limited by the custom SMTP sender (Hostinger, 30 emails per hour). |
| CAPTCHA protection | Authentication → Attack Protection (CAPTCHA) | Turn on Cloudflare Turnstile or hCaptcha, add the site key and secret, and apply it to anonymous sign-ins (and email code requests). |
| Anonymous sign-ins switched on | Authentication → Sign In / Providers | Must be on for online play guests. |
| Leaked password protection | Authentication → Passwords | Not used: the app signs in with email codes only. |

## 3. CAPTCHA status

- **Provider choice:** use **Cloudflare Turnstile**. It is free, has a small widget and is the simpler choice for a web preview and a phone WebView. hCaptcha also works with Supabase.
- **Server side:** Supabase Auth checks the CAPTCHA token when CAPTCHA is turned on in the dashboard. No database change is needed.
- **App side (not built yet):** the app does not send a CAPTCHA token. Supabase anonymous sign-in and email code calls need `options: { captchaToken }`. On web, load the Turnstile widget in a small page or component and pass the token to `signInAnonymously` and `signInWithOtp`. On phones, show the widget in a WebView (or use a native Turnstile/hCaptcha wrapper) before the silent guest sign-in. The widget needs a public site key in the app config (`EXPO_PUBLIC_TURNSTILE_SITE_KEY`) and the secret key only in the Supabase dashboard.
- **Blocked in this VM:** turning on CAPTCHA needs the Supabase dashboard and site/secret keys. It also needs a real phone or browser test. Do it before public release; it is not needed for local tests.

## 4. What to check before store release

- [ ] Turn on CAPTCHA (Turnstile) in the hosted Supabase project and add the site key to the app.
- [ ] Confirm the anonymous sign-in rate limit in the dashboard.
- [ ] Apply Phase 6 migration and the new `submit-move` function to the hosted project after the owner's OK.
- [ ] Add a `create_game` limit if open lobbies grow (see gap 1).
- [ ] Test delete account and a guest sign-in on a real device.
- [ ] Optionally add a per-network move limit if guest abuse is seen.
