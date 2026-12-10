import { useEffect } from 'react';

// One phone-sized layout on every phone. The design is fluid between FIT_MIN and
// FIT_MAX CSS px of screen short side; outside that range (changed DPI, "Smallest
// width", display size, very small or very large phones) the whole page is scaled
// uniformly so the layout width lands back inside it. Scaling goes through the
// viewport tag, so vw/dvh units, media queries, safe areas and canvases all follow.
export const FIT_MIN = 360;
export const FIT_MAX = 448;
export const FIT_WIDE = 430;

/** Uniform page scale for a screen whose short side is `shortSide` CSS px. */
export function fitScale(shortSide: number): number {
  if (!Number.isFinite(shortSide) || shortSide < 200 || shortSide > 1400) return 1;
  const target = shortSide < FIT_MIN ? FIT_MIN : shortSide > FIT_MAX ? FIT_WIDE : shortSide;
  return Math.round((shortSide / target) * 10000) / 10000;
}

/** Phones only: tablets in desktop mode and computers keep their own layout. */
export function fitsPhone(userAgent: string): boolean {
  return /Android|iPhone|iPod/i.test(userAgent);
}

export const VIEWPORT_BASE = 'user-scalable=no, viewport-fit=cut, interactive-widget=resizes-content';

// No width on purpose: with width=device-width a scale above 1 only zooms in,
// while a bare initial-scale makes the layout width device-width / scale.
export function fitViewport(scale: number): string {
  return `initial-scale=${scale}, minimum-scale=${scale}, maximum-scale=${scale}, ${VIEWPORT_BASE}`;
}

// Runs in <head> before first paint. It adds its own viewport tag (never edits the
// rendered one, so hydration is untouched) and re-adds it whenever the app's tag is
// rendered again, because browsers apply the viewport tag they processed last.
// Guarded to run once: the router may execute a head script again on the client, and
// two copies would each re-add their tag in answer to the other, freezing the page.
// Self-contained on purpose: function sources are renamed by the production build.
export const SCREEN_FIT_SCRIPT = `(function(){try{
if(!/Android|iPhone|iPod/i.test(navigator.userAgent))return;
if(window.__screenFit)return;window.__screenFit=1;
function scale(){var s=Math.min(screen.width,screen.height);if(!(s>=200&&s<=1400))return 1;
var t=s<${FIT_MIN}?${FIT_MIN}:s>${FIT_MAX}?${FIT_WIDE}:s;return Math.round(s/t*10000)/10000}
var own=null,last=1;
function apply(force){
var k=scale();
if(k===1&&!own)return;
if(k===last&&own&&!force)return;
last=k;
if(own)own.remove();
own=document.createElement('meta');own.name='viewport';own.setAttribute('data-screen-fit',String(k));
own.content='initial-scale='+k+', minimum-scale='+k+', maximum-scale='+k+', ${VIEWPORT_BASE}';
document.head.appendChild(own);
}
apply(false);
new MutationObserver(function(list){for(var i=0;i<list.length;i++){var m=list[i];
if(m.type==='attributes'){var t=m.target;if(t.nodeName==='META'&&t.getAttribute('name')==='viewport'&&!t.hasAttribute('data-screen-fit')){apply(true);return}}
else for(var j=0;j<m.addedNodes.length;j++){var n=m.addedNodes[j];if(n.nodeName==='META'&&n.getAttribute('name')==='viewport'&&!n.hasAttribute('data-screen-fit')){apply(true);return}}
}}).observe(document.head,{childList:true,subtree:true,attributes:true,attributeFilter:['content']});
addEventListener('resize',function(){apply(false)});
}catch(e){}})();`;

const TYPING = new Set(['text', 'search', 'email', 'tel', 'url', 'password', 'number', '']);

function typingTarget(node: Element | null): boolean {
  if (!node) return false;
  if (node instanceof HTMLTextAreaElement) return true;
  if (node instanceof HTMLInputElement) return TYPING.has(node.type);
  return node instanceof HTMLElement && node.isContentEditable;
}

/** True when a typing field is focused and the visible height dropped by a keyboard's worth. */
export function keyboardOpen(typing: boolean, height: number, fullHeight: number): boolean {
  return typing && fullHeight - height > 120;
}

/** Marks <html data-keyboard> while the on-screen keyboard is up, so fixed bars can step aside. */
export function useKeyboardFlag() {
  useEffect(() => {
    const view = window.visualViewport;
    let width = window.innerWidth;
    let full = view?.height ?? window.innerHeight;
    const update = () => {
      const height = view?.height ?? window.innerHeight;
      if (window.innerWidth !== width) { width = window.innerWidth; full = height; }
      if (height > full) full = height;
      document.documentElement.toggleAttribute('data-keyboard', keyboardOpen(typingTarget(document.activeElement), height, full));
    };
    update();
    view?.addEventListener('resize', update);
    window.addEventListener('resize', update);
    document.addEventListener('focusin', update);
    document.addEventListener('focusout', update);
    return () => {
      view?.removeEventListener('resize', update);
      window.removeEventListener('resize', update);
      document.removeEventListener('focusin', update);
      document.removeEventListener('focusout', update);
      document.documentElement.removeAttribute('data-keyboard');
    };
  }, []);
}
