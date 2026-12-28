# EX AI video and film downloads (Dec 28)
- [x] Clip/sequence downloads and finished-film local MP4 joining without re-encoding; incompatible sources keep original ordered ZIP files.
- [x] Preparation/progress, cancellation, fresh-tap Save/Share; bounded 96 MB browser exports, existing 24 MB native share limit, updated Android MP4/WebM/ZIP filename handling.
- [x] 42 focused tests pass; actual browser downloads: joined MP4 with H264/AAC, three ordered colour sequences decoded successfully, ZIP originals byte-identical, single and partial clips, incompatible fallback, cancellation and simulated file-share activation; desktop and 430×751 layout checked.
- [ ] Owner trial needed: real AI-generated film and physical iPhone/Android saving; updated Android source is not compiled or installed here (requires a new APK for ZIP support).

# EX AI film duration choice (Dec 28)
- [x] Ask in chat only when Video duration is missing; 1–5 minute choices preserve story and photos.
- [x] 34 focused tests and 1280×1800 / 430×751 browser checks passed: all five choices, no generation before selection, disabled old choices, direct start with an explicit duration; independent review clean. No paid film or physical-phone trial.

# EX AI downloads centre + llama.cpp engine (Dec 28)
- [x] Descărcări page in the EX AI menu: 9 categories, resumable SHA-256-verified downloads by R2 signed links, storage bar, Wi-Fi only, simultaneous limit, selected delete; media-library offline copies listed; reader lists downloads offline.
- [x] llama.cpp CPU engine in Android project 3.0 (native downloads, activation after real load + generation, offline chat in the reader). Desktop run with a real small GGUF passed; Java and JNI compile. Not built or run with the NDK or on a phone here.
- [x] 12 rule tests; browser run with real test files covered queue limit, speed/ETA, pause/resume by Range (identical bytes), cancel, bad checksum, reload, offline view, delete.
- [x] Owner added R2 S3 keys as secrets; live authenticated R2 listing works. Bucket is empty.
- [ ] Waits on owner: real packages + catalogue in exai-maps; choice of GGUF models whose licence allows redistribution; phone test of Android 3.0.
- [ ] Not built: in-app offline map viewer and GPS routes (downloaded maps are stored, not displayed); Android background download service; native iOS.

# EX AI video from photos (Dec 24)
- [x] Photo attachments plus written motion prompts use the existing Video assistant and private playback.
- [x] 23 focused tests pass; 1280×1800 browser check covered photo picker, prompt plus attachment submission, progress and playback with controlled replies; independent review clean.
- [ ] Paid generation and physical-phone playback need an owner trial; no paid call is made here.

# EX AI video in chat (Dec 24)
- [x] Video assistant in the four-squares semicircle; explicit prompt submission creates a 5-second clip.
- [x] Private durable job tracking; one active video per account, no regeneration from polling or reopening; daily caps use the Admin switch and credit pause.
- [x] 29 focused tests pass; phone-sized and 1280×1800 browser checks exercised the real menu, prompt submission, progress and playback using controlled network replies and a local test clip; actual endpoint refused signed-out and cross-site requests. Independent review finding about stale job locks fixed and regression-tested.
- [ ] Not checked: paid model generation and playback on a physical Android/iPhone. No paid clip was generated in this turn.

# Real Moldova offline map package (Dec 24)
- [x] Delete only the confirmed 40-byte R2 test object.
- [x] Extracted and verified Moldova PMTiles (166,593,454 bytes; zoom 0–15), archive integrity and real Chisinau tile checked.
- [x] Delivered the real package ZIP with attribution and SHA-256 manifest in Files.
- [ ] R2 upload blocked: the available agent upload tool accepts at most 32 MiB; package is 166.6 MB. Owner can upload extracted PMTiles through Cloudflare dashboard into existing exai-maps; no public access changes approved.
- [ ] Other countries wait for the owner’s successful Moldova test; offline routing and app integration are separate, not included in this basemap package request.

# EX AI travel map (Dec 22)
- [x] Destination cards, optional current location or typed departure, in-app Google Maps with start/end and route, estimated driving distance/time and short-trip walking time.
- [x] Connected Google Maps; bounded authenticated requests; real route failures remain unavailable rather than falsely reporting no road; location remains optional and is not stored.
- [x] Android EX AI source supports foreground location permission for its own HTTPS host; no background tracking.
- [ ] Requires owner check: map rendering in preview/published app, physical-phone location permissions, and compiling/installing the updated Android project. Google Maps rendering cannot be verified in the sandbox.

# EX AI: messages, own admin, documents, music (Dec 22)
- [x] "Scrie-ne" window (feedback / problem), stored, e-mailed to the owner; Admin EX AI at /admin/exai (messages, accounts, services).
- [x] PDF, Word, Excel, PowerPoint documents with preview, editing and download; 30-second songs on tap (ElevenLabs).
- [x] Checked in a phone-sized browser with a temporary account (deleted): message sent and owner e-mail logged as sent, all four formats built, a real PDF card opened, a real 30-second song composed and played; 34 rule tests pass. Not checked: the Admin EX AI page signed in as the owner, downloads inside the Android app, a real phone.
- [ ] Not built: 3D models, shopping with prices; e-mail from the owner's own domain (needs a domain); the same cards inside EX AI in EX GAMING.

# EX AI app like the game chat (Dec 22)
- [x] Google-account EX AI page redrawn like the game chat: idea cards, + (Cameră/Poze/Fișiere), photo and file analysis, pictures made in chat, Imagini, copy/like, pin/rename/archive/search, floating voice and translator buttons; Android 2.3 with camera/photo/file pickers.
- [x] Checked in a phone-sized browser with a temporary account (photo read, like, pin, reload, delete); 6 rule tests pass; Android debug build and lint pass. Not checked: a real phone, the camera/file pickers inside the APK, picture creation (no paid picture was made), real Google sign-in.
- [ ] Still game-only: EX Search, code-locked chats, pictures/YouTube/searches inside a voice call, small floating call, YouTube favourites.

# Translator connection by code (Dec 22)
- [x] Six-digit code on the language screen (app and account-free page), join page exgame.app/traducator/cod, host sees the join, both in headphones mode.
- [x] 22 tests pass; two simulated phones connected by code in the browser. Not checked: real spoken translation on two phones with Bluetooth headphones (the test environment closes voice calls), and the in-app button with a signed-in account.

# Simple translator (Dec 22)
- [x] Upper/lower language arcs, middle water effect, smooth finger-follow rotation, simple Începe button and voice enabled on every start.
- [x] 15 focused tests and phone/desktop browser checks pass; actual spoken translation and physical-phone smoothness not tested.

