# EX AI · aplicație Android separată

Proiect Android Studio care deschide doar **EX AI** (chat scris cu conversații salvate, voce și traducător), cu conectare prin **Google**. Conturile sunt doar pentru EX AI, separate de cele din EX GAMING.

## Cum îl deschizi
1. Dezarhivează ZIP-ul.
2. În Android Studio: **File → Open** și alege folderul `EX-AI-Android-Studio`.
3. Așteaptă să termine „Gradle sync” (prima dată descarcă singur ce îi trebuie).
4. **Build → Build App Bundle(s) / APK(s) → Build APK(s)** pentru APK, sau ▶ ca să-l pornești pe telefon.

Nu trebuie Node.js și nu trebuie rulat niciun script înainte.

## Ce trebuie să știi
- Aplicația arată pagina de pe **exgame.app**, deci site-ul trebuie să fie publicat cu pagina EX AI.
- Adresa paginii este în `app/src/main/res/values/strings.xml`, la `ex_ai_link` (`https://exgame.app/exai`). Nu se schimbă când apeși „Link nou” în Admin.
- Conectarea cu Google se deschide în browserul telefonului (Google nu permite conectarea într-o pagină din aplicație) și se întoarce singură în EX AI.
- Numele aplicației: `app_name` în același fișier. Versiunea: `versionCode` și `versionName` în `app/build.gradle`.
- Aplicația cere doar microfonul, pentru voce și traducător.
- Este o aplicație diferită de EX GAMING (`app.exgame.ai`), deci se instalează alături de ea.
- Pentru Google Play ai nevoie de o cheie de semnare proprie (**Build → Generate Signed App Bundle / APK**). Cheia nu este inclusă.
