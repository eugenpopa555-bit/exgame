import { unzipSync } from 'fflate';
/** Safe text/table preview only; never executes macros or inserts document HTML. */
export async function officePreview(blob: Blob, mime: string): Promise<string> {
  let expanded = 0;
  const xmls = unzipSync(new Uint8Array(await blob.arrayBuffer()), { filter: (entry) => {
    if (!/^(word\/document|ppt\/slides\/slide\d+|xl\/sharedStrings|xl\/worksheets\/sheet\d+)\.xml$/.test(entry.name)) return false;
    expanded += entry.originalSize;
    if (expanded > 8 * 1024 * 1024) throw new Error('Document preview exceeds memory budget');
    return true;
  } });
  const parse = (name: string) => { const data = xmls[name]; if (!data) return null; const doc = new DOMParser().parseFromString(new TextDecoder().decode(data), 'application/xml'); if (doc.querySelector('parsererror')) throw new Error('Invalid document XML'); return doc; };
  const texts = (doc: Document, tag: string) => [...doc.getElementsByTagNameNS('*', tag)].map((n) => n.textContent ?? '');
  if (mime.includes('wordprocessingml')) { const doc = parse('word/document.xml'); if (!doc) throw new Error('Document missing'); return [...doc.getElementsByTagNameNS('*', 'p')].map((n) => texts(n as unknown as Document, 't').join('')).join('\n'); }
  if (mime.includes('presentationml')) return Object.keys(xmls).filter((n) => n.startsWith('ppt/slides/')).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).map((name, i) => { const doc = parse(name); return `${i + 1}\n${doc ? texts(doc, 't').join('\n') : ''}`; }).join('\n\n');
  if (mime.includes('spreadsheetml')) {
    const shared = parse('xl/sharedStrings.xml'); const strings = shared ? [...shared.getElementsByTagNameNS('*', 'si')].map((n) => [...n.getElementsByTagNameNS('*', 't')].map((t) => t.textContent).join('')) : [];
    return Object.keys(xmls).filter((n) => n.startsWith('xl/worksheets/')).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).map((name) => { const doc = parse(name); if (!doc) return ''; return [...doc.getElementsByTagNameNS('*', 'row')].map((row) => [...row.getElementsByTagNameNS('*', 'c')].map((cell) => { const value = cell.getElementsByTagNameNS('*', 'v')[0]?.textContent ?? ''; return cell.getAttribute('t') === 's' ? strings[Number(value)] ?? value : cell.getAttribute('t') === 'inlineStr' ? [...cell.getElementsByTagNameNS('*', 't')].map((t) => t.textContent).join('') : value; }).join('\t')).join('\n'); }).join('\n\n');
  }
  throw new Error('Unsupported document preview');
}
