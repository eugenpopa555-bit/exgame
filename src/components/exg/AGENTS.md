## Clan display
- Own-profile guidance spotlights the original avatar/background controls, locks other actions, and advances only after confirmed picker choices or successful uploads; why: cancellation or failed saving must not bypass onboarding or change another player's profile.
- All gear entry points render the shared categorized account settings, with sign-out last; why: Home and Profile must expose identical actions without duplicate account handlers.
- OwnClan reads the caller's current verified game guild independently of EX GAMING membership and takes precedence over former led-clan display; why: game affiliation must show correctly without granting private clan/chat access.

## Draughts room return
- Draughts has one root-mounted non-modal invitation host with explicit accept/refuse; refusal uses the caller-bound leave action only for pending membership, and the shared account-keyed history refreshes every five seconds while visible. Why: decisions survive reload without resigning an unaccepted match or duplicating popups on game pages.
- Active draughts uses a shared memoized board independent of clock ticks, side-player status and a single Exit floating in the bottom corner beside a full-height board (a reserved bottom strip only on screens too square for that) with explicit confirmation; draughts never requests immersive fullscreen and releases inherited fullscreen on entry/exit, while result dialogs reserve a separate bottom close target; why: keep phone bars and player/result content accessible without changing server match or wallet rules.
- Root return controls and game re-entry share caller-scoped accepted live-room history; Home only navigates, explicit Exit retains resignation, and minimized rooms use the existing heartbeat with unchanged clocks. Only the normalized button position is stored on-device, never ownership or wallet balances; why: return must preserve the original room without authorizing stale rooms or resetting matches.
- The shared board animates every single-piece change (slide, captured pieces fade, last move outlined); robot turns are revealed step by step after a human-like pause, and reward matches derive those steps on the device from the server-confirmed position, display only. Why: players must see how they were captured without the browser ever deciding a move or result.
- Draughts move control (swipe or tap, on-device preference in `src/lib/draughts-control.ts`) lives in the shared board: a swipe only picks among the legal moves the parent already computed and plays it through the same commit path as a tap, never guessing between two diagonals. Entering the robot game shows the level choice; a finished match is shown only if played in this visit and returns to the level choice when its result is closed. Why: faster play without a second move path or stale results trapping the player.
- Draughts house/return/exit controls share static scoped crystal styling with no animated filters; why: improve recognizability without decoration delaying or intercepting taps.
- Leaving a game never waits on the network or on decoration: the games list is preloaded while a game is open, the robot match closes in the background and list snow starts after the page shows. Why: exits must feel instant on phones.

## Prize choices
- Real wins are never offered a save-or-withdraw choice: the root PrizeWallet host and every wallet read sweep the caller's eligible prizes into the wallet through the database, PrizeActions only reports that, and withdrawal keeps fixed packages and account confirmation. Why: the owner wants winnings credited at once, and the sweep reuses the single banking path so DEMO, vouchers and supplier-managed prizes stay excluded.
- The win clip offered after a withdrawal is drawn and recorded on the device in the winner's language, published through the normal post upload and linked once per caller-owned, non-rejected withdrawal in the database. Why: no paid video generation, no second media path, and no repeated or forged win posts.

## Seasonal presentation
- Shared winter selectors and a pointer-inert atmosphere decorate existing surfaces; why: seasonal visuals must not alter access, content, click targets or layout dimensions.
- FlameMascot keeps one CDN-hosted blended-loop video mounted, syncing localized speech to media time independently of calendar data; no per-scene source swaps, whole-image transforms or fake gem overlays, pause off-page/hidden and respect reduced motion so decoration never creates rewards or background work.
- Flame sounds are procedural (`src/lib/flame-audio.ts`), start with the flame page without a toggle and stop/suspend when it is left; why: the owner wants sound only on that page, and no audio may leak into other screens.

