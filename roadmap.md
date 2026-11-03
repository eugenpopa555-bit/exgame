# Tournament redesign
- [x] Podium and compact ranking connected to stored verified scores.
- [x] Progressive paginated loading and independent own-clan position.
- [x] Fixed clan bar, RO/RU and small-screen checks.
- [x] Restored arena photo with status below it, hid Tournament navigation and matched Messages back arrow; phone layout and return navigation passed at 390×844 and 430×332.
- [x] Six tests passed; live unavailable state, scrolling and fixed bar checked at four screen sizes; all existing data preserved.
- [x] Free Fire community key connected; UID check from Profile verified in the app (server RU found via SG, stored region kept); clan name/ID/level/leader/members synced via leader account.
- [ ] Weekly clan points (weeklyActivityPoints / field 37): wired, blocked because the provider clan endpoint returns server errors.
- [ ] Second real account test: blocked, only one account exists.
- [ ] Populated own-clan end-to-end check: blocked by no requesting-user session and no live verified ranking returned by the app.