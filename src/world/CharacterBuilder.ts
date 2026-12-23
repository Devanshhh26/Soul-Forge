import * as THREE from 'three';
import type { CosmeticDef, EnemyDef, EquippedCosmetics, WeaponDef } from '../types';
import { getAnimeFaceTexture, getClothTexture, getContactShadowTexture } from './ProceduralTextures';

export interface HumanoidRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  torso: THREE.Mesh;
  head: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  weaponMount: THREE.Group;
  weaponMesh: THREE.Group | null;
  capePivot: THREE.Group | null;
  auraMesh: THREE.Mesh | null;
}

const matCache = new Map<string, THREE.MeshStandardMaterial>();

export function toonMat(color: string, emissive?: string, emissiveIntensity = 0): THREE.MeshStandardMaterial {
  const key = `${color}_${emissive ?? ''}_${emissiveIntensity.toFixed(2)}`;
  const hit = matCache.get(key);
  if (hit) return hit;
  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(color),
    roughness: 0.62,
    metalness: 0.08,
    emissive: emissive ? new THREE.Color(emissive) : new THREE.Color(0x000000),
    emissiveIntensity,
  });
  matCache.set(key, mat);
  return mat;
}

export function texturedMat(
  map: THREE.Texture,
  opts?: { roughness?: number; metalness?: number; emissive?: string; emissiveIntensity?: number; color?: string }
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    map,
    color: opts?.color ? new THREE.Color(opts.color) : new THREE.Color('#ffffff'),
    roughness: opts?.roughness ?? 0.72,
    metalness: opts?.metalness ?? 0.06,
    emissive: opts?.emissive ? new THREE.Color(opts.emissive) : new THREE.Color(0x000000),
    emissiveIntensity: opts?.emissiveIntensity ?? 0,
  });
}

export function addContactShadow(parent: THREE.Object3D, radius = 0.95, y = 0.04): THREE.Mesh {
  const disc = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 2, radius * 2),
    new THREE.MeshBasicMaterial({
      map: getContactShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.85,
    })
  );
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = y;
  parent.add(disc);
  return disc;
}

