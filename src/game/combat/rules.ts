export const COMBAT = { players:2, hp:100, roundSeconds:90, winningScore:3, wallSeconds:12, wallsPerRound:3, jumpSpeed:5.8, gravity:16, bodyRadius:0.38, bound:19 } as const;
export const WEAPONS = [
  { name:'EX RIFLE', magazine:30, reserve:120, damage:27, headDamage:54, interval:0.14, reload:1.8 },
  { name:'EX SMG', magazine:24, reserve:120, damage:19, headDamage:38, interval:0.09, reload:1.35 },
] as const;
export type Phase='lobby'|'playing'|'round'|'result';
export type Fighter=0|1;
export interface WeaponState {ammo:number;reserve:number;cooldown:number;reloading:number}
export interface CombatState {phase:Phase;elapsed:number;round:number;seconds:number;hp:[number,number];score:[number,number];weapons:[WeaponState,WeaponState];weapon:0|1;walls:number;roundWinner:Fighter|null;transition:number}
export function createCombat():CombatState {return {phase:'lobby',elapsed:0,round:1,seconds:COMBAT.roundSeconds,hp:[100,100],score:[0,0],weapons:makeWeapons(),weapon:0,walls:3,roundWinner:null,transition:0};}
function makeWeapons():[WeaponState,WeaponState] {return WEAPONS.map(w=>({ammo:w.magazine,reserve:w.reserve,cooldown:0,reloading:0})) as [WeaponState,WeaponState];}
export function startCombat(s:CombatState) {Object.assign(s,createCombat(),{phase:'playing'});}
export function advanceCombat(s:CombatState,dt:number) {
  if(s.phase!=='playing'&&s.phase!=='round')return;
  s.elapsed+=dt;
  if(s.phase==='round'){s.transition=Math.max(0,s.transition-dt);if(s.transition===0){s.phase='playing';s.round++;s.seconds=COMBAT.roundSeconds;s.hp=[100,100];s.weapons=makeWeapons();s.walls=3;}return;}
  s.seconds=Math.max(0,s.seconds-dt);
  s.weapons.forEach((w,i)=>{w.cooldown=Math.max(0,w.cooldown-dt);if(w.reloading>0){w.reloading=Math.max(0,w.reloading-dt);if(w.reloading===0){const spec=WEAPONS[i];if(!spec)return;const amount=Math.min(spec.magazine-w.ammo,w.reserve);w.ammo+=amount;w.reserve-=amount;}}});
  if(s.seconds===0)finishRound(s,s.hp[0]===s.hp[1]?null:s.hp[0]>s.hp[1]?0:1);
}
export function fireWeapon(s:CombatState):boolean {const w=s.weapons[s.weapon];if(s.phase!=='playing'||w.reloading>0||w.cooldown>0||w.ammo===0)return false;w.ammo--;w.cooldown=WEAPONS[s.weapon].interval;return true;}
export function reloadWeapon(s:CombatState):boolean {const w=s.weapons[s.weapon];if(s.phase!=='playing'||w.reloading>0||w.ammo>=WEAPONS[s.weapon].magazine||w.reserve===0)return false;w.reloading=WEAPONS[s.weapon].reload;return true;}
export function applyDamage(s:CombatState,target:Fighter,amount:number) {if(s.phase!=='playing'||!Number.isFinite(amount)||amount<=0)return;s.hp[target]=Math.max(0,s.hp[target]-amount);if(s.hp[target]===0)finishRound(s,target===0?1:0);}
export function finishRound(s:CombatState,winner:Fighter|null) {if(s.phase!=='playing')return;s.roundWinner=winner;if(winner!==null)s.score[winner]++;s.phase=s.score.some(v=>v>=COMBAT.winningScore)?'result':'round';s.transition=3;}
export function reserveWall(s:CombatState):boolean {if(s.phase!=='playing'||s.walls<1)return false;s.walls--;return true;}
export type Solid={x:number;z:number;w:number;d:number;h:number};
export const ARENA:Solid[]=[{x:-10,z:-8,w:6,d:7,h:5},{x:10,z:7,w:6,d:7,h:5},{x:0,z:0,w:4,d:2,h:1.3},{x:-6,z:4,w:3,d:2,h:1.4},{x:6,z:-4,w:3,d:2,h:1.4},{x:-12,z:7,w:2,d:4,h:2.2},{x:12,z:-8,w:2,d:4,h:2.2}];
export function resolveMove(old:{x:number;z:number},next:{x:number;z:number},height:number,solids:Solid[]) {
  const r=COMBAT.bodyRadius;let x=Math.max(-COMBAT.bound,Math.min(COMBAT.bound,next.x));let z=Math.max(-COMBAT.bound,Math.min(COMBAT.bound,next.z));
  const blocked=(px:number,pz:number)=>solids.some(b=>height<b.h&&Math.abs(px-b.x)<b.w/2+r&&Math.abs(pz-b.z)<b.d/2+r);
  if(blocked(x,old.z))x=old.x;if(blocked(x,z))z=old.z;return {x,z};
}
export function lookDelta(dx:number,dy:number,sx:number,sy:number) {return {yaw:dx*0.003*sx,pitch:-dy*0.003*sy};}