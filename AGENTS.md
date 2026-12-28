<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Architecture rules
- Draughts uses versioned Russian-rules commits and caller-scoped room returns; wallet RPCs lock prizes/balances, aggregate own winnings and queue deduplicated confirmed-withdrawal Telegram alerts; why: prevent forged moves or double payouts. Details: src/lib/AGENTS.md.
- KW creator/leader deletes closed lobbies only; why: preserve accepted matches.
- Calls use participant-only RPC signaling and caller-bound Agora tokens; RTC loads in-browser, connection requires local publication and remote audio, and teardown closes capture immediately to prevent false connection and stuck microphones.
- EX AI live voice requires a short-lived single-use caller ticket, keeps the control relay and heartbeats alive, and stops capture immediately on Stop; the call is hosted above the routes and reaches the chat screen only through a client bridge, and its memory of a saved conversation is read server-side from the caller's own unlocked chat; spoken turns are stored as chat messages only through the caller-verified voice-save server function into a conversation the caller can read, and closing voice never aborts text-chat requests; voice-requested YouTube videos come only from the server-side search connector under a per-player daily cap; voice-requested internet lookups run in the relay under a per-player daily cap, show only allowlisted encyclopedia image hosts and https sources, and paid answers follow the credit pause; voice-requested pictures are drawn by the relay detached from Stop, under the same pause and daily picture limit, and written server-side to the caller's unlocked conversation; a persistent superadmin-only site setting gates text, image and new voice credit usage, failing closed to paused on read errors to prevent anonymous billing and stuck microphones.
- KW lobby uses the shared chat frame/composer and caller-bound photo RPC; refresh only expired-session failures before one retry, never replay ambiguous successful sends, to avoid duplicate messages and false reconnect prompts.
- Telegram repost previews use bounded browser JPEG captures in private social storage and service-only delivery projection; recheck accepted friendship, active repost and post visibility before signing, preventing private media leaks or forged recipients.
- Camera images use browser-decoded JPEGs and authenticated upload progress; publish only after storage confirms completion, preserving private chat access checks.
- Social post comments open in place over the mounted feed/reel; why: writing and closing comments must not unmount or restart the playing video.
- Shop snowfall is a disposable client-only Three.js decoration; music is shop-scoped with gesture-safe playback and persisted mute, independent of pricing/checkout, to preserve payment rules and release resources on exit.
- Telegram accounts bind through short-lived hashed single-use private-chat start tokens; service-only queues mirror authorized notifications and mutually agreed KW results, with scheduled connector delivery rechecking ownership and clan access; why: alerts cannot be redirected or forged by clients.
- Admin announcements atomically queue inbox/phone/Telegram via service-only RPC; validated HTTPS label/links appear in inbox/Telegram, phone taps open inbox; why: prevent forged alerts/unsafe redirects.
- Android phone pushes use caller-bound private device registration and transactional per-device delivery queues; managed cron rechecks recipient authorization and sends through the Firebase connector, while global sends require the existing superadmin role; why: chat content and device tokens must not become public or client-forgeable.
- Android exports wrap the published HTTPS app with Capacitor (no server functions in the APK); exclude dependencies, credentials and signing keys; ship a locked dependency setup and Gradle missing-module guard; why: reproducible, secret-free builds.
- Diamond shop retail pricing uses the additive price_usd column; retain deprecated price_eur for old deployments and keep checkout disabled until verified fulfillment exists; why: avoid currency mislabeling and taking payment for undeliverable orders.
- First-purchase pricing is shared by package and recipient views; eligibility must read caller-owned verified payment history when checkout exists, never click/browser state; why: cancelled attempts must not consume discounts.
- Public player links use a narrowly projected, read-only database function, while photos remain signed and real likes come from the server-side game adapter; previews render JPEGs using pure JavaScript font/image processing without native binaries or runtime WASM compilation, and profile links preserve their destination through sign-in.
- Shared player headers receive the equipped banner token through the authenticated `ffProfile` projection on every open, independently of cached game stats; why: other players see the current catalog background without widening profile-row access.
- Player following uses caller-scoped server functions and RLS; a unique directed pair creates its notification atomically via a trigger, and an authenticated aggregate exposes counts without follower identities; why: no forged ownership, duplicate follows or partial notifications.
- Signup and the profile avatar catalog store allowlisted portrait tokens in the existing avatar field; the shared photo resolver maps only known tokens to app-owned CDN portraits and continues signing personal uploads; why: selected avatars work everywhere without publicizing private storage or changing existing photos.
- Information entries use category FK (restrict delete); shared HTTPS links handle names/URLs safely.
- Verified account saves and clan triggers atomically reconcile guild membership and captain authority; departed founders never suspend clans; why: no stale access or manual acceptance.
- In-game officer/co-leader roles require documented provider fields; manual role assignment is not presented as a Free Fire role; why: the current provider exposes captain identity but no verified member ranks.
- App entry waits for restored auth and always requires sign-in for signed-out visitors, independent of legacy visitor settings; why: preserve ID/password entry and saved sessions.
- Home prize promotion uses a separate display-only prize schedule; why: animation changes must not overwrite stored rounds or winner payouts.
- Tournament and Messages share the BackButton control; why: their navigation-free screens need a consistent, always-visible return action.
- Tournament uses bounded verified-score pages and an independent count/nearest-predecessor query for own-clan standing, ordered by points descending then ID ascending; why: ranks and progress stay correct beyond the loaded page and ties remain stable without editable scores.
- Privileged writes (clan approval, invites, rounds, winners, bans, Free Fire lookups) go through server functions in `src/lib/exg.functions.ts` that verify the caller; why: game data and admin decisions must not be forgeable from the browser.
- Users may only edit whitelisted columns (column-level grants + triggers); chat access is decided by `is_active_member` in the database; why: clan chats must stay isolated even via direct API calls.
- Storage buckets are private; avatars and clan logos are signed server-side (`src/lib/media.functions.ts`) only for paths in use, other buckets via policy-checked signed URLs; why: storage stays closed to direct reads.
- Profile rows are readable only via `can_see_profile` (self, clanmates/leader, superadmin); cross-clan lookups go through server functions; why: player data is not broadly exposed.
- Superadmin role is granted manually in the `user_roles` table, never by app code; why: no self-service path to admin.
- Players register and sign in with Free Fire ID + their own password (hidden synthetic email per ID; device remembers only the last ID, never the password); why: no email is collected, the ID must be unique, and accounts work on any phone.
- Signup verifies the game identity; registered guild members synchronize automatically, captains alone register new clans; why: no typed game data or manual acceptance.
- Clan membership comes only from service-verified game affiliation, including transfers; why: automatic membership cannot grant access from a client claim.
- Self-service recovery needs the pre-linked Telegram code. Only the superadmin-checked, audited temporary-password function bypasses it, marking service-written app metadata so the root gate blocks the app until an own password is set; why: IDs and tickets do not prove ownership.
- Signed-in temporary-password replacement sends the entered temporary password as current_password and clears fields after success; recovery-link updates omit it. Why: comply with current-password verification without storing credentials or blocking legitimate recovery.
- Global player search and friendships go through `src/lib/players.functions.ts`, returning only a public projection; friendship writes are server-only; why: no private profile data or forged requests.
- KW (clan wars): any active clan member posts a request directly (owner removed the leader-approval step; legacy `awaiting_leader` rows still resolve via Notifications); only leaders accept (+) or close; the active KW chat lives in Mesaje (`?kw=`) and is open to active members of both clans; why: owner wants every member able to call a KW while acceptance stays with leaders.
- First-visit language follows the phone (`navigator.languages`: ru → RU, else RO) until the player picks one; why: no manual setup for Russian speakers.
- KW rosters (chosen players) are resolved server-side from Free Fire IDs and stored on the war; why: opponents see real names/levels before accepting, never typed names.
- Own statistics use inline FfProfileDialog, replacing clan/info until closed; other players retain dialogs; why: verified stats and photos stay shared.
- Each player has at most one public social account (`player_socials`, primary key per user), read through the authenticated `player_social_link` function and written only by the owner via server fns; why: one platform per player without exposing private profile rows.
- KW room entry is decided by the `can_enter_kw` database function (leaders, requester, roster players, accepted invitees); invites, spectator list (max 30) and seat moves go through leader/caller-verified server fns over `kw_participants`; why: clanmates join only when the leader calls them.
- DEMO readiness and winner-only private finish photos feed immutable Telegram-only 2–6-player cards; why: no forged winners/opponents or public photos.
- Private messages and open-KW lobby chat go through caller-bound database functions (dm_*, kw_lobby_*); DMs require friendship, a follow in either direction or a prior incoming message, and only the KW requester or clan leader can close a lobby; why: no unsolicited or forged messages.
- Chat message actions share a collision-aware anchored menu; private conversation photos use sender/recipient paths in the existing private chat bucket and caller-bound publication checks; why: menus remain beside messages and media never widens clan or player access.
- Chat preferences are caller-owned and favorite changes lock the caller row; reasoned reports resolve only through a role-checked atomic decision with an inbox response, preventing concurrent favorite-limit bypass and forged bans.

- All chat composers share a visual-viewport-aware input; offline chat alerts reserve service-only Telegram/Firebase deliveries and recheck account presence and conversation access without inbox rows, preventing duplicate foreground alerts and leaked messages.

- Prize-game difficulty is versioned per server-issued attempt through `game-rules-version.server.ts`; simulations consume that version in browser and replay, never from finish input. Why: preserve older valid wins and forbid client-selected easier rules.
- Bottom navigation is a glass pill with plain dark line symbols and the caller's equipped photo via StoredAvatar (not clan logo); preserve Links and unread badges. Why: owner's reference look and a current private-safe avatar.
- EX AI media stays owner-scoped and private; chat deletion retains originals. Why: preserve files without mixing Google accounts.
