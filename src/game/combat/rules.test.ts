import {describe,it,expect} from 'vitest';
import {COMBAT,createCombat,startCombat,fireWeapon,reloadWeapon,advanceCombat,applyDamage,reserveWall,resolveMove,lookDelta} from './rules';
import {normalizeControl} from './settings';
describe('EX Combat actual game rules',()=>{
  it('has exactly two fighters for 1 VS 1',()=>{expect(COMBAT.players).toBe(2);expect(createCombat().hp).toEqual([100,100]);});
  it('requires ammunition and spends one round per authorized shot',()=>{const s=createCombat();startCombat(s);expect(fireWeapon(s)).toBe(true);expect(s.weapons[0].ammo).toBe(29);expect(fireWeapon(s)).toBe(false);s.weapons[0].ammo=0;advanceCombat(s,1);expect(fireWeapon(s)).toBe(false);});
  it('reload transfers reserve without creating ammunition',()=>{const s=createCombat();startCombat(s);s.weapons[0].ammo=4;expect(reloadWeapon(s)).toBe(true);expect(fireWeapon(s)).toBe(false);advanceCombat(s,1.8);expect(s.weapons[0]).toMatchObject({ammo:30,reserve:94,reloading:0});});
  it('a lethal hit scores once and does not mutate any prize wallet',()=>{const s=createCombat();startCombat(s);applyDamage(s,1,100);applyDamage(s,1,100);expect(s.score).toEqual([1,0]);expect(s.phase).toBe('round');expect('diamonds' in s).toBe(false);});
  it('limits temporary walls and restores them only for the next round',()=>{const s=createCombat();startCombat(s);expect([reserveWall(s),reserveWall(s),reserveWall(s),reserveWall(s)]).toEqual([true,true,true,false]);applyDamage(s,1,100);advanceCombat(s,3);expect(s.walls).toBe(3);expect(s.round).toBe(2);});
  it('obstacles block movement but allow sliding on the free axis',()=>{expect(resolveMove({x:0,z:0},{x:1.5,z:1},0,[{x:2,z:0,w:1,d:1,h:3}])).toEqual({x:0,z:1});});
  it('uses independent horizontal and vertical sensitivity with consistent look directions',()=>{expect(lookDelta(100,100,2,1)).toEqual({yaw:0.6,pitch:-0.3});});
  it('keeps resized transparent HUD controls within sensible bounds',()=>{expect(normalizeControl({x:-1,y:2,size:500,opacity:0})).toEqual({x:0.04,y:0.88,size:160,opacity:0.2});});
});