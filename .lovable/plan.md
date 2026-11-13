# Diamante reale pentru câștigătorii EX GAMING

## Rezultatul dorit
- Participarea rămâne gratuită. Premiile roții și curselor DIAMOND se plătesc din soldul Nexus al proprietarului.
- Cursele DEMO rămân fără diamante reale.
- Diamantele se trimit automat la ID-ul Free Fire verificat al câștigătorului. „Livrat” apare numai după confirmarea Nexus.

## Implementare
1. Verificăm prin citiri autentificate tokenul Nexus, produsele Free Fire disponibile, regiunile și cantitățile acceptate, fără comenzi reale de probă și fără expunerea tokenului.
2. Adăugăm în administrare activarea premiilor, bugetul maxim de livrare și valoarea premiului DIAMOND. Livrarea rămâne oprită până când produsele și limitele sunt configurate; nu inventăm valoarea premiului cursei.
3. Roata păstrează probabilitățile și regulile existente. Fiecare nou câștig eligibil primește o singură înregistrare de livrare; rezultatele DEMO vechi nu devin comenzi reale.
4. Pentru DIAMOND, înlocuim revendicarea finișului de pe telefon cu verificarea cursei pe server înainte de autorizarea premiului. Finișul declarat de jucător și fotografia singură nu justifică o cheltuială.
5. Adăugăm livrare automată și verificarea comenzilor în așteptare, cu protecție împotriva duplicatelor și cheltuielilor peste buget. Erorile și întârzierile sunt afișate sincer sub numele EX GAMING, fără soldul sau tokenul furnizorului.
6. Testăm câștigul, pierderea, două solicitări simultane, răspunsul întârziat, soldul insuficient, regiunea incompatibilă, izolarea DEMO și imposibilitatea revendicării premiului altui cont. Verificăm livrarea de test prin aceeași cale folosită de aplicație.

## Detalii tehnice
- Câștigurile, bugetele și comenzile sunt persistente, cu acces limitat la titular și administrator; numai operațiunile verificate pe server pot autoriza cheltuieli.
- Nexus API v3 folosește `Authorization: Shop` și un `externalId` stabil pentru fiecare premiu. Comenzile eșuate nu sunt retrimise orbește: Nexus poate crea o nouă comandă pentru același identificator după eșec.
- Respectăm limita contractuală de 30 de solicitări pe minut prin coordonare persistentă.
- Captura de finiș și mesajele Telegram rămân independente de autorizarea și confirmarea livrării.
- Nu activăm plățile magazinului în această schimbare.

## Condiții de activare
- Produsele Nexus trebuie să permită exact premiile promise sau trebuie agreate explicit alte cantități; fără substituții ascunse.
- Cursele DIAMOND primesc premii reale numai după verificarea independentă a rezultatului.
- Activarea reală necesită bugetul și premiul DIAMOND configurate, plus verificarea completă a livrării de test. Testul raportat de proprietar nu înlocuiește verificarea integrării EX GAMING.