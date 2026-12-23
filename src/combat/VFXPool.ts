import * as THREE from 'three';

interface Particle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  gravity: number;
  scaleStart: number;
  scaleEnd: number;
}

interface RingWave {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
}

interface SlashArc {
  group: THREE.Group;
  outerMat: THREE.MeshBasicMaterial;
  coreMat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  spinSpeed: number;
  startScale: number;
  endScale: number;
}

interface LightningBolt {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

export class VFXPool {
  private group = new THREE.Group();
  private particles: Particle[] = [];
  private freeParticles: THREE.Mesh[] = [];
  private rings: RingWave[] = [];
  private freeRings: THREE.Mesh[] = [];
  private slashes: SlashArc[] = [];
  private bolts: LightningBolt[] = [];

  private particleGeo = new THREE.OctahedronGeometry(0.16, 0);
  private ringGeo = new THREE.RingGeometry(0.72, 1.0, 28);
  private slashOuterGeo = new THREE.RingGeometry(1.1, 2.75, 24, 1, -Math.PI * 0.56, Math.PI * 1.12);
  private slashCoreGeo = new THREE.RingGeometry(1.85, 2.52, 24, 1, -Math.PI * 0.48, Math.PI * 0.96);
  private boltGeo = new THREE.CylinderGeometry(0.18, 0.34, 18, 6);

