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
- Numele aplicației: `app_name` în același fișier. Versiunea (acum 2.8): `versionCode` și `versionName` în `app/build.gradle`.
- Aplicația cere doar microfonul, pentru voce și traducător. Butonul **+** din chat deschide camera, pozele și fișierele telefonului fără alte permisiuni.
- Aplicația spune paginii EX AI numele telefonului și jocurile instalate pe el, ca ideile de pe ecranul de start să se potrivească telefonului. Lista rămâne în pagină; pleacă spre EX AI doar dacă omul apasă o idee și trimite întrebarea. Pentru Google Play, acest lucru trebuie declarat la „Data safety” (lista aplicațiilor instalate).
- Linkurile din conversație (surse, YouTube, magazine, căutări) se deschid într-o fereastră din aplicație, peste conversație: X, Înapoi, Înainte, reîncărcare, numele site-ului (apasă pe el ca să cauți pe Google sau să scrii o adresă) și meniul cu trei puncte (Întreabă AI despre pagină, Tradu, Favorite, Copiază, Distribuie, Deschide în browserul telefonului). Fișierele se salvează în **Descărcări**; un PDF se deschide singur când e gata. Site-urile deschise acolo nu primesc microfonul, camera sau locația și nu pot ajunge la conversații. Conectarea Google a unui site și linkurile către alte aplicații se deschid în afara EX AI, după o întrebare.
- Chatul online nu ține o copie a paginii: la fiecare deschidere încarcă versiunea publicată pe exgame.app. După **Publish** nu trebuie construită din nou; se construiește din nou doar când se schimbă acest proiect.
- Este o aplicație diferită de EX GAMING (`app.exgame.ai`), deci se instalează alături de ea.
- Pentru Google Play ai nevoie de o cheie de semnare proprie (**Build → Generate Signed App Bundle / APK**). Cheia nu este inclusă.

## Conectarea Google în aplicație: clientul Android

Ca fereastra Google să meargă, în același proiect Google Cloud în care ai clientul Web trebuie și un client de tip **Android**:

1. În Android Studio deschide **Terminal** (jos) și scrie `gradlew signingReport` (pe Mac/Linux `./gradlew signingReport`). Copiază rândul **SHA1** de la `Variant: debug`.
2. În console.cloud.google.com → **Clients** → **Create client** → tip **Android**.
3. **Package name:** `app.exgame.ai`. **SHA-1 certificate fingerprint:** valoarea copiată. Apoi **Create**.
4. Pentru aplicația semnată cu cheia ta (Google Play) faci încă un client Android, cu SHA-1 al acelei chei. Dacă Google Play semnează aplicația, SHA-1 se ia din Play Console → App integrity.

Client ID-ul Android nu se pune nicăieri în proiect. În `res/values/strings.xml`, `google_web_client_id` este Client ID-ul de tip **Web** și trebuie să rămână cel folosit de site.

## Salvate offline (2.8)
- Lângă răspuns: **Salvează offline**. Pentru tot chatul: butonul cu săgeată de salvare de sus. În meniu: **Salvate offline**.
- În Setări pornești sau oprești **Salvare automată offline** și ștergi complet copiile locale ale contului.
- Copiile sunt în SQLite și fișiere private; fără internet, pe ecranul de eroare apeși **Salvate offline / Saved offline**. Nu trebuie să încarci pagina online.
- Ieșirea din cont închide accesul la copiile lui până la următoarea conectare. Protejează telefonul cu un cod.
- PDF-urile se deschid într-un cititor PDF instalat pe telefon sau se distribuie din biblioteca locală. Nu ai nevoie de internet pentru fișier.
- Verificare obligatorie pe telefon: salvează un răspuns, o imagine, un PDF și un chat; închide aplicația, pornește modul avion, redeschide și încearcă căutarea, favoritele, redenumirea, ștergerea și distribuirea. Compilarea aici nu înlocuiește proba pe telefon.
- Gemini direct pentru răspunsurile normale rulează pe site, nu în APK; nicio cheie Gemini nu este inclusă. Păstrează cheia pe nivelul gratuit în Google AI Studio dacă nu dorești facturare Google; la epuizarea cotei nu se activează alt furnizor.
- iPhone folosește pagina EX AI adăugată din Safari. Copiile sunt în stocarea Safari, nu SQLite. Safari poate elibera spațiul; exportă fișierele importante.