# Flame wardrobe wheel (Dec 15)
- [x] Hexagon wheel at entry (owner's picture): clothes for the flame, coins, 110/572 💎, 999 never; free daily, then 10 and 100 💎 with SKIP; equip screen, 360° turn, wardrobe on the flame page, Admin chances.
- [x] Owner confirmed: the flame restarts once per account.
- [x] Owner confirmed: F coins in the six spare cells.
- [x] Diamonds stay off until Admin activates each tier and supplies its remaining prize count; 20 focused tests pass, real Admin save checked with a temporary admin at 0% test chance, then restored off/zero and removed.
- [x] 999 💎 has the same Admin switch, remaining count and chance controls, initially off/zero/0%; 20 focused tests pass and the real Admin save was checked at 0% then restored, with temporary admin access removed.
- [x] Owner replaced clothes-over-animation: the flame is animated only when bare; dressed it is a still pose picked from the circles (hat pictures hide the fire). Full outfit has 4 poses; other garment sets only greet until the owner approves drawing the rest.

# Fast entry, cleaning page, Android 2.5 (Dec 14)
- [x] Start shows only EX GAME and the bar; Android launch has no logo; entry screens use the performance engine; Curăță memoria once a day and in Settings; Android Studio 2.5 and BlueStacks 2.5-pc archives saved.
- [ ] Not checked: entry screens and the cleaning page as a signed-in player, real phones/BlueStacks frame rates, and compiling the Android project (no Android tools here).

# Daily entry spin (Dec 13)
- [x] Crystal no-win card and separate identical-looking neighbours before/after inserting the real result; 8 rule tests pass, RO/RU phone-sized browser checks pass with a temporary account; owner's no-win demo reset, previous diamonds/paid spin untouched. Not checked on a physical phone.
- [x] Entry reel after the owner's picture, RO/RU; 0/1/5/10 💎 or footballer box; once per day; optional 100 💎 second spin with SKIP; chances and on/off in Admin.
- [x] 14 rule and database tests pass; phone-sized run with a simulated account covered spin, prize, paid offer, box opening, equip and closing in RO and RU. No real account or physical phone checked.
- [x] Owner confirmed real free-licence footballer photos.

# Extreme difficulty for six new games (Dec 12)
- [x] Version new starts without changing existing attempts or prizes; stored default covers direct starts too.
- [x] Harder Runner, Flame Jump, Penguin Dash, Dragon Swing, Puzzle and solo Diamond Racing; DEMO untouched.
- [x] 112 focused simulation/replay/reward/version tests passed across the final runs; actual caller-owned starts checked for all six with a temporary player. Full real-player win rates and physical-phone play were not measured.

# EX DRAGON SWING difficulty (Dec 12)
- [x] Hard rules with shorter reach, more mines, faster unstable crystals and reduced fury; preserve prize and original session replays.
- [x] 39 simulation/reward/explanation tests pass; real start with temporary player confirmed negative hard seed, input and 3D rendering, no page errors. No physical-phone difficulty check.

# Smooth games on slower phones (Dec 12)
- [x] Replaced the water drops' full-scene transmission pass with a lightweight translucent material; rules, controls, scoring and prizes are unchanged.
- [x] Flame Jump, Penguin Dash and Dragon Swing now cap high-DPI rendering at 1.5x and lower only rendering resolution after sustained slow frames; 50 focused tests pass.
- [x] Same signed-in phone-sized scene with eight water drops at 3x device density: about 6 fps before and 60 fps after, zero page errors; visual checked. Actual play in all three games kept controls and simulation running with no page errors; physical phones not tested.

# EX AI voice internet searches in the web window (Dec 11)
- [x] Photographs and short answers with sources asked for by voice open in the web window and are saved in the chat; 3 rule tests and a panel test pass; photo search exercised on real searches (BMW M5, a Russian film title); phone-sized render of the real window checked for photos and an answer card.
- [ ] Not checked: a real spoken search and the paid internet answer (no paid call was made). Photos come from the public encyclopedia library, not Google Images.

# EX AI voice memory and small call (Dec 11)
- [x] Voice started in a saved conversation receives its recent messages (own, unlocked only) and opens by continuing, not greeting; four rule tests pass and the read was exercised on the real database (owner gets the messages, another player and a code-locked chat get none).
- [x] The call lives above the pages: a down-arrow makes it a floating button, it keeps running across the app and reopens on tap; the chat shows spoken words live until they are stored. Panel test passes; phone-sized signed-in check confirmed the launcher, the voice page on top, hiding under the chat panel and no button outside EX AI.
- [ ] Not checked: a real spoken call (no paid call was opened), so remembering, live text and the small call were not heard end to end; whether a phone keeps the call alive with the app in the background.

# EX AI Neural Voice Pro (Dec 11)
- [x] Dark neon voice page after the owner's picture: three round glass buttons (microphone, centre Stop square, red right button) joined by a live light web with rings; states for connecting, listening, thinking, speaking, muted and Stop. Five panel tests pass (mute, Stop closes the page, red exit button, no hidden call, credit pause). Browser check at phone size with test tones confirmed the lights follow microphone and AI loudness, mute hides microphone energy, Stop fades everything, 60 frames per second.
- [x] Owner chose: the right red button leaves the voice page like Stop; the provisional AI-sound switch was removed and the exit is covered by a panel test.
- [ ] Not checked: a real spoken conversation (paid voice stays paused by the owner) and real iPhone/Android phones.
- [ ] Not built: starting images/documents by voice with a background task queue — voice only talks today, and Stop leaves text-chat work running.

# Shared video author appearance (Dec 11)
- [x] Original author’s round profile photo and name over the shared video, no separate box; shared private/clan component checked in an isolated 430×682 browser render. Two existing sharing tests pass. No real conversation or phone checked.

# Hold a finger → EX AI explains (Dec 11)
- [x] Holding a game in Jocuri or a button in the Home menu plays the EX AI intro (head, then wordmark to the right) and opens a chat showing the held picture and an app-written explanation in RO/RU for all 12 games and 8 menu buttons. Four rule tests pass; phone-sized signed-in check with a temporary player covered a game, a menu button, reuse of the same chat and that a normal tap still opens the game, with no page errors.
- [ ] Not built: holding inside a running game (touches there are the game's controls). Not checked: a real phone's long-press feel and vibration.

# EX AI own-message copy, likes and app knowledge (Dec 11)
- [x] Copy button under the player's own messages; heart beside Copiază on answers with a saved like and an app-written RO/RU thank-you. Four focused tests pass; the saving rule was exercised in the database (owner allowed, another player refused); phone-sized render of the real controls checked.
- [x] EX AI instructions now carry a full app guide and more in-app page buttons.
- [ ] Not checked: a real AI answer using the guide — answers stay paused by the owner's no-top-up choice, so no paid call was made.

# Unified voice send button (Dec 11)
- [x] Private, clan, open-KW and photo replies reuse VoiceRecorderBar; matched its send button to the text chat's round blue upward arrow without changing recording or sending rules.
- [x] Isolated browser check of the actual rendered controls at 430×682 confirms identical blue/white colours, upward arrow, round shape and 42px dimensions; eight focused tests pass. No real microphone or real-message delivery retested for this visual-only change.

# EX AI answer and copy button (Dec 11)
- [x] Identified exhausted included AI credit as the unavailable-answer cause; one real text answer succeeded before the owner's free-only choice. The follow-up image check was cancelled and image generation was not retested.
- [x] Owner chose no top-up spending: new answer/image gateway calls pause before creating a thread or saving a chargeable request; the clear RO message was verified in a signed-in phone-sized browser flow with no page errors.
- [x] Copy button under completed assistant answers, RO/RU feedback and phone clipboard fallback; 19 focused tests pass and a real answer was copied in the signed-in 430×682 browser check. Physical-phone clipboard not checked.

# EX RUNNER game (Dec 10)
- [x] New runner game in Jocuri with cover, one attempt per day, score replayed on the server, 110 diamonds at 10,000 points credited to the wallet. Rule and database tests pass; real signed-in phone-sized run with a temporary player checked play, crash, saved score and the daily wait.
- [ ] Not checked: touch feel and sound on a real phone. A program that plays perfectly could still win; Admin can switch the game to test mode.

# Voice messages in private chats (Dec 10)
- [x] Microphone replaces emoji in private conversations; record (tap or hold), bin, send; wave bubbles with play, jump, speed; conversation list shows the length. Nine rule/database tests pass; real two-account browser flow with a simulated microphone checked recording, cancel, saved sound, playback to the end, hold-to-send and the list preview with no page errors.
- [ ] Not checked: a real iPhone and Android microphone, and listening across the two (iPhone records MP4, older Android WebM). Clan, KW and support chats have no voice yet.

# EX AI music favorites (Dec 10)
- [x] Video hearts save/remove through the existing caller-owned music favorites, with RO/RU feedback and persistent state; no Google account connected.
- [x] 28 focused tests pass. Real temporary-account browser flow checked liking, reload, Music → Favorites and removal with no page errors; physical phone not checked.

# Private message ordering (Dec 10)
- [x] The conversation with the newest outgoing message appears first, including ahead of an older outgoing favorite; unread/favorite ordering remains for the rest. Seven focused tests pass; real signed-in phone-sized flow verified with three temporary players and no page errors.

# EX AI conversation menu (Dec 10)
- [x] Reference-style preview and vertical glass action menu; pin, rename, archive/restore, delete confirmation.
- [x] Six-digit code protection with server-verified access to messages, images and AI replies; session-bound unlock and five-attempt lockout tested.
- [x] Phone-sized browser check with temporary user: real preview, all actions, wrong/right code and denied streaming bypass; 13 focused tests pass. Physical phone not checked.

# White rounded style everywhere (Dec 10)
- [x] Whole app on white with rounded soft surfaces; winter mode set to Normal (hatted wordmark kept); games, FF SENSI, calls and full-screen video stay dark; back buttons round white; games page is a three-per-row tile grid; chat composer white with blue up-arrow send; EX AI no longer opens the keyboard on entry; composer re-measures on focus. Checked signed in at 430×932 with a temporary clanless player: Home, Jocuri, Turneu, Mesaje, Clanuri, Profil, Notificări, Magazin, EX AI, KW pages, Muzică, FF SENSI, wheel, settings, search. Not checked: an open private/clan conversation, the keyboard on a real phone, Admin.

# Soft pill Home redesign (Dec 10)
- [x] Header, bell, settings, bottom menu, prize text, Important notice and player search restyled without winter frames; KW request and KW search moved to their own pages with scan button. Signed-in 430×932 check with a temporary clanless player: Home, search window, KW search scan/result and KW request page open with no page errors.
- [x] Owner chose white surfaces (menu, search, cards) on the dark page.
- [ ] KW request form with a real clan member and physical phones not checked.

# Universal DPI / stable phone layout (Dec 10)
- [x] Dec 12: owner reported Android showing half the app until dragged. Android viewport tag now names width + scale with a self-check fallback; all phones outside 412–430 scaled (limits 120–6000). Emulated Chrome at 200–2400 px, landscape and iPhone: layout 412/430, no sideways offset. Android Studio 2.2 (build 13) zip delivered, not compiled this time.
- [ ] Owner publishes the site, then confirms on the real Android phone that the page sits centred; real WebView not tested here.
- [x] Site: phones outside 360–448 px short side get a proportionally scaled phone layout through an added viewport tag; text-size-adjust 100%; bottom menu hidden while the keyboard is up.
- [x] Android 2.1 (build 12): WebView honours the viewport scaling, text zoom pinned to 100. assembleDebug succeeded here (JDK 21, SDK 35).
- [ ] Owner builds the signed Release APK, publishes it in Admin and tries Smallest width / text size / keyboard on a real phone; installed 1.9 apps keep the old behaviour until then.
- [ ] General performance pass (jank, memory, image loading) not done; needs the owner to name the slow screens.

# FF SENSI movable skull + opening clip (Dec 10)
- [x] Skull floats on the right, draggable with saved spot; opening plays the owner's FREE FIRE clip (cropped to logo, background keyed to black, 2x sharpened, preloaded as blob; tap skips; owner confirmed using the clip as supplied). 430×932 signed-in check: default right, drag + reload keeps spot, clip fully buffered and playing from blob, panel after clip, tap skip, no page errors. Physical Android not tested.

# FF SENSI crystal skull entry (Dec 10)
- [x] Replaced only the FF SENSI top booster target with the supplied skull artwork, crystal rim and shine; Settings keeps its red target. Signed-in 430×932 browser check confirmed artwork loading, on-screen placement, panel opening, activation switching and closing without page errors; physical Android not tested.

# Admin-published Android update choice (Dec 9)
- [x] Installed apps read only the Admin release; the update screen opens the localized public download page and offers Mai târziu for a newer Admin build. Ten rule tests passed; phone-sized Android simulation verified the update/version, dismissal to usable sign-in, reload reminder and https://exgame.app/descarca destination with no GitHub request or page errors. Physical Android not tested.

# Global wheel reset and Telegram announcement (Dec 9)
- [x] Cleared waiting time for 16 wheel players; verified none still waiting immediately afterward. All 14 Telegram announcements confirmed sent by the existing delivery worker. Results and pending gifts preserved; player 2980299428 still has the unclaimed 572-diamond gift and can now spin.

# Wheel gift for player 2980299428 (Dec 9)
- [x] Scheduled and read back the owner's selected 572-diamond gift for player 2980299428; still unclaimed after the owner's global reset, which makes the player eligible now. Existing winnings unchanged; did not spin on the player's behalf.

# On-screen skull button for Sensy Booster (Dec 8)
- [x] Android 1.6 (build 7): round bubble with the supplied skull picture stays above other apps; tap opens lock/unlock, target on/off, open settings, remove; draggable, position saved. Kotlin compiles against Android 14 classes; new project archive v9 delivered.
- [x] Owner supplied APK 1.6 (build 7); package and certificate match public 1.5, so in-place installation is compatible. Both download pages, metadata and `/Exgame.apk` now use its versioned CDN pointer; publication requested Dec 9.
- [ ] Owner checks the skull bubble, camera, microphone and calls on a real phone; not exercised here.

# All won diamonds and vouchers in the wallet (Dec 8)
- [x] Live data checked: all pending eligible game/activity diamonds already banked, robot voucher present in the caller-scoped wallet projection. Added an explicit automatic-saving explanation and voucher count in RO/RU; vouchers remain vouchers, DEMO and already delivered prizes do not create spendable diamonds. All 63 wallet regression tests pass, including simultaneous diamond/activity/voucher wins and repeat reads without duplicate credit. Physical-phone display not checked.

# New menu artwork and Android installer (Dec 8)
- [x] Use the two supplied neon pictures unchanged for Magazin and Gaming in the Home semicircular menu.
- [x] Verified uploaded APK 1.5 (build 6), its different Android Debug signature, native features and intact CDN download; both RO/RU routes and `/Exgame.apk` use it. Builds below 6 now receive the reinstall prompt. Publishing requested for exgame.app; deployment may still be running.

# Home semicircular menu (Dec 8)
- [x] One four-squares floating button with cycling hint; overlay semicircle with Magazin, Gaming, FF Sensitivity, Calendar, Postări, Portofel, YouTube Music; auto-turn 3 s, swipe with inertia, neon light, original sounds with a Settings switch, first-open guide. Shop/Gaming banners, old floating buttons, wallet button in Jocuri and music button in Postări removed. Phone-sized check with a simulated signed-in player: all seven open their targets, guide stays dismissed after reload, outside tap and X close, scroll unchanged. Sounds not heard (no audio in the check); not tried on a real phone.
- [x] Guides: calendar, calendar↔flame, post intro and feed swipe now save on Am înțeles; winners/shop walkthroughs save on Continuă.

# EX SENSY BOOSTER PRO (Dec 8)
- [x] Red-target round button at the top of Settings and in FF SENSI; black/neon-red panel with switch, movable/lockable floating button, size, transparency, Sensitivity X/Y, Drag Power, Max Drag Limit line, Drag Angle, Smoothness; autosaved per player. Seven rule tests pass; phone-sized check with a temporary player: move, lock, 150 px drag at 200% stops at limit 60, values restored after reload from Settings.
- [x] Android: Kotlin plugin + overlay service (marker above other apps, lock/stop in notification), manifest permissions, version 1.5 (build 6). Display-only: no touch changes inside Free Fire.
- [ ] Needs a real-phone test of installer 1.5. It is Android-Debug-signed, so 1.4 must be uninstalled first; future in-place updates must use the same debug key.

# Automatic FF SENSI phone detection (Dec 8)
- [x] Added the top detection button and RO/RU GO window; confirmed Android/browser hardware facts fill and autosave the current profile, while FPS/touch and unknown values stay manual. Twenty tests pass; phone-sized RO/RU flows, persistence, centered opening and web build checked. Native Android compilation succeeds and installer 1.5 contains PhoneInfo; physical-phone detection remains unverified.

# Games: visible robot moves and faster exits (Dec 1)
- [x] Draughts: every move slides, captured pieces fade, last move is outlined; the robot pauses like a person and shows capture chains one jump at a time (practice and prize matches). Board animation checked in a browser on a temporary page (removed); the two robot screens were not opened signed in.
- [x] Exits: games list preloaded while a game is open, robot match closes in the background, online draughts exit makes one fewer wait, list snow starts after the page shows. Not timed on a real phone.
- [ ] Not done: no separate game server connected (not needed for current games; only a real-time online shooter would need a paid one).

# Media on separate services (owner's decision Dec 1)
- [x] Credentials saved; sign-in verified (ping 200). Asset listing, deletion and settings reads are allowed.
- [ ] BLOCKED on the owner: the saved key is refused for uploads (403 missing permission `create`) and for consumption figures (403 missing permission `read` on usage). Needs a key with full access (or a verified account), then re-run Admin → Performanță → Cloudinary → Verifică.
- [x] Chat videos (private and clan, up to 100 MB, mp4/mov/webm) work now on the private Lovable Cloud chat storage; move them with the other chat files once Cloudinary uploads are allowed. Database rules tested (clan path accepted/refused, permissions); a real phone upload between two accounts was not exercised.
- [ ] After uploads work: direct signed browser uploads; private chat photos+videos as authenticated assets with permission-checked expiring links; posts in a separate folder with CDN thumbnails/compression/progressive video; copy the 6 chat files and 9 post files (270 MB), verify each, keep originals; test upload/view/delete; Admin consumption figures.
- [x] Signed-out account scanner no longer signs uploaded private photos (catalog portraits only); test added.
- [x] Admin → Performanță shows a Cloudinary check (sign-in, upload, usage permissions; consumption when readable). Server check run against the real account; panel not opened in a browser (Admin sits behind the owner's code).

# Full technical audit (Dec 1)
- [x] Hidden fault fixed: the hourly clan check was cut off by the scheduler after about 5 s on every run for at least 2 days (two clans unchecked since Nov 26/29); each run now does a bounded slice (2 oldest clans + 4 players, more players while under 2 s). Needs publishing; not yet observed on the live schedule.
- [x] Load on Mini, read-only, 12 s stages, 0 failures in 128,162 requests: 100 users page 1,732 req/s p95 115 ms, data 860 req/s p95 153 ms; 250 users page 3,176 / 190 ms, data 901 / 325 ms; 500 users page 2,775 / 314 ms, data 869 / 768 ms. Data reads plateau near 870-900 req/s. 1,000+ not tested; writes, sign-in, live chat and calls not load tested.
- [x] Signed-out probes: private tables return nothing, private functions refused, scheduled jobs refuse calls without their secret, storage lists nothing, wrong password refused. Approved clans' full rows (leader id, note, announcement) and clan/game counts are readable without an account.
- [ ] Deep scan: 24 findings (1 high: signed-out account scan returns a registered player's private photo link for any ID). Needs the owner's decisions; nothing changed yet.
- [ ] Not tested: Admin screens behind the owner's code, registration, real two-account chat and calls, phones. Database and sign-in logs only exist since the 07:10 resize.

# Full infrastructure pass (Dec 1)
- [x] Database: 80 access rules now evaluate the caller once per query (self-checked for identical meaning, 90 rules before and after), 37 remaining foreign keys indexed (0 left), internal trigger functions no longer callable from outside. No data changed.
- [x] Background requests: idle call check 2.5 s -> live updates + 15 s visible-tab fallback (2.5 s only during a call); draughts invitation check 5 s -> 15 s outside games, refreshed by the notification signal. Estimated from code, not measured: about 47 -> 19 background requests per idle player per minute. Needs publishing; calls and invitations were not exercised between two real accounts.
- [x] Verified, unchanged: Inngest endpoint refuses unsigned calls (401) and today's three greeting photos are ready; Telegram 113 sent / 1 failed and phone alerts 67 sent in 24 h; database on Mini at 51% memory, 17 of 60 connections, so Redis/Upstash is not needed. 754 of 754 tests pass.
- [ ] Open: first page is slow for real visitors (7 days, 75th percentile: first paint 3.1 s, main content 6.4 s, tap response 0.6 s, server answer 1.6 s) and needs profiling on a real phone; Free Fire provider failed 333 of 604 calls in 24 h (statistics need a key with access); 9 tables have overlapping access rules left as they are; deep security scan still running; load test not repeated on Mini.

# Stabilization follow-up (owner's list)
- [x] Free Fire: 311 of the 335 failures were a wasted first call to the player's own region (404) before the SG cluster answered; lookups now ask SG first for EU/RU/CIS (verified live: one successful call, no 404). 404 is logged as not_found. Remaining: career statistics return 403 from the provider for the current key — owner must supply a key/plan with statistics.
- [x] Telegram: the 30 "waiting" rows were Nov 18 game promos left claimed after an interrupted run with all 5 attempts used; they are now closed as failed (not sent late). Send-start marker prevents resends after interruption; unstarted items return to the queue. Database behaviour live and tested; the job's time budget/marker code needs publishing.
- [x] Limits exercised in the running app: scan 12/min, Telegram reset 3 per ID and 5 per network /10 min, admin reset 6/10 min, support and reset code attempts 8/10 min; chat 40/min by database test. Support photo limit not exercised (would create a real ticket).
- [x] Gaming-guide tests repaired (missing query provider in the test); 754 of 754 tests pass.
- [x] Performance screen checked in a real browser with real data through a temporary superadmin test account on a temporary page (both removed), not through the owner's code-protected Admin; clipped cards fixed.
- [x] Staged read-only load: 100 users 264 req/s and 250 users 318 req/s with 0 failures (p95 1.3–2.0 s at 250). The 500/1000 stage overloaded the data service: results lost and the live app's data calls timed out for roughly ten minutes before recovering. No higher stage was repeated. Capacity above ~250 simultaneous needs a larger database instance (paid, owner's decision) and should be tested off-peak.
- [x] Published on the owner's approval; repeated the read-only stages on exgame.app for 15 s each with automatic stop at 3% failures: 100 users page 1,540 req/s p95 154 ms, data call 559 req/s p95 434 ms; 250 users page 3,165 req/s p95 194 ms, data call 452 req/s p95 2,176 ms; 0 failures in 88,880 requests. Data calls are the limit at 250 on the smallest database size; stages above 250 were not run on the live site. Sign-in and message sending were not load tested.

# Backend performance and monitoring
- [x] 19 indexes for message, friendship, notification, KW, social, delivery and API-log filters/foreign keys; bounded previously unlimited admin/ranking lists. No data deleted, design unchanged. API log top-50 now uses its index (11.7 ms measured).
- [x] Browser-measured latency/error monitoring batched per minute; Admin → Performanță shows database health, connected players and peak, response times (avg/95%/max), errors, provider failures and queue depth. Summary read verified with a temporary superadmin against the real database; the Admin screen itself sits behind the owner's entry code and was verified only by a render test.
- [x] Rate limiting confirmed by the user: account scan 12/min (13th refused in the running app), reset requests and code attempts, support codes/photos, chat 40 messages/min per player. Sign-in itself is handled by the auth service's own limits.
- [x] Live site channel reloads after reconnecting; settings polling 15 s → 60 s fallback.
- [x] Load test on exgame.app (300 requests each): page 144 req/s at 60 concurrent, p95 785 ms, 0 failures; database call 250 req/s, p95 314 ms, 0 failures. Redis/Upstash judged unnecessary at 83 MB / 22 of 60 connections / 100% memory reads.
- [ ] Not changed: the minute reminder job (19 ms per run) and game-visibility polling stay as they are; Free Fire provider failures (335 of 602 calls in 24 h) need a working provider key. Publish to apply monitoring and limits on exgame.app.

# Varied Telegram greetings
- [x] One fresh shared JPEG for each morning/afternoon/evening greeting, using Inngest signed hourly dispatch at 09:00/14:00/21:00 Chisinau, private storage and database single-flight/idempotency. Telegram waits for ready images; failed/paused/late photos never trigger repeated inference. Circuit breaker and owner resume appear in Admin → Notifications. Three real AI photos generated/stored/read back and inspected; 20 tests pass, unsigned execution denied, stable dev workflow successfully registered. Admin active status checked with a temporary administrator, not the owner; no real Telegram greeting sent. Publish to use the new delivery code on exgame.app.
- [x] Rotate 12 morning and 7 daytime/evening RO/RU Telegram wishes by queued Chisinau date, with 3 rotating app-owned morning photographs; schedules, authorization and other alerts remain unchanged. All 15 targeted tests pass and build OK; public photo download verified. No real Telegram message sent; published delivery requires publication.

# Direct profile spotlight guide
- [x] Help now sits at the right edge of the own-profile clan bar, without the extra row below the profile.
- [x] Original avatar square and background control are spotlighted on a dimmed page; other clicks/keyboard navigation are blocked. Picker cancellation preserves progress; only confirmed selections or a confirmed personal-photo save advance the guide.
- [x] Temporary signed-in player verified actual catalog avatar/background saves, photo upload, cancellation, blocked unrelated actions, focus trapping, reload completion and replay. Checked 430×932, 430×351 and desktop; eight targeted tests pass and build OK. No physical phone tested; real player profiles unchanged.

# Wallet search and profile personalization guides
- [x] Player search shares a row with Back; list close/clear X removed. Existing totals and profile returns unchanged.
- [x] First-visit, replayable RO/RU own-profile guide explains personal uploads/catalog avatars and catalog backgrounds; both catalog shortcuts work. Background assumed pending clarification.
- [x] Temporary signed-in player verified both guide stages/catalogs, dismissal after reload/manual replay, loaded player list, real Dorin search result, shared profile open/return and wallet Back; aligned controls/no X/no overflow at 320/390px and desktop. 53 wallet tests pass; build OK. No actual photo/background changed; physical phone unverified.

# EX COMBAT 3D source integration
- [x] Preserved original Last Zone route/game and an inspected CDN-backed source backup; its administrator-hidden setting remains false. EX COMBAT is a separate visible combat-3d entry following the latest request to add it to Gaming.
- [x] Preserved real MIT source and reused camera/input/locomotion/movement/hitboxes/muzzle/impact/bone-mount modules; documented provenance. User has no licensed models; installed CC0 clothed Swat/Soldier GLBs with 24 native clips and Kenney weapons/crates. Stylized humans, not photorealistic textured bodies; unverified Barcelo/Mixamo/Sketchfab bytes are not distributed.
- [x] Actual 1 VS 1 training arena, ammunition, reload, HP/damage, temporary EX walls, rounds, native skeletal locomotion, shoulder aim, jump/crouch, weapon swap, explicit saved HUD drag/size/opacity, separate X/Y sensitivity and Low/Medium/High controls. Jump/crouch use articulated joint adaptation, not authored matching CC0 clips. Original complete material studio/catalog is preserved but not integrated or verified.
- [x] Existing EX authentication/profile/clan/logo and caller-bound friend projection reused; Notifications/Messages retain existing KW paths. No fake teammate, matchmaker, new accounts, online score/prize writes or wallet changes.
- [x] 21 targeted tests pass and build OK. Temporary signed-in player verified START, actual W movement, held FIRE consuming rounds, one EX wall, jump, HUD save, stay/exit, female swap, portrait gate, desktop layout and return removing the canvas, with no page errors. Inspected screenshots; real-scene catalog capture. After static geometry batching: 62 lobby/85 match draws, ~27K/~43K triangles; not real-device FPS. Complete unseeded victory, subjective sound/touch feel and every equipment setting not verified.
- [ ] Competitive online remains explicitly unavailable: requires separately deployed authoritative gameplay service; Cloud lobby/broadcast is not a trusted precision-combat server. No external deployment supplied.
- [ ] Original full FBX/material-studio feature parity and photorealistic male/female fidelity: blocked by missing legally redistributable matching assets; retained source and legal stylized alternative are not a complete upstream migration.
- [ ] Physical Android APK/GPU/audio/multitouch verification: blocked by no connected phone; test /gaming/combat-3d in the EX GAMING APK after publication. No new APK built or automatic publication.

# Five post-reload server-function failures
- [x] Read the five modules, shared SSR/request/auth/query/startup boundaries and inspected cross-app callers: Home/Tournament/Profile/Clans/search/friends, notification inbox/badges, DM/clan/KW chat and rooms, games/return, social/music/sharing, shop/wallet/admin/recovery. Read-only agents additionally inspected delivery/job/callback and corresponding repository RPC boundaries. This is a targeted loading audit, not certification of every transitive engine, admin handler, public endpoint or external delivery; uninspected internals are not passes.
- [x] Exact 01:53:24–01:53:32 errors follow the 01:53:13 SSR reload and match aborted sockets, with no resolver/transform stack. Fresh authenticated generated calls for all five return 200; private room snapshot/history/re-entry/reload/exit verified with a temporary account. Original transient pre-handler cause remains unproven; the legacy h3 response flag is not evidence that modern srvx handlers did not run. Fresh preview works; no restart/cache/dependency/permission change made.
- [x] Fixed demonstrated error-to-absence paths in media/identity/relationship/liked-post/notification/unread/checkout reads; media retry is bounded, path-keyed and read-only, and rejected in-flight loads are not cached. Failed read receipts do not optimistically clear notifications. Confirmed winner/room/return/wallet/list snapshots survive background failures with retry; game controls block stale moves. Injected room read failures preserve lobby and Home return, then recover the same room without replaying actions. Tests and current compilation checked; paid/sent/refunded/closed real records, role rules, settings and example data untouched. No external delivery executed.

# Repeated Home server-function loading failures
- [x] Exact report coincides with 01:30:14 SSR reload and 01:30:27 aborted sockets; no resolver/transform exception identifies the original pre-handler cause. Signed-in temporary-player myDraughts/refreshMyFf and sibling calls return 200; DEMO room/history/Home/re-entry/reload/exit passes. Profile refresh reaches its no-ID guard; actual game-provider identity refresh is not claimed.
- [x] Corrected demonstrated recovery defects: rejected entry imports retry; auth snapshots commit atomically and initial failures expose retry; shared/Admin/room reads throw rather than save absence; chat history errors do not clear messages, remove pagination or mark unread history read; social/media/music failures expose recovery; read failures gate pending supplier, clan verification, phone-call details and signed payment validation. Backend role checks, visibility/settings and settled real records remain unchanged.
- [x] Temporary read failures reproduced in-browser, followed by successful Home recovery; account initial-read failure → retry → signed-in Home confirmed. Rule/security regressions and current compilation checked. No genuine delivery/payment sent. Shared wrappers and identified read/error paths audited across Home/auth, tournament/clans, profiles, notifications, messages/KW/DM, games/rooms, social/music, shop/wallet/admin and job/callback entry points; this is not a full audit of every transitive engine/action or external receipt.

# Free robot victory voucher
- [x] Server-owned legal moves and version/owner-locked settlement award one weekly voucher per eligible verified human victory; loss/draw/exit do not debit diamonds. Local training is separate; code 55 is blocked during all server robot matches.
- [x] Real/test selection is saveable and Real enabled for the free robot voucher; visibility, program, attempt limits and existing rewards remain unchanged. Result, wallet and administrator identify the voucher, never bank/advertise its legacy numeric value as diamonds.
- [x] Rule/security regressions pass. Temporary authenticated player made a legal initial move and received the real robot reply, reloaded the same match, and won through a legal capture from an explicitly seeded test endgame; one voucher read back in wallet/admin after reload, zero diamond totals. Replay/stay/exit and RO/RU phone layouts checked; admin saves Real successfully and delivery confirmation names the voucher. No actual voucher/diamond delivery, full unseeded win or physical-phone performance claimed; web changes require publication.

# Shared server-function failures
- [x] Inspected SQLite daemon logs, server wrapper, global request/auth/CSRF middleware and all four function modules. No transform exception is present; logs show aborted startup requests. The original pre-handler 500s were not reproduced, so no speculative application, dependency, permission or setting changes were made.
- [x] Authenticated temporary-player checks returned HTTP 200 for telegramStatus, voiceAction poll, myDraughts and readDraughts. Real UI DEMO room creation → Home bubble → same-room return → reload → explicit exit passed; Home and room screenshots inspected at 430×673/844×390. No page or server-error websocket events; current build OK; 78 existing targeted tests pass. Temporary room/participation records removed; no real messages, alerts, payouts or completed records changed. Checked as a temporary player, not the owner; physical phones and original transient startup failure remain unverified.
- [x] Shared rule audit: authenticated checks must load without blanking the app. Read Telegram Home/Settings status/link controls; app-wide voice polling, foreground/native call handling and caller-bound voice_session; app-wide draughts invitation history, game lobby, minimized-room heartbeat, private room access/chat and draughts_action/my_rooms; root error capture/recovery and related Telegram/Firebase delivery entrypoints. These use the expected generated calls or protected raw endpoints and satisfy the rule on inspected paths; background external deliveries were read, not sent. All content-route head metadata inspected and retained.

# On-screen draughts invitation decisions
- [x] One app-wide non-modal popup displays game artwork, room ID, opponent/spectator role and explicit Accept/Refuse actions, including game/robot screens. Refusal persists through caller-bound membership departure without closing an unaccepted room; all surfaces share five-second foreground history refresh. Withdrawable-diamond wagers and hidden online assistance remain disabled.
- [x] Fifty-four targeted tests pass; two temporary signed-in players verified player refusal→reload, fresh spectator accept→no Ready→Exit→fresh player accept→Ready, host closure→popup removed→own room creation. RO/RU checked at 320×740, 430×332, 844×390 and 1280×720 with no page errors; build OK. Temporary rooms/participation/friendship cleaned, no real prizes or notifications sent. Checked as test players, not the owner; physical-phone testing and publication remain unverified.

# Draughts invitations and room recovery
- [x] Plus sends a black-seat invitation; eye sends spectator-only invitation. Caller-bound acceptance locks the room/matchmaker, enforces two seats/30 spectators, cannot promote an accepted spectator, supports explicit re-invitation after leaving and rejects hidden/closed rooms. New own-history projection filters expired invites without granting private board/chat access.
- [x] Reproduced spectator leave→match duplicate membership primary key; matchmaking no longer selects any room with the caller's prior membership. Explicit departure is idempotent, does not refetch the now-forbidden old board, and preserves closed/finished room results. Closed-room screen gives a working return; private/inaccessible return bubbles are hidden.
- [x] Read/audited each rule surface: candidate plus/eye/profile, recipient popup, game-page invitation list and mode choice, lobby/readiness, match/accept/invite/leave/tick RPC, commit/RLS, own history, catalog direct entry, Home return bubble, root hosts and notification/background delivery paths. Popup/list role labels and mode-choice visibility corrected; catalog/shared gate, participant-only board/chat, move/clock rules follow the rule unchanged. Draughts does not enqueue phone/Telegram invitation jobs; existing unrelated jobs and settings unchanged.
- [x] 64 targeted tests pass. Two temporary signed-in accounts verified eye→spectator/no Ready→Exit→own room, plus→opponent→both Ready→START→server-confirmed move→resignation/result, mode-page invitation acceptance, host-close→closed notice→own room and Home without stale bubble/invite. Checked 430×332, 844×390 and 1280×720 screenshots; no page errors, build OK. Test identities/rooms/follow data removed; no real prizes or mass alerts sent. Tested as temporary players, not the owner; physical-phone play and publication remain unverified.

# Unified prize choices
- [x] Calendar/flame claims and real wheel/racing prize surfaces share save/withdraw choices and one persistent wallet host. Activity sources now join wallet/community totals; pending claims can be banked exactly once, review/delivery/rejection and supplier-managed sources cannot also be banked. Fixed packages/account confirmation unchanged; DEMO, piano vouchers and clan prize pools do not create individual diamonds.
- [x] Sixty-eight tests pass. Temporary signed-in account claimed the seven-day 110 reward through the flame, chose Extract, read back saved 110 with withdrawal disabled below 500, then saved a temporary wheel 500, confirmed its own test identity, requested 500 and reloaded with 110 available/500 pending/610 total. Zero queued Telegram deliveries or page errors; RO/RU at 430×932, 430×332, 320×740 and desktop checked. All fabricated test rewards/days/withdrawal records removed; no real prizes or mass alerts sent. Build OK; physical-phone delivery and publication remain unverified.

# Draughts full-screen match
- [x] Board uses the available landscape height/width; status stays beside players and the lobby header/Home/Back/footer are absent during active/completed matches. Only X remains at the top, with accessible RO/RU stay/leave confirmation. Existing admin practice lock remains discreet at bottom left, and lobby chat is unchanged. Free DEMO only: no invented diamond-loss warning, wallet/stake changes or prizes.
- [x] Forty-eight targeted tests pass. Two temporary signed-in players exchanged a server-confirmed move and verified stay/leave/resignation→opponent victory; robot actual move/reply and portrait gate passed. RO/RU checked at 430×332, 844×390, 932×430 and 1280×720; short-phone board is 314px square, Russian touch controls and exit work, zero page errors. Clock-only sample recorded zero board DOM mutations over 2.2 seconds; original clock intervals unchanged. Physical-phone performance remains unverified; checked as test accounts, not the owner; not published.

# Administrator robot assistance
- [x] Small lock shown only with existing superadmin role inside robot DEMO; code 55 activates recommended piece/destination highlights and notation, with server role/code/profile/visibility verification on every turn. No online-room IDs, persistent unlock, prizes, wallet changes or guaranteed-win claims.
- [x] Seventy targeted tests pass; temporary player verified ordinary-account hidden lock, temporary admin wrong-code denial→55→actual recommendation→move→robot reply→new hint, disable/reload relock and RO/RU at 430×332/844×390/desktop with no page errors. Temporary role removed; direct server call with 55 then returned forbidden. Build OK, screenshots inspected. Checked as a test account, not the owner; physical-phone interaction unverified; not published.

# Sign-in error and difficult draughts robot
- [x] Exact reported /auth URL returns HTTP 200, rendered ID/password fields and no page errors at 430×673; logs contain aborted startup requests during dependency optimization, not a reproducible transform fault. Read shared server/router/error layers, auth restoration/device login, Home redirect, registration and recovery; Home→login→registration→recovery renders normally. No auth/settings/permission/data edits or speculative dependency changes.
- [x] Free robot option before lobby and from an empty hosted online lobby; expert bounded worker search uses Russian legal moves, complete capture chains, promotion, mandatory capture and tactical horizon extensions. Local account/tab-scoped session and ten-minute clocks persist across Home/Back/reload, independent of online rooms, wallets and Telegram.
- [x] 75 targeted tests pass; temporary signed-in player made a real move and read back the worker reply, preserved the game through Home/reload, verified portrait block and RO/RU at 430×332, 844×390 and desktop. Local forced-win fixture verified human victory and replay; empty online lobby→robot→Back kept the identical online room, then explicitly left test room. Build OK, screenshots checked, no page errors. Tested as a temporary player, not the owner; physical-phone play and exact original startup fault remain unverified; not published.

# Wallet help and player winnings
- [x] Prominent blue help and gold players controls; full-screen guide opens automatically only until account/device acknowledgement, then manually. Full-screen searchable/paginated player totals and shared profiles retain Back/X and list state.
- [x] Authenticated non-banned identity/lifetime-winnings projection includes zero winners without exposing balances or withdrawal history; real source deduplication matches wallet totals. Fifty targeted tests pass; signed-in temporary player verified acknowledgement/reload/manual reopen, all 42 player rows, real fox1 101 and ITACHI 215 totals, profile Back/X, RO/RU and 320×740, 430×332, 430×932 and 1280×1800 views without page errors. Build OK; physical phones and currently unavailable provider statistics unverified. No prizes, withdrawals or alerts created; web changes require publishing.

# Won diamonds and Telegram withdrawals
- [x] Caller-bound full-history real diamond totals separate available, unsaved, reserved, delivered and supplier-managed amounts; no double-counting source orders, vouchers/DEMO excluded, existing banking and fixed withdrawal packages retained.
- [x] Confirmed admin withdrawal delivery atomically queues one RO/RU Telegram announcement per linked non-banned account; pending/rejected requests never broadcast, recipients/source rechecked before sending, private IDs/references excluded and disclosure shown before requesting.
- [x] Thirty-five targeted tests pass; signed-in temporary player read 1500 unsaved → bank 1500 → confirm own account → request 500 → reload 1000 balance/500 reserved/1500 total, zero Telegram queue rows for pending request and zero browser errors; inspected phone, short-phone and desktop. No real delivery or mass test broadcast; actual Telegram receipt/physical phones unverified, web delivery job requires publishing.

# Draughts room return
- [x] Home minimizes the existing room without leaving; fresh caller-scoped accepted live-room checks resume it on Draughts re-entry before showing mode choice. Explicit Exit retains departure/resignation; match clocks continue unchanged.
- [x] Root circular return button displays the draughts cover, supports drag without accidental entry and saves normalized position per account/device; resize keeps it in bounds. Existing room heartbeat preserves matchmaking; completed/left/hidden rooms do not expose a return action. No wallet/prize changes.
- [x] Temporary signed-in player created a room and verified Home → drag → same-room return → reload with saved position → catalog re-entry → portrait gate → short-landscape room → explicit Exit removes button, with zero page errors. Screenshots checked at 844×390, 430×932 and 430×332; 56 targeted tests and build OK. Physical-phone touch remains unverified; web changes require publishing.

# Administrator game hiding
- [x] Hide/Show saves only visibility immediately, with confirmed readback/error feedback; caller-keyed fail-closed schedules update the catalog/shared game gate within three seconds. All five game URLs and race-room entry are gated before engines/audio/participation mount; global invite popups and notification actions respect hidden games.
- [x] Common database availability, racing room/invite/start and draughts entry/invite guards reject hidden games; participation and scheduled reminders exclude them, and pending phone/Telegram promotions recheck visibility without suppressing earned prize/result deliveries. Existing settings, permissions and settled records unchanged.
- [x] Two signed-in temporary accounts verified Hide without Save → other player's card disappears → direct link blocked → Show restores for all five games, with administrator reload confirming persistence and zero page errors. Sixty-five targeted tests and build OK; all visibility values restored and temporary administrator role removed. Actual phone/Telegram receipt and physical phones unverified; web changes require publishing.

# Automatic real clan affiliation
- [x] Audited all six clans and 41 accounts (27 verified, 14 unavailable); no stale active affiliations or missing automatic memberships remain. Clan names/captains refreshed without deleting or suspending clans.
- [x] Existing/future members follow verified game guilds without acceptance; old member/captain authority and private profile access revoked. Real unregistered captain visible and profile opens; unavailable captain data is not presented as verified.
- [x] Six-concurrent leased checks, hourly background reconciliation and scoped clan writes preserve immediate counts. Authenticated mobile/desktop list → real captain → profile → roster verified with no page errors or overflow; rule/registration/navigation regressions tested.
- [ ] Complete the 14 unavailable Free Fire account checks and unavailable clan/weekly-score checks: blocked by provider errors; preserve last confirmed affiliation and retry automatically. Physical-phone performance and genuine in-game ownership transfers remain external-device/game checks.

# Piano re-entry melodies
- [x] Remember next melody per player on this device; re-entry advances, replay keeps current song, next-song selection updates the saved destination. Nine tests pass; signed-in browser verified Für Elise → Back/re-entry Oda Bucuriei → reload Marșul Turcesc without page errors. Prize/attempt rules unchanged; not published.

# Piano trophies and applause
- [x] Applause and brief celebration at three crowns, automatic harder trophy stage; retain existing single voucher milestone and replay/back controls.
- [x] Thirteen tests pass. Signed-in practice game reached three-crown celebration, continued automatically to score 140 / one trophy, retained trophy results and working Back; exactly one voucher request, 72 scheduled applause sources, no page errors. Physical-phone sound remains unverified; not published.

# Piano presentation and game announcements
- [x] Hide bottom navigation during piano; keep Back above result overlays and after replay. Signed-in phone test played/lost, replayed and returned to Gaming without page errors.
- [x] Replace catalog music icon with app-owned piano artwork and increase base speed and each crown's acceleration; 20 rule/announcement tests passed, cover loaded in browser.
- [x] Enable caller-bound piano player counts and Telegram game announcements with total distinct participation, piano artwork and exact destination; practice suppression and daily deduplication tested. Live practice readback: one participant, zero announcements. Physical Telegram receipt in real mode remains unverified; not published.

# Administrator game prize mode
- [x] Independent real/test selection per game, separate from unlimited attempts; database guards block slots/prizes/supplier orders/game Telegram fan-out, racing snapshots start eligibility, and RO/RU screens label practice honestly.
- [x] Signed-in temporary administrator saved Test, reloaded and read the selection, then restored Real; inspected desktop and phone without page errors. Database rule tests pass; existing manual wins retained, no real alerts/orders sent. Physical Telegram receipt and phone play remain unverified; not published.

# Racing button layout editor
- [x] After choosing a car, offer control customization or continue; drag, corner-resize/pinch, size/opacity sliders, explicit Save/Cancel/Reset and device-local layout; shared solo/DEMO driving controls and solo pause editor.
- [x] Seven tests and build OK; temporary signed-in player selected car, moved gas, saved 150% size, reopened and reloaded into working controls, then opened editor while paused. Inspected 844×390, 430×332 and 1280×720 without page errors; no authorized attempt or real prize created. Physical-phone pinch/feel and two-device DEMO readback remain unverified; not published.

# Racing automatic start, recovery traps and car selection
- [x] Automatic cinematic START without a tap; wooden center fences and grenade explosion/respawn with preserved diamond high-water mark.
- [x] Exactly two single-use recovery clocks (+2 seconds each), only after grenade damage; rotating two-car garage before solo entry and DEMO ready confirmation, same selected car in race.
- [x] 48 tests and build OK. Temporary signed-in player selected sedan, began one authorized attempt, decoded the full 1280×720 intro with sound unmuted and entered automatically with timer preserved. Phone/desktop garage, wooden fence, grenade/explosion and replacement sedan inspected; debug simulation verified first clock readback added two seconds. No finish prize or delivery created. Physical-phone feel/sound and two-device DEMO selection remain unverified; not published.
- [x] Original lightweight sculpted Coupe/Sedan models replace the old solo car, inspired by the photos, not exact BMW/Mercedes reproductions. No verifiably usable exact licensed model was found; exact fidelity needs original authorized GLBs.

# Racing flag intro and surprise fences
- [x] Replace the solo diamond intro with the existing flag marshal animated in a standalone video; no intro Skip, fade to a manual START before the timer/controls run.
- [x] Add unpredictable rising center fences with a bounded backward shove; permanently remove missed/passed diamonds without awarding them or allowing recollection.
- [x] 39 tests passed, build OK; logo-free 8.06s video frames inspected; signed-in 844×390 browser showed START waiting with timer 60. Browser START click/in-app video playback unconfirmed in headless Chromium; physical phone unverified.

# Music bubble sound
- [x] Fixed owned return-button hit testing: the bubble no longer mistakes its own control for an unrelated overlay. Ten tests and build OK; authenticated browser confirmed unmuted advancing playback on Home and Messages, same iframe on return to Music, and manual pause respected. Hidden/overlay/call pauses retained. Physical-phone check unverified; not published.

# Music search and community
- [x] Search beside Back, visible recent searches, Playlist/Favorites tabs; paginated aggregate of current favorites without player identities, combined with optional administrator playlist; recommendations from own recent query or favorite artist.
- [x] Eighteen tests and build OK; temporary signed-in player searched F.Charm Andra, saved favorite, read it in Favorites and community after reload, saw matching recommendations, and played official video at 0:03. Phone/desktop layout inspected; short-phone scrolling works. Temporary contribution removed. Not published.
- [x] App-owned suggestions play in the current page; YouTube iframe outbound links remain controlled by YouTube and cannot be safely intercepted. No promise of redirecting every embedded link, hidden playback, or detecting a musical genre beyond search/artist matching.

# Shared categorized settings
- [x] Shared settings on Home/Profile; language first, existing Telegram control and visibility next, histories adjacent, categorized account/privacy and logout last. Signed-in temporary account verified both menus, purchases, deletion Back to each origin and RO/RU at phone/desktop sizes; 18 tests passed, build OK. Telegram remains subject to the existing Free Fire ID eligibility, absent on this temporary account. Not published.

# Music EX GAMING sharing
- [x] Full-screen song picker matches reference search/cover/three-column recipient grid/colored platform footer, uses existing caller-scoped allowed-DM/clan writes and shows song cover cards in chats. Android manual intent targets the exact song with HTTPS browser fallback; native manifest/handler prepared. Fourteen tests and signed-in cover/player/picker checks passed with no page errors; Android button/fallback and short-phone footer verified. No recipient available on temporary account, so real send/readback is unverified. App-install detection is not reliable; Android launch needs a rebuilt APK and physical phone. No APK or iOS binary produced.
- [x] Song cover/title and EX GAMING link in share sheet; public per-song cover preview and exact-song navigation preserved through sign-in.
- [x] Twelve tests passed; signed-out public cover and SSR image tags, preserved song through sign-in, temporary signed-in exact-song iframe and share sheet cover/link verified without page errors or phone overflow. Physical Telegram/WhatsApp previews depend on their crawlers and publication; no actual message sent.

# Music reference layout
- [x] Heart opens a small confirmation window containing the exact song link and Add to Favorites; no fake conversion or download progress.
- [x] Temporary signed-in player confirmed exact link, saved favorite, automatic Favorites selection, persistence after reload, share picker and mobile/desktop controls; eight tests passed and build OK. Physical-phone playback unverified; not published.
- [x] Compact scrollable song rows, bottom playback controls, sharing links and automatic Favorites view after a successful save; keep official YouTube video visible.
- [ ] MP3 downloads, progress and independent/background playback await user-provided authorized audio source; no YouTube extraction or closed-app playback promised.

# Continuous flame playback
- [x] Joined existing character clips into one 52.33-second CDN video with 0.5-second blended transitions and a blended loop seam; one mounted looping video synchronizes RO/RU bubbles to playback without source swaps. Calendar rules unchanged. Blending briefly overlaps poses; it is not newly generated continuous motion.
- [x] Signed-in temporary player verified scene transition and loop wrap with same video element, zero reloads, advancing decoded frames, calendar pause/resume and reduced-motion fallback; no browser errors, 16 tests passed, build OK. Inspected phone screenshots and transition frames; no black/frozen runs detected. Physical-phone smoothness remains unverified; requires publishing.

# Real character flame motion
- [x] Generated and inspected three actual articulated character clips: 10.04-second walking/pickup/hand-held diamond/disappearance, 6.04-second jumping/dance and 6.04-second head/mouth/hand gestures. Integrated compressed square CDN clips, localized RO/RU bubbles and video-completion sequencing; removed whole-image transforms and fake gem overlays. Clips are silent, not spoken RO/RU audio; calendar rewards unchanged.
- [x] Temporary signed-in player verified advancing decoded 720px video, actual hand-held gem, scene rotation, calendar pause/resume, Russian through Settings and reduced-motion static fallback; 16 calendar tests passed and build OK. Desktop/phone/short-phone screenshots inspected; short screen scrolls. Physical-phone smoothness remains unverified; not published.

# Varied flame animations
- [x] Added eight rotating RO/RU speech scenes, leftward step-like motion, sparkling diamond lift/disappearance, dance/jump/peek/cheer using the existing image and waving clip; removed the fixed greeting. New generated clips could not be created because media credits were exhausted; limb-specific walking/pickup/head motion is approximated with whole-character animation, not newly animated footage.
- [x] Signed-in temporary player verified decoded advancing video, raised diamond then opacity zero, speech/scene rotation, calendar pause/resume, Russian via Settings and reduced-motion fallback with no page errors. Phone/short-phone/desktop screenshots inspected; short screen scrolls. Sixteen calendar tests passed, build OK; activity rewards unchanged. Not published; physical-phone performance unverified.

# Recovery code copy
- [x] Added official Telegram copy_text button carrying only the six-digit code, explicit in-app clipboard paste with manual fallback, RO/RU warnings (red in app; Telegram does not support red text), unchanged 60-second/device-binding checks. Seven tests passed and build OK; browser recovery fixture pasted six digits through the real clipboard and displayed the red warning without page errors. Physical Telegram copy-button delivery and phone clipboard permissions remain unverified; no real recovery message sent. Requires publishing.

# Fast clan counts
- [x] Saved verified counts use batched reads before separate account-only refresh; successful checks persist timestamps even when unchanged, visible leavers invalidate counts, and no false initial zero appears. Eleven tests passed, build OK; authenticated browser showed 3/1/1/4 and PRIME UP Membri (4), reload counts in 2.77s with no page errors. Real visitor clan-page vitals have only two readings (LCP p75 337ms), insufficient for a population speed claim; physical-phone latency remains unverified. Not published.

# Wheel spin error
- [x] Reproduced the exact error with an eligible temporary player; fixed the ambiguous prize-slot variable in migration 0083 without changing rewards, cooldowns or existing attempts. PostgreSQL regression reproduced the original failure, then recorded one 110-diamond win and blocked a duplicate for 24 hours; 17 tests passed, build OK. Signed-in browser START completed without error. No fake winner or Telegram alerts were created; temporary profile restored.

# Social share photo
- [x] Attach the actual photo/video frame and exact post/story link through supported phone sharing, with a visible preview and explicit link-only fallback; private storage stays private.
- [x] Three tests passed and build OK; signed-in sharing attached a 2920-byte JPEG and the exact post URL with no browser errors using a mounted image fixture and simulated native share. Existing video had no decoded video dimensions in Chromium, so its real frame and physical Instagram/Telegram rendering remain unverified; unsupported capture explicitly falls back to link-only sharing.

# Shared music playlist
- [x] Added a single-row shared playlist readable by every signed-in player and writable only by the administrator, accepting YouTube and YouTube Music playlist links, plus a Playlist tab with the shared tracks, per-player favorites and an administrator link field.
- [x] Temporary signed-in administrator pasted a YouTube Music link, twelve tracks appeared and played in the official visible player; after the administrator right was removed the same account still heard the playlist with no link field; Back reached the feed with no leftover player or console errors. Six music tests passed. Build check pending.
- [x] Administrator playlist is now optional: community favorites supply the playlist without requiring an administrator link.

# Music Back error
- [x] Reproduced a detached-player pause exception in a regression test, then guarded pause/destroy independently and removed remaining iframe children. Five tests passed; authenticated Back during loading and actual playback reached /stiri with zero YouTube iframes, error pages or browser errors. Build OK. Exact physical-iPhone failure is not independently reproduced; changes need publishing.

# Music page refinement
- [x] Remember recent searches/results per account on this device; show real YouTube thumbnails, all four requested recommendations and an in-page official player styled after the supplied reference.
- [x] Temporary authenticated player searched JONY Камин, reloaded results, saved/read back a favorite and played decoded video at 0:03; navigating to feed removed the iframe and returning retained searches. Phone/desktop screenshots inspected, no overflow or browser errors; four tests passed and build OK. Hidden/out-of-app YouTube playback is not supported; leaving the music page stops playback. Not published; physical-phone audio not verified.

# YouTube music
- [x] Added social music entry, authenticated YouTube gateway search, caller-owned cross-device favorites and root-mounted official visible player with pause/close; pause on hidden/covered player, calls, racing and sign-out. Secure connector app check HTTP 200; temporary signed-in player searched 15 real videos, saved favorites/read after reload, decoded official video and kept same iframe on feed. Phone/desktop screenshots inspected, three helper/RLS tests passed, build OK. Not published; physical-phone audio/background behavior not verified. YouTube forbids hidden/background playback; no audio extraction or locked-screen playback implemented.

# Game prize visibility and Telegram
- [x] Corrected manual-prize status, restored missing daily wheel slots and removed obsolete solo demo warnings; automatic supplier delivery remains off.
- [x] Snowflake and caller-owned prizes read recorded manual wins; authenticated phone/desktop checks showed RMD ITACHI's actual 106-diamond win. Added a racing snowflake and immediate list refresh; 47 targeted tests passed.
- [x] Existing Telegram queue contains seven sent entries for this winner; published JPEG returned 200 image/jpeg at 1200×630. No provider logs were available for the past hour and recipient viewing cannot be confirmed. No successful notifications resent; removed overlapping prize-card text. Web changes need publishing.

# Racing cinematic videos
- [x] Landscape videos generated and integrated with unchanged rewards/readiness and no automatic replay. Full race end-to-end verification remains unavailable; no real prize attempt consumed.
- [x] Filled the landscape viewport, removed sound control and enabled audible playback attempts with browser-blocked fallback. Real intro fixture decoded 1280×720 video, advanced with muted=false, displayed only SKIP and completed on skip; 31 racing tests passed. Physical-phone audible autoplay may still be restricted by the browser.

# Calendar flame page
- [x] Replaced rigid image wobble with a generated 6.04-second looping character jump/hand-wave video, blended background, fixed media dimensions, hidden-page/background pause and reduced-motion/image fallback. Signed-in player verified decoded advancing playback, calendar pause/flame resume, short-phone scrolling and static fallback; screenshots inspected and 16 targeted tests passed. Build OK; rewards unchanged, not published.
- [x] Added transparent animated flame mascot with greeting, two-second slide, server-provided consecutive-day count, two-way swipes, page dots and separately remembered swipe guide. Nineteen targeted tests passed; signed-in temporary player verified actual 0-day readback, automatic transition, both swipes, back, guide opt-out/reopen, mascot loading and phone/desktop screenshots. Reward/delivery rules unchanged; build OK. No video, publishing or APK changes.

# Activity calendar and Home buttons
- [x] Added server-timed 5-minute days from 18 November 2026, seven-day consecutive progress with missed-day reset and retained historical circles, one lifetime manual 110-diamond request and audited admin-only pending/review/delivered/rejected decisions. Registered accounts remain eligible during provider outages. No Nexus or supplier delivery path.
- [x] Added uploaded draggable calendar icon, remembered spotlight checkbox, full-screen scrollable months and seventh-day celebration/claim control. Both floating entries are Home-only; independent Settings switches from Home/Profile and background double-tap reveal/hide verified.
- [x] 24 targeted tests passed, including 12 database rules/security scenarios. Temporary signed-in player actually accumulated 300 foreground seconds, read back 1/7 and circled 18 November; drag, settings, double-tap, remembered guide and desktop/short-phone layouts verified. Build OK. Seven-day claim/admin decisions tested in isolated Postgres, not by fabricating real calendar days or delivering real diamonds. Human-attention/bot or multi-account detection is not guaranteed; no extra rate-limit system added without explicit agreement. Not published; no new APK.

# Shop recent transactions
- [x] Added shop snowflake opening caller-owned purchase history with Gaming-style spotlight, repeat switch and X guidance, separately remembered per account. Fifteen tests passed; temporary signed-in player verified Test/Live empty history and skip/repeat reload; payment/delivery code unchanged. No real transaction created for testing; not published.

# Purchase history
- [x] Added caller-owned Settings history, product snapshots, authorized private images, safe optional receipts, details and separate Test/Live lists. Existing transaction 2225608303 verified signed-in: paid, USD 0.84, delivery not applicable; missing image/method/receipt displayed honestly.
- [x] Added server-role-checked administrator search, UTC date/payment/delivery filters, paging, Realtime subscription and 15-second fallback refresh. Verified actual administrator transaction search/status filter, Live empty state and Russian at phone/desktop; a fresh incoming webhook while the screen is open was not exercised.
- [x] Preserved signature validation and added webhook write-error responses plus database-enforced Sandbox non-delivery. Thirteen tests passed (ownership/RLS/admin access, no player writes, Sandbox separation/non-delivery, safe receipt links, latest-first pages). Build OK; no Live activation or Nexus delivery code added. Changes are not yet published.

# Initial call permissions
- [x] Added microphone/camera permission welcome after signed-in entry and clan confirmation, actual OS-state switches in Settings and immediate test-capture release. Eight tests passed; authenticated phone-sized browser verified OS grants, remembered dismissal, Settings and revoked-permission updates; build OK. Browser permission confirmation was simulated by Chromium, not a physical phone prompt.
- [ ] Verify native permission prompts on a physical phone: needs a rebuilt APK with the new Kotlin permission methods and an Android device; no APK requested or produced here.

# App-wide real game clan display
- [x] Updated shared labels in messages/member lists, fresh profile affiliation and public links; preserved approvals, historic KW participants/results and private access. Thirty-five tests passed; authenticated phone-sized list → player profile → unregistered live guild details verified. Physical devices and every account individually are not verified; provider outages show unavailable rather than verified absence.

# KW closed-chat deletion
- [x] Added creator/leader-authorized closed-lobby message deletion, confirmation and request cancellation; deleted lobbies cannot reopen and accepted matches cannot be deleted. Ten tests passed; temporary authenticated creator verified close → keep → delete → Home. Database readback: cancelled request, deletion timestamp, zero messages. Private photo objects remain inaccessible after message removal; physical-phone verification not performed.

# KW member chat entry
- [x] Non-leader + opens the existing KW lobby directly; leader-only match acceptance and closed-chat controls unchanged. Five tests passed; temporary authenticated non-leader opened a live lobby via +, read existing messages and typed with the enabled composer. No test message sent to real players; physical-phone send remains unverified.

# Conversation-specific calls and missed-call alerts
- [x] Added caller-bound exact-peer history and defensive display filtering, unanswered cancellation/expiry → missed status, duplicate-safe recipient-only Telegram queue and send-time authorization. Twenty-six tests passed; two temporary authenticated players placed/cancelled a real call and read Apel pierdut in the recipient chat, with no history in another conversation. Build OK.
- [x] Prepare the browser ringtone on prior app gestures and automatically play on ringing; retained Android native notification sound and honest Safari recovery when autoplay is blocked.
- [ ] Verify actual Telegram receipt and automatic sound on physical phones: requires linked test Telegram account, publishing the updated delivery job and physical Android/iPhone devices. No new APK requested or produced.

# Complete Agora audio/video audit
- [x] Android 1.4 APK with Kotlin native calls: lock-screen ringing, Accept/Decline notification, native Agora voice/video, instant call push. Signed with the EX GAMING upload key. Two-phone test still needed; requires publishing the web changes.
- [ ] Confirm remote audio/video, physical ringtone/noise/output and locked-screen behavior: unavailable physical phones, sandbox Agora publishes but never receives remote media. Native Android/iOS call engine/service and OS credentials are not implemented; web wrapper cannot guarantee background calls.
- [x] Added secure video signaling, media-driven connection/duration, immediate capture cleanup, reconnect state, genuine camera/mic/noise/output controls, full-screen safe-area UI and minimization. Agora enters/publishes on both test accounts, but remote media remains unconfirmed.
- [x] Added participant-only history and recipient-rechecked Android call alerts with original ringtone/channel and short TTL. Nineteen tests passed; two temporary authenticated accounts verified audio/video incoming state, accept synchronization, decline, cancellation and history at phone/desktop. Native delivery and actual remote audio/video require physical-device/network verification.
- [x] Delivered exact audit report separating tested signaling/security from unverified remote media and native background requirements. No guaranteed browser locked-screen calling; current 45-second heartbeat timeout remains.

# Agora audio calls
- [x] Added secure two-person Agora calling in private conversations with supplied incoming/outgoing sound assets, accept/refuse/end, microphone mute, renewable participant-bound access and connection timeout. Thirteen targeted tests and build passed; two temporary authenticated players verified ringing, acceptance readback, decline and hangup at phone viewport; desktop screenshot inspected. Corrected Agora CommonJS token-builder import during real integration testing.
- [ ] Confirm actual two-way voice and physical-phone ringtone/microphone behavior: Agora HTTP requests succeeded but RTC did not reach remote audio in the sandbox before timeout; no working voice connection is claimed. Requires a successful real-device/network test. Incoming ringing requires the app/browser open; fully closed/background native calling and a new Android release are not included. Publish to deploy new Agora configuration and web controls.

# Social stories and posts
- [x] Matched KW lobby to private chat: shared Back, author names without side avatars, camera/gallery/progress and chat-only frame. Added expired-JWT-only renewal/retry without replaying ambiguous sends and accurate error feedback. Sixteen targeted tests passed; temporary authenticated player sent consecutive messages and photo, read back through UI at phone/short-phone/desktop. Original phone reconnect report could not be reproduced with valid session; physical iPhone still unverified.
- [x] Corrected competing viewport/intent playback, tall-preview thresholds, return-from-background recovery and story pointer capture; extended private signed-media lifetime without changing access. Eleven tests passed; authenticated feed/reel/story hold-release verified with an intercepted compatible portrait video. Actual uploaded MP4 decoding and physical-phone/network smoothness remain unverified; sandbox returned no decoded dimensions for the original source.
- [x] Matched all four post action icons at 26px; Telegram friend reposts include private photo/frame previews when available and direct post links. Seven tests passed; connected temporary-player repost/save/undo verified and screenshot inspected. Actual Telegram receipt and video-frame upload remain unverified: tested video returned zero decoded dimensions in sandbox, so unavailable captures fall back to text with the post link. Publish needed for live delivery changes.
- [x] Added camera-image browser decode fallback/JPEG support and real upload percentage overlay in private/clan chat, publishing only after storage success. Physical iPhone capture and real-account delivery remain unverified.
- [x] Open post comments in place, keeping the original video mounted and playing while typing; closing returns to the same playback position. Real-account phone verification remains unavailable without an intended-account session.
- [x] Shared capsule composer across private/clan/active-KW/lobby chat with visual-viewport keyboard positioning; removed KW seasonal frames. Service-only Telegram/Firebase chat queues recheck absence, unread private messages and recipient access, without inbox entries. Automated policy/access tests passed; real-account send/receive and physical keyboard/delivery remain unverified (no requesting-user session); isolated browser fixture could not mount the shared composer.
- [x] Aligned clan identity beside shared Back and matched private Back; replaced inbox message icons with archive/hide/favorite/report menus; settings opens archive with restore. Maximum three favorites enforced atomically; player/clan/private-message reports require reasons and administrator ban/defer sends reporter an inbox explanation. Eight database tests and isolated phone menu/edit/report fixtures passed; latest build OK and schema read back. Real-account archive/report/admin readback remains unverified: self-session mint has no matching account. Delete hides only the caller conversation, never the other player's history.
- [x] Uniformized clan/private chats: header tabs beside Back, full-screen clan chat, normal composer, gallery photos, names/time without message avatars, shared anchored reply/like/edit/delete menus. Ten access/notification regression tests passed; private-thread fixture verified menu/edit and short-phone composer. Real-account photo send/readback and physical gallery remain unverified: no requesting-user account session available.
- [x] Build the supplied movable circular entry, Instagram-like feed visible to all signed-in EX GAMING players, top-only publish chooser, photo/video upload, post-only descriptions, full-screen stories/posts/comments with X, likes/comments/reposts and friend-request/profile actions; preserve bottom navigation only on the feed and RO/RU text.
- [x] Add caller-owned private media, verified friendship-based inbox/Telegram/Firebase alerts for publication/reposts and owner alerts for likes; deduplicate notifications, prevent forged actors and implement deletion/reporting/blocking with administrator moderation.
- [x] Passed 15 helper/database/notification tests; isolated browser fixtures verified chooser → photo → publish, full-screen post/comments/story and X at 430×932, 430×332 and 1280×1800. Real signed-out /stiri → /auth checked. Database functions, story destinations and private bucket read back.
- [ ] Real-account publication/readback and Telegram/phone receipt need an intended-account session: self-session mint has no matching app account. Native gallery changes require an updated Android release and physical-device verification; no new APK was produced.

# Administrator notification links
- [x] Reproduced screenshot submission blocking for www.tiktok.com/@zara_ff180, then automatically completed HTTPS and removed browser URL-format blocking while retaining unsafe-scheme rejection. Exact screenshot input now passes and reaches the sender with the complete HTTPS URL; 26 tests passed and build OK. No global notification sent; real administrator session remains unavailable for live send/readback.
- [x] Added optional labeled HTTPS links to administrator announcements and Telegram buttons; phone alerts retain inbox navigation. Applied additive migration; 38 tests passed including exact inbox/Telegram fan-out, blocked users, unsafe links, role checks and service-only execution in isolated Postgres. Build OK. Real administrator send/readback and physical Telegram/phone receipt remain unverified: self-session mint has no matching app account; no mass test sends performed.

# Google Play listing and privacy
- [x] Delivered a 17-page Romanian Google Play A–Z guide in validated DOCX and rendered PDF; inspected every page and checked text bounds. Includes copy/paste descriptions, image mapping, declarations/data categories, private reviewer-access templates, actual closed-test/production questions and unresolved prerequisites. Live legal URLs returned 404; official current phone-app target requirement is API 36 while prior AAB targets 35. No release or settings changed and no user testing/compliance claimed.
- [x] Audited all 15 images directly from the delivered v2 ZIP against live official Google Play requirements: decoded every PNG, checked IHDR 8-bit RGB/RGBA encoding, dimensions, icon 1024 KB cap, aspect ratios and 5/4/4 category counts. All passed; no image replacements required. Inspected every image and prepared v3 with unchanged image hashes and per-file report. Clarified that the official article's 8 MB statement applies to XR, not a universal phone/tablet cap; no Play approval or physical Android check claimed.
- [x] Checked official Google Play preview-asset requirements and prepared v2 image pack: 512×512 RGBA icon under 1 MB, 1024×500 RGB feature graphic, five phone screenshots and four each for 7/10-inch tablet categories at 1080×1920 RGB. All 15 images inspected; recaptured initial loading overlays. Tablet images are actual web-wrapper UI at tablet viewports, not physical Android captures. Added upload mapping, accessibility text and device-specific requirement caveats; no app UI or Android release changed.
- [x] Prepared Romanian 64-character short / 1997-character full listing, five real-screen 1080×1920 graphics, EX icon 512×512, feature graphic 1024×500 and submission guide. Preserved unavailable rankings, DEMO and disabled payments; excluded private conversations and player lists.
- [x] Added public RO/RU privacy and manual deletion-request pages with settings links, accounts, Firebase, Telegram, analytics and storage disclosures using the owner-supplied EX GAMING / eugenpopa555@gmail.com contact. Public pages bypass sign-in only; account deletion is a manual request, not an automated operation.
- [x] Verified public page access, RO→RU controls, email request destination, no mobile/desktop overflow and preserved signed-out login; seven auth/language tests passed and latest build OK. All seven exported images inspected; package contents inspected before Files copy.
- [ ] Publish legal pages before using their URLs in Play Console; validate operator/legal details, retention and complete manual deletion process, Play data safety/UGC/prize eligibility, native icon alignment and current target API requirements. These depend on owner decisions, operational/legal review and a separate Android release; no new AAB or Play submission was requested here.

# Updated APK delivery
- [x] Built Android 1.3 test APK (versionCode 4), Android 7+/target 35, with App/Browser/Push plugins and hash-verified custom notification sound. V2 signature, ZIP CRC, HTTPS configuration and absence of private files verified; 22 regression tests passed. Publication requested and exgame.app served HTML with EX GAME startup. Certificate differs from prior APKs, requiring reinstall; original release key remains unavailable. Older unzip reports Android native alignment extra-field warnings, while Python ZIP CRC and apksigner verification pass.
- [ ] Verify launch, notification sound/vibration and update installation on a real phone: blocked by no connected Android device.

# App loading
- [x] Replaced the blank startup spinner with an SSR-visible EX GAME glow/energy screen, estimated 1–100% preparation and elapsed seconds. Five progress/entry tests passed; real signed-out startup → sign-in verified at 430×932, 430×332 and 1280×1800, no page errors and build OK. Completion waits for existing auth readiness; saved-account restoration and native phone launch were not exercised.

# Gaming winners and entry guidance
- [x] Centered snowflake/X guidance without arrows and the repeat-guide question/switch; repeat defaults off and persists per account/device after X. Four tests and browser fixtures at 430×932, 430×332 and 1280×1800 passed for X exit and skip/repeat reload; build OK. Real-account readback remains unavailable because self-session mint found no matching account; fixture-only hydration warnings reflect substituted browser auth, not a verified production session.
- [x] Full-screen snowflake lists wheel wins, saved DEMO versus winners/opponents and delivered DIAMOND rewards; private finish photos stay Telegram-only. Catalog entry highlights only the snowflake, guides X closing and stores a per-account/device direct-entry switch. Eighteen tests and populated browser fixtures at 430×932, 430×332 and 1280×1800 passed; build OK. Real-account UI readback is unverified because self-session mint found no matching account; solo local demo results have no stored history and are not invented.

# Scheduled gaming notifications
- [x] Added duplicate-safe wheel-ready alerts and daily RO/RU messages at 09:00/14:00/21:00 Europe/Chisinau through existing minute Telegram/Firebase jobs, three generated public illustrations and direct Gaming destinations. Nineteen tests passed including actual SQL in isolated Postgres; private grants/RLS readback, three image loads and unauthenticated endpoint rejection verified; build OK. Existing activity alerts preserved. Production sending needs publishing; real-device receipt remains unverified, and no mass test messages were sent.

# Single-use game prizes
- [x] Block repeated wheel submissions after a result and while eligibility is uncertain; database readback confirms unique source IDs and atomic pending/held → sending reservation. Tests cover concurrent processors and repeated runs without production orders. Real signed-in win → delivery remains unavailable without an intended-account session; real delivery activation is unchanged.

# Nexus fulfillment and restored sign-in
- [x] Added one authenticated sandbox trial per account below the wheel, targeting a fictitious 110-diamond result with a database-issued EX-TEST verification code and separate Nexus sandbox order. Atomic one-account creation/one-time claim, direct-write revocations and read-own policy keep normal spins, budget and reward activation untouched. Nineteen tests passed, grants read back and build OK; no user's trial consumed.
- [ ] User trial → code → authenticated UI readback awaits the user's sign-in and click on Încearcă testul. No active preview session is available; public wheel renders on 430px without errors. Verify the supplied code against its stored sandbox order before reporting that user's trial confirmed.
- [x] Verified the new encrypted test token on https://nexus-sandbox.amadeustech.dev (catalog HTTP 200), then exercised the shared order adapter against real sandbox responses: completed success, same order returned for duplicate external ID, rejected simulated failure without retry, and pending order reconciled to completed. No production orders sent; 16 reward/wheel tests passed and build OK.
- [ ] Activate only after authenticated EX reward enqueue/status readback: requesting-user session mint again failed (no matching auth account). User must sign in in the preview or identify the intended app account for approved session minting. Controls currently have no row, so both real games remain disabled; DIAMOND also needs independently verified winners. Sandbox adapter verification alone does not establish the full EX reward flow.
- [x] Restored ID/password entry and removed the visitor-auth administrator switch and write function; three session-entry tests passed, real signed-out Home redirects to /auth and build OK. Legacy setting no longer controls entry.
- [ ] Connect Nexus for shop orders and verified real game rewards, with EX GAMING-branded truthful delivery errors: API v3 documentation is accessible at https://nexus.amadeustech.dev/docs/api, NEXUS_API_TOKEN is stored encrypted, and the owner reports a successful sandbox order. Production delivery is not verified. Checkout remains disabled pending verified payment confirmation and duplicate-safe fulfillment.
- [ ] Enable automatic real game reward orders for the wheel and DIAMOND races only, funded by the owner's Nexus balance with free participation. Owner approved wheel prizes 110/572/1166/2398, DIAMOND prize 110 and combined USD 10/day cap. Delivery remains off: independently verified race results, processor/status reconciliation, sandbox end-to-end confirmation and region coverage remain incomplete.
- [x] Verified Nexus production catalog with the encrypted token using a read-only authenticated request (HTTP 200), without placing orders. CIS diamond SKUs are 110, 341, 572, 1166, 2398 and 6160; owner approved compatible wheel substitutions. No supplier funds consumed.
- [x] Added persistent owner-readable reward queue, atomic USD 10/day budget reservation, persistent 30 requests/minute coordinator, disabled reward controls in admin and server-only duplicate-safe order adapter. Fifteen rule tests pass; database tables confirmed present. Adapter is not wired to live sending; no real delivery claimed.
- [x] Verify sandbox supplier delivery through EX GAMING's shared order adapter using the separately saved test token and confirmed sandbox address; success, duplicate suppression, failure and pending reconciliation verified. Full authenticated reward enqueue remains a separate prerequisite; no production orders used for testing.
- [x] Connected the wheel's server-enqueued rewards to the authenticated minute processor, live price ceiling, verified Free Fire region and read-only order reconciliation; added owner-only reward statuses and administrator activation with a service-only delivery-verification prerequisite. Updated wheel amounts to 110/572/1166/2398, preserving probabilities. Nineteen tests passed; local processor returns 401 without authorization and 200/delivered:0 with authorization. Wheel rendered and visually inspected; no production orders sent.
- [ ] Complete authenticated end-to-end delivery verification: requesting-user session minting failed because no account matches the workspace email; sign in to the preview to supply the intended account. Live sending remains disabled until verified delivery, and DIAMOND independent race verification remains unfinished.

# Phone alert vibration and delivery speed
- [x] Add the uploaded notification sound amplified by 4 dB (measured peak -1 dB, no clipping), a new custom-sound vibrating channel and integrity-checked Android resource preparation for both local and release builds; real CDN download verified and 12 notification tests passed, build OK. Generated native WAV is created during APK preparation rather than committed.
- [ ] Hear the custom sound and vibration on a real phone: requires an updated APK containing the audio resource, published sending changes and notifications enabled; no connected Android device is available.
- [x] Configure a shared high-importance Android alert channel, default sound/vibration and bounded parallel sending without changing recipient checks; 12 tests passed, build OK, live processor returned 200/sent:0 and unauthenticated access returned 401. Four real registered devices and 40 sent entries read back; no test alerts sent to users.
- [ ] Verify phone vibration and actual delivery latency on a real Android device; no connected phone is available. Existing phone and Telegram schedules both run once per minute, so a scheduling wait of up to about 60 seconds remains.

# Clan browsing
- [x] Separate clan details from the Deschide member list and share square game-style member rows with the clan page; 23 tests passed for cross-clan projection, restricted data and shared profile opening. Real signed-in verification blocked because the requesting-user session could not be minted.

# Finish photos and Telegram versus cards
- [x] Fixed a first-won-HUD/next-frame race that skipped uploads: confirmation now starts before the capture effect. Telegram preparation and JPEG rendering require the actual private capture, with retry and no avatar fallback/cache. Nineteen tests passed; live local result endpoint returned 503/no-store for a real missing capture. Real two-phone upload/delivery remains blocked by unavailable requesting-user session and requires publishing; prior unsaved screenshots cannot be recovered.
- [x] Moved the flag marshal above and beside the cars in DIAMOND and DEMO; final 844×390 browser capture shows no overlap with any car.
- [x] Capture the actual finishing car in a gold-framed in-app photo; only the database-confirmed winner can attach the bounded private JPEG to the immutable rematch result.
- [x] Include the winner's real car photo, crown and all 2–6 participants in the Telegram-only result card after the room finishes; accepted-member delivery authorization and private storage remain enforced. Actual 1200×630 JPEGs with two and five pilots rendered and were visually checked.
- [x] Database/bucket readback, temporary-row cleanup, real game finish capture, build and all 206 tests passed. Temporary public-result fixtures were removed; the private test upload contains only synthetic game imagery.
- [ ] Verify real Telegram delivery after a finished 2–6-player race: requires publishing this version and linked Telegram accounts on a real race; no real bot message was sent during testing.

# Russian draughts and free-prize wallet
- [x] Matched supplied race-lobby header, framed cover/rules, two-seat panel, spectator tab, beveled actions, Clan/friends + Global invitation sidebar and dimmed left chat with labeled Send. Pre-lobby DEMO choice works; real-value diamond wagers remain unavailable. Signed-in 844×390 and 430×332 screenshots checked; two players joined after selection, started, exchanged moves/chat, reloaded successfully and confirmed abandonment winner. Portrait stays gated; 30 rule/database tests and build OK. Physical phones and real-value mode not enabled.
- [x] Landscape-only Russian draughts, exactly two authenticated seats, matchmaking, spectator-only invitations, shared room chat and versioned server move validation/history.
- [x] Guided wallet beside winners, fixed packages 500/1000/1500/2000/2500/6000, own-account confirmation and administrator manual queue. Existing undelivered free wheel/racing diamond prizes can be banked; piano vouchers remain separate. No opponent stakes or deposits.
- [x] 42 rule/database/clan regression tests pass; two temporary authenticated players joined the same room, confirmed readiness, started, read each other's real moves and chat, and resignation awarded the remaining player. Portrait gate and landscape board/chat screenshots checked; build OK. No real diamond delivery or wager created.
- [ ] Real withdrawal delivery/admin handoff and physical-phone play remain unverified: require earned prizes, the administrator's session and connected phones. Spectator authorization was tested in the database, not with a third physical device; not published.

# Racing start ceremony and DEMO readiness
- [x] Added the supplied flag marshal to DIAMOND and DEMO, one aligned starting row, no starting gantry, readable overhead EX FINISH, per-car camera presentation and one marshal wave before controls/timer start. Browser screenshots at 844×390 verified all stages and the finish banner.
- [x] Require every accepted DEMO pilot, including the host, to confirm ready before START; roster/seat/departure/rematch changes clear confirmations and the caller-bound database function rejects unconfirmed starts. Shared server timestamps include every car plus the marshal.
- [x] Verified locked controls during the ceremony and running controls afterward, aligned grids, migration readback, typecheck, build and all 201 tests.
- [ ] Verify DEMO readiness/start synchronization between two real phones: blocked because no requesting-user session can be minted and no two connected devices are available; sign in on both devices and confirm both pilots before START.

# Tournament redesign
- [x] Restore automatic online players in race invitations → Global without searching, refresh every 15 seconds, preserve name/UID search and pilot/spectator invites. Per-tab caller-bound leases renew while visible and expire after 90 seconds; database grants and host-only projection verified. Seventeen regression tests and build passed; public sign-in renders without runtime errors.
- [ ] Verify Global online → invitation between two real connected players: blocked because requesting-user session minting found no matching account; UI flow verified with populated automated fixtures only.
## New Year decorations
- [x] Applied one straight thin 16px pine branch with twelve small twinkling lights, snow and icy glow across shared pages, login, Tournament, messages, shop, Gaming, KW room and Admin, plus the own-clan bar without an ice frame. Public pages passed geometry/control checks at 430px, short phone and desktop with no overflow or browser errors; authenticated KW-room visuals remain unverified without a session.
- [x] Santa hat remains on the winter EX GAMING wordmark throughout the app, including Home; only the twinkling garland is restricted to /auth. Phone browser verification passed on login and a public non-login header with no runtime errors; authenticated Home uses the same shared wordmark and no-garland branch.
- [x] Wrapped slim pine strands and twinkling multicolor lights around the login header's top and bottom edges, without downward hanging or blocked controls. Settings open/close and 24 lights/two strands passed at 320px, 430px, short phone and desktop; no runtime errors.
- [x] Replaced the shared winter header's icy rim with the same top-and-bottom light garland on login and Home; shared header background no longer carries the winter ice surface. Search and settings open/close passed on login and a public non-login header at 320px, 430px, short phone and desktop with no runtime errors; Home uses this same shared branch.
- [x] Removed the top garland/lights completely; only the bottom strand remains on login and Home. One strand, twelve lights and working search/settings passed at 320px, 430px, short phone and desktop with no runtime errors.
## App-wide winter appearance
- [x] Added global Admin Iarnă/Normal switch with superadmin-verified writes and public-read site setting; all winter CSS scoped, seasonal images and snowfall/music unmounted in Normal, neutral shop/game/search/bell alternatives retain functions. Winter remains enabled. 32 rule/regression tests passed and both seasons verified with browser-local setting responses at 320/430/1280px.
- [x] Enlarged KW request card padding to 24px and disclosure interiors to at least 64px with readable 24px arrows and wrapping header actions. Isolated populated KW disclosure and real shop selection, wheel and auth checked in both seasons; build OK.
- [ ] Verify authenticated Admin switch → saved setting → another player's Home: blocked by unavailable requesting-user session (self mint found no matching account). Global season was not changed for testing; populated KW was checked as a production-style fixture only.
- [x] Clip Home prize and KW pictures and shading inside the ice perimeter; remove the backing surface and plain border outside the artwork. Visual frame verification uses isolated production styling; populated Home remains unavailable without the requesting-user session.
- [x] Settings language selector, search sign-in action and internal KW actions/own-war link/formats/fields now use rounded snowy rims and scoped crystal-blue colors; added snowy top-header edge. Real Settings RO→RU→RO and close passed at 320/430/1280px, header and isolated KW controls visually checked with no overflow. Populated Home/KW remains blocked by unavailable requesting-user session; no requests sent or access rules changed.
- [x] Own game header extends through page gutters and non-KW profiles no longer have a width cap; snowy inner search field, transparent icon-only search action and icy bell added. Signed-out search dialog opened at 320/430/1280px; isolated profile measured exactly screen-wide and inner controls visually checked. Build OK; populated authenticated profile/search and unread bell remain unverified without requesting-user session.
- [x] Refined the own-clan bar to natural content height with one straight thin lighted pine branch only along its upper edge, no surrounding ice frame, 16px bottom clearance and preserved tournament scroll space. Real authenticated own-clan verification remains blocked by unavailable requesting-user session (self mint found no account).
- [x] Thickened static Home/KW panel frames to 16px and shared panels/navigation to 12px; added full snowy search rim and hidden underlying outlines. Real Settings open/close passed at 430px, 320px and desktop; isolated shared-frame rendering verified without horizontal overflow. Populated authenticated Home/KW remains blocked by no requesting-user session; no game data changed.
- [x] Apply shared ice/snow surfaces to navigation, search, chat, KW, Telegram prompts and settings without changing behavior.
- [x] Settings open/close and search checked at 430px, 320px and desktop; no browser errors, centered settings preserved, build OK.
- [ ] Verify populated authenticated Home, chat, KW and Telegram prompts: blocked by no requesting-user session; automatic session minting previously found no matching account. No real messages, requests or notifications were sent for testing.
## Current winter presentation
- [x] Extend package ice frames to the outer edges and add snowy crystalline plus artwork; package selection verified at 430px and 320px, prices and disabled checkout unchanged.
- [x] Shrink Home controller inside the unchanged frame; artwork composition verified at 430px and 320px (authenticated Home remains unavailable without a requesting-user session).
## Winter Gaming
- [x] Notifications: accepting a DEMO invitation clears only that room's unread badge and enters through client navigation; „Citește tot” updates only the caller's notifications with immediate cache updates and RO/RU feedback; cache rules and page actions tested.
- [x] Telegram-only DEMO result cards: immutable per-rematch snapshots, linked accepted-member queue rechecks, RO/RU winner/loser captions and pure-JS 1200×630 JPEGs with real player photos, winner crown and loser labels; no in-app result notification or button. Six targeted tests plus the full 173-test suite passed; a real two-player fixture returned JPEG 200, invalid ID 404 and temporary rows were removed. Actual bot delivery still awaits a real finished race and the existing connected-Telegram device check.
- [x] DEMO room: every participant can return to the lobby while a race continues; the host can end it and START again. Shared player profiles open from seats, spectators, invites and chat authors; the KW-style left chat drawer has accepted-member-only server-verified writes and an unread circle. Twenty-eight targeted tests passed; isolated 844×390 browser checks opened profiles, sent a message, returned from a race and restored START with no page errors. Real two-account delivery remains covered by the existing signed-in device check.
- [x] Fixed DEMO mode-button overflow, removed the versus progress flag and bottom app navigation, strengthened pedal pointer handling, and separated the six starting-grid positions so simultaneous racers no longer spawn into repeated collisions. Twenty-two rule tests and two touch-control tests passed; phone-sized visual checks and signed-out navigation verification passed. A real two-phone race remains unverified without an authenticated session.
- [x] Remembered the explicit steering choice between races and reloads, with a change-controls action; added three dotted visual cards (arrows, transparent crystalline snowflake wheel, animated tilting phone) and enforced minimum 100 collected diamonds at the finish for a nonzero demo result, with 89 awarding zero in clear RO/RU copy. Nineteen rule tests passed; selection/reload persistence and complete compact layout verified at 844×390 and 430×332 without browser errors. Signed-in START and physical tilt remain device checks.
- [x] Enlarge catalog cards and reserve a separate player-count/share row above Play; use existing snowy crystal artwork for the share control, with game rules and counts unchanged.
- [x] Corrected keyboard/touch screen steering, disabled stale frustum culling for all six colliding rivals, and added three CC0 skyscraper models in culled city districts on both sides through beyond the finish. Fifteen racing rules plus four catalog tests and typecheck pass; rendered checks show visible rivals after steering and continuous city near the finish with no runtime/asset errors. Real-phone feel and GPU smoothness remain unverified.
- [x] Removed the rotation arrow/ring and kept only the glowing animated phone above the text; portrait/landscape screenshots, six visible moving rival cars, pause/resume and 13 rule tests passed without runtime or asset errors. Driving used the dev simulation hook because requesting-user session mint failed; authenticated START and real-phone smoothness/sound remain unverified.
- [x] Added optimized CC0 snowy cabins with lit windows, six dense detailed spruces across the MEDIUM course, textured snow, metallic player paint and instanced rival rendering. No verified redistributable realistic BMW was found, so the existing unbranded sport car remains without false BMW branding. MEDIUM browser measurements: 33 calls/95,983 triangles near start and 51 calls/84,557 triangles near the second village; 17 tests and rendered driving checks passed. Real-device GPU smoothness remains unverified.
- [x] Added EX Diamond Racing below the wheel: 60-second landscape 3D race, six bots, collisions, 100 demo diamonds, tactile controls, pause/settings, RO/RU and no real fulfillment. Thirteen rule tests plus browser driving/pause/expiry/catalog checks pass; CC0 assets load without errors.
- [ ] Verify real signed-in START, physical multi-touch, frame rate, speakers and real-GPU appearance: blocked by no requesting-user session and no connected phone/GPU/speakers; browser fixture driving and software-WebGL rendering passed instead.
- [x] Turned Gaming into an expandable game catalog with a centered square lucky-wheel card, an exact cover captured from the real wheel and a snowy JOACĂ/ИГРАТЬ action beneath it; the original wheel now has its own page, preserved sign-in destination and Back to catalog. Thirteen targeted tests passed; RO/RU navigation, square geometry, short-phone reachability and desktop layout passed without browser errors.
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

# Telegram password recovery
- [x] Added previously-linked Telegram-only hashed codes, server-enforced 60-second expiry/resend, atomic consumption and five-attempt limit; preserved administrator-assisted recovery and added current-superadmin-only Telegram alerts with Admin link.
- [x] Ten recovery/Telegram tests passed and build OK. Mobile unlinked-account path sends no code; browser admin-assisted request persisted, approved code changed the temporary account password and success appeared. Administrator alert recorded as sent. Temporary rows removed. Real linked-player Telegram code receipt/input remains unverified because no separate test Telegram account is linked; automatic ID login cannot be tested with the minted user's non-player email.
- [x] Persistent music dock: one root-mounted YouTube player, full-width on /muzica and a visible circular bubble elsewhere; bubble tap returns to /muzica, same iframe survives navigation (no reload), hidden/covered or calls still pause. Playwright verified bubble on /stiri, identical iframe element, tap returns to /muzica, no page errors; 14 music tests passed, build OK. Not published; physical-phone audio unverified.
- [x] Added user song "Я тону в твоих глазах" to EX Piano Tiles (CDN asset + backing track; verified the MP3 loads and plays during the round)

# Download page discovery (Dec 7)
- [x] Public download metadata and router-derived sitemap checked: Android APK downloaded in browser, RO/RU labels work, only /descarca included, 8 tests pass.
- [x] exgame.app ownership verified and property added; verification and sitemap published, sitemap submitted and downloaded by Google with 0 errors. URL Inspection reports /descarca unknown to Google; indexing awaits Google crawling, not guaranteed.
- [x] Owner reports Google still shows other apps for `exgame.app/descarca`: added a visible signed-out crawl path to /descarca and explicit APK download/install structured data. Browser navigation, canonical/noindex state, APK target, 8 sitemap tests, build and basic security checks pass. Search Console confirms the root is submitted/indexed, but /descarca is not yet returned by site search; ranking/indexing timing remains Google-controlled.
- [ ] Publish requested; verify the new download link and structured data on exgame.app after deployment finishes.

# Approved security repairs (Dec 7)
- [x] Recovery requires pre-linked Telegram proof; legacy admin approval/support code consumption blocked in database and app, no account/password rows altered.
- [x] Browser racing scores cannot create prizes; new attempts advertise practice even on real schedules, prior prizes/wallets untouched.
- [x] 12 focused tests pass (admin-secret rejection, Telegram single-use/expiry/attempts, support block, forged racing scores, prior balances). Browser verified Telegram/support controls; basic scan reports no issues. Only the two approved findings marked fixed.
- [x] Full project test run completed: 149 files / 801 tests passed. Source/UI updates need publishing; database protections already active. Real Telegram receipt/password reset and physical-phone race were not exercised.
- Android 1.8 (build 9) sent by the owner on Dec 9 is NOT published: it adds an accessibility service that sends automatic swipes into the game (not in this project, against the booster rule). Page stays on 1.6 until the owner decides or sends a build without it.
- Admin APK upload built and checked with a test admin (Dec 9); goes live on exgame.app after publishing. The owner's own account has not tried it yet.

## Dame: acces la barele telefonului și ieșire
- [x] Damele nu mai cer fullscreen; Ieși jos într-o bandă rezervată în robot, antrenament și DEMO, iar X din rezultat are 44px și loc separat sub conținut. Cont temporar: două mărimi de telefon orizontal, rezultat simulat, Rămân/Părăsește și revenire verticală verificate; 7 teste trec, build OK. Barele Android pe un telefon real nu au fost verificate.

- [x] Decor cristalin static și simboluri căsuță/întoarcere/ușă pentru comenzile de dame; cont temporar: simboluri, suprafețe de 44px, ieșire pe două ecrane orizontale și X din rezultat verificate. Acțiunile și premiile rămân neschimbate; Android real neverificat.

## EX AI
- [x] Buton EX AI (logoul trimis) în meniul cu pătrățele; pagină albă de chat cu conversații salvate, + Cameră/Poze/Fișiere, analiză de poze, imagini generate în chat, galerie, fixare/ștergere, X de ieșire și microfon separat pentru voce. Probat cu cont temporar pe 430×932: mesaj, poză analizată, imagine generată, reîncărcare, meniu stânga, ștergere, intrare din meniu.
- [x] Limite confirmate de proprietar (Dec 10): 2 imagini pe zi; mesaje 300 pe zi ca plafon de siguranță.

## Game difficulty check (Dec 11)
- [x] Real results checked: EX PENGUIN DASH was the most-won skill game (6 of 20 finished runs reached 15,000). Made harder in its rules only (speed, earlier full difficulty, tighter rows, fewer hearts); goal/prize unchanged. 16 tests pass; simulated players of average reaction win about 3x less often. Not played by hand on a phone; takes effect after publishing.

## EX AI voce naturală (Dec 11)
- [x] Conversație vocală în EX AI: buton cu undă audio, voce masculină calmă, RO/RU, captions, mute și oprire imediată la Stop/ieșire; pauza AI aleasă de proprietar este păstrată.
- [x] 46 de teste EX AI, typecheck și build OK; buton verificat pe telefon cu cont temporar, fără conexiune vocală sau cost în pauza de credit.
- [x] Buton plutitor de cristal cu patru linii negre: tragere oriunde pe ecran, fără pornire accidentală a apelului, poziție salvată și limitată la ecran. Patru teste UI trec; tragere reală în browser la 430×700, efect de cristal și poziție după reload verificate, fără erori. Telefon fizic neverificat.
- [x] Comutator persistent în Admin pentru pauza de credite EX AI, comun pentru mesaje, imagini și voce; doar superadmin verificat, audit și fail-closed la erori. 29 de teste trec; probă reală cu administrator temporar: activare/dezactivare, salvare după reload și refuz după retragerea rolului. Pauza a rămas activă; mesaj real oprit înainte de generare, zero apeluri AI plătite.
- [ ] Conversație audio reală pe telefon/preview/publicat: blocată de pauza de credit aleasă de proprietar; niciun apel plătit nu a fost pornit.
- [x] Neural Voice 4.0 (Dec 11): plasma orb with hanging web drawn live, word pulses/waves/sparks/holographic shapes driven by the real EX AI voice level, tap switches visual/conversation views, spoken turns saved into the EX AI chat, Exit ends only the voice. 13 tests pass; effects probed in a browser with a synthetic speech signal at 430x820 and 430x560 (61 fps). Real spoken call still unverified (credit pause).
- [ ] Voice cannot start chat tasks (pictures, web search) by itself; the owner's 'task continues after Exit' applies today only to work started in the text chat.
- [x] Poze create în timpul conversației vocale EX AI: fereastră de pânze în mijloc, poza apare acolo, atingere = descărcare, apelul continuă; salvată în chat și Imagini, aceeași limită de 2/zi și pauza din Admin. Teste și probă vizuală pe telefon trecute; generare reală neverificată (pauza de credit activă).
- [x] Solo EX DIAMOND RACING pays again from a server replay of the recorded race (racing_sessions, settle_racing); 100–160 diamonds go to the wallet, once per 24 h. Browser check: recorded frames replay bit-identically, a won race credited 103 to a temporary player's wallet, a too-fast race paid nothing. One missed win of today (Minato) credited 100 by hand; the other eleven players of today did not finish with 100+. Not played on a real phone.
- [x] EX Search (Dec 11): left swipe on EX AI opens the neon search page (owner's picture, EX SEARCH logo); internet pages via the connected Exa service, photos, YouTube, own shortcuts, voice search, photo to EX AI. Browser check at 430x860 with a test player: swipe opens/closes, 10 internet pages, 18 photos, 12 videos, shortcut saved/deleted. Not checked on a real phone: spoken search and finger swipe.
- [x] Dec 12: games follow the screen up to 144 Hz. Score games keep 60 rule steps a second and blend only the picture; Android asks for the fastest display mode up to 144 Hz. Android Studio 2.3 (build 14) delivered, not compiled here; real 120/144 Hz phone not measured.
- [x] Dec 12: app feedback. Entry window from the owner's picture blocks the app until a message is sent (once per round, fail-open), Settings rows, star review after games (3-day wait), Admin list with copy and "ask everyone again". Browser-checked with a test player: gate, send, reload, Settings window, review. Not exercised: Admin list on screen, review prompt after a real game, photo attach ("+") not built.
- [x] Dec 12: Android app hides the phone status bar (shows briefly on swipe down). Android Studio 2.4 (build 15) zip delivered; not compiled here, not seen on a real phone, camera-notch phones unchecked.
- [x] Dec 12: feedback page uses one pale-violet background with blended artwork; Admin messages refresh automatically and manually. Browser checked with a temporary administrator: real player message visible, test submission received, copy all verified. Real Android not checked.
- [x] Dec 12: feedback frame slices blend together beneath the composer, removing separate blend boundaries; empty/expanded windows checked in RO and RU with a temporary player. Physical phone unchecked.
- [x] Dec 12: separate computer (BlueStacks) Android project 2.4-pc: upright phone window, wide only for sideways games, 240 Hz ceiling, no live blur, no update prompt. Not compiled here, not run in BlueStacks.
- [x] Dec 12: computer build also holds always-on decorative glows/shines still (site-side, no new APK). Not measured in BlueStacks.
- [x] Dec 12: Admin upload recognises the -pc installer and keeps it in its own slot; download page shows a BlueStacks button when one is published. No real APK uploaded in the check.

## Temporary password on the player's screen
- [ ] After the backend maintenance (15 Dec, ~15:00 UTC): check the box on the sign-in screen with a real offer and refresh the generated database types, then drop the `OfferRpc` cast in `temp-password-offer.functions.ts`.
- [ ] E-mail copy of the temporary password: waits on the owner linking exgame.app for e-mails; then add the e-mail field to the box and the send.

## EX DRAGON SWING — slightly easier (Dec 15)
- [x] New server-issued version 3 slightly extends rope reach, protection, cracked-crystal hold time and fury; retains two hearts, target and prize. Older attempts replay unchanged. 36 focused tests pass; physical-phone difficulty not measured.
- [x] EX DRAGON SWING: lacăt cu codul 55 doar pentru proprietar — jocul joacă singur, câștigul real (210 💎) intră în portofel și nu apare la ceilalți jucători.

## Key chest and card album (Dec 16)
- [x] Daily key chest at entry (free, then 40 and 100 F coins) drops one of 12 collectible cards; Album page on the Home circle; duplicates and rarity sets pay F coins; Admin block for chances; replay button restarts it. Browser-checked at 430x860 with a test player (entry chest, roll, reveal, album 1/12, paid chest 200→160 coins). Not seen: Home circle button, Admin block, set/album claims (database test only), real phone.
- [x] Owner's answer: the complete album pays real diamonds into the wallet, amount and number of prizes chosen in Admin; off with 0 prizes until he enables it.

# Maintenance entry screen
- [x] Supplied robot screen before app/login, availability button and role-checked Admin switch; focused tests pass.

# EX AI app with Google sign-in (Dec 22)
- [x] Separate EX AI accounts through Google on the owner's client (ID-token flow, no client secret), own session and service-only tables; page /exai with saved conversations, voice, translator, sign out, delete account; per-account and total daily caps. Browser-checked signed in with a test account (chat, reload, reopen, delete, translator, sign out).
- [ ] Not possible before Publish: a real Google sign-in (Google only returns to exgame.app) and the Android return from the phone browser; owner to try both after publishing.
- [ ] Possible follow-up if the owner asks: Admin view of EX AI accounts with block and editable limits.
- Addresses registered with Google: origins https://exgame.app and https://www.exgame.app; redirect URIs https://exgame.app/api/public/ex-ai-google and https://www.exgame.app/api/public/ex-ai-google.

## EX AI access (Dec 28)
- [x] Keep Google sign-in on /exai and the phone icon, per owner choice; do not substitute the guest page.
- [ ] Restore and verify usable EX AI: waiting for Lovable Cloud startup; real Google authorization still needs the owner’s Google client redirect settings.

## EX AI local offline library (Dec 28)
- [x] Local saved answers/full conversations, media/PDF copies, categories, favorites, rename, date sort, search, copy/share/delete.
- [x] Optional automatic local history, account-isolated storage, logout lock and complete local deletion; browser checks and tests pass.
- [x] Android private SQLite/files and bundled offline reader; Java compilation checked with Android 35 and existing Google libraries; Android Studio 2.8 source package prepared.
- [x] Safari local storage and generated guarded offline worker; generated worker tested with disconnected cold navigation to /exai using a standalone production-worker fixture.
- [x] Direct Gemini normal-chat adapter on the owner key; real response received, quota/no-fallback tests pass; existing media and voice providers unchanged.
- [x] 43 focused tests, browser offline checks and security review; review findings fixed.
- [ ] Published Safari offline installation and real Android/iPhone airplane-mode checks: require publishing, Android APK build and owner devices. Share sheet/PDF app on a physical phone also unverified.

## EX AI personal media library (Dec 28)
- [x] Private persistent file catalog and automatic indexing of existing/new uploads and generated media/documents.
- [x] Replace existing image gallery in place with categories, search/sort, multi-select, favorites, rename/info/delete/conversation actions.
- [x] In-app photo/video/audio/PDF readers and independent offline downloads with progress.
- [x] Security review (finding fixed), 63 focused tests, browser checks and Android Studio 2.9 updated archive.
- [ ] Physical Android/iPhone tests, same-account two-device synchronization and Safari share sheet: waits on owner phones after publish/APK installation.

## EX AI video links and Share to EX AI (Dec 28)
- [x] YouTube links watched by Gemini; TikTok/Instagram/Facebook/X links answered honestly with manual upload; + → Video (24 MB); follow-ups; web check with sources.
- [x] Android 3.1 share target (link or one video file); Java compiles; 35 focused tests.
- [ ] Live Gemini check of a real clip: owner Gemini key returned quota exhausted (429) on Dec 28; retry when quota resets. Phone test of Share after APK build. iPhone Safari cannot appear in the Share menu.

## EX AI temporary generated pictures (Dec 28)
- [x] 24-hour term for new generated pictures, Save/Download/Share and timer under the picture, 'Imaginea a expirat', hourly server purge, not retroactive.
- [x] Real-data purge test (expired removed; saved, fresh and older kept), browser check, unit tests.
- [ ] First scheduled run on the published site: needs Publish (the job calls the published address).

# EX AI calendar (Dec 28)
- [x] Private timezone-aware events, recurrence, calendar editor and due reminder screen; real-account browser CRUD/dismiss, real DB recurring-edit/foreign-action/snooze checks, RO/RU phone layout.
- [x] Explicit chat and saved-voice interpretation path, saved-event cards, web Firebase registration and private generic delivery queue. Gemini real interpretation could not be confirmed; controlled clarification test passed.
- [x] Owner chose one scheduled check per day: managed exai-calendar-daily at 06:00 UTC (chosen default), UI explains up-to-24-hour delay; no per-minute background job.
- [x] 37 focused tests, build OK, private-account browser flow, read/write role grants verified; review recurring-edit finding fixed and real DB/regression-tested. Temporary accounts removed.
- [ ] Waits on owner: enable Include web push on existing Firebase connection; Android app.exgame.ai google-services.json for native push implementation; real Android/iPhone closed-app push trial after configuration/publication. No native iOS/APNs app exists; iPhone uses Home Screen web push.
- [ ] Waits on working Gemini quota/configuration: live written/voice reminder interpretation trial. Manual calendar does not need AI.

## EX AI smart glass menu (Dec 28)
- [x] Local RO/RU/EN intent selection, manual override, X/disable/re-enable; safe send mapping to existing modes, no paid video generation from an analysis link. Maps/documents reuse general chat and Calendar keeps its original page.
- [x] Compact icon/name/source/X chip, spoken user-caption detection without changing the voice relay; uniform 12-tool glass menu, single semicircular piece, 2-second reflection + 1-second pause, visible pause control, hidden/reduced-motion handling.
- [x] 60 focused tests; browser verifies automatic/manual sends with stubbed responses, full menu, persistence, disabled detection, light/dark, 320/430/768 layouts, hidden/reduced motion and teardown; build OK. Connected services untouched.
- [ ] Requires physical devices: Safari/iPhone and Android voice trial, DPI/text-size extremes and real 60/120 FPS/battery measurement. Spoken indicator is local; this change does not add new voice execution of video/document/map tools.

## EX AI films from linked sequences (Dec 28)
- [x] Video mode + a named length (10 s – 5 min) = one screenplay with fixed characters/style, sequences made one after another, each linked to the previous; one film card plays them in order, with Stop / Continue; attached photos used in every sequence.
- [x] Each sequence paid once (compare-and-set), credit pause checked per sequence; unit tests for length parsing, prompts, state machine.
- [ ] Real generation never run: AI credit balance was 0 on Dec 28. Unverified with the provider: 5-second sequence request, attaching the previous sequence as reference (falls back to text-only link if refused), visual consistency.
- [x] Owner confirmed the 5-minute maximum (60 paid sequences). Review findings fixed (order kept when Stop arrives mid-send; idle film no longer blocks the account).
- [x] Compatible completed sequences can now be joined locally as one downloadable MP4; ZIP fallback preserves incompatible sequences.
- [ ] Not built: progress with the chat closed.