export function buildSwordMesh(def: WeaponDef): THREE.Group {
  const group = new THREE.Group();
  group.scale.setScalar(1.18); // Exaggerated anime RPG presence!
  const animParts: Array<{ obj: THREE.Object3D; mode: 'spinY' | 'spinZ' | 'bob' | 'orbit'; speed: number; radius?: number; phase?: number; baseY?: number }> = [];

  const handleMat = texturedMat(getClothTexture(def.handleColor, '#111827'), { roughness: 0.78 });
  const guardMat = toonMat(def.guardColor, def.glowColor, def.rarity === 'common' ? 0.14 : 0.36);
  const glowInt =
    def.rarity === 'legendary' ? 0.85 : def.rarity === 'epic' ? 0.62 : def.rarity === 'rare' ? 0.42 : 0.16;
  const bladeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(def.bladeColor),
    metalness: def.id === 'fang_cleaver' ? 0.18 : 0.52,
    roughness: def.id === 'frostblade' ? 0.15 : 0.24,
    emissive: new THREE.Color(def.glowColor),
    emissiveIntensity: glowInt,
  });
  const neonMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(def.glowColor) });

  // Common wrapped hilt
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.068, 0.5, 8), handleMat);
  handle.position.y = 0.08;
  group.add(handle);

  // Pommel crystal
  const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), guardMat);
  pommel.position.y = -0.2;
  group.add(pommel);

  const addOrbitShards = (count: number, radius: number, yCenter: number, color: string, size = 0.11, speed = 2.8) => {
    const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color) });
    for (let i = 0; i < count; i++) {
      const shard = new THREE.Mesh(new THREE.OctahedronGeometry(size, 0), m);
      shard.position.y = yCenter;
      group.add(shard);
      animParts.push({
        obj: shard,
        mode: 'orbit',
        speed,
        radius,
        phase: (i / count) * Math.PI * 2,
        baseY: yCenter + (i % 2 === 0 ? 0.22 : -0.22),
      });
    }
  };

  switch (def.id) {
    case 'training_blade': {
      // Chunky playful hero practice blade with tassel & steel cap
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.13, 0.18), guardMat);
      guard.position.y = 0.36;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.16, 0.11), toonMat('#64748b'));
      cap.position.y = 0.44;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.82, 0.09), bladeMat);
      blade.position.y = 1.32;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.42, 4), bladeMat);
      tip.rotation.y = Math.PI / 4;
      tip.scale.set(1, 1, 0.48);
      tip.position.y = 2.4;
      const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.46, 0.04), toonMat('#38bdf8', '#38bdf8', 0.25));
      ribbon.position.set(0.08, -0.38, 0);
      ribbon.rotation.z = 0.25;
      group.add(guard, cap, blade, tip, ribbon);
      animParts.push({ obj: ribbon, mode: 'bob', speed: 3.4, baseY: -0.38 });
      break;
    }

    case 'iron_sword': {
      // Winged knight broadsword with beveled fuller & diamond studs
      const lg = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.17), guardMat);
      lg.position.set(-0.24, 0.36, 0);
      lg.rotation.z = 0.28;
      const rg = lg.clone();
      rg.position.x = 0.24;
      rg.rotation.z = -0.28;
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), neonMat);
      gem.position.set(0, 0.38, 0.09);
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.29, 2.05, 0.09), bladeMat);
      blade.position.y = 1.44;
      const fuller = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.55, 0.11), toonMat('#38bdf8', '#38bdf8', 0.3));
      fuller.position.y = 1.38;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.5, 4), bladeMat);
      tip.rotation.y = Math.PI / 4;
      tip.scale.set(1, 1, 0.45);
      tip.position.y = 2.7;
      group.add(lg, rg, gem, blade, fuller, tip);
      break;
    }

    case 'silver_blade': {
      // Sleek curved cyber-wind katana with crescent guard & floating fins
      const guard = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.045, 6, 14), guardMat);
      guard.rotation.x = Math.PI * 0.5;
      guard.position.y = 0.36;
      const segs = 5;
      for (let i = 0; i < segs; i++) {
        const seg = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.52, 0.06), bladeMat);
        seg.position.set(i * i * 0.022, 0.62 + i * 0.45, 0);
        seg.rotation.z = -i * 0.055;
        group.add(seg);
      }
      const fin = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.62, 3), neonMat);
      fin.position.set(-0.28, 1.45, 0);
      fin.rotation.z = 0.45;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.55, 4), neonMat);
      tip.position.set(0.54, 2.95, 0);
      tip.rotation.z = -0.28;
      group.add(guard, fin, tip);
      addOrbitShards(2, 0.42, 1.65, '#67e8f9', 0.09, 3.8);
      break;
    }

    case 'fang_cleaver': {
      // Brutal oversized serrated monster-fang greatsword!
      const h1 = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.55, 4), toonMat('#fef3c7'));
      h1.position.set(-0.34, 0.42, 0);
      h1.rotation.z = 0.95;
      const h2 = h1.clone();
      h2.position.x = 0.34;
      h2.rotation.z = -0.95;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.46, 2.35, 0.11), bladeMat);
      blade.position.y = 1.56;
      // Jagged serrated bone teeth along the spine!
      for (let i = 0; i < 6; i++) {
        const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.38, 4), toonMat('#fbbf24', '#f59e0b', 0.18));
        tooth.position.set(-0.34, 0.68 + i * 0.34, 0);
        tooth.rotation.z = 1.15;
        group.add(tooth);
      }
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.62, 4), bladeMat);
      tip.position.set(0.08, 2.95, 0);
      tip.rotation.z = -0.22;
      group.add(h1, h2, blade, tip);
      break;
    }

    case 'frostblade': {
      // Asymmetric crystalline icicle-shard greatsword + orbiting ice gems!
      const crystalGuard = new THREE.Mesh(new THREE.OctahedronGeometry(0.34, 0), neonMat);
      crystalGuard.scale.set(1.45, 0.55, 0.65);
      crystalGuard.position.y = 0.38;
      const mainBlade = new THREE.Mesh(new THREE.ConeGeometry(0.28, 2.8, 5), bladeMat);
      mainBlade.scale.set(1, 1, 0.4);
      mainBlade.position.y = 1.82;
      for (let i = 0; i < 4; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.62 + i * 0.08, 4), neonMat);
        spike.position.set(side * (0.24 + i * 0.02), 0.72 + i * 0.42, 0);
        spike.rotation.z = side * -0.78;
        group.add(spike);
      }
      group.add(crystalGuard, mainBlade);
      addOrbitShards(3, 0.52, 1.7, '#e0f2fe', 0.12, 3.2);
      break;
    }

    case 'flame_katana': {
      // Saw-toothed volcanic dragon-katana with blazing spine fins!
      const tsuba = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.09, 6), guardMat);
      tsuba.position.y = 0.36;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.55, 0.065), bladeMat);
      blade.position.set(0.08, 1.66, 0);
      blade.rotation.z = -0.06;
      const edge = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.45, 0.09), new THREE.MeshBasicMaterial({ color: '#fde047' }));
      edge.position.set(0.18, 1.65, 0);
      edge.rotation.z = -0.06;
      // Blazing back-edge flame fins
      for (let i = 0; i < 5; i++) {
        const flame = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.52, 4), neonMat);
        flame.position.set(-0.18 + i * 0.02, 0.72 + i * 0.44, 0);
        flame.rotation.z = 0.65;
        group.add(flame);
      }
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.65, 4), new THREE.MeshBasicMaterial({ color: '#fef08a' }));
      tip.position.set(0.22, 3.16, 0);
      tip.rotation.z = -0.2;
      group.add(tsuba, blade, edge, tip);
      addOrbitShards(3, 0.48, 1.85, '#f97316', 0.11, 4.4);
      break;
    }

    case 'storm_reaver': {
      // Wild zigzag thunderbolt blade with crackling orbiting orbs!
      const coil = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.07, 6, 12), toonMat('#3b82f6', '#60a5fa', 0.5));
      coil.position.y = 0.4;
      const segCount = 6;
      for (let i = 0; i < segCount; i++) {
        const zig = new THREE.Mesh(new THREE.BoxGeometry(0.28 - i * 0.025, 0.52, 0.09), i % 2 === 0 ? bladeMat : neonMat);
        const xOff = i % 2 === 0 ? -0.18 : 0.18;
        zig.position.set(xOff, 0.66 + i * 0.39, 0);
        zig.rotation.z = i % 2 === 0 ? -0.45 : 0.45;
        group.add(zig);
      }
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.68, 4), neonMat);
      tip.position.set(0.12, 3.1, 0);
      group.add(coil, tip);
      addOrbitShards(4, 0.6, 1.75, '#fde047', 0.12, 5.2);
      break;
    }

    case 'shadowfang': {
      // Twisted dark-void crescent blade with glowing eye gem & void halo!
      const guard = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), new THREE.MeshBasicMaterial({ color: '#e879f9' }));
      guard.position.set(0, 0.4, 0.08);
      for (const s of [-1, 1]) {
        const wing = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.78, 4), guardMat);
        wing.position.set(s * 0.44, 0.54, 0);
        wing.rotation.z = s * -0.92;
        group.add(wing);
      }
      // Curved void twin prongs
      for (let i = 0; i < 5; i++) {
        const seg = new THREE.Mesh(new THREE.BoxGeometry(0.26 - i * 0.02, 0.56, 0.09), bladeMat);
        seg.position.set(-Math.sin(i * 0.45) * 0.24, 0.72 + i * 0.44, 0);
        seg.rotation.z = 0.26 - i * 0.12;
        group.add(seg);
      }
      const coreRing = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.045, 6, 18), neonMat);
      coreRing.position.y = 1.65;
      group.add(guard, coreRing);
      animParts.push({ obj: coreRing, mode: 'spinY', speed: 3.4 });
      addOrbitShards(3, 0.58, 2.0, '#c084fc', 0.13, 3.8);
      break;
    }

    case 'celestial_edge': {
      // ULTIMATE GOD-SLAYER WINGED STARLIGHT GREATSWORD + SPINNING HALO!
      const wingMat = toonMat('#fbbf24', '#fde047', 0.6);
      for (const s of [-1, 1]) {
        const w1 = new THREE.Mesh(new THREE.ConeGeometry(0.2, 1.05, 4), wingMat);
        w1.position.set(s * 0.58, 0.58, 0);
        w1.rotation.z = s * -1.05;
        const w2 = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.78, 4), neonMat);
        w2.position.set(s * 0.46, 0.9, 0);
        w2.rotation.z = s * -0.78;
        group.add(w1, w2);
      }
      // Split twin starlight blades around a glowing sun-cyan core
      const leftBlade = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.65, 0.085), bladeMat);
      leftBlade.position.set(-0.17, 1.82, 0);
      const rightBlade = leftBlade.clone();
      rightBlade.position.x = 0.17;
      const core = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.95, 0.1), new THREE.MeshBasicMaterial({ color: '#38bdf8' }));
      core.position.y = 1.92;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.85, 4), wingMat);
      tip.scale.set(1, 1, 0.45);
      tip.position.y = 3.55;
      // Floating celestial halo ring spinning right around the blade!
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.06, 8, 24), new THREE.MeshBasicMaterial({ color: '#fef08a' }));
      halo.position.y = 1.85;
      halo.rotation.x = Math.PI * 0.5;
      group.add(leftBlade, rightBlade, core, tip, halo);
      animParts.push({ obj: halo, mode: 'spinZ', speed: 2.8 });
      addOrbitShards(5, 0.78, 1.95, '#38bdf8', 0.14, 3.6);
      break;
    }

    case 'tempest_glaive': {
      // Twin-bladed crackling storm halberd with electric cyclone ring!
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 2.35, 8), toonMat('#1e3a8a'));
      shaft.position.y = 1.1;
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.75, 0.085), bladeMat);
      head.position.y = 2.5;
      for (const s of [-1, 1]) {
        const wing = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.95, 4), neonMat);
        wing.position.set(s * 0.42, 2.15, 0);
        wing.rotation.z = s * -0.78;
        group.add(wing);
      }
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.05, 6, 18), new THREE.MeshBasicMaterial({ color: '#fde047' }));
      ring.position.y = 2.25;
      ring.rotation.x = Math.PI * 0.5;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.65, 4), new THREE.MeshBasicMaterial({ color: '#fde047' }));
      tip.position.y = 3.6;
      group.add(shaft, head, ring, tip);
      animParts.push({ obj: ring, mode: 'spinZ', speed: 4.2 });
      addOrbitShards(4, 0.7, 2.25, '#fde047', 0.11, 5.4);
      break;
    }

    case 'crimson_reaper': {
      // Giant curved blood-moon demon scythe-sword with glowing crimson eye!
      const guard = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), new THREE.MeshBasicMaterial({ color: '#f43f5e' }));
      guard.position.set(0, 0.42, 0.08);
      for (let i = 0; i < 6; i++) {
        const seg = new THREE.Mesh(new THREE.BoxGeometry(0.32 - i * 0.025, 0.56, 0.085), bladeMat);
        seg.position.set(Math.sin(i * 0.42) * 0.48, 0.72 + i * 0.46, 0);
        seg.rotation.z = -0.35 + i * 0.14;
        group.add(seg);
      }
      const hook = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.05, 4), new THREE.MeshBasicMaterial({ color: '#e11d48' }));
      hook.position.set(-0.28, 3.05, 0);
      hook.rotation.z = 1.25;
      group.add(guard, hook);
      addOrbitShards(4, 0.66, 1.9, '#fb7185', 0.12, 3.8);
      break;
    }

    case 'void_monarch': {
      // Colossal twin-edge monolith blade surrounded by orbiting dark prisms!
      const core = new THREE.Mesh(new THREE.BoxGeometry(0.46, 2.75, 0.11), toonMat('#180528', '#a855f7', 0.7));
      core.position.y = 1.75;
      for (const s of [-1, 1]) {
        const edge = new THREE.Mesh(new THREE.BoxGeometry(0.11, 2.65, 0.12), new THREE.MeshBasicMaterial({ color: s === -1 ? '#c084fc' : '#f43f5e' }));
        edge.position.set(s * 0.28, 1.75, 0);
        const horn = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.85, 4), guardMat);
        horn.position.set(s * 0.48, 0.62, 0);
        horn.rotation.z = s * -0.95;
        group.add(edge, horn);
      }
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.78, 4), bladeMat);
      tip.position.y = 3.45;
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.06, 6, 6), new THREE.MeshBasicMaterial({ color: '#c084fc' }));
      halo.position.y = 1.8;
      halo.rotation.x = Math.PI * 0.5;
      group.add(core, tip, halo);
      animParts.push({ obj: halo, mode: 'spinZ', speed: 3.1 });
      addOrbitShards(5, 0.82, 1.85, '#f43f5e', 0.13, 3.4);
      break;
    }

    case 'solar_phoenix': {
      // Radiant winged phoenix sun-greatsword with eternal solar halo!
      const sunMat = new THREE.MeshBasicMaterial({ color: '#fde047' });
      for (const s of [-1, 1]) {
        for (let k = 0; k < 2; k++) {
          const feather = new THREE.Mesh(
            new THREE.ConeGeometry(0.16, 1.15 - k * 0.28, 4),
            k === 0 ? toonMat('#f97316', '#fb923c', 0.75) : sunMat
          );
          feather.position.set(s * (0.52 + k * 0.14), 0.58 + k * 0.34, 0);
          feather.rotation.z = s * (-1.05 + k * 0.22);
          group.add(feather);
        }
      }
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.34, 2.8, 0.1), bladeMat);
      blade.position.y = 1.85;
      const sunCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.34, 0), sunMat);
      sunCore.position.y = 1.25;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.85, 4), sunMat);
      tip.position.y = 3.6;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.06, 8, 24), new THREE.MeshBasicMaterial({ color: '#f97316' }));
      ring.position.y = 1.9;
      ring.rotation.x = Math.PI * 0.5;
      group.add(blade, sunCore, tip, ring);
      animParts.push({ obj: ring, mode: 'spinZ', speed: 3.8 });
      addOrbitShards(5, 0.88, 2.0, '#fde047', 0.13, 4.4);
      break;
    }

    case 'infinity_katana': {
      // ULTIMATE PRISMATIC COSMIC KATANA — Dual Counter-Rotating Halos + 6 Crystals!
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.15, 0.08), bladeMat);
      blade.position.set(0.06, 1.98, 0);
      blade.rotation.z = -0.04;
      const edgeCyan = new THREE.Mesh(new THREE.BoxGeometry(0.09, 3.05, 0.1), new THREE.MeshBasicMaterial({ color: '#38bdf8' }));
      edgeCyan.position.set(0.16, 1.98, 0);
      edgeCyan.rotation.z = -0.04;
      const edgeGold = new THREE.Mesh(new THREE.BoxGeometry(0.09, 3.05, 0.1), new THREE.MeshBasicMaterial({ color: '#fde047' }));
      edgeGold.position.set(-0.04, 1.98, 0);
      edgeGold.rotation.z = -0.04;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.9, 4), new THREE.MeshBasicMaterial({ color: '#f0f9ff' }));
      tip.position.set(0.16, 3.88, 0);
      const h1 = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.055, 8, 28), new THREE.MeshBasicMaterial({ color: '#38bdf8' }));
      h1.position.y = 1.95;
      h1.rotation.x = Math.PI * 0.5;
      const h2 = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.05, 8, 24), new THREE.MeshBasicMaterial({ color: '#c084fc' }));
      h2.position.y = 2.0;
      h2.rotation.y = Math.PI * 0.25;
      group.add(blade, edgeCyan, edgeGold, tip, h1, h2);
      animParts.push({ obj: h1, mode: 'spinZ', speed: 3.6 });
      animParts.push({ obj: h2, mode: 'spinY', speed: -4.2 });
      addOrbitShards(6, 0.92, 2.0, '#fde047', 0.13, 4.8);
      break;
    }

    default: {
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.12, 0.15), guardMat);
      guard.position.y = 0.36;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(def.bladeWidth, def.bladeLength, 0.08), bladeMat);
      blade.position.y = 0.38 + def.bladeLength * 0.5;
      group.add(guard, blade);
    }
  }

  group.userData.animParts = animParts;
  return group;
}

