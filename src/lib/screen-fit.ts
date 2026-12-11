import { useEffect } from 'react';

// One phone-sized layout on every phone. The design is left alone only between
// FIT_MIN and FIT_MAX CSS px of screen short side, a band narrow enough that nothing
// re-flows inside it; everywhere else (narrower phones, changed DPI, "Smallest width",
// display size) the whole page is scaled uniformly so the layout width lands on the
// nearest edge of the band. Scaling goes through the viewport tag, so vw/dvh units,
// media queries, safe areas and canvases all follow.
export const FIT_MIN = 412;
export const FIT_MAX = 430;
export const FIT_WIDE = 430;
// Any short side a phone can report, including extreme developer DPI values.
export const FIT_LOW = 120;
export const FIT_HIGH = 6000;

/** Uniform page scale for a screen whose short side is `shortSide` CSS px. */
export function fitScale(shortSide: number): number {
  if (!Number.isFinite(shortSide) || shortSide < FIT_LOW || shortSide > FIT_HIGH) return 1;
  const target = shortSide < FIT_MIN ? FIT_MIN : shortSide > FIT_MAX ? FIT_WIDE : shortSide;
  return Math.round((shortSide / target) * 10000) / 10000;
}

/** Phones only: tablets in desktop mode and computers keep their own layout. */
export function fitsPhone(userAgent: string): boolean {
  return /Android|iPhone|iPod/i.test(userAgent);
}

export const VIEWPORT_BASE = 'user-scalable=no, viewport-fit=cut, interactive-widget=resizes-content';

// On Android the tag names the layout width as well as the scale. A bare initial-scale
// is enough for Chrome, but an Android WebView can keep its own layout width and treat
// the scale as a zoom, which shows half the page and lets it be dragged sideways. iPhone
// keeps the bare form: its screen.width does not follow rotation.
export function fitViewport(scale: number, width = 0): string {
  return `${width > 0 ? `width=${width}, ` : ''}initial-scale=${scale}, minimum-scale=${scale}, maximum-scale=${scale}, ${VIEWPORT_BASE}`;
}

export const VIEWPORT_PLAIN = `width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=1, ${VIEWPORT_BASE}`;

/** True when the browser laid the page out at the width the scaled tag asked for. */
export function fitHeld(innerWidth: number, expected: number): boolean {
  return Math.abs(innerWidth - expected) <= Math.max(12, expected * 0.04);
}

// Runs in <head> before first paint. It adds its own viewport tag (never edits the
// rendered one, so hydration is untouched) and re-adds it whenever the app's tag is
// rendered again, because browsers apply the viewport tag they processed last.
// Guarded to run once: the router may execute a head script again on the client, and
// two copies would each re-add their tag in answer to the other, freezing the page.
// On Android it checks twice that the layout really took the asked width; when it did
// not (a WebView that only zooms, a pop-up window), it gives up for this page load and
// puts the plain tag back, so the worst case is the unscaled layout, never a cut one.
// Self-contained on purpose: function sources are renamed by the production build.
export const SCREEN_FIT_SCRIPT = `(function(){try{
if(!/Android|iPhone|iPod/i.test(navigator.userAgent))return;
if(window.__screenFit)return;window.__screenFit=1;
var droid=/Android/i.test(navigator.userAgent);
function scale(){var s=Math.min(screen.width,screen.height);if(!(s>=${FIT_LOW}&&s<=${FIT_HIGH}))return 1;
var t=s<${FIT_MIN}?${FIT_MIN}:s>${FIT_MAX}?${FIT_WIDE}:s;return Math.round(s/t*10000)/10000}
var own=null,last=1,lastW=0,dead=0,misses=0,timer=0;
function check(){timer=0;
if(dead||!own||last===1)return;
var iw=window.innerWidth,exp=screen.width/last;
if(!iw){timer=setTimeout(check,600);return}
if(Math.abs(iw-exp)<=Math.max(12,exp*0.04)){misses=0;return}
misses++;
if(misses<2){timer=setTimeout(check,600);return}
dead=1;own.content='${VIEWPORT_PLAIN}';own.setAttribute('data-screen-fit','1');
}
function apply(force){
if(dead)return;
var k=scale(),w=droid?Math.round(screen.width/k):0;
if(k===1&&!own)return;
if(k===last&&w===lastW&&own&&!force)return;
last=k;lastW=w;
if(own)own.remove();
own=document.createElement('meta');own.name='viewport';own.setAttribute('data-screen-fit',String(k));
own.content=(w?'width='+w+', ':'')+'initial-scale='+k+', minimum-scale='+k+', maximum-scale='+k+', ${VIEWPORT_BASE}';
document.head.appendChild(own);
if(droid){misses=0;if(timer)clearTimeout(timer);timer=setTimeout(check,600)}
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
