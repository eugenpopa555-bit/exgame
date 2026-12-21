# android-ex-ai
- Dependency-free single-WebView Android project for the no-sign-in EX AI link only (no Capacitor, no Node step); why: it must open in Android Studio as is.
- Navigation stays on the EX AI page and its translator, other addresses open in the phone browser, and the page is granted only the microphone; why: this app must never reach the signed-in app.
- The link lives in `res/values/strings.xml` (`ex_ai_link`); a new Admin link needs a new build.
