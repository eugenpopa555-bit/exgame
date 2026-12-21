# EX AI · aplicație Android separată

Proiect Android Studio care deschide doar pagina **EX AI** (chat scris, voce și traducător), fără logare.

## Cum îl deschizi
1. Dezarhivează ZIP-ul.
2. În Android Studio: **File → Open** și alege folderul `EX-AI-Android-Studio`.
3. Așteaptă să termine „Gradle sync” (prima dată descarcă singur ce îi trebuie).
4. **Build → Build App Bundle(s) / APK(s) → Build APK(s)** pentru APK, sau ▶ ca să-l pornești pe telefon.

Nu trebuie Node.js și nu trebuie rulat niciun script înainte.

## Ce trebuie să știi
- Aplicația arată pagina de pe **exgame.app**, deci site-ul trebuie să fie publicat cu pagina EX AI.
- Linkul este în `app/src/main/res/values/strings.xml`, la `ex_ai_link`. Dacă apeși **„Link nou”** în Admin, pune acolo linkul nou și construiește din nou APK-ul.
- Numele aplicației: `app_name` în același fișier. Versiunea: `versionCode` și `versionName` în `app/build.gradle`.
- Pagina se poate opri oricând din **Admin → link fără cont**; atunci și aplicația arată că linkul este închis.
- Aplicația cere doar microfonul, pentru voce și traducător.
- Este o aplicație diferită de EX GAMING (`app.exgame.ai`), deci se instalează alături de ea.
- Pentru Google Play ai nevoie de o cheie de semnare proprie (**Build → Generate Signed App Bundle / APK**). Cheia nu este inclusă.
