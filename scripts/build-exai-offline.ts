// Build the same self-contained offline reader for Safari and Android. No network runtime.
const result = await Bun.build({ entrypoints: ['src/offline/entry.ts'], outdir: 'public/exai-offline', naming: 'offline.js', target: 'browser', format: 'iife', minify: true });
if (!result.success) { console.error(result.logs); process.exit(1); }
for (const name of ['index.html', 'offline.js', 'offline.css']) await Bun.write(`android-ex-ai/app/src/main/assets/exai-offline/${name}`, Bun.file(`public/exai-offline/${name}`));