export function updateRigWeaponFX(rig: HumanoidRig, time: number): void {
  const spinHalo = rig.head.getObjectByName('spin_halo');
  if (spinHalo) {
    spinHalo.rotation.z = time * 2.4;
    spinHalo.position.y = 1.05 + Math.sin(time * 3.0) * 0.06;
  }
  const parts = rig.weaponMesh?.userData?.animParts as
    | Array<{ obj: THREE.Object3D; mode: 'spinY' | 'spinZ' | 'bob' | 'orbit'; speed: number; radius?: number; phase?: number; baseY?: number }>
    | undefined;
  if (!parts || parts.length === 0) return;
  for (const p of parts) {
    if (p.mode === 'spinY') {
      p.obj.rotation.y = time * p.speed;
    } else if (p.mode === 'spinZ') {
      p.obj.rotation.z = time * p.speed;
    } else if (p.mode === 'bob') {
      p.obj.rotation.z = 0.25 + Math.sin(time * p.speed) * 0.18;
    } else if (p.mode === 'orbit') {
      const a = time * p.speed + (p.phase ?? 0);
      const r = p.radius ?? 0.5;
      p.obj.position.set(Math.cos(a) * r, (p.baseY ?? 1.6) + Math.sin(a * 1.5) * 0.16, Math.sin(a) * r);
      p.obj.rotation.y = a * 2;
      p.obj.rotation.x = a;
    }
  }
}

