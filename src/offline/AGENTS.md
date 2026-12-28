# Offline EX AI
- The device reader has no network calls and sanitizes saved Markdown; compile it with scripts/build-exai-offline.ts to refresh both browser public files and Android bundled assets. Why: one self-contained reader must work on cold offline launch.
- Partition browser IndexedDB and native SQLite/private files by the restored account; logout locks local access, automatic saving requires its local opt-in, and clear disables it. Why: one device must not mix accounts or recreate deleted data.
- The reader lists device downloads from the shared local record (native `dl-*` ops or the browser record) and talks to the on-device model only through native `llm-*` ops; it never fetches. Why: downloads and local AI must work on cold offline launch.
