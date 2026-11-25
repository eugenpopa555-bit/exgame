# EX LAST ZONE source backup

`ex-last-zone-source-backup.asset.json` points to a compressed source backup created before the EX COMBAT replacement. It contains the original `gaming.last-zone.tsx` route and complete `last-zone/` game folder, without repository metadata, dependencies, environment files or generated builds. The original game folder also remains in the source tree, unmounted.

To restore: download the pointer URL into `/tmp`, inspect the TAR entries, restore `gaming.last-zone.tsx` to `src/routes/`, and copy the backed-up `last-zone/` directory to `src/game/`. Restore the Last Zone labels/cover in the catalog and administrator presentation. No database, account, prize, visibility or room data was modified by this integration.