export interface HumanoidOptions {
  bodyColor: string;
  pantsColor?: string;
  skinColor?: string;
  hairColor?: string;
  accentColor?: string;
  eyeColor?: string;
  hasHairSpikes?: boolean;
  hasCape?: boolean;
  hasHorns?: boolean;
  hasCrown?: boolean;
  scale?: number;
  weaponColor?: string;
  isRanged?: boolean;
  isNPC?: boolean;
  isBoss?: boolean;
  isEnemy?: boolean;
}

export function buildHumanoid(opts: HumanoidOptions): HumanoidRig {
  const root = new THREE.Group();
  const s = opts.scale ?? 1;
  root.scale.setScalar(s);

  // Grounded contact shadow disc
  addContactShadow(root, opts.isBoss ? 1.55 : 0.92, 0.05);

  const bodyPivot = new THREE.Group();
  bodyPivot.position.y = 0.9;
  root.add(bodyPivot);

  // Textured torso tunic / armor
  const bodyMat = texturedMat(getClothTexture(opts.bodyColor, opts.accentColor), { roughness: 0.65 });
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.94, 1.06, 0.56), bodyMat);
  torso.position.y = 0.53;
  bodyPivot.add(torso);

  // Belt & buckle
  const belt = new THREE.Mesh(
    new THREE.BoxGeometry(0.98, 0.19, 0.6),
    toonMat('#1e293b')
  );
  belt.position.y = 0.12;
  bodyPivot.add(belt);
  const buckle = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.2, 0.64),
    toonMat(opts.accentColor ?? '#fbbf24', opts.isBoss ? opts.accentColor : undefined, opts.isBoss ? 0.45 : 0.15)
  );
  buckle.position.y = 0.12;
  bodyPivot.add(buckle);

  // Collar / scarf trim
  const collar = new THREE.Mesh(
    new THREE.BoxGeometry(0.78, 0.16, 0.62),
    toonMat(opts.accentColor ?? '#38bdf8', opts.isBoss ? opts.accentColor : undefined, opts.isBoss ? 0.35 : 0)
  );
  collar.position.y = 1.02;
  bodyPivot.add(collar);

  // Shoulder pauldrons
  if (!opts.isNPC || opts.hasCape) {
    const padGeo = new THREE.BoxGeometry(0.44, 0.25, 0.54);
    const padMat = toonMat(opts.accentColor ?? '#38bdf8', opts.isBoss ? opts.accentColor : undefined, opts.isBoss ? 0.28 : 0.05);
    const lp = new THREE.Mesh(padGeo, padMat);
    lp.position.set(-0.62, 0.96, 0);
    lp.rotation.z = 0.14;
    const rp = lp.clone();
    rp.position.x = 0.62;
    rp.rotation.z = -0.14;
    bodyPivot.add(lp, rp);
  }

  // Head with crisp painted anime face texture on the front (+Z)
  const head = new THREE.Group();
  head.position.y = 1.44;
  bodyPivot.add(head);

  const skin = opts.skinColor ?? '#fcd9b6';
  const skinMat = toonMat(skin);
  const faceTex = getAnimeFaceTexture(
    skin,
    opts.eyeColor ?? (opts.isBoss || opts.isEnemy ? opts.accentColor ?? '#ef4444' : '#2563eb'),
    Boolean(opts.isBoss || opts.isEnemy),
    Boolean(opts.isNPC)
  );
  const faceMat = texturedMat(faceTex, { roughness: 0.72 });
  const headMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.76, 0.72, 0.72),
    [skinMat, skinMat, skinMat, skinMat, faceMat, skinMat]
  );
  head.add(headMesh);

  // Hair / helmet
  if (opts.hairColor) {
    const hairMat = toonMat(opts.hairColor);
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.26, 0.8), hairMat);
    top.position.set(0, 0.34, -0.02);
    head.add(top);

    const back = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.56, 0.24), hairMat);
    back.position.set(0, 0.11, -0.32);
    head.add(back);

    const sideGeo = new THREE.BoxGeometry(0.14, 0.38, 0.52);
    const lSide = new THREE.Mesh(sideGeo, hairMat);
    lSide.position.set(-0.37, 0.08, -0.06);
    const rSide = lSide.clone();
    rSide.position.x = 0.37;
    head.add(lSide, rSide);

    if (opts.hasHairSpikes) {
      const spikeGeo = new THREE.ConeGeometry(0.19, 0.55, 5);
      for (let i = -1; i <= 1; i++) {
        const sp = new THREE.Mesh(spikeGeo, hairMat);
        sp.position.set(i * 0.24, 0.53, -0.06);
        sp.rotation.x = -0.38;
        sp.rotation.z = -i * 0.28;
        head.add(sp);
      }
      const bang = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.34, 4), hairMat);
      bang.position.set(0.12, 0.27, 0.39);
      bang.rotation.x = 2.05;
      head.add(bang);
    }
  }

  if (opts.hasHorns) {
    const hornMat = toonMat(opts.accentColor ?? '#fbbf24', opts.accentColor, 0.42);
    const hornGeo = new THREE.ConeGeometry(0.12, 0.6, 5);
    const lh = new THREE.Mesh(hornGeo, hornMat);
    lh.position.set(-0.33, 0.56, 0.05);
    lh.rotation.z = 0.48;
    const rh = lh.clone();
    rh.position.x = 0.33;
    rh.rotation.z = -0.48;
    head.add(lh, rh);
  }

  if (opts.hasCrown) {
    const crown = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.36, 0.28, 6),
      toonMat('#fbbf24', '#fbbf24', 0.48)
    );
    crown.position.y = 0.52;
    head.add(crown);
  }

  // Arms with gauntlets
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.68, 0.94, 0);
  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.68, 0.94, 0);
  bodyPivot.add(leftArmPivot, rightArmPivot);

  const armGeo = new THREE.BoxGeometry(0.34, 0.64, 0.34);
  const armMat = toonMat(opts.bodyColor);
  const cuffMat = toonMat(opts.accentColor ?? '#38bdf8');
  const handMat = toonMat(skin);

  const makeArm = (pivot: THREE.Group) => {
    const upper = new THREE.Mesh(armGeo, armMat);
    upper.position.y = -0.26;
    const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.22, 0.37), cuffMat);
    cuff.position.y = -0.62;
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.2, 0.31), handMat);
    hand.position.y = -0.8;
    pivot.add(upper, cuff, hand);
  };
  makeArm(leftArmPivot);
  makeArm(rightArmPivot);

  // Weapon mount attached to right hand
  const weaponMount = new THREE.Group();
  weaponMount.position.set(0, -0.78, 0.14);
  weaponMount.rotation.x = Math.PI * 0.48;
  rightArmPivot.add(weaponMount);

  let weaponMesh: THREE.Group | null = null;
  if (opts.weaponColor) {
    const wg = new THREE.Group();
    if (opts.isRanged) {
      const staff = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.065, 2.25, 8),
        toonMat('#78350f')
      );
      staff.position.y = 0.6;
      const orb = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.26, 0),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(opts.weaponColor) })
      );
      orb.position.y = 1.82;
      wg.add(staff, orb);
    } else {
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.062, 0.45, 6), toonMat('#3f3f46'));
      handle.position.y = 0.1;
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.11, 0.15), toonMat(opts.accentColor ?? '#64748b'));
      guard.position.y = 0.34;
      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(opts.isBoss ? 0.34 : 0.21, opts.isBoss ? 2.6 : 1.8, 0.08),
        toonMat(opts.weaponColor, opts.isBoss ? opts.accentColor : undefined, opts.isBoss ? 0.42 : 0.1)
      );
      blade.position.y = 0.36 + (opts.isBoss ? 1.3 : 0.9);
      wg.add(handle, guard, blade);
    }
    weaponMount.add(wg);
    weaponMesh = wg;
  }

  // Legs with stylized boots
  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.24, 0.04, 0);
  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.24, 0.04, 0);
  bodyPivot.add(leftLegPivot, rightLegPivot);

  const legMat = toonMat(opts.pantsColor ?? '#1e293b');
  const bootMat = toonMat('#0f172a');
  const makeLeg = (pivot: THREE.Group) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.62, 0.38), legMat);
    leg.position.y = -0.32;
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.41, 0.28, 0.44), bootMat);
    boot.position.set(0, -0.74, 0.03);
    pivot.add(leg, boot);
  };
  makeLeg(leftLegPivot);
  makeLeg(rightLegPivot);

  // Flowing anime scarf / cape
  let capePivot: THREE.Group | null = null;
  if (opts.hasCape) {
    capePivot = new THREE.Group();
    capePivot.position.set(0, 0.96, -0.32);
    const cape = new THREE.Mesh(
      new THREE.BoxGeometry(0.86, 1.2, 0.08),
      texturedMat(getClothTexture(opts.accentColor ?? '#ef4444', '#ffffff'), { roughness: 0.72 })
    );
    cape.position.y = -0.58;
    capePivot.add(cape);
    bodyPivot.add(capePivot);
  }

  // Boss ground aura ring
  let auraMesh: THREE.Mesh | null = null;
  if (opts.isBoss) {
    const aura = new THREE.Mesh(
      new THREE.RingGeometry(1.15, 1.52, 28),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(opts.accentColor ?? '#ef4444'),
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.58,
        depthWrite: false,
      })
    );
    aura.rotation.x = -Math.PI / 2;
    aura.position.y = 0.08;
    root.add(aura);
    auraMesh = aura;
  }

  return {
    root,
    bodyPivot,
    torso,
    head,
    leftArmPivot,
    rightArmPivot,
    leftLegPivot,
    rightLegPivot,
    weaponMount,
    weaponMesh,
    capePivot,
    auraMesh,
  };
}

