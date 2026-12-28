# Offline EX AI
- The device reader has no network calls and sanitizes saved Markdown; compile it with scripts/build-exai-offline.ts to refresh both browser public files and Android bundled assets. Why: one self-contained reader must work on cold offline launch.
- Partition browser IndexedDB and native SQLite/private files by the restored account; logout locks local access, automatic saving requires its local opt-in, and clear disables it. Why: one device must not mix accounts or recreate deleted data.
