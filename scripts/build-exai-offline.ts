// Build the same self-contained offline reader for Safari and Android. No network runtime.
const result = await Bun.build({ entrypoints: ['src/offline/entry.ts'], outdir: 'public/exai-offline', naming: 'offline.js', target: 'browser', format: 'esm', minify: true, define: { __EXAI_PDF_ENGINE__: JSON.stringify(await Bun.file('node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs').text()) } });
if (!result.success) { console.error(result.logs); process.exit(1); }
await Bun.write('public/exai-offline/pdf.worker.mjs', Bun.file('node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs'));
for (const name of ['index.html', 'offline.js', 'offline.css', 'pdf.worker.mjs']) await Bun.write(`android-ex-ai/app/src/main/assets/exai-offline/${name}`, Bun.file(`public/exai-offline/${name}`));
