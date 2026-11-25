// Only browser-safe source subsystems enter the EX runtime. The original App,
// editors and FBX assets remain preserved, but are not auto-started or shipped.
export { CameraRig } from './core/CameraRig.js';
export { Input } from './core/Input.js';
export { ThirdPersonController } from './animation/ThirdPersonController.js';
export { Locomotion } from './animation/Locomotion.js';
export { EquipmentManager } from './equipment/EquipmentManager.js';
export { MuzzleFlash, ImpactSparks } from './vfx/GunFX.js';
export { nearestBody } from './combat/Hitboxes.js';
export { settings } from './config/settings.js';