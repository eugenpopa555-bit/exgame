import { useEffect, useState } from 'react';
export type HomeButtons = {social:boolean; calendar:boolean; sensi:boolean};
const key='ex-home-buttons';
export function readHomeButtons():HomeButtons {
  try { const v=JSON.parse(localStorage.getItem(key) ?? '{}'); return {social:v.social===true,calendar:v.calendar===true,sensi:v.sensi===true}; } catch {return {social:false,calendar:false,sensi:false};}
}
export function useHomeButtons() {
  const [hidden,setHidden]=useState<HomeButtons>({social:false,calendar:false,sensi:false});
  const [revealed,setRevealed]=useState(false);
  useEffect(()=>{
    const load=()=>{setHidden(readHomeButtons());setRevealed(false);};
    const toggle=()=>setRevealed(v=>!v);
    load(); window.addEventListener('ex-home-buttons',load); window.addEventListener('ex-home-doubletap',toggle);
    return ()=>{window.removeEventListener('ex-home-buttons',load);window.removeEventListener('ex-home-doubletap',toggle);};
  },[]);
  return {hidden,revealed,save:(next:HomeButtons)=>{try{localStorage.setItem(key,JSON.stringify(next));}catch{} window.dispatchEvent(new Event('ex-home-buttons'));}};
}
