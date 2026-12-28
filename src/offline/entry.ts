import { marked } from 'marked';
import DOMPurify from 'dompurify';
import { dropTask, loadTasks, removeLocalFile } from '../lib/exai-download-db';
import { sizeText, type DownloadTask } from '../lib/exai-downloads';
import { offline, offlineMatches, type OfflineEntry, type OfflineMedia, type OfflineCategory, OFFLINE_CATEGORIES } from '../lib/exai-offline';
const lang = (navigator.language || 'ro').startsWith('ru') ? 1 : (navigator.language || 'ro').startsWith('ro') ? 0 : 2;
const T = (ro: string, ru: string, en: string) => [ro, ru, en][lang] ?? ro;
const title = T('Salvate offline', 'Сохранено офлайн', 'Saved offline');
const names = [T('Răspunsuri', 'Ответы', 'Answers'), T('Conversații', 'Чаты', 'Conversations'), T('Rețete', 'Рецепты', 'Recipes'), T('Imagini', 'Изображения', 'Pictures'), T('Traduceri', 'Переводы', 'Translations'), T('Documente', 'Документы', 'Documents'), T('Tutoriale', 'Инструкции', 'Tutorials'), T('Cod', 'Код', 'Code'), T('Videoclipuri', 'Видео', 'Videos'), T('Audio', 'Аудио', 'Audio')];
const root = document.getElementById('app')!;
const mediaCleanups: (() => void)[] = [];
let items: OfflineEntry[] = [], owner = '', query = '', category = '', favorites = false, ascending = false, selected: OfflineEntry | null = null;
const urls: string[] = [];
type NativeSend = (c: Record<string, unknown>) => Promise<Record<string, unknown>>;
const native = () => (window as unknown as { __exaiOfflineSend?: NativeSend }).__exaiOfflineSend;
let mode: 'list' | 'downloads' | 'ai' = location.hash === '#ai' ? 'ai' : 'list';
let model = { active: '', title: '' }; const talk: { role: 'user' | 'assistant'; content: string }[] = []; let answering = false;
const langIx = (t: { ro: string; ru: string; en: string }) => [t.ro, t.ru, t.en][lang] ?? t.en;
async function refreshModel() { const send = native(); if (!send) return; try { const r = await send({ op: 'llm-info' }); model = r['llm'] === true && typeof r['active'] === 'string' ? { active: r['active'], title: typeof r['title'] === 'string' ? r['title'] : '' } : { active: '', title: '' }; } catch { model = { active: '', title: '' }; } }
/** Files downloaded to this device (maps, models, packages): read locally, removable without internet. */
async function renderDownloads() {
  const send = native(); let rows: DownloadTask[] = []; let free: number | null = null, used: number | null = null;
  if (send) { try { const r = await send({ op: 'dl-list' }); rows = Array.isArray(r['items']) ? r['items'] as DownloadTask[] : []; const i = await send({ op: 'dl-info' }); free = typeof i['free'] === 'number' ? i['free'] : null; used = typeof i['used'] === 'number' ? i['used'] : null; } catch { rows = []; } }
  else { rows = (await loadTasks(owner).catch(() => [])).filter((t) => t.done > 0); try { const e = await navigator.storage.estimate(); free = e.quota !== undefined && e.usage !== undefined ? Math.max(0, e.quota - e.usage) : null; used = e.usage ?? null; } catch { /* unknown */ } }
  if (mode !== 'downloads') return;
  root.append(node('p', `${free === null ? T('Spațiu disponibil: necunoscut', 'Свободно: неизвестно', 'Free space: unknown') : `${T('Disponibil', 'Свободно', 'Available')}: ${sizeText(free)}`}${used === null ? '' : ` · ${T('Ocupat de EX AI', 'Занято EX AI', 'Used by EX AI')}: ${sizeText(used)}`}`, 'subtitle'));
  const list = node('section'); list.setAttribute('aria-label', T('Descărcări', 'Загрузки', 'Downloads')); root.append(list);
  if (!rows.length) list.append(node('p', T('Nicio descărcare pe acest dispozitiv.', 'На этом устройстве нет загрузок.', 'No downloads on this device.'), 'empty'));
  rows.forEach((t) => { const card = node('div', '', 'card'); const state = send || t.state === 'installed' ? T('Instalat · verificat', 'Установлено · проверено', 'Installed · verified') : T('Neterminat — se reia când revine internetul', 'Не завершено — продолжится при появлении интернета', 'Unfinished — resumes when internet returns');
    card.append(node('strong', langIx(t.title)), node('small', `${sizeText(send ? t.bytes : t.done)} · v${t.version} · ${state}${model.active === t.id ? ` · ${T('activ', 'активна', 'active')}` : ''}`));
    card.append(button(T('Șterge de pe dispozitiv', 'Удалить с устройства', 'Delete from device'), async () => { if (!confirm(`${T('Ștergi', 'Удалить', 'Delete')} „${langIx(t.title)}”?`)) return; if (send) await send({ op: 'dl-delete', id: t.id }); else { await removeLocalFile(owner, t.id); await dropTask(owner, t.id); } await refreshModel(); render(); }, 'danger')); list.append(card); });
}
/** Conversation with the model that runs on this phone. No network, no credits; replies are only as good as the small model. */
function renderAi() {
  root.append(node('p', `${model.title || model.active} · ${T('rulează pe acest telefon, fără internet și fără credite. Model mic: răspunsurile pot fi greșite.', 'работает на этом телефоне, без интернета и кредитов. Маленькая модель: ответы могут быть неверными.', 'runs on this phone, no internet or credits. Small model: answers can be wrong.')}`, 'subtitle'));
  const log = node('section'); log.setAttribute('aria-live', 'polite'); log.setAttribute('aria-label', T('Conversație offline', 'Офлайн-чат', 'Offline conversation')); root.append(log);
  const paint = () => { log.replaceChildren(); talk.forEach((m) => { const c = node('div', '', 'card'); c.append(node('small', m.role === 'user' ? T('Tu', 'Ты', 'You') : 'AI'), node('p', m.content || '…')); c.querySelector('p')!.style.whiteSpace = 'pre-wrap'; log.append(c); }); };
  paint();
  const box = node('textarea'); box.rows = 3; box.maxLength = 4000; box.placeholder = T('Scrie o întrebare', 'Напиши вопрос', 'Write a question'); box.setAttribute('aria-label', box.placeholder); root.append(box);
  const tools = node('div', '', 'tools'); root.append(tools);
  const send = native(); if (!send) return;
  const ask = button(T('Trimite', 'Отправить', 'Send'), async () => {
    const text = box.value.trim(); if (!text || answering) return; answering = true; ask.disabled = true; box.value = '';
    talk.push({ role: 'user', content: text }); const reply = { role: 'assistant' as const, content: '' }; talk.push(reply); paint();
    try {
      await send({ op: 'llm-ask', messages: talk.slice(0, -1).slice(-12) });
      for (;;) { await new Promise((r) => setTimeout(r, 250)); const p = await send({ op: 'llm-poll' }); if (typeof p['text'] === 'string' && p['text']) { reply.content += p['text']; if (mode === 'ai') paint(); }
        if (p['done'] === true) { if (typeof p['error'] === 'string' && p['error']) throw new Error(p['error'] === 'long' ? T('Conversația este prea lungă pentru acest model. Începe una nouă.', 'Диалог слишком длинный для этой модели. Начни новый.', 'The conversation is too long for this model. Start a new one.') : T('Modelul nu a putut răspunde pe acest telefon.', 'Модель не смогла ответить на этом телефоне.', 'The model could not answer on this phone.')); break; } }
      if (!reply.content) talk.pop();
    } catch (e) { talk.pop(); talk.pop(); box.value = text; error(e instanceof Error && e.message.length > 12 ? e : new Error(T('Modelul nu a putut răspunde pe acest telefon.', 'Модель не смогла ответить на этом телефоне.', 'The model could not answer on this phone.'))); }
    finally { answering = false; ask.disabled = false; if (mode === 'ai') paint(); }
  });
  tools.append(ask, button(T('Oprește', 'Стоп', 'Stop'), async () => { await send({ op: 'llm-stop' }); }), button(T('Conversație nouă', 'Новый чат', 'New conversation'), async () => { if (answering) await send({ op: 'llm-stop' }); else { talk.length = 0; paint(); } }));
}
function node<K extends keyof HTMLElementTagNameMap>(tag: K, text = '', cls = '') { const el = document.createElement(tag); el.textContent = text; el.className = cls; return el; }
function button(text: string, action: () => void | Promise<void>, cls = '') { const b = node('button', text, cls); b.type = 'button'; b.onclick = () => { void Promise.resolve(action()).catch(error); }; return b; }
function error(e: unknown) { const alert = document.getElementById('notice')!; alert.textContent = e instanceof Error ? e.message : T('Nu s-a putut salva.', 'Не удалось сохранить.', 'Could not save.'); }
async function reload() { const reply = await offline({ op: 'list' }); owner = reply.owner ?? ''; items = reply.items ?? []; await refreshModel(); render(); }
function mediaBlob(m: OfflineMedia) { const bytes = Uint8Array.from(atob(m.data), (c) => c.charCodeAt(0)); return new Blob([bytes], { type: m.mime }); }
async function share(text: string, file?: OfflineMedia) {
  if (window.__exaiOfflineSend) { await offline({ op: 'share', text, ...(file ? { file } : {}) }); return; }
  const f = file ? new File([mediaBlob(file)], file.name, { type: file.mime }) : null;
  if (navigator.share && (!f || navigator.canShare?.({ files: [f] }))) await navigator.share(f ? { files: [f], title: selected?.title ?? 'EX AI' } : { text });
  else if (f) { const url = URL.createObjectURL(f); urls.push(url); const a = node('a'); a.href = url; a.download = f.name; a.click(); }
  else { await navigator.clipboard.writeText(text); document.getElementById('notice')!.textContent = T('Copiat.', 'Скопировано.', 'Copied.'); }
}
function render() {
  mediaCleanups.splice(0).forEach((stop) => stop());
  urls.splice(0).forEach((url) => URL.revokeObjectURL(url)); root.replaceChildren();
  const head = node('header'); head.append(button('‹', () => {
    if (selected) { selected = null; void reload().catch(error); }
    else if (mode !== 'list') { mode = 'list'; render(); }
    else if (window.__exaiOfflineSend) { location.href = 'https://exai.offline.local/close'; }
    else if (window.parent !== window) window.parent.postMessage('exai-offline-close', location.origin);
    else location.assign('/exai');
  })); head.append(node('h1', selected?.title ?? (mode === 'downloads' ? T('Descărcări', 'Загрузки', 'Downloads') : mode === 'ai' ? T('AI offline', 'Офлайн-ИИ', 'Offline AI') : title))); root.append(head);
  const notice = node('p', '', 'notice'); notice.id = 'notice'; notice.setAttribute('role', 'status'); root.append(notice);
  if (selected) { renderEntry(selected); return; }
  if (mode === 'downloads') { void renderDownloads().catch(error); return; }
  if (mode === 'ai') { if (model.active) renderAi(); else root.append(node('p', T('Niciun model AI activ pe acest telefon. Activează unul din Descărcări când ai internet.', 'На этом телефоне нет активной модели ИИ. Включи её в Загрузках при наличии интернета.', 'No AI model is active on this phone. Activate one from Downloads while online.'), 'empty')); return; }
  const more = node('div', '', 'tools'); more.append(button(T('Descărcări pe dispozitiv', 'Загрузки на устройстве', 'Downloads on this device'), () => { mode = 'downloads'; render(); }));
  if (model.active) more.append(button(T('AI offline', 'Офлайн-ИИ', 'Offline AI'), () => { mode = 'ai'; render(); })); root.append(more);
  root.append(node('p', T('Pe acest dispozitiv · fără internet și fără credite AI', 'На этом устройстве · без интернета и AI-кредитов', 'On this device · no internet or AI credits'), 'subtitle'));
  const tools = node('div', '', 'tools'); const search = node('input'); search.type = 'search'; search.placeholder = T('Caută local', 'Локальный поиск', 'Search locally'); search.setAttribute('aria-label', search.placeholder); search.value = query;
  search.oninput = () => { query = search.value; renderList(); }; tools.append(search);
  const cats = node('select'); cats.setAttribute('aria-label', T('Categorie', 'Категория', 'Category')); const all = node('option', T('Toate categoriile', 'Все категории', 'All categories')); all.value = ''; cats.append(all);
  OFFLINE_CATEGORIES.forEach((cat, i) => { const option = node('option', names[i] ?? cat); option.value = cat; cats.append(option); }); cats.value = category; cats.onchange = () => { category = cats.value; renderList(); }; tools.append(cats);
  const fav = button(T('Favorite', 'Избранное', 'Favorites'), () => { favorites = !favorites; fav.setAttribute('aria-pressed', String(favorites)); renderList(); }); fav.setAttribute('aria-pressed', String(favorites)); tools.append(fav);
  const sort = button(ascending ? T('Vechi → noi', 'Старые → новые', 'Oldest first') : T('Noi → vechi', 'Новые → старые', 'Newest first'), () => { ascending = !ascending; render(); }); tools.append(sort); root.append(tools);
  const list = node('section'); list.id = 'list'; list.setAttribute('aria-label', title); root.append(list); renderList();
  root.append(button(T('Șterge toate datele locale ale contului', 'Удалить все локальные данные аккаунта', 'Delete all local account data'), async () => {
    if (!confirm(T('Ștergi toate salvările locale și oprești salvarea automată? Conversațiile online rămân.', 'Удалить все локальные копии и выключить автосохранение? Онлайн-чаты останутся.', 'Delete all local copies and turn off autosave? Online chats stay.'))) return;
    await offline({ op: 'clear', owner }); await reload();
  }, 'danger'));
  root.append(node('p', T('Protejează telefonul cu un cod. Ieșirea din cont închide accesul local. Safari poate elibera spațiul; distribuie copiile importante în Fișiere.', 'Защити телефон кодом. Выход закрывает локальный доступ. Safari может освободить место: экспортируй важные копии в Файлы.', 'Protect your phone with a passcode. Signing out locks local access. Safari may reclaim storage; export important copies to Files.'), 'subtitle'));
}
function renderList() {
  const list = document.getElementById('list')!; list.replaceChildren();
  const shown = items.filter((e) => offlineMatches(e, owner, query, category, favorites)).sort((a, b) => ascending ? a.updated - b.updated : b.updated - a.updated);
  if (!shown.length) { list.append(node('p', T('Nu ai salvări aici.', 'Здесь пока ничего нет.', 'No saved items here.'), 'empty')); return; }
  shown.forEach((entry) => { const b = button('', async () => { const reply = await offline({ op: 'get', owner, id: entry.id }); if (!reply.entry) throw new Error('Saved item missing'); selected = reply.entry; render(); }, 'card');
    b.append(node('strong', `${entry.favorite ? '★ ' : ''}${entry.title}`), node('small', `${names[OFFLINE_CATEGORIES.indexOf(entry.category)]} · ${new Date(entry.updated).toLocaleDateString()}`), node('p', entry.id.startsWith('media-') ? T('Fișier original offline', 'Оригинальный файл офлайн', 'Original offline file') : entry.body.replace(/[#*`]/g, '').slice(0, 130))); list.append(b);
  });
}
function renderEntry(entry: OfflineEntry) {
  const mediaOnly = entry.id.startsWith('media-');
  const tools = node('div', '', 'tools');
  tools.append(button(entry.favorite ? '★' : '☆', async () => { entry.favorite = !entry.favorite; await offline({ op: 'put', owner, entry }); render(); }));
  tools.append(button(T('Redenumește', 'Переименовать', 'Rename'), async () => { const name = prompt(T('Nume', 'Название', 'Name'), entry.title)?.trim(); if (!name) return; entry.title = name.slice(0, 120); await offline({ op: 'put', owner, entry }); render(); }));
  const cats = node('select'); cats.setAttribute('aria-label', T('Categorie', 'Категория', 'Category'));
  OFFLINE_CATEGORIES.forEach((cat, i) => { const option = node('option', names[i] ?? cat); option.value = cat; cats.append(option); }); cats.value = entry.category;
  cats.onchange = () => { entry.category = cats.value as OfflineCategory; void offline({ op: 'put', owner, entry }).catch(error); }; tools.append(cats);
  tools.append(button(T('Copiază', 'Копировать', 'Copy'), async () => { await offline({ op: 'copy', text: entry.body }); document.getElementById('notice')!.textContent = T('Copiat.', 'Скопировано.', 'Copied.'); }));
  tools.append(button(T('Distribuie', 'Поделиться', 'Share'), () => share(entry.body)));
  tools.append(button(T('Șterge', 'Удалить', 'Delete'), async () => { if (!confirm(T('Ștergi această copie locală?', 'Удалить эту локальную копию?', 'Delete this local copy?'))) return; await offline({ op: 'delete', owner, id: entry.id }); selected = null; await reload(); }, 'danger')); root.append(tools);
  const article = node('article'); article.innerHTML = DOMPurify.sanitize(marked.parse(mediaOnly ? '' : entry.body, { async: false }), { FORBID_TAGS: ['img', 'iframe', 'video', 'audio', 'form'], FORBID_ATTR: ['style'] });
  article.querySelectorAll('a').forEach((a) => { a.removeAttribute('href'); a.title = T('Linkul necesită internet.', 'Для ссылки нужен интернет.', 'This link needs internet.'); }); root.append(article);
  entry.media.forEach((m) => { const block = node('section', '', 'media'); block.append(node('h2', m.name)); const url = URL.createObjectURL(mediaBlob(m)); urls.push(url);
    if (m.mime.startsWith('image/')) { const image = node('img'); image.src = url; image.alt = m.name; image.loading = 'lazy'; block.append(image); }
    else if (m.mime.startsWith('video/')) { const video = node('video'); video.src = url; video.controls = true; video.playsInline = true; video.preload = 'metadata'; block.append(video); }
    else if (m.mime.startsWith('audio/')) { const audio = node('audio'); audio.src = url; audio.controls = true; audio.preload = 'metadata'; block.append(audio); }
    else if (m.mime === 'application/pdf') { const pdf = node('div'); pdf.className = 'exmedia-pdf'; block.append(pdf); void import('../lib/exai-pdf').then(({ mountPdf }) => mountPdf(pdf, mediaBlob(m), T, `${location.origin}/exai-offline/pdf.worker.mjs`)).then((stop) => { if (pdf.isConnected) mediaCleanups.push(stop); else stop(); }).catch(() => { pdf.textContent = T('PDF-ul nu poate fi afișat. Distribuie originalul pentru a-l deschide.', 'PDF не отображается. Поделись оригиналом для открытия.', 'PDF cannot be displayed. Share the original to open it.'); }); }
    else if (m.mime.startsWith('application/vnd.openxmlformats')) { const pre = node('pre'); block.append(pre); void import('../lib/exai-office').then(({ officePreview }) => officePreview(mediaBlob(m), m.mime)).then((text) => { pre.textContent = text; }).catch(() => { pre.textContent = T('Descarcă originalul pentru a-l deschide.', 'Скачай оригинал для открытия.', 'Download the original to open it.'); }); }
    else if (m.mime.startsWith('text/')) { const pre = node('pre'); block.append(pre); void mediaBlob(m).text().then((text) => { pre.textContent = text; }); }
    block.append(button(T('Distribuie / salvează fișierul', 'Поделиться / сохранить файл', 'Share / save file'), () => share('', m))); root.append(block);
  });
}
window.addEventListener('message', (event) => { if (event.source === window && event.data === 'exai-offline-ready') void reload().catch(error); });
render(); void reload().catch(error);