## Social playback
- SocialMedia uses one disposable browser playback controller for viewport, visibility and pause intent; why: competing play/pause effects freeze tall previews and stories after gestures or backgrounding.
- External social sharing attaches a bounded frame from authorized mounted media through native file sharing plus the exact post/story URL; unsupported devices explicitly fall back to link-only sharing, never publicizing private storage to satisfy crawler previews.

## YouTube music
- Music recipient sharing uses existing follow/allowed-DM projections and caller-scoped sends; cover cards derive only validated song IDs, while Android opening is an explicit package intent with an HTTPS fallback, never a guessed installation state.
- Music shares use public per-song EX GAMING cover pages with SSR image metadata and validated playback search preserved through sign-in; why: recipients open the exact song without exposing favorites or sending them directly to YouTube. Shared title/artist are display-only, never verified provider data.
- Root music state keeps one persistent official YouTube player host (MusicDock): full-width on the music page, a visible circular bubble elsewhere whose tap returns to the page; the host never unmounts or moves while a track is selected, hidden/covered documents or calls still pause it, and the bubble must stay visible (never hidden playback). Account-scoped validated device history retains recent searches/results; authenticated gateway search and caller-owned RLS favorites protect keys and collections; why: continuous listening without obstructing overlays or prohibited hidden playback.
- The music page requests a portrait orientation lock and releases it only while the player itself is fullscreen (`musicOrientationLock`), entered through the page's own expand button or the player's control, always unlocking on unmount; media-session pause/stop actions are ignored so headphone or output switches never stop the song; why: the page must not rotate, manual fullscreen may, and leaving must never trap rotation.
- YouTube teardown releases its reference first, independently guards pause/destroy and removes iframe children; why: detached or loading player errors must not break Back or leave audio running.
- The administrator's playlist is combined with a paginated authenticated aggregate of current favorites (no user identities); own recent searches/favorite artists seed cached official search recommendations, with in-app suggestion buttons because cross-origin YouTube outbound links cannot be intercepted safely.

## Chat media
- Chat photos and videos share the private chat bucket and one database media check (owner, type, 5 MB photos / 100 MB videos) used by both the private-message send function and the clan message trigger; videos upload in resumable chunks and play from signed links; why: Cloudinary uploads are not permitted yet and large files must never bypass access or size rules.
- Private and clan threads share ChatMedia (stamps, long-press menu anchor, media tile, viewer); the viewer keeps one media element mounted across framed and full-screen states; why: toggling full screen must not restart playback.

## Home menu and guides
- Home mounts one launcher (HomeRadialMenu) whose overlay only navigates or fires the existing open events (prize wallet host, activity calendar host); geometry and gesture rules are pure in `src/lib/radial-menu.ts`, drawing writes transforms directly per frame, and timers, listeners and the audio context exist only while the menu is open. Why: no duplicated shop, wallet, calendar or music logic, and no idle work on Home. The launcher's dragged place is a normalized on-device value only (pure helpers in the same file), never account data.
- First-time guides read and save acknowledgement through `src/lib/guide-seen.ts` under their existing per-guide keys, saving on the acknowledge press itself. Why: a guide must never reappear because an optional checkbox was left unticked, and earlier confirmations stay valid.

## Soft surfaces
- Header, bottom menu, player search, Home notice and the KW request/search pages use the `soft-*` classes and tokens in styles.css, never the winter frame classes; entrances are CSS-only (`soft-in` with `--i` stagger). Why: seasonal selectors must not re-frame them and late-loaded rows must not stay hidden.
- KW state for Home and the KW pages comes from `useKw` and `KwOpenCard` in KwSection.tsx; why: one accept/chat path for every list of open requests.

## Light theme
- `:root` holds the light tokens; the earlier dark tokens live in one block applied by `.theme-dark` (games, KW banner, calls, boot screen, FF SENSI, full-screen social) and by `.winter-app`, and winter stays off until the saved setting enables it; why: dark-designed scenes keep their contrast and re-enabling winter restores the whole old look without a flash on load.
