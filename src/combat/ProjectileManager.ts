import * as THREE from 'three';

export interface Projectile {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  pos: THREE.Vector3;
  radius: number;
  damage: number;
  life: number;
  isPlayer: boolean;
  element: string;
  aoeRadius: number;
  pierce: boolean;
  hitIds: Set<string>;
}

export class ProjectileManager {
  private group = new THREE.Group();
  readonly projectiles: Projectile[] = [];

  private sphereGeo = new THREE.IcosahedronGeometry(0.42, 0);
  private shardGeo = new THREE.ConeGeometry(0.22, 0.95, 5);
  private slashGeo = new THREE.TorusGeometry(1.15, 0.16, 6, 12, Math.PI * 0.95);

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
  }

  spawnPlayerProjectile(opts: {
    pos: THREE.Vector3;
    dir: THREE.Vector3;
    speed: number;
    damage: number;
    element: 'fire' | 'ice' | 'wind';
    aoeRadius: number;
    color: string;
    life?: number;
    pierce?: boolean;
  }): void {
    const geo =
      opts.element === 'ice'
        ? this.shardGeo
        : opts.element === 'wind'
          ? this.slashGeo
          : this.sphereGeo;
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(opts.color) });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(opts.pos);

    const yaw = Math.atan2(opts.dir.x, opts.dir.z);
    if (opts.element === 'ice') {
      mesh.rotation.set(Math.PI * 0.5, yaw, 0);
    } else if (opts.element === 'wind') {
      mesh.rotation.set(Math.PI * 0.5, 0, -yaw + Math.PI * 0.5);
    }

    this.group.add(mesh);
    this.projectiles.push({
      mesh,
      vel: opts.dir.clone().normalize().multiplyScalar(opts.speed),
      pos: opts.pos.clone(),
      radius: opts.element === 'wind' ? 1.85 : opts.element === 'fire' ? 0.8 : 0.6,
      damage: opts.damage,
      life: opts.life ?? 2.2,
      isPlayer: true,
      element: opts.element,
      aoeRadius: opts.aoeRadius,
      pierce: Boolean(opts.pierce),
      hitIds: new Set(),
    });
  }

  spawnEnemyProjectile(pos: THREE.Vector3, dir: THREE.Vector3, damage: number, color: string, speed = 13.5): void {
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color) });
    const mesh = new THREE.Mesh(this.sphereGeo, mat);
    mesh.scale.setScalar(0.85);
    mesh.position.copy(pos);
    this.group.add(mesh);
    this.projectiles.push({
      mesh,
      vel: dir.clone().normalize().multiplyScalar(speed),
      pos: pos.clone(),
      radius: 0.72,
      damage,
      life: 3.2,
      isPlayer: false,
      element: 'enemy',
      aoeRadius: 0,
      pierce: false,
      hitIds: new Set(),
    });
  }

  removeAt(idx: number): void {
    const p = this.projectiles[idx];
    this.group.remove(p.mesh);
    (p.mesh.material as THREE.Material).dispose();
    this.projectiles.splice(idx, 1);
  }

  clear(): void {
    for (const p of this.projectiles) {
      this.group.remove(p.mesh);
      (p.mesh.material as THREE.Material).dispose();
    }
    this.projectiles.length = 0;
  }
}
