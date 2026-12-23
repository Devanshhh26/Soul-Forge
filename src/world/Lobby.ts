import * as THREE from 'three';
import type { DuelistDef, NPCId } from '../types';
import { getDuelistByNPC, getPet } from '../data/database';
import { addContactShadow, buildHumanoid, texturedMat, toonMat, type HumanoidRig } from './CharacterBuilder';
import { buildPetMesh, updatePetRig, type PetRig } from './PetBuilder';
import {
  makeBoxCollider,
  makeCircleCollider,
  resolveWorldCollisions,
  type WorldCollider,
} from './Colliders';
import {
  getCobbleTexture,
  getGrassTexture,
  getRoofTilesTexture,
  getStoneWallTexture,
  getWoodPlanksTexture,
} from './ProceduralTextures';

export interface LobbyNPC {
  id: NPCId;
  name: string;
  role: string;
  icon: string;
  pos: THREE.Vector3;
  rig: HumanoidRig;
  marker: THREE.Mesh;
}

export interface TrainingDummy {
  root: THREE.Group;
  pos: THREE.Vector3;
  hitTimer: number;
}

interface WanderingVillager {
  duelist: DuelistDef;
  rig: HumanoidRig;
  pos: THREE.Vector3;
  target: THREE.Vector3;
  yaw: number;
  speed: number;
  waitTimer: number;
  animTime: number;
  phaseOffset: number;
}

const DIFF_COLORS: Record<string, string> = {
  Easy: '#4ade80',
  Normal: '#38bdf8',
  Hard: '#f97316',
  Master: '#c084fc',
  Mythic: '#fde047',
};

function makeNameplateSprite(title: string, subtitle: string, accent: string, diffLabel?: string): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 280;
  c.height = diffLabel ? 96 : 76;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = 'rgba(10, 16, 32, 0.88)';
  ctx.beginPath();
  ctx.roundRect(8, 8, 264, diffLabel ? 80 : 60, 16);
  ctx.fill();
  ctx.strokeStyle = diffLabel ? (DIFF_COLORS[diffLabel] ?? accent) : accent;
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px system-ui, Segoe UI, sans-serif';
  ctx.fillText(title, 140, 36);

  ctx.fillStyle = accent;
  ctx.font = 'bold 16px system-ui, Segoe UI, sans-serif';
  ctx.fillText(subtitle, 140, 56);

  if (diffLabel) {
    const dc = DIFF_COLORS[diffLabel] ?? '#fde047';
    ctx.fillStyle = dc;
    ctx.font = 'bold 17px system-ui, Segoe UI, sans-serif';
    ctx.fillText(`⚔ DUEL: ${diffLabel.toUpperCase()}`, 140, 79);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(4.5, diffLabel ? 1.54 : 1.25, 1);
  return sprite;
}

export class LobbyWorld {
  readonly group = new THREE.Group();
  readonly npcs: LobbyNPC[] = [];
  readonly portalPos = new THREE.Vector3(0, 0, -29.5);
  readonly dummy: TrainingDummy;
  readonly spawnPos = new THREE.Vector3(0, 0, 15.5);
  readonly arenaRadius = 42; // Grand expanded fantasy town!
  readonly colliders: WorldCollider[] = [];

  private portalRing: THREE.Mesh;
  private portalInner: THREE.Mesh;
  private fountainRipple: THREE.Mesh | null = null;
  private banners: THREE.Mesh[] = [];
  private villagers: WanderingVillager[] = [];
  private displayPets: Array<{ rig: PetRig; baseY: number; phase: number }> = [];
  private forgeGlow: THREE.PointLight | null = null;
  private petGlow: THREE.PointLight | null = null;
  private portalGlow: THREE.PointLight | null = null;
  private animTime = 0;

  private readonly waypoints: THREE.Vector3[] = [
    new THREE.Vector3(0, 0, 10.5),
    new THREE.Vector3(-8.5, 0, 8.5),
    new THREE.Vector3(8.5, 0, 8.5),
    new THREE.Vector3(-12.5, 0, 0),
    new THREE.Vector3(12.5, 0, 0),
    new THREE.Vector3(-9.5, 0, -9.5),
    new THREE.Vector3(9.5, 0, -9.5),
    new THREE.Vector3(0, 0, -14.5),
    new THREE.Vector3(-15.5, 0, -2.5),
    new THREE.Vector3(15.5, 0, -2.5),
    new THREE.Vector3(12.0, 0, 12.0),
    new THREE.Vector3(-15.5, 0, 11.5),
    new THREE.Vector3(-10.0, 0, -18.5),
    new THREE.Vector3(9.5, 0, -19.5),
    new THREE.Vector3(0, 0, 19.5),
  ];

  constructor() {
    this.buildGround();
    this.buildSurroundingHills();
    this.buildBuildings();
    this.buildDecorations();

    const portal = this.buildPortal();
    this.portalRing = portal.ring;
    this.portalInner = portal.inner;

    this.dummy = this.buildTrainingDummy(new THREE.Vector3(-19.5, 0, 14.5));
    this.buildSecondaryDummy(new THREE.Vector3(-23.2, 0, 11.2));
    this.spawnNPCs();
    this.spawnVillagers();
  }

