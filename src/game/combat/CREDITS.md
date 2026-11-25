# EX COMBAT 3D source and asset audit

## Reused source
`vendor/` contains the actual source supplied in soldierthirdpersonthreejs-main.zip, not a screenshot recreation. Original repository: https://github.com/Xinba210/soldierthirdpersonthreejs. MIT license © 2026 mohamedachrefelouafi is retained as `vendor/LICENSE`.

The EX runtime reuses CameraRig, Input, ThirdPersonController, Locomotion, EquipmentManager, Hitboxes, MuzzleFlash and ImpactSparks. New modules adapt these to native GLB clips, EX authentication, ammunition, training rounds, arena collision and touch/HUD controls. The upstream App, editor and FBX integration remain preserved for reference but are not auto-started.

## Runtime assets
- Male Swat: Quaternius Ultimate Modular Men Pack, https://quaternius.com/packs/ultimatemodularcharacters.html, CC0 1.0; GLB mirror https://github.com/LuanDucate/Ducz.CharacterCreator/blob/main/public/models/Male/Swat.glb. 8,794 triangles; 24 native animations. License verified 2026-11-25.
- Female Soldier: Quaternius Ultimate Modular Women Pack, https://quaternius.com/packs/ultimatemodularwomen.html, CC0 1.0; GLB mirror https://github.com/LuanDucate/Ducz.CharacterCreator/blob/main/public/models/Female/Soldier.glb. 7,900 triangles; 24 native animations. License verified 2026-11-25.
- EX rifle, SMG and crates: Kenney Blaster Kit, https://kenney.nl/assets/blaster-kit, CC0 1.0; external color atlas packed into the hosted GLBs. License verified 2026-11-25.
- Arena architecture, EX wall pattern and concrete texture are original procedural assets. Shot audio is a disposable Web Audio synthesis fallback; the upstream archive contains no sound recordings.

These are articulated, clothed human models in a stylized low-poly art direction, not photorealistic soldiers. Their authored flat-color materials are not described as detailed texture maps.

## Assets deliberately not distributed
The uploaded source identifies the soldier/material library as Barcelo's work on Sketchfab, and rifle comments identify another Sketchfab export. No asset-specific license or exact source-model page is included. The MIT code license does not establish raw-model redistribution rights. Those FBX/GLB bytes, original armor, attachments, Mixamo animations and unknown texture provenance are not uploaded or bundled into EX COMBAT.

## Remaining production scope
- Full upstream experience with original FBX animation retargeting, original equipment catalog and material studio cannot be claimed verified without legally distributable matching assets.
- Online competitive combat requires a separately hosted authoritative simulation with validated inputs, collision/hit history, rate limits, score settlement, EX account-bound short-lived tickets, room/invitation authorization and reconnection. Existing KW/friend/profile access remains unchanged; no pretend matchmaker or client-authored competitive winner is implemented.
- Physical Android APK, touch feel, speakers and real-GPU performance require a connected device; desktop/mobile browser layout testing is not APK certification.