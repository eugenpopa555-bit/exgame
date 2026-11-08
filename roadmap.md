# Tournament redesign
## Login-only New Year decorations
- [ ] Keep the Santa hat and twinkling garland only on /auth; Home and all other headers retain the winter wordmark without either decoration. Verify both pages at phone and desktop widths.
## App-wide winter appearance
- [x] Added global Admin Iarnă/Normal switch with superadmin-verified writes and public-read site setting; all winter CSS scoped, seasonal images and snowfall/music unmounted in Normal, neutral shop/game/search/bell alternatives retain functions. Winter remains enabled. 32 rule/regression tests passed and both seasons verified with browser-local setting responses at 320/430/1280px.
- [x] Enlarged KW request card padding to 24px and disclosure interiors to at least 64px with readable 24px arrows and wrapping header actions. Isolated populated KW disclosure and real shop selection, wheel and auth checked in both seasons; build OK.
- [ ] Verify authenticated Admin switch → saved setting → another player's Home: blocked by unavailable requesting-user session (self mint found no matching account). Global season was not changed for testing; populated KW was checked as a production-style fixture only.
- [x] Clip Home prize and KW pictures and shading inside the ice perimeter; remove the backing surface and plain border outside the artwork. Visual frame verification uses isolated production styling; populated Home remains unavailable without the requesting-user session.
- [x] Settings language selector, search sign-in action and internal KW actions/own-war link/formats/fields now use rounded snowy rims and scoped crystal-blue colors; added snowy top-header edge. Real Settings RO→RU→RO and close passed at 320/430/1280px, header and isolated KW controls visually checked with no overflow. Populated Home/KW remains blocked by unavailable requesting-user session; no requests sent or access rules changed.
- [x] Own game header extends through page gutters and non-KW profiles no longer have a width cap; snowy inner search field, transparent icon-only search action and icy bell added. Signed-out search dialog opened at 320/430/1280px; isolated profile measured exactly screen-wide and inner controls visually checked. Build OK; populated authenticated profile/search and unread bell remain unverified without requesting-user session.
- [x] Enlarged own-clan bar to at least 116px with 24px interior spacing and wrapping text; Back uses the snowy Settings ring, Home prize/KW use complete perimeter artwork. Live signed-out Tournament bar and Back navigation passed at 320/430/1280px; isolated frame screenshot passed and build OK. Populated own-clan/Home verification remains blocked by unavailable requesting-user session (self mint found no account).
- [x] Thickened static Home/KW panel frames to 16px and shared panels/navigation to 12px; added full snowy search rim and hidden underlying outlines. Real Settings open/close passed at 430px, 320px and desktop; isolated shared-frame rendering verified without horizontal overflow. Populated authenticated Home/KW remains blocked by no requesting-user session; no game data changed.
- [x] Apply shared ice/snow surfaces to navigation, search, chat, KW, Telegram prompts and settings without changing behavior.
- [x] Settings open/close and search checked at 430px, 320px and desktop; no browser errors, centered settings preserved, build OK.
- [ ] Verify populated authenticated Home, chat, KW and Telegram prompts: blocked by no requesting-user session; automatic session minting previously found no matching account. No real messages, requests or notifications were sent for testing.
## Current winter presentation
- [x] Extend package ice frames to the outer edges and add snowy crystalline plus artwork; package selection verified at 430px and 320px, prices and disabled checkout unchanged.
- [x] Shrink Home controller inside the unchanged frame; artwork composition verified at 430px and 320px (authenticated Home remains unavailable without a requesting-user session).
## Winter Gaming
- [x] Added a snow-covered crystalline wheel rim, snowy inner sectors and number/diamond prize labels; prize odds and daily rules unchanged.
- [ ] Reset the requesting player's wheel: blocked because no requesting-user session is available and the requested Free Fire ID was not supplied; do not reset other players.
- [x] Added 2000-diamond demo sector between retries, with 0.01% chance; total potential win chance remains 1%, daily cooldown and no-fulfillment restriction unchanged.
- [x] Added two-second Home shop/Gaming rotation with snowy controller artwork and independent RO/RU wheel screen; caller-bound locked database spin enforces rolling 24 hours, 1% total potential demo win chance, no diamond delivery. Thirty tests passed; desktop, 430px, 320px and short phone rendering, Russian copy, preserved sign-in destination and unchanged shop verified; build OK.
- [ ] Verify authenticated Home banner → START → saved outcome → reload cooldown: blocked because no requesting-user session is available and self-minting found no matching account; sign in in the preview to complete this check.
## Telegram alerts
- [x] Connected @EX_FFBOT and added optional Telegram prompt after clan confirmation plus Settings connection/removal, hashed single-use private-chat linking, service-only queue, localized global/KW alerts and mutually agreed winner/loser summaries. Seventeen tests passed; private schema/RLS read back; webhook and cron reject anonymous calls; authenticated empty job returns 200; signed-out phone screen has no runtime errors.
- [ ] Verify real Telegram linking and delivery: blocked by no requesting-user authenticated preview session and public dev webhook still serving the previous deployment (404); publish changes before testing Telegram Start and an authorized KW event.
- [ ] Add own-order Telegram alerts when the shop has a real order/payment/fulfillment lifecycle; checkout and order handling remain inactive, so no real order events exist yet.
## Global in-app announcements
- [x] Added dedicated admin Notifications form and atomic delivery to every non-banned player's inbox/bell plus existing phone queue; localized fallback and sender authorization covered by 12 passing tests, schema/grants read back, build OK and signed-out access checks passed.
- [ ] Verify admin send → another player's inbox and bell with real accounts: blocked because requesting-user session minting cannot match an account; no global test announcement was sent to real players.
## Android Studio source export
- [x] Compiled and verified EX GAMING 1.2 test APK (versionCode 3), Android 7+/target 35, v2 signature, intact APK archive and HTTPS exgame.app configuration with App/Browser/Push plugins. Delivered separately from v1.1; temporary build signing certificate differs from v1.1, requiring uninstall/reinstall. Latest web changes require publication; real-device launch and notification delivery remain unverified.
- [x] Repaired Android export preparation for missing Capacitor module variants: added locked Windows/macOS/Linux setup, persistent Gradle missing-module diagnostics and Romanian instructions; clean npm ci and cap sync verified both native modules, source-only revised ZIP integrity checked. APK compilation was subsequently verified locally with downloaded JDK 21 and SDK 35.
- [x] Implemented Android phone permission/registration, private device storage, transactional KW/clan-chat/KW-chat delivery queue and explicit superadmin global send; managed minute-by-minute delivery rechecks authorization, retries temporary failures and removes stale devices. Sixteen tests passed, anonymous global sending denied, job rejects unauthenticated calls (401) and authenticated empty queue returns 200; browser has no native runtime errors.
- [ ] Verify real phone KW request → alert, message → alert and admin announcement → alert: blocked by no connected Android phone/FCM device token and no requesting-user preview session. Requires published web changes and updated Android project installed; actual device delivery remains unverified.
- [x] Prepared a clean ZIP with the full web source and a Capacitor 7 Android Studio project loading https://exgame.app, existing launcher artwork, HTTPS-only configuration and Romanian APK instructions. Dependencies, build output, repository metadata, private environment files and signing keys are excluded.
- [x] Firebase Android client configuration received and package ID matched to app.exgame.android; revised Android source ZIP includes google-services.json, Google Services 4.5.0 and Firebase BoM 35.1.0 / Messaging in existing Groovy Gradle files. Provider artifacts and archive configuration checked; no APK compilation or push delivery claimed.
- [x] Firebase sending connection linked; device registration, authenticated token removal, protected queue and scheduled server delivery implemented. Complete phone delivery remains unverified until publication/install and a real device check.
- [x] Compiled EX GAMING 1.1 (versionCode 2) locally using JDK 21, SDK 35 and Gradle 8.11.1; assembleDebug succeeded. Verified v2 APK signature, archive integrity, package app.exgame.android, Android 7+ compatibility, HTTPS exgame.app configuration and bundled Firebase push plugin; delivered an installable debug/test APK, not a production-signed release.
- [ ] Test APK launch, sign-in and notifications on a real Android phone: blocked by no connected device. New test certificate differs from the existing APK, so it cannot install over that version; original signing key is required for seamless updates.
## Android update system (GitHub Actions + in-app checker)
- [x] Verified EX-GAMING-v1.0.0.apk signature: v2-scheme, custom EX GAMING certificate (not Android Debug). Original private signing key is absent from available source exports and cannot be recovered from the APK; seamless updates require that original key.
- [x] Added the full Capacitor project to the repository under `android-app/` (69 files, no dependencies/build output/keys), release signing config driven only by env vars/gradle properties, and `.github/workflows/android-release.yml`: manual run builds the signed APK, auto-increments versionCode from the public feed, publishes APK + version.json to the public repo eugenpopa555-bit/exgame-releases.
- [x] Native-only update checker (`src/lib/app-update.ts` + `AppUpdate.tsx`): fetches the public version.json once per launch, shows the RO/RU „Actualizare disponibilă" dialog with version and changes, „Actualizează" opens the APK in the system browser for the standard Android install confirmation; silent on any network/parse failure; five feed/version tests passed.
- [ ] End-to-end release check (workflow run → release published → dialog appears on phone → install over existing app): blocked until Git sync, public releases repository and signing/publication secrets are configured; local test APK compilation succeeded, but production release signing and phone installation remain unverified.
## Public profile sharing
- [x] Added native sharing beside the social account with exgame.app/player/UID links, RO/RU invitation text, clipboard fallback, public direct profiles and personal JPEG previews with avatar, banner, level, UID and verified game likes. Public projection excludes private profile fields and banned players.
- [x] Sixteen tests passed; signed-out direct profile and canonical/OG image checked, signup destination preserved, native-share payload verified with an authenticated player, preview images rendered at 1200×630 (~111 KB), mobile layout checked at 430px and 320px. Real external messenger preview delivery and production Worker rendering await publication.
## Shared profile backgrounds
- [x] Return the current equipped background in the authenticated shared player profile and display it in regular/KW profile dialogs and shop recipients; 16 regression tests passed. Authenticated own profile → search → shared profile showed the same saved background at 1280px, 430px and 320px; a separate second-player session was not exercised.
## Player following
- [x] Added real app follower counts above LIKE, shared follow/unfollow controls across player profiles, and atomic new-follower notifications; six following tests and ten profile/avatar regressions passed, build OK.
- [ ] Verify follow → count → notification → unfollow with authenticated players: blocked because requesting-user session minting failed (no matching account); multiple accounts exist, so no other account was selected without permission.
## Admin link and sponsor accounts
- [x] Added administrator-named Information categories, rename/delete-empty controls and category assignment/reassignment; existing sponsor preserved by backfill, eight category/link tests passed and build OK.
- [ ] Authenticated category creation → entry save → profile display: blocked because no requesting-user session is available; automatic session minting cannot identify the account.
- [x] Removed in-app admin entry and preserved /admin protection; shared platform-aware HTTPS normalization covers existing handles and new saves; six link tests passed, signed-out phone checks and build OK.
- [ ] Authenticated sponsor save → profile → account tap: blocked because no requesting-user session is available; session minting cannot match the requesting user's account.
## Real Free Fire clan synchronization
- [x] Show current verified game guild on Clanuri and Profil even without app membership, suppress creation for game-clan members and allow inspecting real clan details/member counts through the shared dialog. Twenty clan/registration tests passed, build OK and signed-out phone page has no runtime errors; private clan access and memberships unchanged.
- [x] Existing/pending membership remains a fallback during provider outages; current verified game guild takes precedence over a former led clan. Shared OwnClan replaces the earlier membership-only creation guard.
- [ ] Verify joined-player Clanuri → own clan with the requesting account: blocked because no session is injected and automatic session minting cannot match the requesting user's account; sign in in the preview to exercise the authenticated view.
- [x] Matched chosen KW players to full-width numbered bronze/gold reference rows; real roster preserved, authenticated captain-profile tap verified at 430px and 320px, build OK, preview only.
- [x] Added movable 320px clan identity dialog modeled on reference, actual clan logo/captain avatar, real level 2 and 10/55 members, stored slogan; authenticated drag and captain-profile opening passed, eight regression tests passed, build OK, preview only. Unavailable honors/tags not invented.
- [x] Verified interactive clan details (real 10/55 game members) and clan-page navigation; clipboard readback matched both real UIDs, UID-only KW profile rendered the player's actual app photo; FREE FIRE strip and symbol-free BR/CS modes, four regression tests passed, preview only.
- [x] Matched own and shared profile identity headers to reference: gold frame, light identity panel, square app avatar, clan, UID and real text-only LIKE; preserved lower stats and narrow dialog. Authenticated own-profile and KW-profile checks passed at 430px and 320px; no game avatar URL available, app photos used instead; preview only.
- [x] Corrected false unregistered status for captain/player opened by Free Fire UID: registration resolved server-side independently of KW hints; seven tests passed and authenticated KW profile showed EX GAMING + real likes; build OK, preview only, accounts and leadership unchanged.
- [x] Verified live Free Fire captain UID 2709490297 and distinct guild ID 3077209834; preserved existing accounts and clan data.
- [x] Enforced actual captain at all clan registration paths; atomic captain transfer, old-leader permission revocation, 30-minute automatic checks and rechecks before leader commands.
- [x] Added narrow post-registration clan confirmation and durable deferred requests delivered when the real captain registers the clan.
- [x] Eight tests passed; authenticated phone check showed real clan/captain and verified declining does not join; build OK; not published.
- [ ] Officer/co-leader game-role synchronization: blocked because provider info/docs expose no verified per-member role field.
- [ ] Live captain transfer and absent-leader registration/request delivery: implemented but not exercised with real ownership changes or new player accounts; cannot safely alter real game leadership or create another person's account.
- [x] Show sign-in first for signed-out home visitors and return home after authentication; signed-out RO/RU browser checks and four routing/entry tests passed; saved-session entry and invitation/recovery routes preserved.
- [ ] Verify successful login → home with a real account: blocked, no requesting-user session is available and automatic session minting cannot identify their Free Fire account.
- [x] Podium and compact ranking connected to stored verified scores.
- [x] Progressive paginated loading and independent own-clan position.
- [x] Fixed clan bar, RO/RU and small-screen checks.
- [x] Restored arena photo with status below it, hid Tournament navigation and matched Messages back arrow; phone layout and return navigation passed at 390×844 and 430×332.
- [x] Six tests passed; live unavailable state, scrolling and fixed bar checked at four screen sizes; all existing data preserved.
- [x] Free Fire community key connected; UID check from Profile verified in the app (server RU found via SG, stored region kept); clan name/ID/level/leader/members synced via leader account.
- [ ] Weekly clan points (weeklyActivityPoints / field 37): wired, blocked because the provider clan endpoint returns server errors.
- [ ] Second real account test: blocked, only one account exists.
- [ ] Populated own-clan end-to-end check: blocked by no requesting-user session and no live verified ranking returned by the app.- [x] Auto profile refresh on app entry (30-min cache), Free Fire player search with invite link, guild check on invite accept, chat removal after confirmed clan change.
- [x] Critical security findings fixed (profiles visibility, photo/logo/site image access).
- [x] Global player search in the top bar (UID via Free Fire, nickname for registered players), player profile, friend requests (sent/accepted/rejected), invite link.
- [ ] Friend request flow between two accounts: blocked, only one account exists. Direct messages between friends: not built (chat is clan-only).
- [x] Full Free Fire player profile in a narrow centered window (`FfProfileDialog`): ranks BR/CS with points and season, Solo/Duo/Squad/TOTAL BR career stats, CS stats shown as unavailable (provider returns 403), copy UID, refresh, 30-min server cache; opens from search, clan members, clan chat, KW chat and friend notifications; verified live for uid 9322162937 (3437 BR pts, 6537 kills TOTAL) and from the clan page.
- [ ] Rank names/emblems (Diamond, Heroic…): blocked, the provider gives only numeric codes with no confirmed mapping — points + code are shown until a mapping is confirmed.
- [x] Android APK export (Capacitor wrapper loading https://exgame.app, signed release build, EX GAMING launcher icon + splash): saved as EX-GAMING-v1.0.0.apk.
- [x] Real Free Fire likes (basicInfo.liked) shown in profile; Free Fire-style profile header with neutral rank emblem; K/D fix (was ×100). Verified live: 3405 likes, K/D 2.93.

## Own-profile statistics button
- [x] Shared statistics now display below own profile without a popup; clan/information restore on close. Authenticated UID 2709490297 BR/CS toggle and close/reopen passed on desktop, 430px, 320px and short phone; four stats tests passed, build OK.
- [x] Added compact gold View action below the level, opening the shared own-player BR/CS profile window; existing photos and other functions preserved.
- [x] Verified own UID 2709490297 opens real BR stats (12275 kills, 3637 matches, 509 wins); CS unavailable state and close/reopen passed on desktop, 430px, 320px and short phone viewport; eight regression tests passed.

## Clan list identity window
- [x] Clan list taps open the existing movable clan identity window with real captain, level, members and slogan; full clan page remains accessible inside the window.
- [x] Authenticated list → identity (real level 2, 10/55 members) → captain UID 2709490297 passed at desktop, 430px and 320px; full clan page link and close/reopen verified; build OK.

## Global announcement images and Admin appearance
- [x] Add optional uploaded photo with preview/removal; attach atomically to owned inboxes and phone/Telegram queues, private recipient-scoped storage reads, signed provider delivery. Seventeen announcement/season/push tests passed.
- [x] Make existing global Iarnă/Normal control prominent directly below Admin heading, with clear off-state description.
- [ ] Verify Admin upload/send → recipient photo and global appearance save from the requesting account: blocked because self session minting found no matching account; no real global announcements were sent for testing. Actual Android photo display and Telegram delivery require the signed-in flow and deployed changes.

## Diamond shop
- [x] Display first-purchase photograph prices rounded to USD cents beside struck-through retail in package and recipient views; shared pricing rules cover restoring regular prices after verified payment.
- [ ] Connect first-purchase eligibility to verified per-account paid orders: blocked by inactive checkout/order lifecycle and unverified supplier fulfillment; no browser flag or simulated payment consumes the offer.
- [x] Restored all four edges on Home shop artwork using a text-free winter frame and live RO/RU labels, widened package-edge spacing and translated top-up labels. Stable i18n setter prevents AuthProvider load/subscription and background sync effects restarting on language changes; regression plus 14 shop tests passed, Russian shop screenshot verified, build OK. Authenticated Home and real-device smoothness remain unverified (no requesting-user session).
- [x] Winter presentation: supplied snowy entry below prizes/above KW, FREE FIRE heading, 3D snowfall and iced packages; supplied music with persisted mute, gesture-safe playback and cleanup. Fourteen shop tests passed; desktop/430px/320px rendering, snowfall motion, package select/back, playback and muted reload verified; build OK. Home placement checked in source only because requesting-user session minting failed; real phone performance/speakers remain unverified. Prices and disabled checkout unchanged.
- [x] Shop page, 6 CIS packages, for-me/for-friend recipient check with the shared profile, admin prices/profit/images.
- [x] Built-in Stripe test integration connected; live onboarding remains user-driven.
- [x] Apply owner-confirmed USD cent prices from photograph: 0.84 / 2.51 / 4.20 / 8.40 / 16.79 / 41.97; additive price_usd column preserves older deployments.
- [x] Applied modest retail markup requested by owner: USD 1.29 / 2.99 / 4.79 / 9.49 / 18.99 / 46.99; 14 tests passed, all six prices read back from database and visibly verified in mobile shop. Net profit depends on actual fees, taxes and supplier charges.
- [x] Registered six diamond products and stable USD one-time prices in Stripe test: 1.29 / 2.99 / 4.79 / 9.49 / 18.99 / 46.99. Product resale eligibility and precise tax classification still require supplier documentation before checkout activation.
- [ ] Checkout, orders and verified payment processing: prices ready; blocked by verified automatic supplier fulfillment. Only one-time shop purchases requested. Seller country previously recorded as Netherlands; latest Moldova/Russia answer describes customer/game coverage, not seller registration.
- [ ] Authorized supplier delivery: owner named “Nexus sendbox”; exact service URL, documented integration, production delivery support and credentials remain unverified. Keep checkout disabled until verified fulfillment exists.
- [x] Subscription scope resolved: owner now requests only one-time shop purchases; no subscription plans or bot checkout will be added.

## Initial signup avatars
- [x] Extracted 163 supplied catalog tiles (overlap duplicates omitted) and added the two signup portraits; own-photo tap opens a compact scrollable picker, one tap saves and reads back the selected avatar, phone uploads retained. Automated selection and save-error checks passed.
- [ ] Authenticated browser profile → catalog → saved avatar reload: blocked because no requesting-user account session can be minted; existing photos were not changed for testing.
- [x] Added required girl/boy choice and original uploaded portraits; registration saves an allowlisted avatar token, shared photo resolver supports defaults while preserving personal photos. Eleven tests passed; desktop/320px selection and both images verified; build OK.
- [ ] Live new-account registration → saved profile avatar: not exercised because this needs a new verified Free Fire identity; existing players and their photos were not changed.
