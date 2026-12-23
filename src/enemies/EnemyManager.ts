import * as THREE from 'three';
import type { DuelistDef, EnemyDef, WeaponDef } from '../types';
import { buildEnemyRig, buildHumanoid, setRigWeapon, updateRigWeaponFX, type HumanoidRig } from '../world/CharacterBuilder';
import { resolveWorldCollisions, type WorldCollider } from '../world/Colliders';

export type EnemyState = 'chase' | 'windup' | 'attack' | 'recover' | 'hurt' | 'dead';

export class EnemyEntity {
  readonly uid: string;
  readonly def: EnemyDef;
  readonly rig: HumanoidRig;
  readonly pos = new THREE.Vector3();
  readonly vel = new THREE.Vector3();
  yaw = 0;

  maxHp: number;
  hp: number;
  damage: number;
  state: EnemyState = 'chase';
  stateTimer = 0;
  attackCooldown = 0.6;
  phase = 1;
  bossPattern = 0;
  deathTimer = 0;
  animTime = 0;
  didAttackStrike = false;

  // Status effects
  burnTimer = 0;
  burnTick = 0;
  burnDps = 0;
  slowTimer = 0;

  // Duelist magic casting
  magicIds: string[] = [];
  magicCooldownTimer = 2.4;
  magicBaseCooldown = 4.8;
  isDuelist = false;
  duelistDef: DuelistDef | null = null;

  // Telegraph ring under enemy when winding up
  telegraphRing: THREE.Mesh;
  // Floating world-space health bar
  hpBarGroup: THREE.Group;
  hpBarFill: THREE.Mesh;

  constructor(uid: string, def: EnemyDef, hpMult: number, dmgMult: number, spawnPos: THREE.Vector3, customRig?: HumanoidRig) {
    this.uid = uid;
    this.def = def;
    this.maxHp = Math.round(def.maxHp * hpMult);
    this.hp = this.maxHp;
    this.damage = Math.round(def.damage * dmgMult);
    this.pos.copy(spawnPos);
    this.rig = customRig ?? buildEnemyRig(def);
    this.rig.root.position.copy(this.pos);

    const ringRadius = def.isBoss ? 3.8 : def.attackRange * 0.92;
    this.telegraphRing = new THREE.Mesh(
      new THREE.RingGeometry(0.4, ringRadius, 24),
      new THREE.MeshBasicMaterial({
        color: 0xef4444,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
    );
    this.telegraphRing.rotation.x = -Math.PI / 2;
    this.telegraphRing.position.y = 0.08;
    this.rig.root.add(this.telegraphRing);

    // Compact floating HP bar (hidden for bosses which get the cinematic top bar)
    this.hpBarGroup = new THREE.Group();
    this.hpBarGroup.position.y = 3.25;
    const bg = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 0.2),
      new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.DoubleSide })
    );
    this.hpBarFill = new THREE.Mesh(
      new THREE.PlaneGeometry(1.4, 0.12),
      new THREE.MeshBasicMaterial({ color: def.archetype === 'elite' ? 0xc084fc : 0xef4444, side: THREE.DoubleSide })
    );
    this.hpBarFill.position.z = 0.01;
    this.hpBarGroup.add(bg, this.hpBarFill);
    this.hpBarGroup.visible = !def.isBoss;
    this.rig.root.add(this.hpBarGroup);

    if (def.magicIds && def.magicIds.length > 0) {
      this.magicIds = [...def.magicIds];
      this.magicBaseCooldown = def.magicCooldown ?? 5.5;
      this.magicCooldownTimer = 2.8;
    }
  }

  getHitRadius(): number {
    return 1.15 * this.def.scale;
  }

  takeDamage(amount: number, fromPos?: THREE.Vector3, knockback = 4): boolean {
    if (this.state === 'dead') return false;
    this.hp = Math.max(0, this.hp - amount);
    if (fromPos && !this.def.isBoss) {
      const push = new THREE.Vector3().subVectors(this.pos, fromPos);
      push.y = 0;
      if (push.lengthSq() > 0.001) {
        push.normalize();
        const resist = this.def.archetype === 'brute' ? 0.45 : 1.0;
        this.vel.addScaledVector(push, knockback * resist);
      }
    }
    if (this.hp <= 0) {
      this.state = 'dead';
      this.deathTimer = 0.52;
      (this.telegraphRing.material as THREE.MeshBasicMaterial).opacity = 0;
      this.hpBarGroup.visible = false;
      return true;
    }

    // Phase 2 transition for bosses at 50% HP
    if (this.def.isBoss && this.phase === 1 && this.hp <= this.maxHp * 0.5) {
      this.phase = 2;
    }

    if (!this.def.isBoss && this.state !== 'windup' && this.def.archetype !== 'brute') {
      this.state = 'hurt';
      this.stateTimer = 0.18;
    }

    const ratio = Math.max(0.01, this.hp / this.maxHp);
    this.hpBarFill.scale.x = ratio;
    this.hpBarFill.position.x = -(1 - ratio) * 0.7;
    return false;
  }

  applyBurn(dps: number, duration: number): void {
    this.burnDps = Math.max(this.burnDps, dps);
    this.burnTimer = Math.max(this.burnTimer, duration);
  }

  applySlow(duration: number): void {
    const mult = this.def.iceResist ? 0.5 : 1.0;
    this.slowTimer = Math.max(this.slowTimer, duration * mult);
  }
}

