import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { estimateProfit, eur, useShopProducts, type ShopProduct } from "@/lib/shop";
import { prepareImage, uploadImage } from "@/lib/storage";
import { btnGhost, btnSm, field } from "./ui";

export function ShopAdmin() {
  const q = useShopProducts(true);
  const [fx, setFx] = useState(0.92);
  const [feePct, setFeePct] = useState(2.9);
  const [feeFixed, setFeeFixed] = useState(0.25);
  return (
    <div className="space-y-3">
      <div className="glass-card grid grid-cols-3 gap-2 p-3 text-xs">
        <label>USD→EUR<input className={field} type="number" step="0.001" value={fx} onChange={(e) => setFx(+e.target.value)} /></label>
        <label>Comision %<input className={field} type="number" step="0.1" value={feePct} onChange={(e) => setFeePct(+e.target.value)} /></label>
        <label>Comision fix €<input className={field} type="number" step="0.01" value={feeFixed} onChange={(e) => setFeeFixed(+e.target.value)} /></label>
      </div>
      {q.data?.map((p) => <Row key={p.id} p={p} fx={fx} feePct={feePct} feeFixed={feeFixed} onSaved={() => q.refetch()} />)}
    </div>
  );
}

function Row({ p, fx, feePct, feeFixed, onSaved }: { p: ShopProduct; fx: number; feePct: number; feeFixed: number; onSaved: () => void }) {
  const [price, setPrice] = useState(p.price_eur?.toString() ?? "");
  const [cost, setCost] = useState(p.supplier_cost_usd.toString());
  const [markup, setMarkup] = useState("");
  const priceN = parseFloat(price);
  const prof = Number.isFinite(priceN) ? estimateProfit(priceN, +cost, fx, feePct, feeFixed) : null;
  const save = async (patch: Partial<ShopProduct>) => {
    const { error } = await supabase.from("shop_products").update(patch).eq("id", p.id);
    if (error) toast.error(error.message); else { toast.success("Salvat"); onSaved(); }
  };
  const onFile = async (f?: File) => {
    if (!f) return;
    const blob = await prepareImage(f, 3, 512);
    const path = blob && (await uploadImage("site-media", "shop", blob));
    if (!path) { toast.error("Eroare imagine"); return; }
    await save({ image_path: path });
  };
  return (
    <div className="glass-card space-y-2 p-3 text-sm">
      <div className="flex items-center justify-between"><b>{p.diamonds} 💎 · {p.sku}</b><span className="text-xs text-muted-foreground">{p.active ? "activ" : "inactiv"}</span></div>
      <div className="grid grid-cols-3 gap-2 text-xs">
        <label>Cost USD<input className={field} type="number" step="0.01" value={cost} onChange={(e) => setCost(e.target.value)} /></label>
        <label>Preț EUR<input className={field} type="number" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} /></label>
        <label>Adaos %<input className={field} type="number" value={markup} placeholder="ex. 30" onChange={(e) => { setMarkup(e.target.value); const m = parseFloat(e.target.value); if (Number.isFinite(m)) setPrice((+cost * fx * (1 + m / 100)).toFixed(2)); }} /></label>
      </div>
      <p className="text-xs">Cost ≈ {eur(+cost * fx)} · Brut {eur(prof?.gross)} · Net {eur(prof?.net)}</p>
      {prof && prof.net <= 0 && <p className="text-xs text-destructive">⚠ Prețul nu acoperă costurile estimate.</p>}
      <div className="flex flex-wrap gap-2">
        <button className={btnSm} onClick={() => save({ price_eur: Number.isFinite(priceN) ? priceN : null, supplier_cost_usd: +cost })}>Salvează</button>
        <button className={btnGhost} onClick={() => save({ active: !p.active })}>{p.active ? "Dezactivează" : "Activează"}</button>
        <button className={btnGhost} onClick={() => save({ available: !p.available })}>{p.available ? "Marchează indisponibil" : "Marchează disponibil"}</button>
        <label className={`${btnGhost} cursor-pointer`}>Imagine<input type="file" accept="image/*" hidden onChange={(e) => onFile(e.target.files?.[0])} /></label>
      </div>
    </div>
  );
}
