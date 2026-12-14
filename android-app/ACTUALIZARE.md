# EX GAMING — Sistem de actualizare Android

## Varianta simplă — Android Studio + Admin (recomandată)

Așa publici fiecare actualizare, fără GitHub:

1. În `android/app/build.gradle` mărește **versionCode** cu 1 (ex. 10 → 11) și schimbă **versionName** (ex. "1.9" → "2.0"). Fără un versionCode mai mare, Admin refuză fișierul și telefoanele nu văd update-ul.
2. În Android Studio: **Build → Generate Signed App Bundle / APK → APK**, alege cheia ta (fișierul keystore, parola, aliasul), varianta **release**, apoi **Create**. Fișierul apare în `android/app/release/app-release.apk`.
3. În EX GAMING deschide **Admin → Aplicația APK**, alege fișierul și apasă **Publică**. Cel vechi se șterge singur.
4. Toți cei care au aplicația instalată cu o versiune mai veche văd la deschidere ecranul **„A apărut un update”** cu versiunea ta. **„Descarcă update”** deschide pagina exgame.app de descărcare. Nu există **„Mai târziu”**: aplicația rămâne blocată până instalează și deschid versiunea nouă.

**Cheia de semnare — cel mai important lucru:**
- Semnează **mereu cu aceeași cheie**. Atunci update-ul se instalează peste aplicația veche, fără ștergere, iar jucătorul rămâne conectat.
- Dacă schimbi cheia (de exemplu treci de la `app-debug.apk` la cheia ta de release), **prima** actualizare cere o singură dată ștergerea aplicației vechi. Ecranul de update le spune asta jucătorilor. De la a doua actualizare încolo totul merge peste.
- Nu pierde fișierul keystore și parolele și nu le pune în proiect sau în arhive.

Restul documentului descrie varianta prin GitHub, care este opțională și poate construi APK-ul. Aplicația instalată citește actualizările exclusiv din Admin: după o construcție prin GitHub, încarcă APK-ul rezultat în **Admin → Aplicația APK** pentru ca jucătorii să primească ecranul de update.

Acest document explică, pas cu pas, cum funcționează actualizările și ce trebuie făcut o singură dată pentru ca totul să meargă automat.

## Cum funcționează

1. **Codul sursă** stă într-un repository GitHub **privat** (sincronizat automat din Lovable).
2. **GitHub Actions** construiește APK-ul semnat atunci când pornești manual o versiune nouă.
3. APK-ul și fișierul `version.json` se publică într-un repository **public separat** (`exgame-releases`) — acolo nu există cod sursă, doar APK-uri.
4. La deschidere, aplicația Android verifică `version.json`. Dacă există o versiune mai nouă, apare fereastra „Actualizare disponibilă" cu lista modificărilor și butonul „Actualizează".
5. La apăsare, telefonul descarcă APK-ul și Android cere confirmarea instalării. Aplicația veche **nu se dezinstalează**; conturile și datele se păstrează (condiția: aceeași cheie de semnare).
6. Modificările din Lovable (design, chat, magazin etc.) apar **automat** în aplicație, pentru că aplicația încarcă https://exgame.app — nu trebuie reconstruit APK-ul pentru ele. APK nou e necesar doar când se schimbă ceva nativ (pluginuri, iconiță, permisiuni).

## Pasul 1 — Conectează GitHub în Lovable (o singură dată)

1. În Lovable, deschide proiectul EX GAMING.
2. Apasă meniul **+** de lângă caseta de chat → **Project** → **GitHub** (sau **Project settings → Git**).
3. Apasă **Connect** și autorizează GitHub.
4. Lovable creează automat un repository **privat** și sincronizează codul în ambele sensuri.

## Pasul 2 — Creează repository-ul public pentru APK-uri (o singură dată)

1. Intră pe https://github.com/new
2. Nume: **exgame-releases**
3. Alege **Public** (APK-urile trebuie descărcabile de telefoane fără autentificare).
4. Bifează **Add a README file** ca repository-ul să aibă branch-ul `main`.
5. Apasă **Create repository**.

## Pasul 3 — Cheia de semnare (o singură dată)

APK-ul instalat acum pe telefoane a fost semnat cu o cheie care **nu se află în proiect** — cel mai probabil cheia de debug generată automat de Android Studio pe calculatorul unde s-a construit APK-ul.

**Varianta A — ai calculatorul cu Android Studio unde s-a făcut APK-ul:**
Cheia de debug este la `C:\Users\<numele-tău>\.android\debug.keystore` (parola: `android`, alias: `androiddebugkey`, parola cheii: `android`). O poți folosi, dar recomandarea este o cheie proprie de release.

**Varianta B — cheie nouă de release (recomandat):**
Pe calculator, rulează o dată:

```
keytool -genkeypair -v -keystore exgame-release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias exgame
```

Păstrează fișierul `exgame-release.jks` și parolele într-un loc sigur. **Atenție:** dacă cheia nouă diferă de cea a APK-ului deja instalat, prima actualizare cere o singură dezinstalare manuală a aplicației vechi. După aceea, toate actualizările se instalează direct peste.

## Pasul 4 — Adaugă secretele în GitHub (o singură dată)

În repository-ul **privat** (cel cu codul): **Settings → Secrets and variables → Actions → New repository secret**:

| Nume secret | Valoare |
|---|---|
| `EXGAME_KEYSTORE_BASE64` | Conținutul cheii codat base64. Pe Windows (PowerShell): `[Convert]::ToBase64String([IO.File]::ReadAllBytes("exgame-release.jks"))` — copiază textul rezultat. Pe Mac/Linux: `base64 -i exgame-release.jks` |
| `EXGAME_KEYSTORE_PASSWORD` | Parola keystore-ului |
| `EXGAME_KEY_ALIAS` | `exgame` (sau aliasul ales) |
| `EXGAME_KEY_PASSWORD` | Parola cheii |
| `EXGAME_RELEASES_TOKEN` | Token GitHub cu acces `repo`: **github.com → Settings → Developer settings → Personal access tokens → Tokens (classic) → Generate new token**, bifează **repo**, copiază tokenul |

## Pasul 5 — Publică o versiune nouă (de fiecare dată)

1. În repository-ul privat: **Actions → Build & publish Android APK → Run workflow**.
2. Completează **Versiunea nouă** (ex. `1.1`) și **Ce s-a schimbat** (câte un rând per modificare — textul apare în fereastra din aplicație).
3. Apasă **Run workflow**. La final:
   - APK-ul semnat apare în `exgame-releases → Releases`;
   - `version.json` se actualizează automat;
   - `versionCode` crește singur (ultima versiune + 1), nu trebuie gestionat manual.
4. Utilizatorii primesc fereastra „Actualizare disponibilă" la următoarea deschidere a aplicației.

## Ce NU se pune niciodată în repository sau în APK

- Fișierul keystore și parolele (doar în GitHub Secrets).
- Tokenul GitHub (`EXGAME_RELEASES_TOKEN`).
- Cheile private Firebase — aplicația primește notificările prin server, nu prin chei incluse în APK.