export function buildEnemyRig(def: EnemyDef): HumanoidRig {
  const skinByArchetype: Record<EnemyDef['archetype'], string> = {
    swordsman: '#d1d5db',
    assassin: '#9ca3af',
    brute: '#a8a29e',
    ranged: '#e2e8f0',
    elite: '#cbd5e1',
    boss: '#64748b',
  };
  return buildHumanoid({
    bodyColor: def.bodyColor,
    pantsColor: '#111827',
    skinColor: skinByArchetype[def.archetype],
    hairColor: def.isBoss ? def.accentColor : def.bodyColor,
    accentColor: def.accentColor,
    eyeColor: def.accentColor,
    weaponColor: def.weaponColor,
    scale: def.scale,
    hasHorns: def.isBoss || def.archetype === 'elite' || def.archetype === 'brute',
    hasCrown: def.id.includes('monarch') || def.id.includes('sovereign'),
    hasCape: def.isBoss || def.archetype === 'elite',
    isRanged: def.archetype === 'ranged',
    isBoss: def.isBoss,
    isEnemy: true,
  });
}

export function setRigWeapon(rig: HumanoidRig, weapon: WeaponDef): void {
  if (rig.weaponMesh) {
    rig.weaponMount.remove(rig.weaponMesh);
  }
  const mesh = buildSwordMesh(weapon);
  rig.weaponMount.add(mesh);
  rig.weaponMesh = mesh;
}

