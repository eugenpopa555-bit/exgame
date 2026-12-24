# EX AI · aplicație Android separată

Proiect Android Studio care deschide doar **EX AI** (chat cu conversații salvate, poze și fișiere pentru analiză, imagini create în chat, voce și traducător), cu conectare prin **Google**. Conturile sunt doar pentru EX AI, separate de cele din EX GAMING.

## Cum îl deschizi
1. Dezarhivează ZIP-ul.
2. În Android Studio: **File → Open** și alege folderul `EX-AI-Android-Studio`.
3. Așteaptă să termine „Gradle sync” (prima dată descarcă singur ce îi trebuie).
4. **Build → Build App Bundle(s) / APK(s) → Build APK(s)** pentru APK, sau ▶ ca să-l pornești pe telefon.

Nu trebuie Node.js și nu trebuie rulat niciun script înainte.

## Ce trebuie să știi
- Aplicația arată pagina de pe **exgame.app**, deci site-ul trebuie să fie publicat cu pagina EX AI.
- Adresa paginii este în `app/src/main/res/values/strings.xml`, la `ex_ai_link` (`https://exgame.app/exai`). Nu se schimbă când apeși „Link nou” în Admin.
- Conectarea cu Google apare direct în aplicație (fereastra de conturi a telefonului). Dacă telefonul nu o poate arăta, conectarea continuă în browserul telefonului și se întoarce singură în EX AI.
- Numele aplicației: `app_name` în același fișier. Versiunea (acum 2.7): `versionCode` și `versionName` în `app/build.gradle`.
- Aplicația cere doar microfonul, pentru voce și traducător. Butonul **+** din chat deschide camera, pozele și fișierele telefonului fără alte permisiuni.
- Aplicația spune paginii EX AI numele telefonului și jocurile instalate pe el, ca ideile de pe ecranul de start să se potrivească telefonului. Lista rămâne în pagină; pleacă spre EX AI doar dacă omul apasă o idee și trimite întrebarea. Pentru Google Play, acest lucru trebuie declarat la „Data safety” (lista aplicațiilor instalate).
- Linkurile din conversație (surse, YouTube, magazine, căutări) se deschid într-o fereastră din aplicație, peste conversație: X, Înapoi, Înainte, reîncărcare, numele site-ului (apasă pe el ca să cauți pe Google sau să scrii o adresă) și meniul cu trei puncte (Întreabă AI despre pagină, Tradu, Favorite, Copiază, Distribuie, Deschide în browserul telefonului). Fișierele se salvează în **Descărcări**; un PDF se deschide singur când e gata. Site-urile deschise acolo nu primesc microfonul, camera sau locația și nu pot ajunge la conversații. Conectarea Google a unui site și linkurile către alte aplicații se deschid în afara EX AI, după o întrebare.
- Aplicația nu ține o copie a paginii: la fiecare deschidere încarcă versiunea publicată pe exgame.app. După **Publish** nu trebuie construită din nou; se construiește din nou doar când se schimbă acest proiect.
- Este o aplicație diferită de EX GAMING (`app.exgame.ai`), deci se instalează alături de ea.
- Pentru Google Play ai nevoie de o cheie de semnare proprie (**Build → Generate Signed App Bundle / APK**). Cheia nu este inclusă.

## Conectarea Google în aplicație: clientul Android

Ca fereastra Google să meargă, în același proiect Google Cloud în care ai clientul Web trebuie și un client de tip **Android**:

1. În Android Studio deschide **Terminal** (jos) și scrie `gradlew signingReport` (pe Mac/Linux `./gradlew signingReport`). Copiază rândul **SHA1** de la `Variant: debug`.
2. În console.cloud.google.com → **Clients** → **Create client** → tip **Android**.
3. **Package name:** `app.exgame.ai`. **SHA-1 certificate fingerprint:** valoarea copiată. Apoi **Create**.
4. Pentru aplicația semnată cu cheia ta (Google Play) faci încă un client Android, cu SHA-1 al acelei chei. Dacă Google Play semnează aplicația, SHA-1 se ia din Play Console → App integrity.

Client ID-ul Android nu se pune nicăieri în proiect. În `res/values/strings.xml`, `google_web_client_id` este Client ID-ul de tip **Web** și trebuie să rămână cel folosit de site.