  private maxParticles = 160;

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
    for (let i = 0; i < 64; i++) {
      const m = new THREE.Mesh(
        this.particleGeo,
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1 })
      );
      m.visible = false;
      this.group.add(m);
      this.freeParticles.push(m);
    }
    for (let i = 0; i < 16; i++) {
      const r = new THREE.Mesh(
        this.ringGeo,
        new THREE.MeshBasicMaterial({
          color: 0xffffff,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.9,
          depthWrite: false,
        })
      );
      r.rotation.x = -Math.PI / 2;
      r.visible = false;
      this.group.add(r);
      this.freeRings.push(r);
    }
  }

  setPerformanceMode(perf: boolean): void {
    this.maxParticles = perf ? 70 : 160;
  }

  spawnBurst(pos: THREE.Vector3, color: string, count = 10, speed = 7, scale = 1.0, gravity = 14): void {
    const col = new THREE.Color(color);
    const actual = Math.min(count, Math.max(2, this.maxParticles - this.particles.length));
    for (let i = 0; i < actual; i++) {
      let mesh = this.freeParticles.pop();
      if (!mesh) {
        mesh = new THREE.Mesh(
          this.particleGeo,
          new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 1 })
        );
        this.group.add(mesh);
      }
      const mat = mesh.material as THREE.MeshBasicMaterial;
      mat.color.copy(col);
      mat.opacity = 1;
      mesh.position.copy(pos);
      mesh.visible = true;
      mesh.scale.setScalar(scale);

      const angle = Math.random() * Math.PI * 2;
      const spd = speed * (0.4 + Math.random() * 0.8);
      const vel = new THREE.Vector3(
        Math.cos(angle) * spd,
        2.5 + Math.random() * speed * 0.65,
        Math.sin(angle) * spd
      );
      const maxLife = 0.24 + Math.random() * 0.32;
      this.particles.push({
        mesh,
        vel,
        life: maxLife,
        maxLife,
        gravity,
        scaleStart: scale,
        scaleEnd: 0.08,
      });
    }
  }

  spawnRing(pos: THREE.Vector3, color: string, startScale = 0.5, endScale = 4.2, duration = 0.38): void {
    let mesh = this.freeRings.pop();
    if (!mesh) {
      mesh = new THREE.Mesh(
        this.ringGeo,
        new THREE.MeshBasicMaterial({
          color: 0xffffff,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.9,
          depthWrite: false,
        })
      );
      mesh.rotation.x = -Math.PI / 2;
      this.group.add(mesh);
    }
    const mat = mesh.material as THREE.MeshBasicMaterial;
    mat.color.set(color);
    mat.opacity = 0.9;
    mesh.position.set(pos.x, Math.max(0.08, pos.y), pos.z);
    mesh.scale.setScalar(startScale);
    mesh.visible = true;
    this.rings.push({ mesh, life: duration, maxLife: duration, startScale, endScale });
  }

  /** Dual-layered anime crescent slash arc (elemental aura + crisp white core) */
  spawnSlash(
    pos: THREE.Vector3,
    yaw: number,
    color: string,
    tiltX = 0,
    scale = 1.0,
    spinDir = 1,
    isHeavy = false
  ): void {
    const g = new THREE.Group();
    g.position.set(pos.x, pos.y + (isHeavy ? 1.55 : 1.38), pos.z);
    g.rotation.order = 'YXZ';
    g.rotation.y = yaw - Math.PI * 0.5;
    g.rotation.x = Math.PI * 0.5 + tiltX;

    const outerMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color),
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
    });

    const outer = new THREE.Mesh(this.slashOuterGeo, outerMat);
    const core = new THREE.Mesh(this.slashCoreGeo, coreMat);
    core.position.z = 0.03;
    g.add(outer, core);

    const startScale = scale * 0.72;
    const endScale = scale * (isHeavy ? 1.48 : 1.28);
    g.scale.setScalar(startScale);
    this.group.add(g);

    const maxLife = isHeavy ? 0.28 : 0.21;
    this.slashes.push({
      group: g,
      outerMat,
      coreMat,
      life: maxLife,
      maxLife,
      spinSpeed: spinDir * (isHeavy ? 13 : 16),
      startScale,
      endScale,
    });
  }

  /** Dramatic anime shockwave combo for Heavy Meteor Slam */
  spawnSlamImpact(pos: THREE.Vector3, yaw: number, color: string): void {
    const fwd = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    const impactPos = pos.clone().addScaledVector(fwd, 2.1);
    impactPos.y = 0.14;
    this.spawnRing(impactPos, color, 0.7, 5.2, 0.42);
    this.spawnRing(impactPos, '#ffffff', 0.4, 3.4, 0.28);
    this.spawnBurst(new THREE.Vector3(impactPos.x, 0.65, impactPos.z), color, 16, 9, 1.15, 16);
    this.spawnBurst(new THREE.Vector3(impactPos.x, 0.5, impactPos.z), '#fde68a', 8, 7, 0.9, 18);
  }

  spawnLightningBolt(pos: THREE.Vector3, color = '#fef08a'): void {
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color),
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.boltGeo, mat);
    mesh.position.set(pos.x, 9, pos.z);
    this.group.add(mesh);
    this.bolts.push({ mesh, life: 0.26, maxLife: 0.26 });
    this.spawnRing(new THREE.Vector3(pos.x, 0.12, pos.z), color, 0.8, 4.6, 0.35);
    this.spawnBurst(new THREE.Vector3(pos.x, 1.0, pos.z), color, 16, 9, 1.25, 10);
  }

  update(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        this.freeParticles.push(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      const t = 1 - p.life / p.maxLife;
      p.vel.y -= p.gravity * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += 6 * dt;
      p.mesh.rotation.y += 5 * dt;
      const sc = THREE.MathUtils.lerp(p.scaleStart, p.scaleEnd, t);
      p.mesh.scale.setScalar(sc);
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = 1 - t;
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      if (r.life <= 0) {
        r.mesh.visible = false;
        this.freeRings.push(r.mesh);
        this.rings.splice(i, 1);
        continue;
      }
      const t = 1 - r.life / r.maxLife;
      const sc = THREE.MathUtils.lerp(r.startScale, r.endScale, 1 - Math.pow(1 - t, 2));
      r.mesh.scale.setScalar(sc);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.88;
    }

    for (let i = this.slashes.length - 1; i >= 0; i--) {
      const s = this.slashes[i];
      s.life -= dt;
      if (s.life <= 0) {
        this.group.remove(s.group);
        s.outerMat.dispose();
        s.coreMat.dispose();
        this.slashes.splice(i, 1);
        continue;
      }
      const t = 1 - s.life / s.maxLife;
      const eased = 1 - Math.pow(1 - t, 2);
      s.group.rotation.z += s.spinSpeed * dt;
      s.group.scale.setScalar(THREE.MathUtils.lerp(s.startScale, s.endScale, eased));
      s.outerMat.opacity = (1 - t) * 0.88;
      s.coreMat.opacity = Math.max(0, 1 - t * 1.25);
    }

    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.life -= dt;
      if (b.life <= 0) {
        this.group.remove(b.mesh);
        (b.mesh.material as THREE.Material).dispose();
        this.bolts.splice(i, 1);
        continue;
      }
      const t = b.life / b.maxLife;
      b.mesh.scale.set(t * 1.4, 1, t * 1.4);
      (b.mesh.material as THREE.MeshBasicMaterial).opacity = t;
    }
  }

  clear(): void {
    for (const p of this.particles) {
      p.mesh.visible = false;
      this.freeParticles.push(p.mesh);
    }
    this.particles.length = 0;
    for (const r of this.rings) {
      r.mesh.visible = false;
      this.freeRings.push(r.mesh);
    }
    this.rings.length = 0;
    for (const s of this.slashes) {
      this.group.remove(s.group);
      s.outerMat.dispose();
      s.coreMat.dispose();
    }
    this.slashes.length = 0;
    for (const b of this.bolts) {
      this.group.remove(b.mesh);
      (b.mesh.material as THREE.Material).dispose();
    }
    this.bolts.length = 0;
  }
}
