# android-ex-ai
- Dependency-free single-WebView Android project for the EX AI page with its own Google accounts (`/exai`; no Capacitor, no Node step); why: it must open in Android Studio as is.
- Navigation stays on `/exai`, the account-free EX AI page and the translator; other addresses open in the phone browser, and the page is granted only the microphone; why: this app must never reach the game.
- Google sign-in starts in the phone browser (Google refuses app pages) and returns through `exai://login?code=…`; the app only forwards that single-use code to the site, which sets the session; the app adds `EXAIApp` to its browser name so the site knows to use this path. Why: no Google key or session logic lives in the APK.
- The page address lives in `res/values/strings.xml` (`ex_ai_link`).
- `MainActivity` hides only the status bar (transient on swipe, re-hidden on resume and window focus) and draws into the cutout edge with inset padding; why: the owner wants no clock bar while Back/Home keep working.
