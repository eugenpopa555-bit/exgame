import { useEffect, useState } from 'react';
import { validAdSlot, validPublisher } from './ads';

declare global {
  interface Window { adsbygoogle?: unknown[] }
}

let loading: { key: string; promise: Promise<boolean> } | null = null;

/**
 * Loads the Google AdSense engine once per publisher code.
 * False when the code is not a real AdSense publisher or the network refuses; never throws.
 */
export function loadAdsense(publisher: string): Promise<boolean> {
  if (typeof window === 'undefined' || !validPublisher(publisher)) return Promise.resolve(false);
  if (loading?.key === publisher) return loading.promise;
  const src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${publisher}`;
  const promise = new Promise<boolean>((resolve) => {
    if (document.querySelector(`script[src="${src}"]`)) { resolve(true); return; }
    const script = document.createElement('script');
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.src = src;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });
  loading = { key: publisher, promise };
  return promise;
}

/**
 * One AdSense block on the site. Nothing is rendered until the engine is really there,
 * so a wrong code, a blocked request or an empty ad leaves the page exactly as it was.
 */
export function AdsenseSlot({ publisher, slot, className }: { publisher: string; slot: string; className?: string }) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!validPublisher(publisher) || !validAdSlot(slot)) return;
    let live = true;
    void loadAdsense(publisher).then((ok) => { if (live && ok) setReady(true); });
    return () => { live = false; };
  }, [publisher, slot]);

  useEffect(() => {
    if (!ready) return;
    try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch { /* nothing to show */ }
  }, [ready]);

  if (!ready) return null;
  return <ins
    className={`adsbygoogle ${className ?? ''}`.trim()}
    style={{ display: 'block' }}
    data-ad-client={publisher}
    data-ad-slot={slot}
    data-ad-format="auto"
    data-full-width-responsive="true"
  />;
}
