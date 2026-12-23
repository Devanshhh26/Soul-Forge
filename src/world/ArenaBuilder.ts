import * as THREE from 'three';
import type { LevelDef } from '../types';
import { addContactShadow, texturedMat, toonMat } from './CharacterBuilder';
import { makeCircleCollider, type WorldCollider } from './Colliders';
import {
  getBiomeGroundTexture,
  getCobbleTexture,
  getStoneWallTexture,
  getWoodPlanksTexture,
} from './ProceduralTextures';

export interface ArenaHazard {
  mesh: THREE.Mesh;
  ring: THREE.Mesh;
  pos: THREE.Vector3;
  radius: number;
  timer: number;
  active: boolean;
}

interface FloatingProp {
  obj: THREE.Object3D;
  baseY: number;
  speed: number;
  phase: number;
  spin?: number;
}

export class ArenaBuilder {
  readonly group = new THREE.Group();
  readonly hazards: ArenaHazard[] = [];
  readonly colliders: WorldCollider[] = [];
  private floatingProps: FloatingProp[] = [];
  private flickerFlames: THREE.Mesh[] = [];
  private banners: THREE.Mesh[] = [];
  private animTime = 0;

  build(level: LevelDef): void {
    this.clear();
    const r = level.arenaRadius;

    // 1. Textured biome ground disc
    const ground = new THREE.Mesh(
      new THREE.CylinderGeometry(r + 4.5, r + 9, 2.6, 44),
      texturedMat(getBiomeGroundTexture(level.theme), {
        roughness: level.theme === 'cavern' ? 0.32 : 0.88,
        metalness: level.theme === 'cavern' ? 0.2 : 0.04,
      })
    );
    ground.position.y = -1.3;
    this.group.add(ground);

    // 2. Central arena medallion & cross walkways (visual landmark & grounding!)
    this.buildFloorLandmarks(level, r);

    // 3. Outer glowing boundary curb + rune rim
    const outer = new THREE.Mesh(
      new THREE.RingGeometry(r - 1.4, r + 0.1, 44),
      toonMat(
        level.groundAccent,
        level.theme === 'volcano' ? '#f97316' : level.theme === 'fortress' ? '#a855f7' : level.theme === 'cavern' ? '#38bdf8' : undefined,
        level.theme === 'forest' || level.theme === 'outpost' ? 0.08 : 0.45
      )
    );
    outer.rotation.x = -Math.PI / 2;
    outer.position.y = 0.06;
    this.group.add(outer);

    // 4. Grand north boss shrine / gateway framing where the boss descends!
    this.buildBossGate(level, r);

    // 5. Distant atmospheric mountain/mesa/spire skyline
    this.buildSkyline(level, r);

    // 6. Dense handcrafted perimeter biome props + inner-edge low clutter (never blocks movement!)
    this.buildBiomeProps(level, r);

    // 7. Environmental hazards for Volcanic Wasteland & Shadow Fortress
    if (level.hazard === 'lava_vents') {
      const ventPositions = [
        new THREE.Vector3(-9.5, 0, -6.5),
        new THREE.Vector3(9.5, 0, -5.5),
        new THREE.Vector3(0, 0, 8.5),
      ];
      for (const vp of ventPositions) {
        const base = new THREE.Mesh(
          new THREE.CylinderGeometry(2.5, 2.9, 0.16, 16),
          texturedMat(getStoneWallTexture(2, 1, '#292524', '#0c0a09'))
        );
        base.position.set(vp.x, 0.06, vp.z);
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(2.0, 2.65, 22),
          new THREE.MeshBasicMaterial({
            color: level.theme === 'fortress' ? '#a855f7' : '#f97316',
            transparent: true,
            opacity: 0.45,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(vp.x, 0.11, vp.z);
        this.group.add(base, ring);
        this.hazards.push({
          mesh: base,
          ring,
          pos: vp,
          radius: 2.5,
          timer: Math.random() * 4,
          active: false,
        });
      }
    }
  }

  private buildFloorLandmarks(level: LevelDef, r: number): void {
    // Center carved circular medallion
    const centerMat =
      level.theme === 'forest'
        ? texturedMat(getCobbleTexture(3, 3), { roughness: 0.88 })
        : level.theme === 'outpost'
          ? texturedMat(getWoodPlanksTexture(3, 3, '#a47148'), { roughness: 0.85 })
          : level.theme === 'cavern'
            ? toonMat('#e0f2fe', '#38bdf8', 0.25)
            : level.theme === 'volcano'
              ? texturedMat(getStoneWallTexture(3, 3, '#3f3f46', '#18181b'))
              : texturedMat(getStoneWallTexture(3, 3, '#312e81', '#0f172a'));

    const medallion = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 5.9, 0.1, 24), centerMat);
    medallion.position.y = 0.01;
    this.group.add(medallion);

    // Ornate compass ring
    const midRing = new THREE.Mesh(
      new THREE.RingGeometry(r * 0.42, r * 0.46, 36),
      toonMat(level.groundAccent, level.theme === 'fortress' ? '#c084fc' : level.theme === 'volcano' ? '#f97316' : undefined, level.theme === 'fortress' || level.theme === 'volcano' ? 0.35 : 0.05)
    );
    midRing.rotation.x = -Math.PI / 2;
    midRing.position.y = 0.05;
    this.group.add(midRing);

    // Four cardinal stone/timber walkways radiating outward
    const pathMat =
      level.theme === 'forest'
        ? texturedMat(getCobbleTexture(1, 5), { roughness: 0.88 })
        : level.theme === 'outpost'
          ? texturedMat(getWoodPlanksTexture(1, 5, '#b08968'))
          : toonMat(level.groundAccent);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const strip = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.08, r * 1.65), pathMat);
      strip.position.y = 0.01;
      strip.rotation.y = a;
      this.group.add(strip);
    }

    // Center glowing rune emblem
    const emblemColor =
      level.theme === 'forest'
        ? '#86efac'
        : level.theme === 'outpost'
          ? '#fbbf24'
          : level.theme === 'cavern'
            ? '#7dd3fc'
            : level.theme === 'volcano'
              ? '#fb923c'
              : level.theme === 'storm'
                ? '#fde047'
                : level.theme === 'abyss'
                  ? '#f43f5e'
                  : level.theme === 'astral'
                    ? '#fef08a'
                    : '#c084fc';
    const emblem = new THREE.Mesh(
      new THREE.RingGeometry(2.2, 2.75, level.theme === 'cavern' ? 6 : 8),
      new THREE.MeshBasicMaterial({
        color: emblemColor,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.6,
        depthWrite: false,
      })
    );
    emblem.rotation.x = -Math.PI / 2;
    emblem.position.y = 0.08;
    this.group.add(emblem);
  }

  private buildBossGate(level: LevelDef, r: number): void {
    const gate = new THREE.Group();
    gate.position.set(0, 0, -r + 0.6);

    const pillarMat =
      level.theme === 'outpost'
        ? texturedMat(getWoodPlanksTexture(1, 4, '#78350f'))
        : level.theme === 'cavern'
          ? toonMat('#38bdf8', '#7dd3fc', 0.35)
          : level.theme === 'volcano'
            ? texturedMat(getStoneWallTexture(1, 4, '#292524', '#0c0a09'))
            : level.theme === 'fortress'
              ? texturedMat(getStoneWallTexture(1, 4, '#1e1b4b', '#09090b'))
              : texturedMat(getStoneWallTexture(1, 4, '#94a3b8', '#475569'));

    for (const sx of [-4.4, 4.4]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(1.75, 8.2, 1.75), pillarMat);
      p.position.set(sx, 4.1, 0);
      gate.add(p);
      this.colliders.push(makeCircleCollider(sx, -r + 0.6, 1.2));

      const cap = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.7, 2.3), pillarMat);
      cap.position.set(sx, 8.2, 0);
      gate.add(cap);

      const orb = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.68, 0),
        new THREE.MeshBasicMaterial({ color: level.propAccent === '#78350f' ? '#fde047' : level.propAccent })
      );
      orb.position.set(sx, 9.6, 0);
      gate.add(orb);
      this.floatingProps.push({ obj: orb, baseY: 9.6, speed: 2.3, phase: sx, spin: 1.8 });
    }

    const lintel = new THREE.Mesh(new THREE.BoxGeometry(11.4, 1.6, 1.9), pillarMat);
    lintel.position.set(0, 7.6, 0);
    gate.add(lintel);

    const crest = new THREE.Mesh(
      new THREE.OctahedronGeometry(1.1, 0),
      new THREE.MeshBasicMaterial({ color: level.theme === 'forest' ? '#4ade80' : level.propAccent === '#78350f' ? '#ef4444' : level.propAccent })
    );
    crest.position.set(0, 9.6, 0);
    gate.add(crest);
    this.floatingProps.push({ obj: crest, baseY: 9.6, speed: 1.8, phase: 0, spin: 1.4 });

    this.group.add(gate);
  }

  private buildSkyline(level: LevelDef, r: number): void {
    const backCount = 16;
    const peakColors: Record<LevelDef['theme'], string[]> = {
      forest: ['#15803d', '#16a34a', '#14532d'],
      outpost: ['#b45309', '#92400e', '#d97706'],
      cavern: ['#60a5fa', '#93c5fd', '#3b82f6'],
      volcano: ['#292524', '#44403c', '#7c2d12'],
      fortress: ['#1e1b4b', '#312e81', '#0f172a'],
      storm: ['#1e3a8a', '#334155', '#1d4ed8'],
      abyss: ['#2e1065', '#4c0519', '#180528'],
      astral: ['#0f172a', '#1e3a8a', '#312e81'],
    };
    const pal = peakColors[level.theme];
    for (let i = 0; i < backCount; i++) {
      const a = (i / backCount) * Math.PI * 2;
      const dist = r + 24 + (i % 3) * 8;
      const h = 18 + (i % 4) * 10;
      const rad = 12 + (i % 3) * 5;
      const peak = new THREE.Mesh(
        new THREE.ConeGeometry(rad, h, 6),
        toonMat(pal[i % pal.length])
      );
      peak.position.set(Math.cos(a) * dist, h * 0.42 - 2, Math.sin(a) * dist);
      peak.rotation.y = i * 0.7;
      this.group.add(peak);

      if ((level.theme === 'forest' || level.theme === 'cavern') && i % 2 === 0) {
        const snow = new THREE.Mesh(
          new THREE.ConeGeometry(rad * 0.36, h * 0.32, 6),
          toonMat('#f8fafc')
        );
        snow.position.set(Math.cos(a) * dist, h * 0.78 - 2, Math.sin(a) * dist);
        this.group.add(snow);
      }
    }
  }

  private buildBrazier(x: number, z: number, flameColor: string): void {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    addContactShadow(g, 1.0, 0.05);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.48, 1.65, 8), toonMat('#334155'));
    bowl.position.y = 0.82;
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.78, 0.25, 8), toonMat('#475569'));
    rim.position.y = 1.65;
    const flame = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.46, 0),
      new THREE.MeshBasicMaterial({ color: flameColor })
    );
    flame.position.y = 2.15;
    flame.scale.set(0.85, 1.45, 0.85);
    g.add(bowl, rim, flame);
    this.flickerFlames.push(flame);
    this.group.add(g);
    this.colliders.push(makeCircleCollider(x, z, 0.85));
  }

  private buildBiomeProps(level: LevelDef, r: number): void {
    // Glowing corner braziers/lanterns around inner perimeter
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      const bx = Math.cos(a) * (r - 2.3);
      const bz = Math.sin(a) * (r - 2.3);
      const fCol =
        level.theme === 'cavern' || level.theme === 'astral'
          ? '#7dd3fc'
          : level.theme === 'fortress'
            ? '#c084fc'
            : level.theme === 'abyss'
              ? '#f43f5e'
              : level.theme === 'forest' || level.theme === 'storm'
                ? '#fde047'
                : '#fb923c';
      this.buildBrazier(bx, bz, fCol);
    }

    // Main outer ring scenery
    const count = 20;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      // Leave clean opening in front of north boss gate
      if (Math.abs(Math.sin(angle) + 1) < 0.09 && Math.abs(Math.cos(angle)) < 0.36) continue;

      const dist = r + 2.4 + (i % 2) * 2.2;
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;

      if (level.theme === 'forest') {
        // Lush layered pine trees
        const tree = new THREE.Group();
        tree.position.set(x, 0, z);
        const s = 1.0 + (i % 3) * 0.22;
        tree.scale.setScalar(s);
        addContactShadow(tree, 2.3, 0.05);
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.58, 3.0, 6), toonMat('#6d4323'));
        trunk.position.y = 1.5;
        const c1 = new THREE.Mesh(new THREE.ConeGeometry(2.6, 3.8, 7), toonMat(i % 4 === 0 ? '#f472b6' : level.propColor));
        c1.position.y = 4.0;
        const c2 = new THREE.Mesh(new THREE.ConeGeometry(1.8, 3.0, 7), toonMat(i % 4 === 0 ? '#fbcfe8' : '#22c55e'));
        c2.position.y = 5.9;
        tree.add(trunk, c1, c2);
        this.group.add(tree);

        // Inner-edge mossy ruin pillars, bushes, boulders & fantasy mushrooms!
        if (i % 3 === 0) {
          const rx = Math.cos(angle + 0.14) * (r - 1.6);
          const rz = Math.sin(angle + 0.14) * (r - 1.6);
          const col = new THREE.Mesh(
            new THREE.BoxGeometry(1.4, 3.2 + (i % 2) * 1.4, 1.4),
            texturedMat(getStoneWallTexture(1, 3, '#94a3b8', '#475569'))
          );
          col.position.set(rx, (3.2 + (i % 2) * 1.4) * 0.5, rz);
          this.group.add(col);
          this.colliders.push(makeCircleCollider(rx, rz, 0.98));
        } else if (i % 3 === 1) {
          const bx = Math.cos(angle + 0.1) * (r - 2.6);
          const bz = Math.sin(angle + 0.1) * (r - 2.6);
          const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(1.1, 0), toonMat('#16a34a'));
          bush.position.set(bx, 0.55, bz);
          bush.scale.set(1.25, 0.7, 1.0);
          this.group.add(bush);
          this.colliders.push(makeCircleCollider(bx, bz, 1.1));
          // Red fantasy mushroom beside bush!
          const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.45, 6), toonMat('#fef3c7'));
          stem.position.set(bx + 1.1, 0.22, bz + 0.5);
          const cap = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.35, 7), toonMat('#ef4444'));
          cap.position.set(bx + 1.1, 0.52, bz + 0.5);
          this.group.add(stem, cap);
        } else {
          const bx = Math.cos(angle - 0.1) * (r - 2.4);
          const bz = Math.sin(angle - 0.1) * (r - 2.4);
          const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 0), toonMat('#64748b'));
          rock.position.set(bx, 0.42, bz);
          rock.scale.set(1.4, 0.72, 1.1);
          this.group.add(rock);
          this.colliders.push(makeCircleCollider(bx, bz, 1.08));
        }
      } else if (level.theme === 'outpost') {
        const stake = new THREE.Mesh(
          new THREE.ConeGeometry(0.95, 5.8 + (i % 3), 5),
          texturedMat(getWoodPlanksTexture(1, 3, level.propColor))
        );
        stake.position.set(x, 2.7, z);
        this.group.add(stake);

        if (i % 3 === 0) {
          const banner = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.9, 0.14), toonMat('#dc2626'));
          banner.position.set(x, 4.5, z);
          banner.rotation.y = -angle;
          this.group.add(banner);
          this.banners.push(banner);
        }
        if (i % 4 === 0) {
          // Bandit supply tent / crates
          const tent = new THREE.Mesh(new THREE.ConeGeometry(2.6, 3.2, 4), toonMat('#b45309'));
          tent.position.set(Math.cos(angle) * (r + 5.2), 1.6, Math.sin(angle) * (r + 5.2));
          this.group.add(tent);
        }
        if (i % 2 === 0) {
          const cx = Math.cos(angle) * (r - 2.4);
          const cz = Math.sin(angle) * (r - 2.4);
          const crate = new THREE.Mesh(
            new THREE.BoxGeometry(1.25, 1.25, 1.25),
            texturedMat(getWoodPlanksTexture(1, 1, '#9c6644'))
          );
          crate.position.set(cx, 0.62, cz);
          crate.rotation.y = i * 0.5;
          this.group.add(crate);
          this.colliders.push(makeCircleCollider(cx, cz, 0.88));
        }
      } else if (level.theme === 'cavern') {
        const crystal = new THREE.Mesh(
          new THREE.ConeGeometry(1.45, 6.8 + (i % 3) * 2.0, 6),
          toonMat(level.propColor, level.propAccent, 0.48)
        );
        crystal.position.set(x, 2.8, z);
        crystal.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.22;
        this.group.add(crystal);

        if (i % 4 === 0) {
          // Floating ice crystal shard hovering around edge
          const shard = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.68, 0),
            new THREE.MeshBasicMaterial({ color: '#e0f2fe' })
          );
          const sx = Math.cos(angle) * (r - 1.5);
          const sz = Math.sin(angle) * (r - 1.5);
          shard.position.set(sx, 3.4, sz);
          this.group.add(shard);
          this.floatingProps.push({ obj: shard, baseY: 3.4, speed: 2.1, phase: i, spin: 1.6 });
        }
      } else if (level.theme === 'volcano') {
        const rock = new THREE.Mesh(
          new THREE.DodecahedronGeometry(2.5 + (i % 2) * 1.2, 0),
          texturedMat(getStoneWallTexture(2, 2, '#3f3f46', '#18181b'))
        );
        rock.position.set(x, 1.5, z);
        this.group.add(rock);
        if (i % 2 === 0) {
          const lava = new THREE.Mesh(
            new THREE.CylinderGeometry(1.05, 1.5, 0.4, 8),
            new THREE.MeshBasicMaterial({ color: level.propAccent })
          );
          lava.position.set(Math.cos(angle) * (r - 2.3), 0.14, Math.sin(angle) * (r - 2.3));
          this.group.add(lava);
        }
      } else {
        const pillar = new THREE.Mesh(
          new THREE.BoxGeometry(2.3, 8.8 + (i % 3) * 2.5, 2.3),
          texturedMat(getStoneWallTexture(2, 5, '#312e81', '#0f172a'))
        );
        pillar.position.set(x, 4.3, z);
        const cap = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.88, 0),
          new THREE.MeshBasicMaterial({ color: level.propAccent })
        );
        cap.position.set(x, 9.6 + (i % 3) * 2.5, z);
        this.group.add(pillar, cap);
        this.floatingProps.push({ obj: cap, baseY: cap.position.y, speed: 2.0, phase: i, spin: 2.2 });

        if (i % 4 === 0) {
          const banner = new THREE.Mesh(new THREE.BoxGeometry(1.4, 3.4, 0.14), toonMat('#7e22ce'));
          banner.position.set(Math.cos(angle) * (r + 1.1), 5.0, Math.sin(angle) * (r + 1.1));
          banner.rotation.y = -angle + Math.PI * 0.5;
          this.group.add(banner);
          this.banners.push(banner);
        }
      }
    }
  }

  update(dt: number, playerPos: THREE.Vector3, onHazardHit: (dmg: number, pos: THREE.Vector3) => void): void {
    this.animTime += dt;

    for (const fp of this.floatingProps) {
      fp.obj.position.y = fp.baseY + Math.sin(this.animTime * fp.speed + fp.phase) * 0.35;
      if (fp.spin) fp.obj.rotation.y += dt * fp.spin;
    }

    for (let i = 0; i < this.flickerFlames.length; i++) {
      const f = this.flickerFlames[i];
      const s = 0.88 + Math.sin(this.animTime * 12 + i * 1.7) * 0.18;
      f.scale.set(0.85 * s, 1.45 * s, 0.85 * s);
      f.rotation.y += dt * 3.0;
    }

    for (let i = 0; i < this.banners.length; i++) {
      this.banners[i].rotation.x = Math.sin(this.animTime * 2.6 + i) * 0.08;
    }

    for (const h of this.hazards) {
      h.timer += dt;
      const cycle = h.timer % 5.6;
      const mat = h.ring.material as THREE.MeshBasicMaterial;
      if (cycle > 4.2) {
        h.active = true;
        mat.opacity = 0.92;
        h.ring.scale.setScalar(1.0 + Math.sin(this.animTime * 22) * 0.08);
        const dist = Math.hypot(playerPos.x - h.pos.x, playerPos.z - h.pos.z);
        if (dist < h.radius && playerPos.y < 1.2) {
          onHazardHit(14, h.pos);
        }
      } else if (cycle > 3.1) {
        h.active = false;
        mat.opacity = 0.3 + Math.sin(this.animTime * 16) * 0.25;
        h.ring.scale.setScalar(0.95);
      } else {
        h.active = false;
        mat.opacity = 0.18;
        h.ring.scale.setScalar(0.82);
      }
    }
  }

  clear(): void {
    while (this.group.children.length > 0) {
      const child = this.group.children.pop()!;
      this.group.remove(child);
    }
    this.hazards.length = 0;
    this.colliders.length = 0;
    this.floatingProps.length = 0;
    this.flickerFlames.length = 0;
    this.banners.length = 0;
  }
}