## Biblioteca media (2.9)
- Pictograma **Imagini** existentă deschide acum biblioteca personală: fotografii, video, PDF, audio, documente, alte fișiere, favorite și descărcări offline.
- Originalele se păstrează privat în cont și se văd pe alt dispozitiv după conectarea la același cont Google. Ștergerea chatului nu șterge originalele catalogate.
- Salvează offline descarcă originalul complet, până la 24 MB/fișier, în SQLite și fișiere private. Elimină doar copia offline nu șterge originalul din cont.
- Cititorul local inclus redă video/audio și afișează paginile PDF cu zoom și căutare; Word/Excel/PowerPoint au previzualizare textuală, fără macros.
- Testează pe telefon: salvează fotografie/video/audio/PDF, închide aplicația, activează modul avion și redeschide Salvate offline. Distribuirea folosește fereastra Android. PDF scanat fără text nu permite căutare.
- Nu se creează versiuni de calitate inventate; playerul redă originalul disponibil. Safari poate elibera spațiul local. Salvarea în Photos/Fișiere se alege de utilizator în fereastra de distribuire.

## Descărcări și AI offline cu llama.cpp (3.0)
- **Pregătire o singură dată în Android Studio:** *Tools → SDK Manager → SDK Tools* → bifează **NDK (Side by side)** și **CMake 3.22.1** → Apply. Fără ele proiectul nu se construiește. Prima construire durează mai mult (se compilează llama.cpp pentru `arm64-v8a` și `x86_64`).
- Motorul este în `llama.cpp/` (doar partea de procesor, din arhiva llama.cpp trimisă de proprietar, licență MIT în `llama.cpp/LICENSE`) și în `app/src/main/cpp/`. Nu folosește internetul și nu are accelerare GPU.
- Pagina **Descărcări** din meniu: pe Android fișierele se păstrează în fișierele private ale aplicației, se reiau după întrerupere și se instalează doar după verificarea SHA-256. Descărcarea continuă cât aplicația rămâne pornită; nu există serviciu de fundal cu notificare.
- Un model GGUF apare doar dacă este publicat în R2 și trecut în `catalog/downloads.json`. **Activează** încarcă modelul pe telefon și îi cere un răspuns de probă; dacă telefonul nu are destulă memorie, activarea eșuează și spune asta. După activare: **Chat offline** (și din **Salvate offline → AI offline**, inclusiv fără internet).
- De verificat pe telefon (aici s-a verificat doar pe calculator, cu un model mic real, și compilarea Java): construirea cu NDK, descărcarea unui model, activarea, chatul în modul avion, pauză/reluare, ștergerea.

## Videoclipuri din linkuri și „Distribuie → EX AI” (3.1)

- EX AI apare acum în meniul **Distribuie** al telefonului (TikTok, Instagram, YouTube, Facebook, Galerie). Un link ajunge în câmpul de mesaj; un fișier video (cel mult 24 MB) se atașează la mesaj. Nimic nu se trimite până nu apeși săgeata.
- Butonul **+ → Video** din chat deschide alegerea unui videoclip din telefon.
- Linkurile YouTube sunt privite direct de Gemini. Pentru TikTok, Instagram, Facebook și X, rețelele nu dau fișierul printr-un link: salvează clipul în telefon și distribuie fișierul către EX AI.
- Nu s-au schimbat pachetul, semnătura, conectarea Google sau motorul llama.cpp.
