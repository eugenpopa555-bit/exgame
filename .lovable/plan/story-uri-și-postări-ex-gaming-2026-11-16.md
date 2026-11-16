# Story-uri și postări EX GAMING

## Ce primești
- Un buton rotund cu imaginea furnizată, mutabil prin tragere și păstrat în poziția aleasă pe dispozitiv. Nu acoperă comenzile de joc și nu apare peste story-uri sau postări deschise pe tot ecranul.
- O pagină „Știri”, vizibilă tuturor jucătorilor conectați în EX GAMING, inspirată din referințele Instagram și adaptată stilului aplicației.
- Story-uri sus, care ies din ecran când derulezi; dedesubt, postările reale ale comunității. Bara Acasă / Turneu / Mesaje / Clanuri / Profil rămâne pe această pagină.
- Un singur **+**, în partea de sus. Deschide în mijloc două variante: **Story** și **Postare**. Alegerea pornește selectarea unei fotografii sau a unui video, apoi previzualizarea și publicarea. Descrierea este opțională și există numai la postări; fără editor de text pe imagine.
- Story-urile sunt disponibile 24 de ore, după care nu mai sunt vizibile. Postările rămân până la ștergerea de către autor sau moderare.

## Vizualizare și interacțiuni
- Sub postări: doar aprecieri, comentarii și repostări, cu numere reale.
- Apăsarea pe fotografie/video deschide postarea pe tot ecranul: conținutul sus, identitatea autorului jos, controalele în dreapta și derulare verticală către alte postări. Numai video-ul vizibil rulează; sunetul are control separat.
- Story-urile au progres sus, profilul autorului în partea de sus și fotografia/video-ul dedesubt; trecere între story-uri și închidere prin X.
- Comentariile se deschid pe tot ecranul, cu lista, câmpul de scriere jos și X permanent vizibil. Tastatura nu acoperă trimiterea.
- Profilurile folosesc fotografia pătrată și datele reale EX GAMING. Apăsarea autorului deschide profilul existent; cererea de prietenie reflectă starea reală, separat de urmărire.
- Bara de jos dispare în story-uri, postări și comentarii deschise pe tot ecranul și reapare la închidere. Aprecierile postărilor nu modifică aprecierile Free Fire și nu se adaugă la profil.

## Notificări
- Prietenii acceptați primesc notificări când cineva publică un story, o postare sau repostează. Repostarea arată postarea originală prietenilor celui care a repostat, fără copierea fișierului.
- Autorul primește notificare când altcineva îi apreciază postarea. Comentariile pot fi consultate direct din postare; nu adaug alte tipuri de alerte nesolicitate.
- Alertele ajung în aplicație și prin Telegram/Firebase pentru conturile care le-au conectat/activat. Deschiderea unei alerte duce la conținutul corespunzător sau la un mesaj clar dacă a expirat ori a fost șters.
- Publicarea repetată accidental și apăsările repetate pe apreciere/repostare nu produc notificări duplicate. Livrarea păstrează verificările existente și ritmul actual al serviciilor; nu promit livrare instantanee.

## Siguranță și galerie
- Autorii își pot șterge conținutul și propriile comentarii. Sunt incluse raportarea conținutului, blocarea unui autor în pagina socială și verificarea raportărilor în panoul administratorului.
- Fotografiile și video-urile sunt păstrate în spațiu privat, accesibil numai jucătorilor autorizați; identitatea autorului și a destinatarilor nu poate fi aleasă arbitrar de client.
- Pe Android, alegerea directă din galeria foto/video folosește selectorul media al telefonului, cu variantă compatibilă pentru telefoanele mai vechi. Această schimbare necesită o versiune Android nouă pentru aplicațiile deja instalate.
- În browser/iPhone, selectorul este controlat de sistem: îl restrâng la poze și video-uri, dar nu pot garanta eliminarea opțiunii „Fișiere” oferite de telefon.
- Politica de confidențialitate va descrie postările, story-urile, comentariile și notificările sociale; declarațiile Google Play trebuie revizuite înainte de o nouă depunere.

## Implementare tehnică
- Pagină dedicată pentru feed și vizualizări dedicate pentru story, postare și comentarii, cu metadate proprii; păstrez intrarea cu ID/parolă și infrastructura actuală de navigare.
- Module sociale separate pentru date, validare, publicare și interacțiuni; funcții autentificate, tabele cu grants/RLS și operații atomice pentru acțiuni și notificări.
- Încărcare paginată, acces temporar semnat la media, limitare a fișierelor, pauză video când nu este vizibil și curățarea previzualizărilor locale pentru a evita lagul.
- Integrare cu cozile existente Telegram/Firebase, cu verificarea destinatarilor și a conținutului la livrare; fără expunerea fișierelor private sau a datelor contului.

## Verificare
- Teste pentru vizibilitatea către jucători conectați, expirarea story-urilor, lipsa descrierii la story, drepturile autorului, prietenii acceptați, notificările unice și separarea aprecierilor de profil.
- Verificare pe ecran mic, telefon și desktop: mutarea butonului, publicare → afișare, comentariu → citire, apreciere/repostare, profil, închidere X și revenirea barei de jos.
- Testarea cu conturi autorizate nu publică mesaje de probă către toată comunitatea; verificările fizice Android/Telegram/Firebase sunt raportate separat dacă nu sunt disponibile dispozitive sau conturi adecvate.