export interface EnemyActionCallbacks {
  onMeleeStrike: (enemy: EnemyEntity, dmg: number, range: number, isAoe: boolean) => void;
  onRangedFire: (enemy: EnemyEntity, origin: THREE.Vector3, dir: THREE.Vector3, dmg: number, color: string) => void;
  onCastMagic?: (enemy: EnemyEntity, magicId: string, origin: THREE.Vector3, targetPos: THREE.Vector3, dmg: number) => void;
  onBurnDamage: (enemy: EnemyEntity, dmg: number) => void;
  onDeathComplete: (enemy: EnemyEntity) => void;
}

export class EnemyManager {
  readonly group = new THREE.Group();
  readonly enemies: EnemyEntity[] = [];
  private uidCounter = 1;

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
  }

  spawn(def: EnemyDef, hpMult: number, dmgMult: number, pos: THREE.Vector3): EnemyEntity {
    const e = new EnemyEntity(`e_${this.uidCounter++}`, def, hpMult, dmgMult, pos);
    this.group.add(e.rig.root);
    this.enemies.push(e);
    return e;
  }

  spawnDuelist(duelist: DuelistDef, weapon: WeaponDef, pos: THREE.Vector3): EnemyEntity {
    const synth: EnemyDef = {
      id: duelist.id,
      name: `${duelist.name} (${duelist.difficulty})`,
      archetype: 'boss',
      isBoss: true,
      maxHp: duelist.maxHp,
      damage: duelist.damage,
      moveSpeed: duelist.moveSpeed,
      attackRange: weapon.range * 0.9,
      attackCooldown: duelist.attackCooldown,
      telegraphTime: Math.max(0.36, 0.56 - (duelist.difficulty === 'Mythic' ? 0.14 : duelist.difficulty === 'Master' ? 0.1 : 0.04)),
      detectRadius: 60,
      scale: 1.24,
      bodyColor: duelist.bodyColor,
      accentColor: duelist.accentColor,
      weaponColor: weapon.bladeColor,
      element: weapon.element,
      loot: [],
    };
    const npcRig = buildHumanoid({
      bodyColor: duelist.bodyColor,
      pantsColor: '#1e293b',
      skinColor: '#fcd9b6',
      hairColor: duelist.hairColor,
      accentColor: duelist.accentColor,
      eyeColor: duelist.accentColor,
      hasCape: true,
      hasHairSpikes: duelist.id === 'duel_kuro' || duelist.id === 'duel_warden',
      hasCrown: duelist.difficulty === 'Mythic',
      isBoss: true, // keeps glowing rival aura ring on ground!
      scale: 1.18,
    });
    const e = new EnemyEntity(`duel_${this.uidCounter++}`, synth, 1, 1, pos, npcRig);
    setRigWeapon(e.rig, weapon);
    e.isDuelist = true;
    e.duelistDef = duelist;
    e.magicIds = [...duelist.magicIds];
    e.magicBaseCooldown = duelist.magicCooldown;
    e.magicCooldownTimer = 2.0;
    this.group.add(e.rig.root);
    this.enemies.push(e);
    return e;
  }

  getActiveBoss(): EnemyEntity | null {
    return this.enemies.find((e) => e.def.isBoss && e.state !== 'dead') ?? null;
  }

  getAliveCount(): number {
    let n = 0;
    for (const e of this.enemies) {
      if (e.state !== 'dead') n++;
    }
    return n;
  }

  findClosest(pos: THREE.Vector3, maxDist: number): EnemyEntity | null {
    let best: EnemyEntity | null = null;
    let bestD = maxDist;
    for (const e of this.enemies) {
      if (e.state === 'dead') continue;
      const d = Math.hypot(e.pos.x - pos.x, e.pos.z - pos.z);
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    return best;
  }

  update(
    dt: number,
    playerPos: THREE.Vector3,
    cameraPos: THREE.Vector3,
    arenaRadius: number,
    cb: EnemyActionCallbacks,
    colliders?: WorldCollider[],
    playerInvisible = false
  ): void {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      e.animTime += dt;

      if (e.state === 'dead') {
        e.deathTimer -= dt;
        e.rig.bodyPivot.rotation.x = THREE.MathUtils.lerp(e.rig.bodyPivot.rotation.x, -Math.PI * 0.46, 10 * dt);
        e.rig.root.scale.setScalar(e.def.scale * Math.max(0.05, e.deathTimer / 0.52));
        if (e.deathTimer <= 0) {
          this.group.remove(e.rig.root);
          this.enemies.splice(i, 1);
        }
        continue;
      }

      // Status ticks
      if (e.burnTimer > 0) {
        e.burnTimer -= dt;
        e.burnTick += dt;
        if (e.burnTick >= 0.65) {
          e.burnTick = 0;
          const dead = e.takeDamage(e.burnDps);
          cb.onBurnDamage(e, e.burnDps);
          if (dead) {
            cb.onDeathComplete(e);
            continue;
          }
        }
      }
      if (e.slowTimer > 0) e.slowTimer = Math.max(0, e.slowTimer - dt);

      const speedMult = (e.slowTimer > 0 ? 0.52 : 1.0) * (e.phase === 2 ? 1.24 : 1.0);
      e.attackCooldown = Math.max(0, e.attackCooldown - dt);
      if (e.isDuelist) {
        updateRigWeaponFX(e.rig, e.animTime);
      }
      if (e.magicIds.length > 0 && !playerInvisible) {
        e.magicCooldownTimer = Math.max(0, e.magicCooldownTimer - dt);
        if (e.state === 'chase' && e.magicCooldownTimer <= 0) {
          const mid = e.magicIds[Math.floor(Math.random() * e.magicIds.length)];
          const origin = new THREE.Vector3(e.pos.x, 1.5, e.pos.z);
          cb.onCastMagic?.(e, mid, origin, playerPos, Math.round(e.damage * (e.phase === 2 ? 1.18 : 1.0)));
          e.magicCooldownTimer = e.magicBaseCooldown * (e.phase === 2 ? 0.74 : 1.0);
          e.state = 'recover';
          e.stateTimer = 0.35;
        }
      }

      const toPlayer = new THREE.Vector3().subVectors(playerPos, e.pos);
      toPlayer.y = 0;
      const dist = toPlayer.length();
      const targetYaw = dist > 0.01 ? Math.atan2(toPlayer.x, toPlayer.z) : e.yaw;

      const teleMat = e.telegraphRing.material as THREE.MeshBasicMaterial;

      switch (e.state) {
        case 'hurt': {
          e.stateTimer -= dt;
          e.rig.bodyPivot.rotation.x = -0.35;
          teleMat.opacity = 0;
          if (e.stateTimer <= 0) {
            e.state = 'chase';
          }
          break;
        }
        case 'chase': {
          teleMat.opacity = 0;
          if (playerInvisible) {
            // Lose track of cloaked player so they can reposition freely!
            e.vel.x *= Math.pow(0.08, dt);
            e.vel.z *= Math.pow(0.08, dt);
            e.rig.leftLegPivot.rotation.x = 0;
            e.rig.rightLegPivot.rotation.x = 0;
            break;
          }
          e.yaw = targetYaw;
          e.rig.bodyPivot.rotation.x = 0.08;

          const desiredDist = e.def.archetype === 'ranged' ? e.def.attackRange * 0.72 : e.def.attackRange * 0.85;
          if (dist > desiredDist) {
            const dir = toPlayer.normalize();
            const spd = e.def.moveSpeed * speedMult;
            e.vel.x = THREE.MathUtils.lerp(e.vel.x, dir.x * spd, 8 * dt);
            e.vel.z = THREE.MathUtils.lerp(e.vel.z, dir.z * spd, 8 * dt);

            const stride = Math.sin(e.animTime * 9 * speedMult);
            e.rig.leftLegPivot.rotation.x = stride * 0.65;
            e.rig.rightLegPivot.rotation.x = -stride * 0.65;
            e.rig.leftArmPivot.rotation.x = -stride * 0.45;
            e.rig.rightArmPivot.rotation.x = stride * 0.3 - 0.35;
          } else {
            e.vel.x *= Math.pow(0.08, dt);
            e.vel.z *= Math.pow(0.08, dt);
            e.rig.leftLegPivot.rotation.x = 0;
            e.rig.rightLegPivot.rotation.x = 0;
          }

          // Assassin quick sidestep
          if (e.def.archetype === 'assassin' && dist < 5 && Math.random() < dt * 0.45) {
            const perp = new THREE.Vector3(-toPlayer.z, 0, toPlayer.x).normalize();
            e.vel.addScaledVector(perp, (Math.random() > 0.5 ? 1 : -1) * 9);
          }

          // Ranged kiting if player closes in too far
          if (e.def.archetype === 'ranged' && dist < 5.5) {
            const away = toPlayer.clone().normalize().negate();
            e.vel.addScaledVector(away, e.def.moveSpeed * 1.4 * dt * 6);
          }

          if (dist <= e.def.attackRange + (e.def.isBoss ? 1.5 : 0.4) && e.attackCooldown <= 0) {
            e.state = 'windup';
            e.didAttackStrike = false;
            e.stateTimer = e.def.telegraphTime * (e.phase === 2 ? 0.8 : 1.0);
            if (e.def.isBoss) {
              e.bossPattern = (e.bossPattern + 1) % (e.phase === 2 ? 3 : 2);
            }
          }
          break;
        }
        case 'windup': {
          e.vel.x *= Math.pow(0.05, dt);
          e.vel.z *= Math.pow(0.05, dt);
          e.yaw = targetYaw;
          e.stateTimer -= dt;
          const pulse = 0.35 + Math.sin(e.animTime * 28) * 0.25;
          teleMat.opacity = pulse;
          teleMat.color.set(e.def.isBoss && e.bossPattern === 1 ? '#f97316' : '#ef4444');
          // Coiled readable sword windup
          e.rig.rightArmPivot.rotation.set(-2.55, -0.45, -0.35);
          e.rig.weaponMount.rotation.x = Math.PI * 0.18;
          e.rig.bodyPivot.rotation.set(-0.26, -0.48, 0);

          if (e.stateTimer <= 0) {
            e.state = 'attack';
            e.stateTimer = 0.28;
          }
          break;
        }
        case 'attack': {
          e.stateTimer -= dt;
          const swingP = Math.max(0, Math.min(1, 1 - e.stateTimer / 0.28));
          e.rig.rightArmPivot.rotation.set(THREE.MathUtils.lerp(-2.55, 0.95, swingP), THREE.MathUtils.lerp(-0.45, 0.92, swingP), -0.2);
          e.rig.weaponMount.rotation.x = THREE.MathUtils.lerp(Math.PI * 0.18, Math.PI * 0.72, swingP);
          e.rig.bodyPivot.rotation.set(0.3, THREE.MathUtils.lerp(-0.48, 0.65, swingP), 0);
          teleMat.opacity = 0;

          if (!e.didAttackStrike) {
            e.didAttackStrike = true;
            if (e.def.archetype === 'ranged') {
              const origin = new THREE.Vector3(e.pos.x, 1.5, e.pos.z);
              const dir = new THREE.Vector3().subVectors(playerPos, e.pos).normalize();
              dir.y = 0;
              cb.onRangedFire(e, origin, dir, e.damage, e.def.accentColor);
            } else if (e.def.isBoss) {
              if (e.bossPattern === 1) {
                // Ground shockwave AoE
                cb.onMeleeStrike(e, Math.round(e.damage * 1.25), e.def.attackRange + 3.0, true);
              } else if (e.bossPattern === 2) {
                // Phase 2 radial barrage!
                const origin = new THREE.Vector3(e.pos.x, 1.6, e.pos.z);
                for (let k = 0; k < 6; k++) {
                  const a = (k / 6) * Math.PI * 2 + e.animTime;
                  cb.onRangedFire(e, origin, new THREE.Vector3(Math.sin(a), 0, Math.cos(a)), Math.round(e.damage * 0.8), e.def.accentColor);
                }
              } else {
                cb.onMeleeStrike(e, e.damage, e.def.attackRange + 1.1, false);
              }
            } else {
              cb.onMeleeStrike(e, e.damage, e.def.attackRange + 0.65, e.def.archetype === 'brute');
            }
          }

          if (e.stateTimer <= 0) {
            e.state = 'recover';
            e.stateTimer = e.def.isBoss ? 0.35 : 0.28;
            e.attackCooldown = e.def.attackCooldown * (e.phase === 2 ? 0.78 : 1.0);
          }
          break;
        }
        case 'recover': {
          e.stateTimer -= dt;
          e.rig.bodyPivot.rotation.x = THREE.MathUtils.lerp(e.rig.bodyPivot.rotation.x, 0, 10 * dt);
          e.rig.bodyPivot.rotation.y = THREE.MathUtils.lerp(e.rig.bodyPivot.rotation.y, 0, 10 * dt);
          e.rig.rightArmPivot.rotation.x = THREE.MathUtils.lerp(e.rig.rightArmPivot.rotation.x, -0.35, 10 * dt);
          e.rig.rightArmPivot.rotation.y = THREE.MathUtils.lerp(e.rig.rightArmPivot.rotation.y, 0, 10 * dt);
          e.rig.weaponMount.rotation.x = THREE.MathUtils.lerp(e.rig.weaponMount.rotation.x, Math.PI * 0.48, 10 * dt);
          if (e.stateTimer <= 0) {
            e.state = 'chase';
          }
          break;
        }
      }

      // Soft separation between enemies so waves look clean
      for (const other of this.enemies) {
        if (other === e || other.state === 'dead') continue;
        const dx = e.pos.x - other.pos.x;
        const dz = e.pos.z - other.pos.z;
        const minD = e.getHitRadius() + other.getHitRadius();
        const dSq = dx * dx + dz * dz;
        if (dSq > 0.001 && dSq < minD * minD) {
          const d = Math.sqrt(dSq);
          const push = ((minD - d) / minD) * 5.0 * dt;
          e.pos.x += (dx / d) * push;
          e.pos.z += (dz / d) * push;
        }
      }

      e.pos.x += e.vel.x * dt;
      e.pos.z += e.vel.z * dt;
      e.vel.x *= Math.pow(0.08, dt);
      e.vel.z *= Math.pow(0.08, dt);

      const distCenter = Math.hypot(e.pos.x, e.pos.z);
      if (distCenter > arenaRadius - 1.5) {
        const s = (arenaRadius - 1.5) / distCenter;
        e.pos.x *= s;
        e.pos.z *= s;
      }

      if (colliders && colliders.length > 0) {
        resolveWorldCollisions(e.pos, e.getHitRadius() * 0.72, colliders);
      }

      e.rig.root.position.copy(e.pos);
      e.rig.root.rotation.y = e.yaw;
      if (e.rig.auraMesh) {
        e.rig.auraMesh.rotation.z += dt * (e.phase === 2 ? 2.6 : 1.1);
        (e.rig.auraMesh.material as THREE.MeshBasicMaterial).opacity = e.phase === 2 ? 0.78 : 0.45;
      }
      if (e.hpBarGroup.visible) {
        e.hpBarGroup.lookAt(cameraPos);
      }
    }
  }

  clear(): void {
    for (const e of this.enemies) {
      this.group.remove(e.rig.root);
    }
    this.enemies.length = 0;
  }
}
