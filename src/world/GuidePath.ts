import * as THREE from 'three';

/**
 * Lightweight 3D guided path for first-time lobby players:
 * - Animated scrolling ground chevron arrows from player -> destination (gracefully curving around the central fountain)
 * - Floating bobbing beacon arrow & pulsing ring directly over the target NPC / Portal
 */
export class GuidePath {
  readonly group = new THREE.Group();
  private targetPos: THREE.Vector3 | null = null;
  private chevrons: THREE.Mesh[] = [];
  private chevronMat: THREE.MeshBasicMaterial;
  private beaconGroup = new THREE.Group();
  private beaconMat: THREE.MeshBasicMaterial;
  private targetRing: THREE.Mesh;
  private ringMat: THREE.MeshBasicMaterial;
  private animTime = 0;

  constructor() {
    this.chevronMat = new THREE.MeshBasicMaterial({
      color: '#fbbf24',
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    // Lightweight pointed chevron lying flat on XZ pointing toward +Z (zero Earcut/ShapeGeometry overhead!)
    const verts = new Float32Array([
      // Left arm (2 triangles)
      0, 0, 0.72,   -0.76, 0, -0.22,  -0.46, 0, -0.46,
      0, 0, 0.72,   -0.46, 0, -0.46,   0, 0, 0.14,
      // Right arm (2 triangles)
      0, 0, 0.72,    0, 0, 0.14,       0.46, 0, -0.46,
      0, 0, 0.72,    0.46, 0, -0.46,   0.76, 0, -0.22,
    ]);
    const chevGeo = new THREE.BufferGeometry();
    chevGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    chevGeo.computeVertexNormals();

    const count = 12;
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(chevGeo, this.chevronMat);
      m.position.y = 0.24;
      m.visible = false;
      this.group.add(m);
      this.chevrons.push(m);
    }

    // Floating destination beacon arrow pointing straight down
    this.beaconMat = new THREE.MeshBasicMaterial({
      color: '#fbbf24',
      transparent: true,
      opacity: 0.95,
    });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.68, 1.35, 6), this.beaconMat);
    cone.rotation.x = Math.PI; // point down
    cone.position.y = 0.7;
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.36, 1.05, 0.36), this.beaconMat);
    shaft.position.y = 1.8;
    this.beaconGroup.add(cone, shaft);
    this.beaconGroup.visible = false;
    this.group.add(this.beaconGroup);

    // Pulsing ground target ring
    this.ringMat = new THREE.MeshBasicMaterial({
      color: '#fbbf24',
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.targetRing = new THREE.Mesh(new THREE.RingGeometry(1.75, 2.25, 28), this.ringMat);
    this.targetRing.rotation.x = -Math.PI / 2;
    this.targetRing.position.y = 0.22;
    this.targetRing.visible = false;
    this.group.add(this.targetRing);

    this.group.visible = false;
  }

  setTarget(pos: THREE.Vector3 | null, accentHex = '#fbbf24'): void {
    if (!pos) {
      this.targetPos = null;
      this.group.visible = false;
      return;
    }
    this.targetPos = pos.clone();
    this.group.visible = true;
    this.chevronMat.color.set(accentHex);
    this.beaconMat.color.set(accentHex);
    this.ringMat.color.set(accentHex);

    this.beaconGroup.visible = true;
    this.beaconGroup.position.set(pos.x, 6.2, pos.z);
    this.targetRing.visible = true;
    this.targetRing.position.set(pos.x, 0.22, pos.z);
  }

  /**
   * Computes a point along the path from player -> target, curving gracefully
   * around the central fountain at (0, 0) when needed.
   */
  private samplePath(start: THREE.Vector3, end: THREE.Vector3, t: number, out: THREE.Vector3): void {
    out.lerpVectors(start, end, t);
    out.y = 0.24;

    // Fountain detour: check if midpoint comes too close to (0, 0)
    const sx = start.x;
    const sz = start.z;
    const dx = end.x - sx;
    const dz = end.z - sz;
    const lenSq = dx * dx + dz * dz;
    if (lenSq > 0.01) {
      const proj = Math.max(0, Math.min(1, (-sx * dx - sz * dz) / lenSq));
      const cx = sx + dx * proj;
      const cz = sz + dz * proj;
      const closestDist = Math.hypot(cx, cz);
      const safeR = 5.8;
      if (closestDist < safeR) {
        // Choose perpendicular push direction away from center
        let px = cx;
        let pz = cz;
        if (closestDist < 0.2) {
          px = -dz;
          pz = dx;
        }
        const pLen = Math.hypot(px, pz) || 1;
        px /= pLen;
        pz /= pLen;
        const push = (safeR - closestDist) * Math.sin(t * Math.PI);
        out.x += px * push;
        out.z += pz * push;
      }
    }
  }

  update(dt: number, playerPos: THREE.Vector3): void {
    if (!this.targetPos || !this.group.visible) return;
    this.animTime += dt;

    // Bobbing & spinning destination arrow
    this.beaconGroup.position.set(
      this.targetPos.x,
      6.1 + Math.sin(this.animTime * 4.2) * 0.52,
      this.targetPos.z
    );
    this.beaconGroup.rotation.y += dt * 1.9;

    // Pulsing target ring
    const ringPulse = 0.94 + Math.sin(this.animTime * 4.5) * 0.14;
    this.targetRing.scale.setScalar(ringPulse);
    this.ringMat.opacity = 0.55 + Math.sin(this.animTime * 4.5) * 0.28;

    const totalDist = Math.hypot(this.targetPos.x - playerPos.x, this.targetPos.z - playerPos.z);
    if (totalDist < 3.4) {
      for (const c of this.chevrons) c.visible = false;
      return;
    }

    const start = new THREE.Vector3(playerPos.x, 0, playerPos.z);
    const end = new THREE.Vector3(this.targetPos.x, 0, this.targetPos.z);
    const pCur = new THREE.Vector3();
    const pNext = new THREE.Vector3();

    const spacing = 2.6;
    const needed = Math.min(this.chevrons.length, Math.max(2, Math.floor((totalDist - 2.6) / spacing)));
    const scroll = (this.animTime * 1.15) % 1;

    for (let i = 0; i < this.chevrons.length; i++) {
      const m = this.chevrons[i];
      if (i >= needed) {
        m.visible = false;
        continue;
      }
      const rawT = (i + scroll) / needed;
      const t = 0.08 + rawT * 0.82;
      this.samplePath(start, end, t, pCur);
      this.samplePath(start, end, Math.min(0.99, t + 0.03), pNext);

      m.visible = true;
      m.position.set(pCur.x, 0.24, pCur.z);
      const yaw = Math.atan2(pNext.x - pCur.x, pNext.z - pCur.z);
      m.rotation.y = yaw;

      // Subtle wave scale so arrows feel alive and directional
      const edgeFade = Math.sin(rawT * Math.PI);
      const s = 0.62 + edgeFade * 0.45;
      m.scale.set(s, 1, s);
    }
  }
}
