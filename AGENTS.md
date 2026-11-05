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
- Information entries use category FK (restrict delete); shared HTTPS links handle names/URLs safely.
- Clan registration and leadership use verified Free Fire captain UID and guild identity; captain transfers run atomically through a service-only database function, and deferred member requests are delivered by a clan trigger; why: old leaders must lose control and absent leaders must not lose applications.
- In-game officer/co-leader roles require documented provider fields; manual role assignment is not presented as a Free Fire role; why: the current provider exposes captain identity but no verified member ranks.
- App entry waits for restored auth state, sends signed-out home visitors to the existing /auth screen, and returns authenticated players home; why: sign-in appears first without flashing home or interrupting valid sessions and public invitation/recovery links.
- Home prize promotion uses a separate display-only prize schedule; why: animation changes must not overwrite stored rounds or winner payouts.
- Tournament and Messages share the BackButton control; why: their navigation-free screens need a consistent, always-visible return action.
- Tournament uses bounded verified-score pages and an independent count/nearest-predecessor query for own-clan standing, ordered by points descending then ID ascending; why: ranks and progress stay correct beyond the loaded page and ties remain stable without editable scores.
- Privileged writes (clan approval, invites, rounds, winners, bans, Free Fire lookups) go through server functions in `src/lib/exg.functions.ts` that verify the caller; why: game data and admin decisions must not be forgeable from the browser.
- Free Fire data comes only from the server adapter `src/lib/ff.server.ts` (preferred secret `FF_COMMUNITY_API_KEY`; legacy `FF_API_BASE_URL`/`FF_API_KEY`), returns "verified" or "unavailable", falls back to the leader account for clan details when the clan endpoint is down, and updates points only from verified weeklyActivityPoints; why: never show invented nicknames, clans or points.
- Users may only edit whitelisted columns (column-level grants + triggers); chat access is decided by `is_active_member` in the database; why: clan chats must stay isolated even via direct API calls.
- Storage buckets are private; avatars and clan logos are signed server-side (`src/lib/media.functions.ts`) only for paths in use, other buckets via policy-checked signed URLs; why: storage stays closed to direct reads.
- Profile rows are readable only via `can_see_profile` (self, clanmates/leader, superadmin); cross-clan lookups go through server functions; why: player data is not broadly exposed.
- Superadmin role is granted manually in the `user_roles` table, never by app code; why: no self-service path to admin.
- Players register and sign in with Free Fire ID + their own password (hidden synthetic email per ID; device remembers only the last ID, never the password); why: no email is collected, the ID must be unique, and accounts work on any phone.
- Sign-up first looks up the real Free Fire account (public `lookupForSignup`, minimal projection) for the player to confirm; leaders get clan name/Guild ID from the game, members can send a pending join request to the matching approved clan; why: no typed nicknames or clan names when real data exists.
- Clan joining goes through leader invites by ID (`clan_join_requests`) answered from `/notificari`; why: members never self-join without the leader and get notified of each answer.
- Forgotten passwords: player requests a reset by ID, superadmin approves in /admin, the requesting device (holding a one-time secret) receives a 6-digit code and sets a new password via server fns; why: no email exists and passwords are never stored readable.
- Global player search and friendships go through `src/lib/players.functions.ts`, returning only a public projection; friendship writes are server-only; why: no private profile data or forged requests.
- KW (clan wars): any active member may create a request, but member requests start as `awaiting_leader` until their leader approves from Notifications; only leaders accept (+) or close; the active KW chat lives in Mesaje (`?kw=`) and is open to active members of both clans; why: leaders keep control while both clans can talk.
- First-visit language follows the phone (`navigator.languages`: ru → RU, else RO) until the player picks one; why: no manual setup for Russian speakers.
- KW rosters (chosen players) are resolved server-side from Free Fire IDs and stored on the war; why: opponents see real names/levels before accepting, never typed names.
- Own-profile statistics reuse the shared FfProfileDialog through an optional header action; why: personal and searched profiles must use the same verified stats and preserve custom photos.
- Every tappable player (search, clan members, clan chat, KW chat, friend notifications) opens the shared `FfProfileDialog`; its data comes from the authenticated `ffProfile` server fn (`players.functions.ts`) which calls `lookupProfile` in `ff.server.ts` (30-min server cache, stats queried with the account's resolved cluster region); why: one component, no duplicate FF logic, and no API key or forged stats in the frontend.