  private buildGround(): void {
    // Lush textured village meadow extending beyond wall
    const grass = new THREE.Mesh(
      new THREE.CylinderGeometry(this.arenaRadius + 16, this.arenaRadius + 24, 1.8, 40),
      texturedMat(getGrassTexture(12, 12), { roughness: 0.92 })
    );
    grass.position.y = -0.9;
    this.group.add(grass);

    // Grand cobblestone central plaza
    const plaza = new THREE.Mesh(
      new THREE.CylinderGeometry(14.5, 15.0, 0.16, 32),
      texturedMat(getCobbleTexture(6, 6), { roughness: 0.85 })
    );
    plaza.position.y = 0.02;
    this.group.add(plaza);

    // Decorative stone rim around plaza
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(14.6, 0.28, 6, 36),
      texturedMat(getStoneWallTexture(12, 1, '#94a3b8', '#475569'), { roughness: 0.8 })
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.14;
    this.group.add(rim);

    // Inner compass mosaic ring
    const innerRing = new THREE.Mesh(
      new THREE.RingGeometry(5.6, 6.8, 32),
      toonMat('#64748b')
    );
    innerRing.rotation.x = -Math.PI / 2;
    innerRing.position.y = 0.11;
    this.group.add(innerRing);

    // Wide cobblestone boulevards radiating to every district
    const pathMat = texturedMat(getCobbleTexture(2, 6), { roughness: 0.86 });
    const paths: Array<[number, number, number, number, number]> = [
      [0, -14.5, 6.0, 28, 0], // North to Portal
      [0, 14.0, 5.2, 16, 0], // South spawn avenue
      [-15.5, -3.5, 4.8, 22, Math.PI * 0.44], // West to Blacksmith
      [15.5, -3.5, 4.8, 22, -Math.PI * 0.44], // East to Magic Shop
      [-13.5, 10.0, 4.2, 18, Math.PI * 0.28], // SW to Training Yard
      [13.5, 10.0, 4.2, 18, -Math.PI * 0.28], // SE to Weapon Shop
      [-11.0, -17.0, 3.8, 16, Math.PI * 0.17], // NW to Material Merchant
      [11.5, -17.0, 3.8, 16, -Math.PI * 0.19], // NE to Pets Shop
    ];
    for (const [x, z, w, l, rot] of paths) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, l), pathMat);
      p.position.set(x, 0.03, z);
      p.rotation.y = rot;
      this.group.add(p);
    }

    // Grand perimeter castle stone wall with battlements
    const wallMat = texturedMat(getStoneWallTexture(4, 1, '#94a3b8', '#475569'), { roughness: 0.85 });
    const capMat = toonMat('#cbd5e1');
    const segments = 28;
    for (let i = 0; i < segments; i++) {
      const angle = (i / segments) * Math.PI * 2;
      const r = this.arenaRadius + 0.8;
      const x = Math.cos(angle) * r;
      const z = Math.sin(angle) * r;
      const wall = new THREE.Mesh(new THREE.BoxGeometry(9.6, 2.2, 1.35), wallMat);
      wall.position.set(x, 1.1, z);
      wall.rotation.y = -angle + Math.PI * 0.5;
      this.group.add(wall);

      const post = new THREE.Mesh(new THREE.BoxGeometry(1.9, 3.1, 1.9), wallMat);
      post.position.set(x, 1.55, z);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.35, 2.2), capMat);
      cap.position.set(x, 3.25, z);
      this.group.add(post, cap);

      // Banners every 4th pillar
      if (i % 4 === 0) {
        const banner = new THREE.Mesh(
          new THREE.BoxGeometry(1.15, 2.35, 0.12),
          toonMat(i % 8 === 0 ? '#0ea5e9' : '#f97316')
        );
        const inward = new THREE.Vector3(-Math.cos(angle), 0, -Math.sin(angle));
        banner.position.set(x + inward.x * 1.15, 2.15, z + inward.z * 1.15);
        banner.rotation.y = -angle + Math.PI * 0.5;
        this.group.add(banner);
        this.banners.push(banner);
      }
    }
  }

  private buildSurroundingHills(): void {
    // Distant layered alpine peaks and rolling green hills around the village horizon
    const hillColors = ['#22c55e', '#16a34a', '#15803d', '#4ade80'];
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const dist = 62 + (i % 3) * 14;
      const h = 14 + (i % 4) * 8;
      const r = 13 + (i % 3) * 6;
      const hill = new THREE.Mesh(
        new THREE.ConeGeometry(r, h, 7),
        toonMat(hillColors[i % hillColors.length])
      );
      hill.position.set(Math.cos(a) * dist, h * 0.42 - 1.5, Math.sin(a) * dist);
      hill.rotation.y = i * 0.9;
      this.group.add(hill);

      // Snow caps on tall background peaks
      if (i % 3 === 0) {
        const cap = new THREE.Mesh(
          new THREE.ConeGeometry(r * 0.36, h * 0.34, 7),
          toonMat('#f8fafc')
        );
        cap.position.set(Math.cos(a) * dist, h * 0.78 - 1.5, Math.sin(a) * dist);
        this.group.add(cap);
      }
    }
  }

  private buildShopHouse(
    pos: THREE.Vector3,
    rotY: number,
    wallColor: string,
    roofColor: string,
    awningColor: string,
    signColor: string,
    scale = 1.18
  ): THREE.Group {
    const house = new THREE.Group();
    house.position.copy(pos);
    house.rotation.y = rotY;
    house.scale.setScalar(scale);

    // Contact shadow footprint
    addContactShadow(house, 4.8, 0.05);

    // Stone foundation
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(6.8, 0.75, 5.6),
      texturedMat(getStoneWallTexture(3, 1, '#64748b', '#334155'), { roughness: 0.85 })
    );
    base.position.y = 0.37;
    house.add(base);

    // Textured timber walls
    const walls = new THREE.Mesh(
      new THREE.BoxGeometry(6.0, 3.8, 4.8),
      texturedMat(getWoodPlanksTexture(2, 2, wallColor), { roughness: 0.78 })
    );
    walls.position.y = 2.6;
    house.add(walls);

    // Timber corner beams
    const beamMat = toonMat('#4a2f1b');
    for (const bx of [-3.05, 3.05]) {
      for (const bz of [-2.45, 2.45]) {
        const beam = new THREE.Mesh(new THREE.BoxGeometry(0.36, 4.0, 0.36), beamMat);
        beam.position.set(bx, 2.6, bz);
        house.add(beam);
      }
    }

    // Glowing cozy windows
    const winMat = new THREE.MeshBasicMaterial({ color: '#fef08a' });
    const frameMat = toonMat('#4a2f1b');
    for (const wx of [-1.8, 1.8]) {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.05, 0.14), frameMat);
      frame.position.set(wx, 2.95, 2.44);
      const pane = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.78, 0.16), winMat);
      pane.position.set(wx, 2.95, 2.45);
      house.add(frame, pane);
    }

    // Scalloped tile roof
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(5.2, 2.95, 4),
      texturedMat(getRoofTilesTexture(roofColor, 3, 2), { roughness: 0.7 })
    );
    roof.rotation.y = Math.PI * 0.25;
    roof.scale.set(1.16, 1, 0.96);
    roof.position.y = 5.85;
    house.add(roof);

    // Awning
    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(5.6, 0.26, 2.0),
      texturedMat(getWoodPlanksTexture(3, 1, awningColor), { roughness: 0.7 })
    );
    awning.position.set(0, 2.9, 3.2);
    awning.rotation.x = 0.28;
    house.add(awning);

    // Glowing signboard
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(2.8, 0.78, 0.2),
      toonMat(signColor, signColor, 0.28)
    );
    sign.position.set(0, 3.9, 2.55);
    house.add(sign);

    // Shop counter
    const counter = new THREE.Mesh(
      new THREE.BoxGeometry(4.6, 1.1, 1.0),
      texturedMat(getWoodPlanksTexture(2, 1, '#78350f'), { roughness: 0.8 })
    );
    counter.position.set(0, 0.56, 3.05);
    house.add(counter);

    // Warm lanterns
    const lanternMat = new THREE.MeshBasicMaterial({ color: '#fef08a' });
    for (const lx of [-2.5, 2.5]) {
      const l = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), lanternMat);
      l.position.set(lx, 2.25, 3.8);
      house.add(l);
    }

    this.group.add(house);
    // Solid oriented collider covering foundation & shop counter
    this.colliders.push(makeBoxCollider(pos.x, pos.z, 7.0 * scale, 6.2 * scale, rotY));
    return house;
  }

  private buildBuildings(): void {
    // 1. Blacksmith Forge (West)
    const forge = this.buildShopHouse(
      new THREE.Vector3(-25.5, 0, -6.5),
      Math.PI * 0.4,
      '#6b7280',
      '#7f1d1d',
      '#ea580c',
      '#f97316',
      1.25
    );
    const chimney = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 6.8, 1.5),
      texturedMat(getStoneWallTexture(1, 3, '#475569', '#1e293b'))
    );
    chimney.position.set(-2.1, 4.5, -1.2);
    forge.add(chimney);
    const embers = new THREE.Mesh(
      new THREE.BoxGeometry(1.25, 0.55, 1.25),
      new THREE.MeshBasicMaterial({ color: '#f97316' })
    );
    embers.position.set(-1.5, 1.05, 3.9);
    forge.add(embers);
    const anvil = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.78, 0.7), toonMat('#1e293b'));
    anvil.position.set(2.4, 0.5, 4.0);
    forge.add(anvil);

    this.forgeGlow = new THREE.PointLight('#fb923c', 2.4, 18);
    this.forgeGlow.position.set(-19.5, 2.8, -4.5);
    this.group.add(this.forgeGlow);

    // 2. Magic Tower & Shop (East)
    const magic = this.buildShopHouse(
      new THREE.Vector3(25.5, 0, -6.5),
      -Math.PI * 0.4,
      '#4338ca',
      '#581c87',
      '#0ea5e9',
      '#a855f7',
      1.25
    );
    const crystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(1.15, 0),
      toonMat('#38bdf8', '#38bdf8', 0.85)
    );
    crystal.position.set(0, 8.2, 0);
    crystal.name = 'magic_crystal';
    magic.add(crystal);

    // 3. Weapon Marketplace (South-East)
    const wShop = this.buildShopHouse(
      new THREE.Vector3(21.5, 0, 14.5),
      -Math.PI * 0.72,
      '#b45309',
      '#991b1b',
      '#dc2626',
      '#fbbf24',
      1.18
    );
    // Display swords rack
    const rack = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.5, 0.3), toonMat('#5c3a21'));
    rack.position.set(-3.4, 0.8, 3.5);
    wShop.add(rack);
    for (const sx of [-0.7, 0, 0.7]) {
      const dispSword = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 1.5, 0.05),
        toonMat(sx === 0 ? '#38bdf8' : '#e2e8f0', sx === 0 ? '#38bdf8' : undefined, sx === 0 ? 0.4 : 0)
      );
      dispSword.position.set(-3.4 + sx, 1.4, 3.62);
      wShop.add(dispSword);
    }

    // 4. Material Merchant (North-West)
    this.buildShopHouse(
      new THREE.Vector3(-15.5, 0, -22.5),
      Math.PI * 0.16,
      '#64748b',
      '#0f766e',
      '#14b8a6',
      '#2dd4bf',
      1.12
    );

    // 5. Companion Sanctuary — Pets Shop (North-East, right side of the portal)
    const petShop = this.buildShopHouse(
      new THREE.Vector3(17.0, 0, -22.5),
      -Math.PI * 0.18,
      '#1e4d3b',
      '#065f46',
      '#22c55e',
      '#4ade80',
      1.12
    );
    // Glowing emerald paw crest above the Pets Shop roof
    const pawCrest = new THREE.Group();
    pawCrest.position.set(0, 7.65, 0.35);
    const pawMat = toonMat('#fef08a', '#4ade80', 0.6);
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.24, 14), pawMat);
    pad.rotation.x = Math.PI * 0.5;
    pad.position.y = -0.25;
    pawCrest.add(pad);
    for (const [tx, ty] of [[-0.65, 0.28], [-0.24, 0.62], [0.24, 0.62], [0.65, 0.28]]) {
      const toe = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), pawMat);
      toe.scale.set(1, 1.1, 0.55);
      toe.position.set(tx, ty, 0);
      pawCrest.add(toe);
    }
    pawCrest.name = 'pet_paw_crest';
    petShop.add(pawCrest);

    // Side wooden pet display pedestal & live animated showcase pets
    const showcaseDefs: Array<{ id: string; x: number; y: number; z: number; scale: number; phase: number }> = [
      { id: 'pet_cat', x: -1.7, y: 1.55, z: 3.15, scale: 0.95, phase: 0 },
      { id: 'pet_eagle', x: 0, y: 2.05, z: 3.25, scale: 0.9, phase: 1.6 },
      { id: 'pet_dragon', x: 1.7, y: 1.75, z: 3.15, scale: 0.85, phase: 3.1 },
    ];
    for (const sp of showcaseDefs) {
      const def = getPet(sp.id);
      if (!def) continue;
      const petRig = buildPetMesh(def);
      petRig.root.position.set(sp.x, sp.y, sp.z);
      petRig.root.scale.setScalar(sp.scale);
      petShop.add(petRig.root);
      this.displayPets.push({ rig: petRig, baseY: sp.y, phase: sp.phase });
    }

    // Pet sanctuary sign post / emerald cushion perch beside the counter
    const perchBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.75, 0.85, 0.45, 12),
      texturedMat(getWoodPlanksTexture(1, 1, '#78350f'), { roughness: 0.8 })
    );
    perchBase.position.set(-3.3, 0.22, 3.6);
    const cushion = new THREE.Mesh(
      new THREE.CylinderGeometry(0.66, 0.7, 0.22, 12),
      toonMat('#22c55e', '#16a34a', 0.2)
    );
    cushion.position.set(-3.3, 0.52, 3.6);
    petShop.add(perchBase, cushion);

    this.petGlow = new THREE.PointLight('#4ade80', 2.2, 18);
    this.petGlow.position.set(14.0, 3.4, -17.5);
    this.group.add(this.petGlow);

    // Grand Central Fountain
    const fGroup = new THREE.Group();
    addContactShadow(fGroup, 4.4, 0.06);
    const fBase = new THREE.Mesh(
      new THREE.CylinderGeometry(3.4, 3.8, 0.85, 20),
      texturedMat(getStoneWallTexture(6, 1, '#cbd5e1', '#64748b'))
    );
    fBase.position.y = 0.42;
    const water = new THREE.Mesh(
      new THREE.CylinderGeometry(2.85, 2.85, 0.52, 20),
      new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        emissive: '#0284c7',
        emissiveIntensity: 0.35,
        roughness: 0.18,
        metalness: 0.25,
      })
    );
    water.position.y = 0.68;
    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.78, 2.6, 10),
      texturedMat(getStoneWallTexture(2, 2, '#94a3b8', '#475569'))
    );
    pillar.position.y = 1.7;
    const topOrb = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.75, 0),
      toonMat('#bae6fd', '#38bdf8', 0.72)
    );
    topOrb.position.y = 3.7;
    topOrb.name = 'fountain_orb';
    const ripple = new THREE.Mesh(
      new THREE.RingGeometry(1.0, 1.35, 24),
      new THREE.MeshBasicMaterial({
        color: '#e0f2fe',
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    ripple.rotation.x = -Math.PI / 2;
    ripple.position.y = 0.98;
    this.fountainRipple = ripple;
    fGroup.add(fBase, water, pillar, topOrb, ripple);
    this.group.add(fGroup);
    this.colliders.push(makeCircleCollider(0, 0, 3.85));
  }

  private buildPortal(): { ring: THREE.Mesh; inner: THREE.Mesh } {
    const g = new THREE.Group();
    g.position.copy(this.portalPos);

    const dais = new THREE.Mesh(
      new THREE.CylinderGeometry(6.2, 6.9, 0.75, 16),
      texturedMat(getStoneWallTexture(8, 1, '#475569', '#1e293b'))
    );
    dais.position.y = 0.38;
    g.add(dais);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(4.3, 0.54, 10, 28),
      toonMat('#38bdf8', '#0ea5e9', 0.78)
    );
    ring.position.y = 5.0;
    g.add(ring);

    const inner = new THREE.Mesh(
      new THREE.CircleGeometry(3.82, 28),
      new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0.54,
        side: THREE.DoubleSide,
      })
    );
    inner.position.y = 5.0;
    g.add(inner);

    for (const sx of [-5.4, 5.4]) {
      const ob = new THREE.Mesh(
        new THREE.BoxGeometry(1.3, 7.2, 1.3),
        texturedMat(getStoneWallTexture(1, 4, '#334155', '#0f172a'))
      );
      ob.position.set(sx, 3.6, 0);
      const gem = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.62, 0),
        new THREE.MeshBasicMaterial({ color: '#7dd3fc' })
      );
      gem.position.set(sx, 7.8, 0);
      g.add(ob, gem);
      this.colliders.push(makeCircleCollider(this.portalPos.x + sx, this.portalPos.z, 1.0));
    }

    this.portalGlow = new THREE.PointLight('#38bdf8', 2.8, 22);
    this.portalGlow.position.set(this.portalPos.x, 4.5, this.portalPos.z + 2.5);
    this.group.add(this.portalGlow);

    this.group.add(g);
    return { ring, inner };
  }

  private buildTrainingDummy(pos: THREE.Vector3): TrainingDummy {
    const root = new THREE.Group();
    root.position.copy(pos);

    const ring = new THREE.Mesh(new THREE.CylinderGeometry(5.8, 6.0, 0.1, 24), toonMat('#eab308'));
    ring.position.y = 0.04;
    root.add(ring);
    const inner = new THREE.Mesh(
      new THREE.CylinderGeometry(5.2, 5.2, 0.12, 24),
      texturedMat(getWoodPlanksTexture(3, 3, '#c89b66'))
    );
    inner.position.y = 0.05;
    root.add(inner);

    this.addDummyFigure(root, 0, 0);
    this.group.add(root);
    this.colliders.push(makeCircleCollider(pos.x, pos.z, 0.88));
    return { root, pos, hitTimer: 0 };
  }

  private buildSecondaryDummy(pos: THREE.Vector3): void {
    const g = new THREE.Group();
    g.position.copy(pos);
    g.rotation.y = 0.4;
    this.addDummyFigure(g, 0, 0);
    this.group.add(g);
    this.colliders.push(makeCircleCollider(pos.x, pos.z, 0.88));
  }

  private addDummyFigure(parent: THREE.Group, x: number, z: number): void {
    const d = new THREE.Group();
    d.position.set(x, 0, z);
    addContactShadow(d, 0.85, 0.13);
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 2.4, 6), toonMat('#78350f'));
    stand.position.y = 1.2;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.42, 1.35, 8), toonMat('#d97706'));
    body.position.y = 1.5;
    const arms = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.24, 0.24), toonMat('#92400e'));
    arms.position.y = 1.75;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.62, 0.62), toonMat('#fde68a'));
    head.position.y = 2.48;
    const target = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.08, 12), toonMat('#ef4444'));
    target.rotation.x = Math.PI * 0.5;
    target.position.set(0, 1.5, 0.46);
    d.add(stand, body, arms, head, target);
    parent.add(d);
  }

  private buildDecorations(): void {
    // Tall stylized pine & blossom trees framing the expanded village
    const treePositions: Array<[number, number, number, boolean]> = [
      [-34, -18, 1.4, false],
      [-35, 4, 1.2, false],
      [-31, 24, 1.45, true],
      [-14, 34, 1.35, false],
      [6, 35, 1.25, true],
      [25, 31, 1.5, false],
      [35, 10, 1.3, false],
      [34, -18, 1.45, true],
      [24, -32, 1.3, false],
      [-24, -31, 1.4, true],
      [-9, -35, 1.2, false],
      [10, -35, 1.25, false],
      [-28, 12, 1.05, false],
      [28, 4, 1.05, true],
    ];
    const trunkMat = toonMat('#6d4323');
    const pineColors = ['#16a34a', '#15803d', '#22c55e'];
    const blossomColors = ['#f9a8d4', '#f472b6', '#fbcfe8'];

    treePositions.forEach(([x, z, scale, isBlossom], i) => {
      const t = new THREE.Group();
      t.position.set(x, 0, z);
      t.scale.setScalar(scale);
      addContactShadow(t, 2.2, 0.05);

      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.52, 2.6, 6), trunkMat);
      trunk.position.y = 1.3;
      const palette = isBlossom ? blossomColors : pineColors;
      const c1 = new THREE.Mesh(new THREE.ConeGeometry(2.3, 3.1, 7), toonMat(palette[i % palette.length]));
      c1.position.y = 3.3;
      const c2 = new THREE.Mesh(new THREE.ConeGeometry(1.65, 2.5, 7), toonMat(palette[(i + 1) % palette.length]));
      c2.position.y = 5.1;
      t.add(trunk, c1, c2);
      this.group.add(t);
      this.colliders.push(makeCircleCollider(x, z, 0.85 * scale));
    });

    // Warm plaza streetlamps
    const lamps: Array<[number, number]> = [
      [-6.5, -13],
      [6.5, -13],
      [-6.5, -22],
      [6.5, -22],
      [-10.5, 5],
      [10.5, 5],
      [-8, 14.5],
      [8, 14.5],
    ];
    const poleMat = toonMat('#334155');
    const glowMat = new THREE.MeshBasicMaterial({ color: '#fef08a' });
    for (const [lx, lz] of lamps) {
      const lamp = new THREE.Group();
      lamp.position.set(lx, 0, lz);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 3.6, 6), poleMat);
      pole.position.y = 1.8;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.14, 0.14), poleMat);
      arm.position.set(0, 3.55, 0);
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.3, 0), glowMat);
      orb.position.set(0, 3.15, 0);
      lamp.add(pole, arm, orb);
      this.group.add(lamp);
      this.colliders.push(makeCircleCollider(lx, lz, 0.35));
    }

    // Flower beds & low shrubs around the plaza
    const bushMat = toonMat('#16a34a');
    const flowerMats = [toonMat('#facc15'), toonMat('#f472b6'), toonMat('#38bdf8')];
    const shrubs: Array<[number, number]> = [
      [-12, 1.5], [12, 1.5], [-10, -7], [10, -7],
      [-14, 15], [14, 16], [-21, -15], [21, -15],
    ];
    shrubs.forEach(([sx, sz], i) => {
      const b = new THREE.Mesh(new THREE.DodecahedronGeometry(1.05, 0), bushMat);
      b.position.set(sx, 0.55, sz);
      b.scale.set(1.2, 0.72, 1.0);
      this.group.add(b);
      for (let f = 0; f < 3; f++) {
        const fl = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), flowerMats[(i + f) % 3]);
        fl.position.set(sx + (f - 1) * 0.5, 1.05, sz + (f % 2 - 0.5) * 0.45);
        this.group.add(fl);
      }
      this.colliders.push(makeCircleCollider(sx, sz, 1.15));
    });

    // Crates & ore carts
    const crateMat = texturedMat(getWoodPlanksTexture(1, 1, '#9c6644'));
    const spots: Array<[number, number]> = [
      [-10.5, -16.5],
      [-9.2, -16.2],
      [14.5, 18.2],
      [-23.5, 20.5],
      [19.5, 2.5],
    ];
    for (const [cx, cz] of spots) {
      const crate = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.2, 1.2), crateMat);
      crate.position.set(cx, 0.6, cz);
      crate.rotation.y = Math.random() * 0.8;
      this.group.add(crate);
      this.colliders.push(makeCircleCollider(cx, cz, 0.85));
    }
  }

  private spawnNPCs(): void {
    const configs: Array<{
      id: NPCId;
      name: string;
      role: string;
      icon: string;
      pos: THREE.Vector3;
      rotY: number;
      body: string;
      accent: string;
      hair: string;
      weapon?: string;
    }> = [
      {
        id: 'blacksmith',
        name: 'Master Kuro',
        role: 'Blacksmith',
        icon: '⚒️',
        pos: new THREE.Vector3(-18.2, 0, -4.0),
        rotY: Math.PI * 0.4,
        body: '#7c2d12',
        accent: '#f97316',
        hair: '#292524',
        weapon: '#f97316',
      },
      {
        id: 'weapon_merchant',
        name: 'Rina Steel',
        role: 'Weapon Shop',
        icon: '⚔️',
        pos: new THREE.Vector3(15.2, 0, 10.6),
        rotY: -Math.PI * 0.72,
        body: '#991b1b',
        accent: '#fbbf24',
        hair: '#451a03',
      },
      {
        id: 'magic_merchant',
        name: 'Sage Lyra',
        role: 'Magic Shop',
        icon: '✨',
        pos: new THREE.Vector3(18.2, 0, -4.0),
        rotY: -Math.PI * 0.4,
        body: '#4c1d95',
        accent: '#38bdf8',
        hair: '#e0f2fe',
        weapon: '#38bdf8',
      },
      {
        id: 'material_merchant',
        name: 'Torin',
        role: 'Materials',
        icon: '💎',
        pos: new THREE.Vector3(-12.2, 0, -16.5),
        rotY: Math.PI * 0.16,
        body: '#0f766e',
        accent: '#2dd4bf',
        hair: '#d97706',
      },
      {
        id: 'pet_shop',
        name: 'Mina',
        role: 'Pets Shop',
        icon: '🐾',
        pos: new THREE.Vector3(13.2, 0, -16.4),
        rotY: -Math.PI * 0.18,
        body: '#065f46',
        accent: '#4ade80',
        hair: '#fef08a',
      },
      {
        id: 'level_guide',
        name: 'Portal Guide',
        role: 'Enter Battle',
        icon: '🌀',
        pos: new THREE.Vector3(0, 0, -22.2),
        rotY: 0,
        body: '#1e3a8a',
        accent: '#38bdf8',
        hair: '#f8fafc',
      },
    ];

    for (const c of configs) {
      const rig = buildHumanoid({
        bodyColor: c.body,
        accentColor: c.accent,
        hairColor: c.hair,
        isNPC: true,
        hasCape: c.id === 'magic_merchant' || c.id === 'level_guide',
        weaponColor: c.weapon,
        isRanged: c.id === 'magic_merchant',
        scale: 1.06,
      });
      rig.root.position.copy(c.pos);
      rig.root.rotation.y = c.rotY;
      this.group.add(rig.root);

      const marker = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.36, 0),
        new THREE.MeshBasicMaterial({ color: c.accent })
      );
      marker.position.set(c.pos.x, 3.85, c.pos.z);
      this.group.add(marker);

      const duelDef = getDuelistByNPC(c.id);
      const plate = makeNameplateSprite(`${c.icon} ${c.name}`, c.role.toUpperCase(), c.accent, duelDef?.difficulty);
      plate.position.set(c.pos.x, 5.15, c.pos.z);
      this.group.add(plate);

      this.npcs.push({ id: c.id, name: c.name, role: c.role, icon: c.icon, pos: c.pos, rig, marker });
      this.colliders.push(makeCircleCollider(c.pos.x, c.pos.z, 0.72));
    }
  }

  private spawnVillagers(): void {
    const looks: Array<{
      name: string;
      difficulty: DuelistDef['difficulty'];
      weaponId: string;
      magicIds: string[];
      hp: number;
      dmg: number;
      body: string;
      pants: string;
      accent: string;
      hair: string;
      skin: string;
      hasCape?: boolean;
      weapon?: string;
      spikes?: boolean;
      arenaLevelId: number;
      rewards: Array<{ materialId: string; qty: number }>;
    }> = [
      { name: 'Kenji', difficulty: 'Easy', weaponId: 'iron_sword', magicIds: ['wind_slash'], hp: 165, dmg: 11, body: '#0ea5e9', pants: '#1e293b', accent: '#fde047', hair: '#451a03', skin: '#fcd9b6', weapon: '#cbd5e1', spikes: true, arenaLevelId: 1, rewards: [{ materialId: 'iron_ore', qty: 3 }, { materialId: 'wood', qty: 2 }] },
      { name: 'Mina', difficulty: 'Normal', weaponId: 'silver_blade', magicIds: ['ice_shards'], hp: 290, dmg: 17, body: '#ec4899', pants: '#312e81', accent: '#fbcfe8', hair: '#1e1b4b', skin: '#f8d5b8', hasCape: true, arenaLevelId: 2, rewards: [{ materialId: 'silver_ore', qty: 3 }, { materialId: 'frost_crystal', qty: 1 }] },
      { name: 'Rowan', difficulty: 'Easy', weaponId: 'training_blade', magicIds: ['fireball'], hp: 150, dmg: 10, body: '#16a34a', pants: '#422006', accent: '#bbf7d0', hair: '#92400e', skin: '#e8be9e', arenaLevelId: 1, rewards: [{ materialId: 'wood', qty: 3 }, { materialId: 'leather', qty: 2 }] },
      { name: 'Kai', difficulty: 'Hard', weaponId: 'flame_katana', magicIds: ['fireball', 'earthquake'], hp: 480, dmg: 25, body: '#f59e0b', pants: '#1f2937', accent: '#fef3c7', hair: '#0f172a', skin: '#c68642', weapon: '#94a3b8', arenaLevelId: 4, rewards: [{ materialId: 'flame_essence', qty: 3 }, { materialId: 'dragon_scale', qty: 1 }] },
      { name: 'Nyx', difficulty: 'Master', weaponId: 'shadowfang', magicIds: ['arcane_nova', 'lightning_strike'], hp: 740, dmg: 33, body: '#8b5cf6', pants: '#0f172a', accent: '#ddd6fe', hair: '#e2e8f0', skin: '#fde6cc', hasCape: true, arenaLevelId: 5, rewards: [{ materialId: 'shadow_fragment', qty: 4 }, { materialId: 'lightning_core', qty: 2 }] },
      { name: 'Taro', difficulty: 'Normal', weaponId: 'fang_cleaver', magicIds: ['earthquake'], hp: 330, dmg: 19, body: '#ef4444', pants: '#111827', accent: '#fecaca', hair: '#27272a', skin: '#f1c27d', spikes: true, arenaLevelId: 2, rewards: [{ materialId: 'monster_fang', qty: 3 }, { materialId: 'hardened_leather', qty: 2 }] },
      { name: 'Sera', difficulty: 'Hard', weaponId: 'frostblade', magicIds: ['ice_shards', 'wind_slash'], hp: 520, dmg: 26, body: '#14b8a6', pants: '#1e293b', accent: '#ccfbf1', hair: '#78350f', skin: '#e0ac69', arenaLevelId: 3, rewards: [{ materialId: 'frost_crystal', qty: 3 }, { materialId: 'silver_ore', qty: 3 }] },
      { name: 'Axel', difficulty: 'Master', weaponId: 'storm_reaver', magicIds: ['tempest_vortex', 'lightning_strike'], hp: 790, dmg: 35, body: '#64748b', pants: '#0f172a', accent: '#38bdf8', hair: '#facc15', skin: '#fcd9b6', hasCape: true, arenaLevelId: 6, rewards: [{ materialId: 'tempest_feather', qty: 3 }, { materialId: 'lightning_core', qty: 2 }] },
    ];

    looks.forEach((lk, i) => {
      const start = this.waypoints[i % this.waypoints.length].clone();
      start.x += (Math.random() - 0.5) * 2.5;
      start.z += (Math.random() - 0.5) * 2.5;
      const target = this.pickNextWaypoint(start);
      const rig = buildHumanoid({
        bodyColor: lk.body,
        pantsColor: lk.pants,
        accentColor: lk.accent,
        hairColor: lk.hair,
        skinColor: lk.skin,
        hasCape: lk.hasCape,
        hasHairSpikes: lk.spikes,
        weaponColor: lk.weapon,
        isNPC: true,
        scale: 0.92 + (i % 3) * 0.04,
      });
      rig.root.position.copy(start);
      this.group.add(rig.root);

      // Compact floating difficulty badge above every wandering challenger!
      const plate = makeNameplateSprite(lk.name, `${lk.difficulty.toUpperCase()} CHALLENGER`, DIFF_COLORS[lk.difficulty] ?? '#38bdf8');
      plate.scale.set(3.2, 0.92, 1);
      plate.position.set(0, 3.6, 0);
      rig.root.add(plate);

      const duelist: DuelistDef = {
        id: `villager_${lk.name.toLowerCase()}`,
        name: lk.name,
        title: 'Village Adventurer',
        difficulty: lk.difficulty,
        recommendedPower: lk.difficulty === 'Master' ? 88 : lk.difficulty === 'Hard' ? 56 : lk.difficulty === 'Normal' ? 30 : 14,
        weaponId: lk.weaponId,
        magicIds: lk.magicIds,
        maxHp: lk.hp,
        damage: lk.dmg,
        moveSpeed: lk.difficulty === 'Master' ? 5.9 : lk.difficulty === 'Hard' ? 5.4 : 4.8,
        attackCooldown: lk.difficulty === 'Master' ? 1.25 : 1.48,
        magicCooldown: lk.difficulty === 'Master' ? 4.3 : 5.4,
        bodyColor: lk.body,
        accentColor: lk.accent,
        hairColor: lk.hair,
        arenaLevelId: lk.arenaLevelId,
        rewards: lk.rewards,
      };

      this.villagers.push({
        duelist,
        rig,
        pos: start,
        target,
        yaw: Math.atan2(target.x - start.x, target.z - start.z),
        speed: 2.3 + (i % 4) * 0.48,
        waitTimer: Math.random() * 1.4,
        animTime: Math.random() * 10,
        phaseOffset: i * 1.3,
      });
    });
  }

  private pickNextWaypoint(current: THREE.Vector3): THREE.Vector3 {
    const candidates = this.waypoints.filter((w) => w.distanceToSquared(current) > 36);
    const chosen = candidates[Math.floor(Math.random() * candidates.length)] ?? this.waypoints[0];
    return chosen.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3.0, 0, (Math.random() - 0.5) * 3.0));
  }

  update(dt: number): void {
    this.animTime += dt;
    this.portalRing.rotation.z += dt * 0.85;
    this.portalInner.scale.setScalar(0.96 + Math.sin(this.animTime * 3.1) * 0.04);

    if (this.forgeGlow) {
      this.forgeGlow.intensity = 2.1 + Math.sin(this.animTime * 8) * 0.35;
    }
    if (this.portalGlow) {
      this.portalGlow.intensity = 2.4 + Math.sin(this.animTime * 3.2) * 0.45;
    }

    if (this.fountainRipple) {
      const rT = (this.animTime * 0.65) % 1;
      this.fountainRipple.scale.setScalar(0.65 + rT * 1.55);
      (this.fountainRipple.material as THREE.MeshBasicMaterial).opacity = (1 - rT) * 0.68;
    }

    for (let i = 0; i < this.banners.length; i++) {
      this.banners[i].rotation.x = Math.sin(this.animTime * 2.4 + i) * 0.08;
    }

    const orb = this.group.getObjectByName('fountain_orb');
    if (orb) {
      orb.rotation.y += dt * 1.4;
      orb.position.y = 3.7 + Math.sin(this.animTime * 2.5) * 0.16;
    }
    const crystal = this.group.getObjectByName('magic_crystal');
    if (crystal) {
      crystal.rotation.y += dt * 1.1;
      crystal.position.y = 8.2 + Math.sin(this.animTime * 2.2) * 0.25;
    }

    const pawCrest = this.group.getObjectByName('pet_paw_crest');
    if (pawCrest) {
      pawCrest.rotation.y = Math.sin(this.animTime * 1.2) * 0.35;
      pawCrest.position.y = 7.65 + Math.sin(this.animTime * 2.0) * 0.18;
    }
    if (this.petGlow) {
      this.petGlow.intensity = 2.0 + Math.sin(this.animTime * 3.1) * 0.35;
    }
    for (const dp of this.displayPets) {
      dp.rig.root.position.y = dp.baseY + Math.sin(this.animTime * 2.8 + dp.phase) * 0.16;
      dp.rig.root.rotation.y = Math.sin(this.animTime * 1.4 + dp.phase) * 0.45;
      updatePetRig(dp.rig, this.animTime + dp.phase);
    }

    for (let i = 0; i < this.npcs.length; i++) {
      const n = this.npcs[i];
      n.rig.bodyPivot.position.y = 0.9 + Math.sin(this.animTime * 2.2 + i) * 0.04;
      n.marker.rotation.y += dt * 2.2;
      n.marker.position.y = 3.85 + Math.sin(this.animTime * 3.0 + i) * 0.16;
    }

    // Update strolling lobby villagers
    for (const v of this.villagers) {
      v.animTime += dt;
      if (v.waitTimer > 0) {
        v.waitTimer -= dt;
        v.rig.bodyPivot.position.y = 0.9 + Math.sin(v.animTime * 2.4 + v.phaseOffset) * 0.03;
        v.rig.leftLegPivot.rotation.x = THREE.MathUtils.lerp(v.rig.leftLegPivot.rotation.x, 0, 8 * dt);
        v.rig.rightLegPivot.rotation.x = THREE.MathUtils.lerp(v.rig.rightLegPivot.rotation.x, 0, 8 * dt);
        v.rig.leftArmPivot.rotation.x = THREE.MathUtils.lerp(v.rig.leftArmPivot.rotation.x, 0.06, 8 * dt);
        v.rig.rightArmPivot.rotation.x = THREE.MathUtils.lerp(v.rig.rightArmPivot.rotation.x, -0.1, 8 * dt);
        if (v.waitTimer <= 0) {
          v.target = this.pickNextWaypoint(v.pos);
        }
      } else {
        const toTarget = new THREE.Vector3().subVectors(v.target, v.pos);
        toTarget.y = 0;
        const dist = toTarget.length();
        if (dist < 1.1) {
          v.waitTimer = 1.6 + Math.random() * 2.8;
        } else {
          toTarget.normalize();
          // Gently steer around the central fountain (radius ~4.8)
          const fDist = Math.hypot(v.pos.x, v.pos.z);
          if (fDist < 5.6 && fDist > 0.01) {
            toTarget.x += (v.pos.x / fDist) * 1.4;
            toTarget.z += (v.pos.z / fDist) * 1.4;
            toTarget.normalize();
          }
          v.pos.addScaledVector(toTarget, v.speed * dt);
          resolveWorldCollisions(v.pos, 0.62, this.colliders);
          const targetYaw = Math.atan2(toTarget.x, toTarget.z);
          let diff = ((targetYaw - v.yaw + Math.PI) % (Math.PI * 2)) - Math.PI;
          if (diff < -Math.PI) diff += Math.PI * 2;
          v.yaw += diff * Math.min(1, 6 * dt);

          const stride = Math.sin(v.animTime * (5.2 + v.speed * 0.7));
          v.rig.bodyPivot.position.y = 0.9 + Math.abs(stride) * 0.06;
          v.rig.leftLegPivot.rotation.x = stride * 0.56;
          v.rig.rightLegPivot.rotation.x = -stride * 0.56;
          v.rig.leftArmPivot.rotation.x = -stride * 0.45;
          v.rig.rightArmPivot.rotation.x = stride * 0.36;
          if (v.rig.capePivot) v.rig.capePivot.rotation.x = 0.3 + Math.abs(stride) * 0.16;
        }
      }
      v.rig.root.position.copy(v.pos);
      v.rig.root.rotation.y = v.yaw;
    }

    if (this.dummy.hitTimer > 0) {
      this.dummy.hitTimer = Math.max(0, this.dummy.hitTimer - dt);
      this.dummy.root.rotation.x = Math.sin(this.dummy.hitTimer * 36) * 0.25 * (this.dummy.hitTimer / 0.35);
    } else {
      this.dummy.root.rotation.x = 0;
    }
  }

  getClosestNPC(playerPos: THREE.Vector3, maxDist: number): LobbyNPC | null {
    let best: LobbyNPC | null = null;
    let bestDist = maxDist;
    for (const n of this.npcs) {
      const d = Math.hypot(playerPos.x - n.pos.x, playerPos.z - n.pos.z);
      if (d < bestDist) {
        bestDist = d;
        best = n;
      }
    }
    const portalDist = Math.hypot(playerPos.x - this.portalPos.x, playerPos.z - this.portalPos.z);
    if (!best && portalDist < 6.8) {
      best = this.npcs.find((n) => n.id === 'level_guide') ?? null;
    }
    return best;
  }

  getClosestVillagerDuelist(playerPos: THREE.Vector3, maxDist: number): DuelistDef | null {
    let best: DuelistDef | null = null;
    let bestDist = maxDist;
    for (const v of this.villagers) {
      const d = Math.hypot(playerPos.x - v.pos.x, playerPos.z - v.pos.z);
      if (d < bestDist) {
        bestDist = d;
        best = v.duelist;
      }
    }
    return best;
  }
}