/** Builds and applies funky 3D hats, wings, capes, outfits, and pants/boots live onto the player rig. */
export function applyCosmeticsToRig(
  rig: HumanoidRig,
  equipped: EquippedCosmetics,
  lookup: (id: string) => CosmeticDef | undefined
): void {
  const hatDef = lookup(equipped.hat);
  const capeDef = lookup(equipped.cape);
  const outfitDef = lookup(equipped.outfit);
  const pantsDef = lookup(equipped.pants);

  // 1. Outfit color & armor trim swap
  if (outfitDef) {
    rig.torso.material = texturedMat(getClothTexture(outfitDef.primaryColor, outfitDef.accentColor), { roughness: 0.62 });
    const armMat = toonMat(outfitDef.primaryColor);
    const cuffMat = toonMat(outfitDef.accentColor, outfitDef.rarity === 'legendary' || outfitDef.rarity === 'epic' ? outfitDef.accentColor : undefined, outfitDef.rarity === 'legendary' ? 0.35 : 0.12);
    for (const arm of [rig.leftArmPivot, rig.rightArmPivot]) {
      if (arm.children[0] instanceof THREE.Mesh) arm.children[0].material = armMat;
      if (arm.children[1] instanceof THREE.Mesh) arm.children[1].material = cuffMat;
    }
    // Update belt buckle (child 2), collar (child 3), and shoulder pauldrons (children 4 & 5) on bodyPivot
    const pMat = toonMat(outfitDef.accentColor, outfitDef.rarity === 'legendary' ? outfitDef.accentColor : undefined, outfitDef.rarity === 'legendary' ? 0.35 : 0.08);
    if (rig.bodyPivot.children[2] instanceof THREE.Mesh) rig.bodyPivot.children[2].material = pMat;
    if (rig.bodyPivot.children[3] instanceof THREE.Mesh) rig.bodyPivot.children[3].material = pMat;
    if (rig.bodyPivot.children[4] instanceof THREE.Mesh) rig.bodyPivot.children[4].material = pMat;
    if (rig.bodyPivot.children[5] instanceof THREE.Mesh) rig.bodyPivot.children[5].material = pMat;
  }

  // 2. Pants & boots swap
  if (pantsDef) {
    const legMat = toonMat(pantsDef.primaryColor);
    const bootMat = toonMat(pantsDef.accentColor, pantsDef.rarity === 'rare' || pantsDef.rarity === 'epic' || pantsDef.rarity === 'legendary' ? pantsDef.accentColor : undefined, pantsDef.rarity === 'legendary' ? 0.45 : pantsDef.rarity === 'epic' || pantsDef.rarity === 'rare' ? 0.3 : 0.0);
    for (const leg of [rig.leftLegPivot, rig.rightLegPivot]) {
      if (leg.children[0] instanceof THREE.Mesh) leg.children[0].material = legMat;
      if (leg.children[1] instanceof THREE.Mesh) leg.children[1].material = bootMat;
    }
  }

  // 3. Funky Hat Slot (remove old hat attachment first)
  const oldHat = rig.head.getObjectByName('cosmetic_hat');
  if (oldHat) rig.head.remove(oldHat);
  if (hatDef && hatDef.id !== 'hat_none') {
    const hg = new THREE.Group();
    hg.name = 'cosmetic_hat';
    if (hatDef.id === 'straw_hat') {
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.88, 0.08, 18), toonMat('#facc15'));
      brim.position.y = 0.44;
      const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.36, 16), toonMat('#facc15'));
      dome.position.y = 0.64;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.49, 0.5, 0.11, 16), toonMat('#ef4444'));
      band.position.y = 0.52;
      hg.add(brim, dome, band);
    } else if (hatDef.id === 'kitsune_mask') {
      for (const s of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.58, 4), toonMat('#f8fafc'));
        ear.position.set(s * 0.28, 0.68, 0.04);
        ear.rotation.z = s * -0.22;
        const inner = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.38, 4), toonMat('#ef4444', '#ef4444', 0.25));
        inner.position.set(s * 0.28, 0.66, 0.12);
        inner.rotation.z = s * -0.22;
        hg.add(ear, inner);
      }
    } else if (hatDef.id === 'cyber_visor') {
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.22, 0.2), new THREE.MeshBasicMaterial({ color: '#22d3ee' }));
      visor.position.set(0, 0.06, 0.38);
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.48, 0.26), toonMat('#0ea5e9', '#22d3ee', 0.5));
      fin.position.set(0.46, 0.24, -0.04);
      hg.add(visor, fin);
    } else if (hatDef.id === 'demon_horns') {
      for (const s of [-1, 1]) {
        const h1 = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.68, 5), toonMat('#dc2626', '#ef4444', 0.55));
        h1.position.set(s * 0.36, 0.62, 0.08);
        h1.rotation.z = s * -0.58;
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.34, 5), new THREE.MeshBasicMaterial({ color: '#fde047' }));
        tip.position.set(s * 0.54, 0.88, 0.08);
        tip.rotation.z = s * -0.22;
        hg.add(h1, tip);
      }
    } else if (hatDef.id === 'celestial_halo') {
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.38, 0.26, 6), toonMat('#fbbf24', '#fde047', 0.55));
      crown.position.y = 0.56;
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.06, 8, 24), new THREE.MeshBasicMaterial({ color: '#38bdf8' }));
      halo.position.y = 1.05;
      halo.rotation.x = Math.PI * 0.5;
      halo.name = 'spin_halo';
      hg.add(crown, halo);
    }
    rig.head.add(hg);
  }

  // 4. Cape / Wings Back Slot
  if (rig.capePivot && capeDef) {
    while (rig.capePivot.children.length > 0) {
      rig.capePivot.remove(rig.capePivot.children[0]);
    }
    if (capeDef.id === 'angel_wings') {
      const wMat = toonMat('#f8fafc', '#fde047', 0.35);
      const tMat = new THREE.MeshBasicMaterial({ color: '#fde047' });
      for (const s of [-1, 1]) {
        const w1 = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.42, 0.1), wMat);
        w1.position.set(s * 0.72, -0.1, -0.08);
        w1.rotation.z = s * 0.42;
        const w2 = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.34, 0.09), wMat);
        w2.position.set(s * 0.62, -0.45, -0.08);
        w2.rotation.z = s * 0.18;
        const w3 = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.75, 4), tMat);
        w3.position.set(s * 1.18, 0.25, -0.08);
        w3.rotation.z = s * -0.95;
        rig.capePivot.add(w1, w2, w3);
      }
    } else if (capeDef.id === 'dragon_wings') {
      const dMat = toonMat('#312e81', '#a855f7', 0.55);
      const nMat = new THREE.MeshBasicMaterial({ color: '#38bdf8' });
      for (const s of [-1, 1]) {
        const membrane = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.56, 0.12), dMat);
        membrane.position.set(s * 0.85, -0.08, -0.1);
        membrane.rotation.z = s * 0.38;
        const spike1 = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.92, 4), nMat);
        spike1.position.set(s * 1.4, 0.32, -0.1);
        spike1.rotation.z = s * -0.82;
        const spike2 = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.68, 4), nMat);
        spike2.position.set(s * 1.0, -0.58, -0.1);
        spike2.rotation.z = s * -1.42;
        rig.capePivot.add(membrane, spike1, spike2);
      }
    } else {
      const cape = new THREE.Mesh(
        new THREE.BoxGeometry(0.88, 1.24, 0.08),
        texturedMat(getClothTexture(capeDef.primaryColor, capeDef.accentColor), { roughness: 0.7 })
      );
      cape.position.y = -0.6;
      rig.capePivot.add(cape);
    }
  }
}
