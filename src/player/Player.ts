import * as THREE from 'three';
import { GAME_CONFIG } from '../config';
import type { CosmeticDef, EquippedCosmetics, WeaponDef } from '../types';
import { applyCosmeticsToRig, buildHumanoid, setRigWeapon, updateRigWeaponFX, type HumanoidRig } from '../world/CharacterBuilder';

export type PlayerActionState =
  | 'idle'
  | 'move'
  | 'jump'
  | 'dodge'
  | 'attack'
  | 'heavy'
  | 'cast'
  | 'hurt'
  | 'dead'
  | 'victory';

export interface ActiveSwing {
  isHeavy: boolean;
  comboStep: number; // 1..4
  elapsed: number;
  duration: number;
  hitStart: number;
  hitEnd: number;
  hasHitIds: Set<string>;
  damageMult: number;
  range: number;
  knockback: number;
  didPlaySlash: boolean;
  didEmitTrail: boolean;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutQuad(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

function easeOutExpo(t: number): number {
  return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
}

export class Player {
  readonly rig: HumanoidRig;
  readonly pos = new THREE.Vector3(0, 0, 0);
  readonly vel = new THREE.Vector3(0, 0, 0);
  yaw = Math.PI;

  maxHp = GAME_CONFIG.playerBaseStats.maxHp;
  hp = GAME_CONFIG.playerBaseStats.maxHp;
  damageReduction = 0; // 0..0.78 from equipped gear + tortoise pet
  speedMult = 1.0; // boosted by cat / dragon pet
  jumpMult = 1.0; // boosted by eagle / dragon pet
  damageMult = 1.0; // boosted by fox / dragon pet
  cooldownMult = 1.0; // reduced by owl pet
  invisTimer = 0; // active Chameleon invisibility!
  petCooldown = 0;
  petMaxCooldown = 12;
  grounded = true;

  dodgeTimer = 0;
  dodgeCooldown = 0;
  iFrameTimer = 0;
  private dodgeDir = new THREE.Vector3(0, 0, 1);

  comboStep = 0;
  comboWindowTimer = 0;
  queuedAttack = false;
  queuedHeavy = false;
  heavyCooldown = 0;
  magicCooldown = 0;
  magicMaxCooldown = 4;

  activeSwing: ActiveSwing | null = null;
  castTimer = 0;
  hurtTimer = 0;
  dead = false;
  victory = false;
  animTime = 0;
  state: PlayerActionState = 'idle';
  equippedWeapon: WeaponDef;

  onSwingWindowOpen?: (swing: ActiveSwing) => void;
  onSwingTrail?: (swing: ActiveSwing) => void;

  constructor(scene: THREE.Scene, starterWeapon: WeaponDef) {
    this.equippedWeapon = starterWeapon;
    this.rig = buildHumanoid({
      bodyColor: '#2563eb',
      pantsColor: '#1e293b',
      skinColor: '#fcd9b6',
      hairColor: '#0f172a',
      accentColor: '#38bdf8',
      hasHairSpikes: true,
      hasCape: true,
      scale: 1.0,
    });
    setRigWeapon(this.rig, starterWeapon);
    scene.add(this.rig.root);
    this.syncTransform();
  }

  setWeapon(def: WeaponDef): void {
    this.equippedWeapon = def;
    setRigWeapon(this.rig, def);
  }

  applyCosmetics(equipped: EquippedCosmetics, lookup: (id: string) => CosmeticDef | undefined): void {
    applyCosmeticsToRig(this.rig, equipped, lookup);
  }

  resetForScene(spawnPos: THREE.Vector3, fullHeal = true): void {
    this.pos.copy(spawnPos);
    this.vel.set(0, 0, 0);
    this.yaw = Math.PI;
    this.grounded = true;
    this.dodgeTimer = 0;
    this.dodgeCooldown = 0;
    this.iFrameTimer = 0;
    this.comboStep = 0;
    this.comboWindowTimer = 0;
    this.queuedAttack = false;
    this.queuedHeavy = false;
    this.activeSwing = null;
    this.castTimer = 0;
    this.hurtTimer = 0;
    this.dead = false;
    this.victory = false;
    this.heavyCooldown = 0;
    if (fullHeal) {
      this.hp = this.maxHp;
    }
    this.rig.bodyPivot.rotation.set(0, 0, 0);
    this.rig.weaponMount.rotation.set(Math.PI * 0.48, 0, 0);
    this.syncTransform();
  }

  heal(amount: number): void {
    if (this.dead) return;
    this.hp = Math.min(this.maxHp, this.hp + amount);
  }

  takeDamage(amount: number, fromPos?: THREE.Vector3): boolean {
    if (this.dead || this.iFrameTimer > 0) return false;
    const mitigated = Math.max(1, Math.round(amount * (1 - this.damageReduction)));
    this.hp = Math.max(0, this.hp - mitigated);
    this.iFrameTimer = 0.28;
    this.hurtTimer = 0.22;
    if (fromPos) {
      const push = new THREE.Vector3().subVectors(this.pos, fromPos);
      push.y = 0;
      if (push.lengthSq() > 0.001) {
        push.normalize();
        this.vel.x = push.x * 7.5;
        this.vel.z = push.z * 7.5;
      }
    }
    if (this.hp <= 0) {
      this.dead = true;
      this.activeSwing = null;
      this.state = 'dead';
    }
    return true;
  }

  tryJump(): boolean {
    if (this.dead || this.victory || !this.grounded || this.dodgeTimer > 0) return false;
    this.vel.y = GAME_CONFIG.playerBaseStats.jumpVelocity * this.jumpMult;
    this.grounded = false;
    return true;
  }

  tryDodge(moveDir: THREE.Vector3): boolean {
    if (this.dead || this.victory || this.dodgeCooldown > 0 || this.dodgeTimer > 0) return false;
    this.activeSwing = null;
    this.queuedAttack = false;
    this.queuedHeavy = false;
    this.dodgeTimer = GAME_CONFIG.playerBaseStats.dodgeDuration;
    this.dodgeCooldown = GAME_CONFIG.playerBaseStats.dodgeCooldown * this.cooldownMult;
    this.iFrameTimer = GAME_CONFIG.playerBaseStats.dodgeIFrames;
    if (moveDir.lengthSq() > 0.04) {
      this.dodgeDir.copy(moveDir).normalize();
      this.yaw = Math.atan2(this.dodgeDir.x, this.dodgeDir.z);
    } else {
      this.dodgeDir.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    }
    return true;
  }

  tryAttack(aimYaw?: number): boolean {
    if (this.dead || this.victory || this.dodgeTimer > 0 || this.invisTimer > 0) return false;
    if (this.activeSwing) {
      if (this.activeSwing.elapsed >= this.activeSwing.duration * 0.36) {
        this.queuedAttack = true;
      }
      return false;
    }
    this.startLightSwing(aimYaw);
    return true;
  }

  tryHeavyAttack(aimYaw?: number): boolean {
    if (this.dead || this.victory || this.dodgeTimer > 0 || this.heavyCooldown > 0 || this.invisTimer > 0) return false;
    if (this.activeSwing) {
      this.queuedHeavy = true;
      return false;
    }
    this.startHeavySwing(aimYaw);
    return true;
  }

  triggerCast(aimYaw?: number): void {
    if (aimYaw !== undefined) this.yaw = aimYaw;
    this.castTimer = 0.34;
    this.activeSwing = null;
  }

  private startLightSwing(aimYaw?: number): void {
    if (aimYaw !== undefined) this.yaw = aimYaw;
    const speed = this.equippedWeapon.attackSpeed;
    this.comboStep = this.comboWindowTimer > 0 ? (this.comboStep % 4) + 1 : 1;
    const isFinisher = this.comboStep === 4;
    const dur = (isFinisher ? 0.48 : 0.32) / speed;
    this.comboWindowTimer = GAME_CONFIG.combat.comboWindow;
    this.activeSwing = {
      isHeavy: false,
      comboStep: this.comboStep,
      elapsed: 0,
      duration: dur,
      hitStart: dur * 0.2,
      hitEnd: dur * 0.72,
      hasHitIds: new Set(),
      damageMult: isFinisher ? 1.55 : 0.95 + this.comboStep * 0.12,
      range: this.equippedWeapon.range + (isFinisher ? 0.75 : 0),
      knockback: isFinisher ? 10.2 : 4.4,
      didPlaySlash: false,
      didEmitTrail: false,
    };
    this.vel.x += Math.sin(this.yaw) * (isFinisher ? 7.8 : 4.2);
    this.vel.z += Math.cos(this.yaw) * (isFinisher ? 7.8 : 4.2);
  }

  private startHeavySwing(aimYaw?: number): void {
    if (aimYaw !== undefined) this.yaw = aimYaw;
    const speed = this.equippedWeapon.attackSpeed;
    const dur = 0.54 / speed;
    const passiveBonus = this.equippedWeapon.passive === 'titan_cleave' ? 1.2 : 1.0;
    this.heavyCooldown = GAME_CONFIG.combat.heavyCooldown;
    this.comboStep = 0;
    this.activeSwing = {
      isHeavy: true,
      comboStep: 0,
      elapsed: 0,
      duration: dur,
      hitStart: dur * 0.38,
      hitEnd: dur * 0.8,
      hasHitIds: new Set(),
      damageMult: GAME_CONFIG.combat.heavyDamageMultiplier * passiveBonus,
      range: this.equippedWeapon.range + 1.05,
      knockback: 12.2,
      didPlaySlash: false,
      didEmitTrail: false,
    };
    this.vel.x += Math.sin(this.yaw) * 7.6;
    this.vel.z += Math.cos(this.yaw) * 7.6;
  }

  update(
    dt: number,
    worldMoveDir: THREE.Vector3,
    isRunning: boolean,
    arenaRadius: number,
    autoAimYaw?: number
  ): void {
    this.animTime += dt;
    this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt);
    this.iFrameTimer = Math.max(0, this.iFrameTimer - dt);
    this.heavyCooldown = Math.max(0, this.heavyCooldown - dt);
    this.magicCooldown = Math.max(0, this.magicCooldown - dt);
    this.petCooldown = Math.max(0, this.petCooldown - dt);
    this.invisTimer = Math.max(0, this.invisTimer - dt);
    this.hurtTimer = Math.max(0, this.hurtTimer - dt);
    this.castTimer = Math.max(0, this.castTimer - dt);

    if (this.comboWindowTimer > 0 && !this.activeSwing) {
      this.comboWindowTimer -= dt;
      if (this.comboWindowTimer <= 0) this.comboStep = 0;
    }

    if (this.activeSwing) {
      this.activeSwing.elapsed += dt;
      if (!this.activeSwing.didPlaySlash && this.activeSwing.elapsed >= this.activeSwing.hitStart) {
        this.activeSwing.didPlaySlash = true;
        this.onSwingWindowOpen?.(this.activeSwing);
      }
      if (!this.activeSwing.didEmitTrail && this.activeSwing.elapsed >= this.activeSwing.hitStart + 0.05) {
        this.activeSwing.didEmitTrail = true;
        this.onSwingTrail?.(this.activeSwing);
      }
      if (this.activeSwing.elapsed >= this.activeSwing.duration) {
        const qa = this.queuedAttack;
        const qh = this.queuedHeavy;
        this.activeSwing = null;
        this.queuedAttack = false;
        this.queuedHeavy = false;
        if (qh && this.heavyCooldown <= 0) {
          this.startHeavySwing(autoAimYaw);
        } else if (qa) {
          this.startLightSwing(autoAimYaw);
        }
      }
    }

    // Horizontal motion
    if (this.dead || this.victory) {
      this.vel.x *= Math.pow(0.05, dt);
      this.vel.z *= Math.pow(0.05, dt);
    } else if (this.dodgeTimer > 0) {
      this.dodgeTimer -= dt;
      this.vel.x = this.dodgeDir.x * GAME_CONFIG.playerBaseStats.dodgeSpeed;
      this.vel.z = this.dodgeDir.z * GAME_CONFIG.playerBaseStats.dodgeSpeed;
    } else {
      const moveFactor = this.activeSwing ? 0.28 : 1.0;
      const spd =
        GAME_CONFIG.playerBaseStats.moveSpeed *
        this.speedMult *
        (isRunning ? GAME_CONFIG.playerBaseStats.runMultiplier : 1.0) *
        moveFactor;

      if (worldMoveDir.lengthSq() > 0.002) {
        const targetVx = worldMoveDir.x * spd;
        const targetVz = worldMoveDir.z * spd;
        const accel = this.activeSwing ? 7 : 16;
        this.vel.x = THREE.MathUtils.lerp(this.vel.x, targetVx, Math.min(1, accel * dt));
        this.vel.z = THREE.MathUtils.lerp(this.vel.z, targetVz, Math.min(1, accel * dt));

        if (!this.activeSwing) {
          const targetYaw = Math.atan2(worldMoveDir.x, worldMoveDir.z);
          this.yaw = lerpAngle(this.yaw, targetYaw, Math.min(1, 14 * dt));
        }
      } else {
        const friction = this.activeSwing ? 8 : 13;
        this.vel.x = THREE.MathUtils.lerp(this.vel.x, 0, Math.min(1, friction * dt));
        this.vel.z = THREE.MathUtils.lerp(this.vel.z, 0, Math.min(1, friction * dt));
      }
    }

    this.vel.y -= GAME_CONFIG.playerBaseStats.gravity * dt;
    this.pos.addScaledVector(this.vel, dt);

    if (this.pos.y <= 0) {
      this.pos.y = 0;
      this.vel.y = 0;
      this.grounded = true;
    }

    const distFromCenter = Math.hypot(this.pos.x, this.pos.z);
    if (distFromCenter > arenaRadius - 1.2) {
      const s = (arenaRadius - 1.2) / distFromCenter;
      this.pos.x *= s;
      this.pos.z *= s;
    }

    this.updateStateAndPose(dt, worldMoveDir.length());
    updateRigWeaponFX(this.rig, this.animTime);
    this.syncTransform();
  }

  private updateStateAndPose(dt: number, moveMag: number): void {
    const r = this.rig;
    const t = this.animTime;

    if (this.dead) {
      this.state = 'dead';
      r.bodyPivot.rotation.x = THREE.MathUtils.lerp(r.bodyPivot.rotation.x, -Math.PI * 0.48, 8 * dt);
      r.bodyPivot.position.y = THREE.MathUtils.lerp(r.bodyPivot.position.y, 0.35, 8 * dt);
      return;
    }

    if (this.victory) {
      this.state = 'victory';
      r.bodyPivot.rotation.set(0, 0, 0);
      r.bodyPivot.position.y = 0.9 + Math.abs(Math.sin(t * 5.2)) * 0.16;
      r.rightArmPivot.rotation.set(-2.65, 0, -0.3 + Math.sin(t * 6) * 0.15);
      r.weaponMount.rotation.set(Math.PI * 0.15, 0, 0);
      r.leftArmPivot.rotation.set(-0.6, 0, 0.5);
      r.leftLegPivot.rotation.x = 0;
      r.rightLegPivot.rotation.x = 0;
      return;
    }

    if (this.dodgeTimer > 0) {
      this.state = 'dodge';
      r.bodyPivot.rotation.set(0.62, 0, 0);
      r.bodyPivot.position.y = 0.7;
      r.leftLegPivot.rotation.x = 0.75;
      r.rightLegPivot.rotation.x = -0.85;
      // Dramatic anime sprint/dash blade swept back behind the hip
      r.rightArmPivot.rotation.set(1.05, 0.35, -0.38);
      r.weaponMount.rotation.set(Math.PI * 0.85, 0, 0);
      r.leftArmPivot.rotation.set(0.85, 0, 0.32);
      if (r.capePivot) r.capePivot.rotation.x = 1.25;
      return;
    }

    if (this.hurtTimer > 0) {
      this.state = 'hurt';
      r.bodyPivot.rotation.set(-0.34, 0, 0);
      r.bodyPivot.position.y = 0.9;
      r.weaponMount.rotation.set(Math.PI * 0.55, 0, 0);
      return;
    }

    if (this.castTimer > 0) {
      this.state = 'cast';
      const p = 1 - this.castTimer / 0.34;
      r.bodyPivot.rotation.set(0.18, 0, 0);
      r.leftArmPivot.rotation.set(-1.65 - Math.sin(p * Math.PI) * 0.3, 0, 0.35);
      r.rightArmPivot.rotation.set(-1.55 - Math.sin(p * Math.PI) * 0.25, 0, -0.35);
      r.weaponMount.rotation.set(Math.PI * 0.25, 0, 0);
      if (r.capePivot) r.capePivot.rotation.x = 0.75;
      return;
    }

    if (this.activeSwing) {
      this.animateSwordSwing(this.activeSwing);
      return;
    }

    // Smoothly reset torso tilt & blade grip out of swings
    r.bodyPivot.rotation.y = THREE.MathUtils.lerp(r.bodyPivot.rotation.y, 0, 12 * dt);
    r.bodyPivot.rotation.z = THREE.MathUtils.lerp(r.bodyPivot.rotation.z, 0, 12 * dt);
    r.weaponMount.rotation.x = THREE.MathUtils.lerp(r.weaponMount.rotation.x, Math.PI * 0.44, 14 * dt);
    r.weaponMount.rotation.y = THREE.MathUtils.lerp(r.weaponMount.rotation.y, 0, 14 * dt);
    r.weaponMount.rotation.z = THREE.MathUtils.lerp(r.weaponMount.rotation.z, -0.18, 14 * dt);

    if (!this.grounded) {
      this.state = 'jump';
      r.bodyPivot.rotation.x = 0.14;
      r.leftLegPivot.rotation.x = 0.58;
      r.rightLegPivot.rotation.x = -0.38;
      r.leftArmPivot.rotation.set(-0.9, 0, 0.42);
      r.rightArmPivot.rotation.set(0.35, 0, -0.45);
      if (r.capePivot) r.capePivot.rotation.x = 0.85;
      return;
    }

    if (moveMag > 0.08) {
      this.state = 'move';
      const freq = 10.8 * (0.7 + moveMag * 0.55);
      const stride = Math.sin(t * freq);
      r.bodyPivot.position.y = 0.9 + Math.abs(stride) * 0.09;
      r.bodyPivot.rotation.x = 0.18 * moveMag;
      r.leftLegPivot.rotation.x = stride * 0.74 * moveMag;
      r.rightLegPivot.rotation.x = -stride * 0.74 * moveMag;
      r.leftArmPivot.rotation.set(-stride * 0.65 * moveMag, 0, 0.16);
      // Heroic trailing sword run posture
      r.rightArmPivot.rotation.set(0.58 + stride * 0.16 * moveMag, 0.25, -0.34);
      r.weaponMount.rotation.set(Math.PI * 0.72, 0, -0.2);
      if (r.capePivot) r.capePivot.rotation.x = 0.55 + Math.abs(stride) * 0.3;
    } else {
      this.state = 'idle';
      const breath = Math.sin(t * 2.5);
      r.bodyPivot.position.y = 0.9 + breath * 0.04;
      r.bodyPivot.rotation.x = THREE.MathUtils.lerp(r.bodyPivot.rotation.x, 0.04, 10 * dt);
      r.leftLegPivot.rotation.x = THREE.MathUtils.lerp(r.leftLegPivot.rotation.x, -0.1, 10 * dt);
      r.rightLegPivot.rotation.x = THREE.MathUtils.lerp(r.rightLegPivot.rotation.x, 0.1, 10 * dt);
      r.leftArmPivot.rotation.set(THREE.MathUtils.lerp(r.leftArmPivot.rotation.x, -0.14 + breath * 0.05, 10 * dt), 0, 0.22);
      // Confident anime sword-ready stance (blade angled out to the side)
      r.rightArmPivot.rotation.set(
        THREE.MathUtils.lerp(r.rightArmPivot.rotation.x, -0.28 + breath * 0.06, 10 * dt),
        THREE.MathUtils.lerp(r.rightArmPivot.rotation.y, 0.24, 10 * dt),
        THREE.MathUtils.lerp(r.rightArmPivot.rotation.z, -0.36, 10 * dt)
      );
      if (r.capePivot) r.capePivot.rotation.x = 0.18 + breath * 0.06;
    }
  }

  private animateSwordSwing(s: ActiveSwing): void {
    const r = this.rig;
    const p = Math.min(1, s.elapsed / s.duration);
    this.state = s.isHeavy ? 'heavy' : 'attack';

    if (s.isHeavy) {
      // Jumping Two-Handed Overhead Meteor Slam!
      if (p < 0.34) {
        const k = easeOutCubic(p / 0.34);
        r.bodyPivot.position.y = 0.9 + Math.sin(k * Math.PI * 0.5) * 0.85;
        r.bodyPivot.rotation.set(THREE.MathUtils.lerp(0, -0.45, k), 0, 0);
        r.rightArmPivot.rotation.set(THREE.MathUtils.lerp(-0.3, -3.05, k), -0.15 * k, -0.1);
        r.leftArmPivot.rotation.set(THREE.MathUtils.lerp(-0.2, -2.95, k), 0.15 * k, 0.38);
        r.weaponMount.rotation.set(THREE.MathUtils.lerp(Math.PI * 0.44, Math.PI * 0.06, k), 0, 0);
        r.leftLegPivot.rotation.x = 0.55 * k;
        r.rightLegPivot.rotation.x = -0.35 * k;
        if (r.capePivot) r.capePivot.rotation.x = 0.4;
      } else if (p < 0.62) {
        const k = easeOutExpo((p - 0.34) / 0.28);
        r.bodyPivot.position.y = THREE.MathUtils.lerp(1.75, 0.68, k);
        r.bodyPivot.rotation.set(THREE.MathUtils.lerp(-0.45, 0.58, k), 0, 0);
        r.rightArmPivot.rotation.set(THREE.MathUtils.lerp(-3.05, 0.55, k), -0.08, -0.05);
        r.leftArmPivot.rotation.set(THREE.MathUtils.lerp(-2.95, 0.48, k), 0.08, 0.32);
        r.weaponMount.rotation.set(THREE.MathUtils.lerp(Math.PI * 0.06, Math.PI * 0.88, k), 0, 0);
        r.leftLegPivot.rotation.x = THREE.MathUtils.lerp(0.55, -0.5, k);
        r.rightLegPivot.rotation.x = THREE.MathUtils.lerp(-0.35, 0.65, k);
        if (r.capePivot) r.capePivot.rotation.x = 1.25;
      } else {
        const k = easeInOutQuad((p - 0.62) / 0.38);
        r.bodyPivot.position.y = THREE.MathUtils.lerp(0.68, 0.9, k);
        r.bodyPivot.rotation.set(THREE.MathUtils.lerp(0.58, 0.05, k), 0, 0);
        r.rightArmPivot.rotation.set(THREE.MathUtils.lerp(0.55, -0.28, k), 0, -0.22);
        r.leftArmPivot.rotation.set(THREE.MathUtils.lerp(0.48, -0.15, k), 0, 0.22);
        r.weaponMount.rotation.set(THREE.MathUtils.lerp(Math.PI * 0.88, Math.PI * 0.44, k), 0, 0);
        r.leftLegPivot.rotation.x = THREE.MathUtils.lerp(-0.5, 0, k);
        r.rightLegPivot.rotation.x = THREE.MathUtils.lerp(0.65, 0, k);
        if (r.capePivot) r.capePivot.rotation.x = THREE.MathUtils.lerp(1.25, 0.22, k);
      }
      return;
    }

    // 4-Hit Anime Light Combo with anticipation → whip-snap → follow-through
    const step = s.comboStep;
    if (step === 1) {
      // Diagonal Right-to-Left Cleave
      const snap = p < 0.22 ? -0.25 * (p / 0.22) : easeOutExpo((p - 0.22) / 0.5);
      const settle = p > 0.72 ? (p - 0.72) / 0.28 : 0;
      r.bodyPivot.position.y = 0.84;
      r.bodyPivot.rotation.set(0.18 + 0.1 * snap, THREE.MathUtils.lerp(-0.62, 0.78, snap) * (1 - settle * 0.3), -0.08);
      r.rightArmPivot.rotation.set(THREE.MathUtils.lerp(-1.85, -0.95, snap), THREE.MathUtils.lerp(-1.15, 1.35, snap), -0.55);
      r.weaponMount.rotation.set(Math.PI * 0.5, 0.18, -0.55);
      r.leftArmPivot.rotation.set(0.45 * snap, 0, 0.52);
      r.leftLegPivot.rotation.x = 0.42 * snap;
      r.rightLegPivot.rotation.x = -0.45 * snap;
      if (r.capePivot) r.capePivot.rotation.x = 0.75;
    } else if (step === 2) {
      // Rising Left-to-Right Uppercut Slash
      const snap = p < 0.2 ? -0.2 * (p / 0.2) : easeOutExpo((p - 0.2) / 0.52);
      r.bodyPivot.position.y = 0.78 + Math.max(0, snap) * 0.22;
      r.bodyPivot.rotation.set(THREE.MathUtils.lerp(0.28, -0.22, snap), THREE.MathUtils.lerp(0.72, -0.78, snap), 0.1);
      r.rightArmPivot.rotation.set(THREE.MathUtils.lerp(-0.4, -2.35, snap), THREE.MathUtils.lerp(1.25, -0.95, snap), 0.48);
      r.weaponMount.rotation.set(Math.PI * 0.42, -0.25, 0.58);
      r.leftArmPivot.rotation.set(0.55, 0, 0.45);
      r.leftLegPivot.rotation.x = -0.45 * snap;
      r.rightLegPivot.rotation.x = 0.42 * snap;
      if (r.capePivot) r.capePivot.rotation.x = 0.85;
    } else if (step === 3) {
      // High-Speed Reverse Cross-Slash
      const snap = p < 0.18 ? -0.3 * (p / 0.18) : easeOutExpo((p - 0.18) / 0.48);
      r.bodyPivot.position.y = 0.8;
      r.bodyPivot.rotation.set(0.32, THREE.MathUtils.lerp(-0.85, 0.98, snap), -0.14);
      r.rightArmPivot.rotation.set(-1.42, THREE.MathUtils.lerp(-1.4, 1.65, snap), -0.78);
      r.weaponMount.rotation.set(Math.PI * 0.52, 0.22, -0.92);
      r.leftArmPivot.rotation.set(-0.7, 0.2, 0.7);
      r.leftLegPivot.rotation.x = 0.55;
      r.rightLegPivot.rotation.x = -0.6;
      if (r.capePivot) r.capePivot.rotation.x = 1.1;
    } else {
      // Combo 4 — Aerial 360° Cyclone Finisher!
      const spin = easeInOutQuad(Math.min(1, p / 0.84));
      const arcY = Math.sin(Math.min(1, p / 0.86) * Math.PI) * 0.95;
      r.bodyPivot.position.y = 0.9 + arcY;
      r.bodyPivot.rotation.set(0.28, spin * Math.PI * 2, 0.12 * Math.sin(p * Math.PI * 2));
      r.rightArmPivot.rotation.set(-1.52, 0.2, -1.35);
      r.weaponMount.rotation.set(Math.PI * 0.5, 0, -Math.PI * 0.35);
      r.leftArmPivot.rotation.set(-1.1, 0, 1.05);
      r.leftLegPivot.rotation.x = 0.42;
      r.rightLegPivot.rotation.x = -0.45;
      if (r.capePivot) r.capePivot.rotation.x = 1.25;
    }
  }

  private syncTransform(): void {
    this.rig.root.position.copy(this.pos);
    this.rig.root.rotation.y = this.yaw;
    if (this.invisTimer > 0 && !this.dead) {
      // Ghostly shimmer when cloaked by Prism Chameleon!
      this.rig.root.visible = Math.floor(this.animTime * 14) % 3 !== 0;
    } else if (this.iFrameTimer > 0 && this.dodgeTimer <= 0 && !this.dead) {
      this.rig.root.visible = Math.floor(this.animTime * 20) % 2 === 0;
    } else {
      this.rig.root.visible = true;
    }
  }

  getForward(out = new THREE.Vector3()): THREE.Vector3 {
    return out.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
  }
}

export function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}
