import * as THREE from 'three';
import { ECONOMY_CONFIG, getMaterial } from '../data/database';
import type { LootEntry, LootNotification } from '../types';

interface LootOrb {
  mesh: THREE.Mesh;
  materialId: string;
  qty: number;
  vel: THREE.Vector3;
  age: number;
}

export class LootManager {
  private group = new THREE.Group();
  private orbs: LootOrb[] = [];
  private orbGeo = new THREE.OctahedronGeometry(0.32, 0);

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
  }

  rollAndSpawn(table: LootEntry[], pos: THREE.Vector3): void {
    for (const entry of table) {
      if (Math.random() <= entry.chance) {
        const qty = entry.min + Math.floor(Math.random() * (entry.max - entry.min + 1));
        this.spawnOrb(entry.materialId, qty, pos);
      }
    }
  }

  spawnOrb(materialId: string, qty: number, pos: THREE.Vector3): void {
    const def = getMaterial(materialId);
    const rarityColor = ECONOMY_CONFIG.rarityColors[def.rarity];
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(def.color),
      emissive: new THREE.Color(rarityColor),
      emissiveIntensity: def.rarity === 'legendary' ? 0.9 : def.rarity === 'epic' ? 0.65 : 0.4,
      roughness: 0.25,
      metalness: 0.35,
    });
    const mesh = new THREE.Mesh(this.orbGeo, mat);
    mesh.position.set(pos.x, Math.max(0.8, pos.y + 0.9), pos.z);
    const angle = Math.random() * Math.PI * 2;
    const speed = 2.6 + Math.random() * 2.8;
    const vel = new THREE.Vector3(Math.cos(angle) * speed, 6.2 + Math.random() * 2.5, Math.sin(angle) * speed);
    this.group.add(mesh);
    this.orbs.push({ mesh, materialId, qty, vel, age: 0 });
  }

  update(
    dt: number,
    playerPos: THREE.Vector3,
    pickupRadius: number,
    onCollect: (notif: LootNotification) => void
  ): void {
    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const o = this.orbs[i];
      o.age += dt;
      o.mesh.rotation.y += 3.2 * dt;

      if (o.mesh.position.y > 0.55 || o.vel.y > 0) {
        o.vel.y -= 18 * dt;
        o.mesh.position.addScaledVector(o.vel, dt);
        if (o.mesh.position.y < 0.55) {
          o.mesh.position.y = 0.55;
          o.vel.y = Math.abs(o.vel.y) * 0.28;
          o.vel.x *= 0.45;
          o.vel.z *= 0.45;
        }
      } else {
        o.mesh.position.y = 0.55 + Math.sin(o.age * 4 + i) * 0.14;
      }

      const toPlayer = new THREE.Vector3().subVectors(playerPos, o.mesh.position);
      const dist = toPlayer.length();
      // Magnetic pull once settled slightly
      if (o.age > 0.32 && dist < pickupRadius + 4.5) {
        const pull = dist < pickupRadius ? 18 : 11;
        toPlayer.normalize();
        o.mesh.position.addScaledVector(toPlayer, pull * dt);
      }

      if (o.age > 0.28 && dist < 1.35) {
        const def = getMaterial(o.materialId);
        onCollect({ materialId: def.id, name: def.name, rarity: def.rarity, qty: o.qty });
        this.group.remove(o.mesh);
        (o.mesh.material as THREE.Material).dispose();
        this.orbs.splice(i, 1);
      }
    }
  }

  collectAllImmediate(onCollect: (notif: LootNotification) => void): void {
    for (const o of this.orbs) {
      const def = getMaterial(o.materialId);
      onCollect({ materialId: def.id, name: def.name, rarity: def.rarity, qty: o.qty });
      this.group.remove(o.mesh);
      (o.mesh.material as THREE.Material).dispose();
    }
    this.orbs.length = 0;
  }

  clear(): void {
    for (const o of this.orbs) {
      this.group.remove(o.mesh);
      (o.mesh.material as THREE.Material).dispose();
    }
    this.orbs.length = 0;
  }
}
