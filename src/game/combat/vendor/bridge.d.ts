import type * as THREE from 'three';
export class Input {
  constructor(target?: Window);
  pressed: Set<string>;
  axis: {x:number; y:number};
  running: boolean;
  _jump: boolean;
  sample(): {x:number;y:number};
  consumeJump(): boolean;
  consumeAttack(id:string): boolean;
  dispose(): void;
}
export class CameraRig {
  constructor(element:HTMLCanvasElement);
  camera:THREE.PerspectiveCamera;
  controls:import('three/addons/controls/OrbitControls.js').OrbitControls;
  readonly azimuth:number;
  setAnchor(x:number,y:number,z:number):void;
  setAim(active:boolean,ads?:boolean):void;
  setPointerLocked(on:boolean):void;
  look(yaw:number,pitch:number):void;
  punch(pitch:number,yaw:number):void;
  update(dt:number):void;
  resize(width:number,height:number):void;
  dispose():void;
}
export class ThirdPersonController {
  constructor(character:unknown,input:Input,rig:CameraRig);
  velocity:THREE.Vector2;
  speed:number;
  aimYaw:number|null;
  speedScale:number;
  update(dt:number):void;
  reset():void;
}
export class Locomotion {
  constructor(mixer:THREE.AnimationMixer,clips:Record<string,THREE.AnimationClip>,overrides?:unknown[]);
  setSpeed(speed:number,direction?:number,lateral?:number):void;
  setStance(stance:string):void;
  update(dt:number):void;
}
export type Placement={bone:string;position:number[];rotation:number[];scale:number;mirror?:boolean[]};
export class EquipmentManager {
  constructor(character:unknown,library:unknown);
  autosave:boolean;
  equip(id:string,placement?:Placement):Promise<unknown>;
  get(id:string):{model:THREE.Object3D;mount:THREE.Group;placement:Placement}|null;
  setPlacement(id:string,patch:Partial<Placement>):void;
  update(dt:number):void;
  dispose():void;
}
export class MuzzleFlash {
  group:THREE.Group;
  flash(position:THREE.Vector3,direction:THREE.Vector3):void;
  update(dt:number,camera:THREE.Camera):void;
  dispose():void;
}
export class ImpactSparks {
  points:THREE.Points;
  burst(point:THREE.Vector3,direction:THREE.Vector3):void;
  update(dt:number):void;
  dispose():void;
}
export function nearestBody(enemies:Iterable<unknown>,origin:THREE.Vector3,direction:THREE.Vector3,max:number):{enemy:unknown;distance:number;head:boolean}|null;
export const settings: {
  camera:{distance:number;minPolar:number;maxPolar:number;fov:number;targetHeight:number};
  character:{facing:number;turnRate:number};
  locomotion:{enabled:boolean;walkSpeed:number;runSpeed:number;idleThreshold:number};
  gunplay:{shoulder:number;muzzle:{color:string};impact:{color:string}};
};