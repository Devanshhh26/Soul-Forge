import * as THREE from 'three';
import { GAME_CONFIG } from '../config';
import { getCosmetic, getDuelist, getDuelistByNPC, getEnemyDef, getLevelDef, getMagic, getWeapon } from '../data/database';
import { EconomySystem } from '../economy/EconomySystem';
import { EnemyManager, type EnemyEntity } from '../enemies/EnemyManager';
import { LootManager } from '../items/LootManager';
import { ProjectileManager } from '../combat/ProjectileManager';
import { VFXPool } from '../combat/VFXPool';
import { Player, type ActiveSwing } from '../player/Player';
import { ArenaBuilder } from '../world/ArenaBuilder';
import { LobbyWorld, type LobbyNPC } from '../world/Lobby';
import { GuidePath } from '../world/GuidePath';
import { buildPetMesh, updatePetRig, type PetRig } from '../world/PetBuilder';
import { resolveWorldCollisions } from '../world/Colliders';
import { getSkyDomeTexture } from '../world/ProceduralTextures';
import type {
  CombatSummary,
  DuelistDef,
  FloatingDamageEvent,
  GameMode,
  LevelDef,
  LootNotification,
  NPCId,
} from '../types';
import { AudioManager } from './AudioManager';
import { InputManager } from './InputManager';
import { PlayablesSDK } from './PlayablesSDK';
import { SaveManager } from './SaveManager';

export interface GameUIHooks {
  onModeChange: (mode: GameMode) => void;
  onHUDUpdate: (snapshot: HUDSnapshot) => void;
  onDamageNumber: (evt: FloatingDamageEvent) => void;
  onLootNotify: (notif: LootNotification) => void;
  onToast: (msg: string, tone?: 'info' | 'good' | 'warn') => void;
  onOpenNPC: (npcId: NPCId) => void;
  onToggleInventory: () => void;
  onCombatSummary: (summary: CombatSummary) => void;
  onWaveBanner: (title: string, sub?: string) => void;
}

export interface HUDSnapshot {
  mode: GameMode;
  hp: number;
  maxHp: number;
  coins: number;
  weaponName: string;
  weaponRarity: string;
  magicName: string | null;
  magicIcon: string | null;
  magicCooldown: number;
  magicMaxCooldown: number;
  heavyCooldown: number;
  heavyMaxCooldown: number;
  dodgeCooldown: number;
  dodgeMaxCooldown: number;
  petName: string | null;
  petHasActive: boolean;
  petCooldown: number;
  petMaxCooldown: number;
  petInvis: boolean;
  comboStep: number;
  levelId: number;
  levelName: string;
  waveIndex: number;
  totalWaves: number;
  enemiesRemaining: number;
  bossName: string | null;
  bossHp: number;
  bossMaxHp: number;
  bossPhase: number;
  nearbyNPC: { id: NPCId; name: string; role: string; icon: string; duelDifficulty?: string; duelId?: string } | null;
  nearbyVillager: { id: string; name: string; difficulty: string } | null;
  lockedTargetName: string | null;
  walkthrough: {
    step: number;
    total: number;
    title: string;
    role: string;
    desc: string;
    accent: string;
    dist: number;
  } | null;
}

interface WalkthroughStop {
  id: string;
  title: string;
  role: string;
  desc: string;
  accent: string;
  pos: THREE.Vector3;
  arriveDist: number;
}

interface PendingSpellStrike {
  pos: THREE.Vector3;
  radius: number;
  damage: number;
  color: string;
  timer: number;
  duration: number;
  outerRing: THREE.Mesh;
  fillDisc: THREE.Mesh;
}

export class Game {
  readonly sdk = new PlayablesSDK();
  readonly save: SaveManager;
  readonly economy: EconomySystem;
  readonly audio = new AudioManager();
  readonly input: InputManager;

  private hooks: GameUIHooks;

  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;

  private lobby: LobbyWorld;
  private guidePath: GuidePath;
  private walkthroughActive = false;
  private walkthroughIndex = 0;
  private walkthroughStops: WalkthroughStop[] = [];
  private arena: ArenaBuilder;
  private skyDome: THREE.Mesh;
  private cloudGroup = new THREE.Group();
  private ambientPoints: THREE.Points;
  private ambientVel: Float32Array;
  private player: Player;
  private petRig: PetRig | null = null;
  private petTime = 0;
  private enemies: EnemyManager;
  private projectiles: ProjectileManager;
  private vfx: VFXPool;
  private loot: LootManager;
  private lockRing: THREE.Mesh;

  private mode: GameMode = 'loading';
  private paused = false;
  private uiBlocked = false;
  private rafId = 0;
  private lastTime = 0;
  private hudAccum = 0;
  private hitstopTimer = 0;
  private shakeIntensity = 0;

  private camYaw = 0;
  private camPitch = 0.46;
  private camDist = 11.8;
  private menuOrbitAngle = 0;

  private currentLevel: LevelDef | null = null;
  private activeDuelist: DuelistDef | null = null;
  private waveIndex = 0;
  private bossSpawned = false;
  private waveTransitionTimer = 0;
  private combatElapsed = 0;
  private runEnemiesDefeated = 0;
  private runMaterialsGained: Record<string, number> = {};
  private bossDefeatedInRun = false;
  private reviveUsedInRun = false;

  private nearbyNPC: LobbyNPC | null = null;
  private nearbyVillager: DuelistDef | null = null;
  private lockedTarget: EnemyEntity | null = null;
  private pendingStrikes: PendingSpellStrike[] = [];

  constructor(canvas: HTMLCanvasElement, hooks: GameUIHooks) {
    this.hooks = hooks;

    this.save = new SaveManager(this.sdk);
    this.economy = new EconomySystem(this.save);
    this.input = new InputManager(canvas);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = false; // Mobile-friendly crisp performance!

    this.camera = new THREE.PerspectiveCamera(56, window.innerWidth / Math.max(1, window.innerHeight), 0.25, 160);

    this.hemiLight = new THREE.HemisphereLight('#ffffff', '#4ade80', 1.15);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#fff7ed', 1.25);
    this.sunLight.position.set(18, 30, 14);
    this.scene.add(this.sunLight);

    this.scene.background = new THREE.Color('#7dd3fc');
    this.scene.fog = new THREE.FogExp2('#c7ecff', 0.0058);

    // Stylized sky dome + drifting low-poly clouds + biome ambient particles
    this.skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(125, 24, 16),
      new THREE.MeshBasicMaterial({
        map: getSkyDomeTexture('#2563eb', '#60a5fa', '#e0f2fe'),
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      })
    );
    this.scene.add(this.skyDome);

    // Radiant anime sun disc & soft halo
    const sunDisc = new THREE.Mesh(
      new THREE.CircleGeometry(7.2, 24),
      new THREE.MeshBasicMaterial({ color: '#fef9c3', fog: false })
    );
    sunDisc.position.set(52, 46, -68);
    sunDisc.lookAt(0, 0, 0);
    const sunHalo = new THREE.Mesh(
      new THREE.CircleGeometry(14.5, 24),
      new THREE.MeshBasicMaterial({ color: '#fde68a', transparent: true, opacity: 0.28, fog: false, depthWrite: false })
    );
    sunHalo.position.set(52, 46, -69);
    sunHalo.lookAt(0, 0, 0);
    this.scene.add(sunDisc, sunHalo);

    const cloudMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.88, fog: false });
    for (let i = 0; i < 12; i++) {
      const c = new THREE.Group();
      const a = (i / 12) * Math.PI * 2;
      const dist = 54 + (i % 3) * 18;
      c.position.set(Math.cos(a) * dist, 24 + (i % 4) * 5, Math.sin(a) * dist);
      const p1 = new THREE.Mesh(new THREE.BoxGeometry(8 + (i % 3) * 3, 2.2, 4.5), cloudMat);
      const p2 = new THREE.Mesh(new THREE.BoxGeometry(5, 2.4, 3.6), cloudMat);
      p2.position.set(1.5, 1.4, 0.2);
      c.add(p1, p2);
      c.rotation.y = a;
      this.cloudGroup.add(c);
    }
    this.scene.add(this.cloudGroup);

    const pCount = 90;
    const pPos = new Float32Array(pCount * 3);
    this.ambientVel = new Float32Array(pCount);
    for (let i = 0; i < pCount; i++) {
      pPos[i * 3] = (Math.random() - 0.5) * 68;
      pPos[i * 3 + 1] = 1 + Math.random() * 14;
      pPos[i * 3 + 2] = (Math.random() - 0.5) * 68;
      this.ambientVel[i] = 0.35 + Math.random() * 0.9;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    this.ambientPoints = new THREE.Points(
      pGeo,
      new THREE.PointsMaterial({ color: '#fef08a', size: 0.42, transparent: true, opacity: 0.8 })
    );
    this.scene.add(this.ambientPoints);

    this.lobby = new LobbyWorld();
    this.scene.add(this.lobby.group);

    this.guidePath = new GuidePath();
    this.scene.add(this.guidePath.group);

    const npcPos = (id: NPCId, fallback: THREE.Vector3) =>
      this.lobby.npcs.find((n) => n.id === id)?.pos.clone() ?? fallback;

    this.walkthroughStops = [
      {
        id: 'blacksmith',
        title: 'Master Kuro — Forge',
        role: '1 · Forge Power',
        desc: 'Bring loot from the portal to forge stronger swords & protective Armor, Knee Pads, and Hand Guards.',
        accent: '#f97316',
        pos: npcPos('blacksmith', new THREE.Vector3(-18.2, 0, -4.0)),
        arriveDist: 4.8,
      },
      {
        id: 'weapon_merchant',
        title: 'Rina Steel — Weapon Shop',
        role: '2 · Earn Coins',
        desc: 'Sell the swords you forge to earn gold coins — and buy starter defensive gear here!',
        accent: '#fbbf24',
        pos: npcPos('weapon_merchant', new THREE.Vector3(15.2, 0, 10.6)),
        arriveDist: 4.8,
      },
      {
        id: 'material_merchant',
        title: 'Torin — Material Merchant',
        role: '3 · Trade Loot',
        desc: 'Buy missing ores and crystals, or cash out spare materials fast with Sell All.',
        accent: '#2dd4bf',
        pos: npcPos('material_merchant', new THREE.Vector3(-12.2, 0, -16.5)),
        arriveDist: 4.8,
      },
      {
        id: 'magic_merchant',
        title: 'Sage Lyra — Magic Shop',
        role: '4 · Unlock Magic',
        desc: 'Spend coins earned from forged swords to unlock & upgrade Fireball, Ice Shards, Lightning, and more!',
        accent: '#a855f7',
        pos: npcPos('magic_merchant', new THREE.Vector3(18.2, 0, -4.0)),
        arriveDist: 4.8,
      },
      {
        id: 'pet_shop',
        title: 'Mina — Pets Shop',
        role: '5 · Adopt Pets',
        desc: 'Adopt rare 3D companion pets for big jumps, speed, temporary invisibility, and combat powers!',
        accent: '#4ade80',
        pos: npcPos('pet_shop', new THREE.Vector3(13.2, 0, -16.4)),
        arriveDist: 4.8,
      },
      {
        id: 'duels',
        title: 'Village Plaza — NPC Duels',
        role: '6 · Train Skills',
        desc: 'Challenge strolling villagers (E) or shopkeepers (R) to 1v1 duels to master combos & earn bonus loot!',
        accent: '#ef4444',
        pos: new THREE.Vector3(0, 0, 7.2),
        arriveDist: 4.4,
      },
      {
        id: 'level_guide',
        title: 'Realm Portal — Save the Village!',
        role: '7 · Your Mission',
        desc: 'After dark, monsters pour from this portal to haunt Soulforge Village! Enter inside, defeat every wave & boss, and return with loot to protect your home.',
        accent: '#38bdf8',
        pos: npcPos('level_guide', new THREE.Vector3(0, 0, -22.2)),
        arriveDist: 5.2,
      },
    ];

    this.arena = new ArenaBuilder();
    this.arena.group.visible = false;
    this.scene.add(this.arena.group);

    this.enemies = new EnemyManager(this.scene);
    this.projectiles = new ProjectileManager(this.scene);
    this.vfx = new VFXPool(this.scene);
    this.loot = new LootManager(this.scene);

    const starter = this.economy.getEquippedWeapon().def;
    this.player = new Player(this.scene, starter);
    this.player.onSwingWindowOpen = (swing) => this.handleSwingStart(swing);
    this.player.onSwingTrail = (swing) => this.handleSwingTrail(swing);

    this.lockRing = new THREE.Mesh(
      new THREE.RingGeometry(1.15, 1.48, 24),
      new THREE.MeshBasicMaterial({
        color: '#facc15',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      })
    );
    this.lockRing.rotation.x = -Math.PI / 2;
    this.lockRing.visible = false;
    this.scene.add(this.lockRing);

    this.bindInput();
    this.handleResize();
    window.addEventListener('resize', this.handleResize);
  }

  async init(onProgress?: (pct: number, label: string) => void): Promise<void> {
    this.sdk.firstFrameReady();
    onProgress?.(20, 'Loading save data…');
    await this.save.load();

    onProgress?.(55, 'Configuring graphics & audio…');
    this.applySettings();
    this.player.setWeapon(this.economy.getEquippedWeapon().def);
    this.refreshCosmetics();
    this.refreshGear();
    this.refreshPet();

    // YouTube Playables SDK system hooks
    this.audio.setPlatformEnabled(this.sdk.isAudioEnabled());
    this.sdk.onAudioEnabledChange((enabled) => {
      this.audio.setPlatformEnabled(enabled);
    });
    this.sdk.onPause(() => {
      this.paused = true;
      this.audio.setPaused(true);
      void this.save.flush();
    });
    this.sdk.onResume(() => {
      this.paused = false;
      this.audio.setPaused(false);
      this.lastTime = performance.now();
    });

    onProgress?.(85, 'Preparing Soulforge village…');
    this.enterMenu();

    onProgress?.(100, 'Ready!');
    this.sdk.gameReady();

    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  private bindInput(): void {
    this.input.onAnyUserGesture = () => this.audio.unlock();
    this.input.onAttack = () => this.triggerLightAttack();
    this.input.onHeavyAttack = () => this.triggerHeavyAttack();
    this.input.onJump = () => this.triggerJump();
    this.input.onDodge = () => this.triggerDodge();
    this.input.onMagic = () => this.triggerMagic();
    this.input.onPetAbility = () => this.triggerPetAbility();
    this.input.onInteract = () => this.triggerInteract();
    this.input.onChallenge = () => this.triggerChallenge();
    this.input.onInventory = () => {
      if (this.mode === 'lobby' || this.mode === 'combat') {
        this.hooks.onToggleInventory();
      }
    };
    this.input.onLockOn = () => this.toggleLockOn();
  }

  applySettings(): void {
    const s = this.save.data.settings;
    this.audio.setVolumes(s.sfxVolume, s.musicVolume);
    this.vfx.setPerformanceMode(s.performanceMode || s.quality === 'low');
    const maxPR = s.performanceMode || s.quality === 'low' ? 1.0 : s.quality === 'medium' ? 1.4 : 2.0;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxPR));
    this.handleResize();
  }

  setUIBlocked(blocked: boolean): void {
    this.uiBlocked = blocked;
    this.input.setUIBlocked(blocked);
  }

  refreshEquippedWeapon(): void {
    const eq = this.economy.getEquippedWeapon().def;
    this.player.setWeapon(eq);
    this.emitHUD();
  }

  refreshCosmetics(): void {
    this.player.applyCosmetics(this.save.data.equippedCosmetics, getCosmetic);
  }

  refreshGear(): void {
    this.player.damageReduction = this.economy.getDamageReduction();
  }

  refreshPet(): void {
    if (this.petRig) {
      this.scene.remove(this.petRig.root);
      this.petRig = null;
    }
    const pet = this.economy.getEquippedPet();
    this.player.speedMult = pet?.speedMult ?? 1.0;
    this.player.jumpMult = pet?.jumpMult ?? 1.0;
    this.player.damageMult = pet?.damageMult ?? 1.0;
    this.player.cooldownMult = pet?.cooldownMult ?? 1.0;
    this.player.maxHp = GAME_CONFIG.playerBaseStats.maxHp + (pet?.bonusMaxHp ?? 0);
    if (this.player.hp > this.player.maxHp) this.player.hp = this.player.maxHp;
    this.player.damageReduction = this.economy.getDamageReduction();
    this.player.petMaxCooldown = pet?.activeCooldown ?? 12;

    if (pet) {
      this.petRig = buildPetMesh(pet);
      this.petRig.root.position.copy(this.player.pos).add(new THREE.Vector3(1.5, 1.8, 0));
      this.scene.add(this.petRig.root);
    }
    this.emitHUD();
  }

  triggerPetAbility(): void {
    if (this.uiBlocked || (this.mode !== 'lobby' && this.mode !== 'combat')) return;
    const pet = this.economy.getEquippedPet();
    if (!pet || pet.activeType === 'none') {
      this.hooks.onToast(pet ? `${pet.name} grants a passive boost!` : 'Equip a pet from the Pets shop!', 'info');
      return;
    }
    if (this.player.petCooldown > 0) return;

    this.player.petCooldown = (pet.activeCooldown ?? 12) * this.player.cooldownMult;
    this.player.petMaxCooldown = this.player.petCooldown;

    if (pet.activeType === 'invisibility') {
      const dur = pet.activeDuration ?? 3.5;
      this.player.invisTimer = dur;
      this.player.activeSwing = null;
      this.player.queuedAttack = false;
      this.player.queuedHeavy = false;
      this.audio.playDodge();
      this.vfx.spawnRing(this.player.pos, pet.accentColor, 0.5, 3.6, 0.45);
      this.hooks.onToast(`${pet.name}: Invisible for ${dur}s! Reposition now.`, 'good');
    } else if (pet.activeType === 'howl_heal') {
      const healAmt = Math.round(this.player.maxHp * 0.35);
      this.player.heal(healAmt);
      this.audio.playVictory();
      this.vfx.spawnRing(this.player.pos, '#fde047', 0.8, 7.5, 0.55);
      this.emitDamageNumber(new THREE.Vector3(this.player.pos.x, 2.8, this.player.pos.z), `+${healAmt}`, false, false, '#4ade80', true);
      for (const e of this.enemies.enemies) {
        if (e.state === 'dead') continue;
        const push = new THREE.Vector3().subVectors(e.pos, this.player.pos);
        push.y = 0;
        if (push.length() < 8.5 && push.lengthSq() > 0.001) {
          e.vel.addScaledVector(push.normalize(), 15);
        }
      }
      this.hooks.onToast(`${pet.name}: Howl Surge (+${healAmt} HP)!`, 'good');
    } else if (pet.activeType === 'starbreath') {
      this.audio.playMagic('lightning');
      this.vfx.spawnRing(this.player.pos, '#38bdf8', 0.9, 9.5, 0.6);
      this.vfx.spawnRing(this.player.pos, '#fde047', 0.6, 6.8, 0.45);
      this.vfx.spawnBurst(new THREE.Vector3(this.player.pos.x, 1.5, this.player.pos.z), '#38bdf8', 24, 11, 1.25);
      this.addShake(0.68);
      const dmg = Math.round(this.player.equippedWeapon.damage * 2.2 * this.player.damageMult);
      this.dealAoeDamage(this.player.pos, 9.5, dmg, 'celestial', 14);
      this.hooks.onToast(`${pet.name}: Starbreath!`, 'good');
    }
  }

  private setAtmosphere(top: string, mid: string, bottom: string, fogColor: string, fogDensity: number, particleColor: string, showClouds: boolean): void {
    this.scene.background = new THREE.Color(bottom);
    this.scene.fog = new THREE.FogExp2(fogColor, fogDensity);
    (this.skyDome.material as THREE.MeshBasicMaterial).map = getSkyDomeTexture(top, mid, bottom);
    (this.skyDome.material as THREE.MeshBasicMaterial).needsUpdate = true;
    (this.ambientPoints.material as THREE.PointsMaterial).color.set(particleColor);
    this.cloudGroup.visible = showClouds;
  }

  private clearPendingStrikes(): void {
    for (const s of this.pendingStrikes) {
      this.scene.remove(s.outerRing);
      this.scene.remove(s.fillDisc);
      (s.outerRing.geometry as THREE.BufferGeometry).dispose();
      (s.outerRing.material as THREE.Material).dispose();
      (s.fillDisc.geometry as THREE.BufferGeometry).dispose();
      (s.fillDisc.material as THREE.Material).dispose();
    }
    this.pendingStrikes.length = 0;
  }

  private scheduleTelegraphedStrike(pos: THREE.Vector3, radius: number, damage: number, color: string, duration = 0.85): void {
    const outerRing = new THREE.Mesh(
      new THREE.RingGeometry(radius - 0.28, radius, 32),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(color),
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
      })
    );
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.position.set(pos.x, 0.12, pos.z);

    const fillDisc = new THREE.Mesh(
      new THREE.CircleGeometry(radius, 32),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(color),
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.18,
        depthWrite: false,
      })
    );
    fillDisc.rotation.x = -Math.PI / 2;
    fillDisc.position.set(pos.x, 0.1, pos.z);
    fillDisc.scale.setScalar(0.08);

    this.scene.add(outerRing, fillDisc);
    this.pendingStrikes.push({
      pos: pos.clone(),
      radius,
      damage,
      color,
      timer: duration,
      duration,
      outerRing,
      fillDisc,
    });
  }

  private updatePendingStrikes(dt: number): void {
    for (let i = this.pendingStrikes.length - 1; i >= 0; i--) {
      const s = this.pendingStrikes[i];
      s.timer -= dt;
      const progress = Math.max(0, Math.min(1, 1 - s.timer / s.duration));
      // Growing inner fill shows exact countdown until bolt slams down!
      s.fillDisc.scale.setScalar(0.1 + progress * 0.9);
      (s.fillDisc.material as THREE.MeshBasicMaterial).opacity = 0.14 + progress * 0.38;
      (s.outerRing.material as THREE.MeshBasicMaterial).opacity = 0.65 + Math.sin(performance.now() * 0.03) * 0.3;

      if (s.timer <= 0) {
        this.vfx.spawnLightningBolt(s.pos, s.color);
        this.vfx.spawnRing(s.pos, s.color, 0.7, s.radius + 0.6, 0.42);
        this.addShake(0.45);
        this.audio.playMagic('lightning');

        const dist = Math.hypot(this.player.pos.x - s.pos.x, this.player.pos.z - s.pos.z);
        if (dist <= s.radius && this.player.pos.y < 1.8 && !this.player.dead) {
          if (this.player.takeDamage(s.damage, s.pos)) {
            this.audio.playPlayerHurt();
            this.emitDamageNumber(new THREE.Vector3(this.player.pos.x, 2.7, this.player.pos.z), s.damage, false, true, s.color);
            if (this.player.dead) this.handlePlayerDefeat();
          } else if (this.player.iFrameTimer > 0) {
            this.emitDamageNumber(new THREE.Vector3(this.player.pos.x, 2.85, this.player.pos.z), 'DODGED!', false, false, '#7dd3fc');
          }
        } else if (dist <= s.radius + 2.5 && !this.player.dead) {
          this.emitDamageNumber(new THREE.Vector3(this.player.pos.x, 2.85, this.player.pos.z), 'DODGED!', false, false, '#7dd3fc');
        }

        this.scene.remove(s.outerRing);
        this.scene.remove(s.fillDisc);
        (s.outerRing.geometry as THREE.BufferGeometry).dispose();
        (s.outerRing.material as THREE.Material).dispose();
        (s.fillDisc.geometry as THREE.BufferGeometry).dispose();
        (s.fillDisc.material as THREE.Material).dispose();
        this.pendingStrikes.splice(i, 1);
      }
    }
  }

  enterMenu(): void {
    this.mode = 'menu';
    this.currentLevel = null;
    this.lockedTarget = null;
    this.lockRing.visible = false;
    this.enemies.clear();
    this.projectiles.clear();
    this.loot.clear();
    this.vfx.clear();
    this.clearPendingStrikes();

    this.lobby.group.visible = true;
    this.arena.group.visible = false;
    this.setAtmosphere('#2563eb', '#60a5fa', '#e0f2fe', '#c7ecff', 0.0052, '#fef08a', true);
    this.hemiLight.color.set('#ffffff');
    this.hemiLight.groundColor.set('#4ade80');
    this.player.resetForScene(this.lobby.spawnPos, true);

    this.audio.setMusicTrack('lobby');
    this.setUIBlocked(true);
    this.guidePath.setTarget(null);
    this.hooks.onModeChange('menu');
    this.emitHUD();
  }

  startWalkthrough(): void {
    this.walkthroughActive = true;
    this.walkthroughIndex = 0;
    const stop = this.walkthroughStops[0];
    this.guidePath.setTarget(stop?.pos ?? null, stop?.accent ?? '#fbbf24');
    this.emitHUD();
  }

  advanceWalkthrough(): void {
    if (!this.walkthroughActive) return;
    this.walkthroughIndex += 1;
    if (this.walkthroughIndex >= this.walkthroughStops.length) {
      this.finishWalkthrough(true);
      return;
    }
    const next = this.walkthroughStops[this.walkthroughIndex];
    this.guidePath.setTarget(next.pos, next.accent);
    this.audio.playUI();
    this.vfx.spawnRing(next.pos, next.accent, 0.8, 4.2, 0.48);
    this.hooks.onToast(`Next stop: ${next.title}`, 'info');
    this.emitHUD();
  }

  skipWalkthrough(): void {
    if (!this.walkthroughActive) return;
    this.finishWalkthrough(false);
  }

  private finishWalkthrough(completed: boolean): void {
    this.walkthroughActive = false;
    this.guidePath.setTarget(null);
    if (!this.save.data.hasCompletedWalkthrough) {
      this.save.data.hasCompletedWalkthrough = true;
      this.save.scheduleSave();
    }
    if (completed) {
      this.audio.playVictory();
      this.hooks.onToast('Village tour complete! Enter the Realm Portal when ready.', 'good');
    } else {
      this.audio.playUI();
      this.hooks.onToast('Guide skipped — replay anytime in Menu → Settings.', 'info');
    }
    this.emitHUD();
  }

  getActiveDuelistId(): string | null {
    return this.activeDuelist?.id ?? null;
  }

  enterLobby(): void {
    this.activeDuelist = null;
    this.audio.unlock();
    this.mode = 'lobby';
    this.currentLevel = null;
    this.lockedTarget = null;
    this.lockRing.visible = false;
    this.enemies.clear();
    this.projectiles.clear();
    this.loot.clear();
    this.vfx.clear();
    this.clearPendingStrikes();

    this.lobby.group.visible = true;
    this.arena.group.visible = false;
    this.setAtmosphere('#2563eb', '#60a5fa', '#e0f2fe', '#c7ecff', 0.0052, '#fef08a', true);
    this.hemiLight.color.set('#ffffff');
    this.hemiLight.groundColor.set('#4ade80');
    this.sunLight.color.set('#fff7ed');
    this.sunLight.intensity = 1.32;

    this.player.setWeapon(this.economy.getEquippedWeapon().def);
    this.player.resetForScene(this.lobby.spawnPos, true);
    this.camYaw = 0;
    this.camPitch = 0.42;
    this.camDist = 12.6;
    this.audio.setMusicTrack('lobby');
    this.setUIBlocked(false);
    if (!this.save.data.hasCompletedWalkthrough) {
      this.startWalkthrough();
    } else {
      this.walkthroughActive = false;
      this.guidePath.setTarget(null);
    }
    this.hooks.onModeChange('lobby');
    this.emitHUD();
  }

  startLevel(levelId: number): void {
    const level = getLevelDef(levelId);
    if (level.id > this.save.data.unlockedLevel) {
      this.hooks.onToast(`Complete Level ${level.id - 1} to unlock ${level.name}.`, 'warn');
      return;
    }
    this.audio.unlock();
    this.currentLevel = level;
    this.activeDuelist = null;
    this.mode = 'combat';
    this.waveIndex = 0;
    this.bossSpawned = false;
    this.waveTransitionTimer = 0;
    this.combatElapsed = 0;
    this.runEnemiesDefeated = 0;
    this.runMaterialsGained = {};
    this.bossDefeatedInRun = false;
    this.reviveUsedInRun = false;
    this.lockedTarget = null;
    this.lockRing.visible = false;

    this.enemies.clear();
    this.projectiles.clear();
    this.loot.clear();
    this.vfx.clear();
    this.clearPendingStrikes();

    this.lobby.group.visible = false;
    this.guidePath.setTarget(null);
    this.arena.build(level);
    this.arena.group.visible = true;

    const particleByTheme: Record<LevelDef['theme'], string> = {
      forest: '#fef08a',
      outpost: '#fde68a',
      cavern: '#e0f2fe',
      volcano: '#fb923c',
      fortress: '#c084fc',
      storm: '#fde047',
      abyss: '#f43f5e',
      astral: '#fef9c3',
    };
    this.setAtmosphere(
      level.skyTop,
      level.skyBottom,
      level.fogColor,
      level.fogColor,
      level.fogDensity * 0.72,
      particleByTheme[level.theme],
      level.theme !== 'cavern' && level.theme !== 'fortress'
    );
    this.hemiLight.color.set(level.skyBottom);
    this.hemiLight.groundColor.set(level.groundColor);
    this.sunLight.color.set(level.theme === 'volcano' ? '#fed7aa' : level.theme === 'fortress' ? '#d8b4fe' : '#fffbeb');
    this.sunLight.intensity = level.theme === 'fortress' ? 1.15 : 1.35;

    this.player.setWeapon(this.economy.getEquippedWeapon().def);
    this.player.resetForScene(new THREE.Vector3(0, 0, level.arenaRadius * 0.45), true);
    this.camYaw = 0;
    this.camPitch = 0.46;
    this.camDist = 11.8;

    this.audio.setMusicTrack('combat');
    this.setUIBlocked(false);
    this.hooks.onModeChange('combat');
    this.spawnWave(0);
    this.emitHUD();
  }

  startDuel(duelistId: string | DuelistDef): void {
    const duelist = typeof duelistId === 'string' ? getDuelist(duelistId) : duelistId;
    if (!duelist) {
      this.hooks.onToast('Duelist not found.', 'warn');
      return;
    }
    this.audio.unlock();
    const level = getLevelDef(duelist.arenaLevelId);
    const weapon = getWeapon(duelist.weaponId);

    this.activeDuelist = duelist;
    this.currentLevel = level;
    this.mode = 'combat';
    this.waveIndex = 0;
    this.bossSpawned = true;
    this.waveTransitionTimer = 0;
    this.combatElapsed = 0;
    this.runEnemiesDefeated = 0;
    this.runMaterialsGained = {};
    this.bossDefeatedInRun = false;
    this.reviveUsedInRun = false;
    this.lockedTarget = null;
    this.lockRing.visible = false;

    this.enemies.clear();
    this.projectiles.clear();
    this.loot.clear();
    this.vfx.clear();
    this.clearPendingStrikes();

    this.lobby.group.visible = false;
    this.guidePath.setTarget(null);
    this.arena.build(level);
    this.arena.group.visible = true;

    const particleByTheme: Record<LevelDef['theme'], string> = {
      forest: '#fef08a',
      outpost: '#fde68a',
      cavern: '#e0f2fe',
      volcano: '#fb923c',
      fortress: '#c084fc',
      storm: '#fde047',
      abyss: '#f43f5e',
      astral: '#fef9c3',
    };
    this.setAtmosphere(
      level.skyTop,
      level.skyBottom,
      level.fogColor,
      level.fogColor,
      level.fogDensity * 0.72,
      particleByTheme[level.theme],
      level.theme !== 'cavern' && level.theme !== 'fortress'
    );
    this.hemiLight.color.set(level.skyBottom);
    this.hemiLight.groundColor.set(level.groundColor);
    this.sunLight.intensity = 1.35;

    this.player.setWeapon(this.economy.getEquippedWeapon().def);
    this.player.resetForScene(new THREE.Vector3(0, 0, 12), true);
    this.camYaw = 0;
    this.camPitch = 0.44;
    this.camDist = 11.8;

    const rival = this.enemies.spawnDuelist(duelist, weapon, new THREE.Vector3(0, 0, -10));
    this.lockedTarget = rival;
    this.vfx.spawnRing(rival.pos, duelist.accentColor, 0.8, 5.5, 0.65);
    this.audio.playBossIntro();
    this.audio.setMusicTrack('boss');
    this.setUIBlocked(false);
    this.hooks.onModeChange('combat');
    this.hooks.onWaveBanner(`DUEL: ${duelist.name}`, `${duelist.difficulty} · Wields ${weapon.name}!`);
    this.emitHUD();
  }

  private spawnWave(index: number): void {
    if (!this.currentLevel) return;
    const wave = this.currentLevel.waves[index];
    if (!wave) return;

    this.hooks.onWaveBanner(
      `${this.currentLevel.name}`,
      `Wave ${index + 1} / ${this.currentLevel.waves.length}`
    );

    const r = this.currentLevel.arenaRadius - 6;
    let totalCount = 0;
    for (const grp of wave) totalCount += grp.count;
    let idx = 0;

    for (const grp of wave) {
      const def = getEnemyDef(grp.enemyId);
      for (let i = 0; i < grp.count; i++) {
        const angle = (idx / Math.max(1, totalCount)) * Math.PI * 2 + Math.random() * 0.4;
        const dist = 10 + Math.random() * (r - 10);
        const pos = new THREE.Vector3(Math.cos(angle) * dist, 0, Math.sin(angle) * dist - 4);
        this.enemies.spawn(def, this.currentLevel.enemyHpMult, this.currentLevel.enemyDmgMult, pos);
        this.vfx.spawnRing(pos, def.accentColor, 0.3, 2.6, 0.45);
        idx++;
      }
    }
  }

  private spawnBoss(): void {
    if (!this.currentLevel) return;
    this.bossSpawned = true;
    const def = getEnemyDef(this.currentLevel.bossId);
    const pos = new THREE.Vector3(0, 0, -Math.min(12, this.currentLevel.arenaRadius * 0.42));
    const boss = this.enemies.spawn(def, this.currentLevel.enemyHpMult, this.currentLevel.enemyDmgMult, pos);
    this.lockedTarget = boss;
    this.vfx.spawnRing(pos, def.accentColor, 0.8, 6.5, 0.7);
    this.vfx.spawnBurst(new THREE.Vector3(pos.x, 1.5, pos.z), def.accentColor, 20, 10, 1.35, 8);
    this.addShake(0.65);
    this.audio.playBossIntro();
    this.audio.setMusicTrack('boss');
    this.hooks.onWaveBanner(`BOSS: ${def.name}`, 'Watch red telegraph rings & dodge!');
  }

  // Public action hooks (used by both keyboard/mouse and mobile HUD buttons)
  triggerLightAttack(): void {
    if (this.uiBlocked || (this.mode !== 'lobby' && this.mode !== 'combat')) return;
    const aim = this.getAimYaw();
    this.player.tryAttack(aim);
  }

  triggerHeavyAttack(): void {
    if (this.uiBlocked || (this.mode !== 'lobby' && this.mode !== 'combat')) return;
    const aim = this.getAimYaw();
    this.player.tryHeavyAttack(aim);
  }

  triggerJump(): void {
    if (this.uiBlocked || (this.mode !== 'lobby' && this.mode !== 'combat')) return;
    if (this.player.tryJump()) {
      this.audio.playJump();
      this.vfx.spawnRing(this.player.pos, '#ffffff', 0.3, 1.5, 0.25);
    }
  }

  triggerDodge(): void {
    if (this.uiBlocked || (this.mode !== 'lobby' && this.mode !== 'combat')) return;
    const dir = this.computeWorldMoveDir();
    if (this.player.tryDodge(dir)) {
      this.audio.playDodge();
      this.vfx.spawnBurst(
        new THREE.Vector3(this.player.pos.x, 0.8, this.player.pos.z),
        '#7dd3fc',
        8,
        5,
        0.75,
        2
      );
    }
  }

  getActiveDuelistDef(): DuelistDef | null {
    return this.activeDuelist;
  }

  triggerInteract(): void {
    if (this.uiBlocked || this.mode !== 'lobby') return;
    if (this.nearbyNPC) {
      this.audio.playUI();
      this.hooks.onOpenNPC(this.nearbyNPC.id);
    } else if (this.nearbyVillager) {
      this.audio.playUI();
      this.startDuel(this.nearbyVillager);
    }
  }

  triggerChallenge(): void {
    if (this.uiBlocked || this.mode !== 'lobby') return;
    if (this.nearbyNPC) {
      const d = getDuelistByNPC(this.nearbyNPC.id);
      if (d) {
        this.audio.playUI();
        this.startDuel(d);
      }
      return;
    }
    if (this.nearbyVillager) {
      this.audio.playUI();
      this.startDuel(this.nearbyVillager);
    }
  }

  toggleLockOn(): void {
    if (this.mode !== 'combat') return;
    if (this.lockedTarget && this.lockedTarget.state !== 'dead') {
      this.lockedTarget = null;
      this.hooks.onToast('Lock-on cleared', 'info');
      return;
    }
    const target = this.enemies.findClosest(this.player.pos, GAME_CONFIG.playerBaseStats.lockOnRange);
    if (target) {
      this.lockedTarget = target;
      this.audio.playUI();
      this.hooks.onToast(`Locked onto ${target.def.name}`, 'info');
    }
  }

  triggerMagic(): void {
    if (this.uiBlocked || (this.mode !== 'lobby' && this.mode !== 'combat')) return;
    if (this.player.invisTimer > 0) {
      this.hooks.onToast('Cannot cast magic while invisible!', 'warn');
      return;
    }
    const equipped = this.economy.getEquippedMagic();
    if (!equipped) {
      this.hooks.onToast('No magic unlocked yet! Visit Sage Lyra in the lobby.', 'warn');
      return;
    }
    if (this.player.magicCooldown > 0) return;

    const { def, damage } = equipped;
    this.player.magicCooldown = def.cooldown * this.player.cooldownMult;
    this.player.magicMaxCooldown = this.player.magicCooldown;
    this.save.data.stats.magicCasts += 1;
    this.save.scheduleSave();

    const aimYaw = this.getAimYaw() ?? this.player.yaw;
    this.player.triggerCast(aimYaw);
    this.audio.playMagic(def.element);

    const forward = new THREE.Vector3(Math.sin(aimYaw), 0, Math.cos(aimYaw));
    const origin = new THREE.Vector3(this.player.pos.x, 1.45, this.player.pos.z).addScaledVector(forward, 1.1);

    if (def.id === 'fireball') {
      this.projectiles.spawnPlayerProjectile({
        pos: origin,
        dir: forward,
        speed: 19,
        damage,
        element: 'fire',
        aoeRadius: def.aoeRadius,
        color: def.color,
      });
      this.vfx.spawnBurst(origin, def.accentColor, 8, 5, 0.9, 2);
    } else if (def.id === 'ice_shards') {
      for (let i = -2; i <= 2; i++) {
        const a = aimYaw + i * 0.14;
        const d = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
        this.projectiles.spawnPlayerProjectile({
          pos: origin,
          dir: d,
          speed: 23,
          damage,
          element: 'ice',
          aoeRadius: def.aoeRadius,
          color: def.color,
          life: 1.5,
        });
      }
      this.vfx.spawnBurst(origin, def.accentColor, 10, 6, 0.8, 3);
    } else if (def.id === 'wind_slash') {
      this.projectiles.spawnPlayerProjectile({
        pos: origin,
        dir: forward,
        speed: 21,
        damage,
        element: 'wind',
        aoeRadius: def.aoeRadius,
        color: def.color,
        pierce: true,
        life: 1.6,
      });
      this.vfx.spawnSlash(this.player.pos, aimYaw, def.accentColor, 0, 1.4);
    } else if (def.id === 'lightning_strike') {
      const target =
        this.lockedTarget && this.lockedTarget.state !== 'dead'
          ? this.lockedTarget
          : this.enemies.findClosest(this.player.pos, def.range);
      const strikePos = target ? target.pos.clone() : origin.clone().addScaledVector(forward, 9);
      this.vfx.spawnLightningBolt(strikePos, def.color);
      this.addShake(0.55);
      this.dealAoeDamage(strikePos, def.aoeRadius, damage, 'lightning', 7);
    } else if (def.id === 'earthquake') {
      this.vfx.spawnRing(this.player.pos, def.color, 1.0, def.aoeRadius, 0.55);
      this.vfx.spawnBurst(new THREE.Vector3(this.player.pos.x, 0.4, this.player.pos.z), def.accentColor, 20, 10, 1.3, 18);
      this.addShake(0.7);
      this.dealAoeDamage(this.player.pos, def.aoeRadius, damage, 'earth', 15);
    } else if (def.id === 'meteor_rain') {
      const target =
        this.lockedTarget && this.lockedTarget.state !== 'dead'
          ? this.lockedTarget.pos.clone()
          : origin.clone().addScaledVector(forward, 8);
      for (let i = 0; i < 5; i++) {
        const offset = new THREE.Vector3((Math.random() - 0.5) * 6.5, 0, (Math.random() - 0.5) * 6.5);
        const p = target.clone().add(offset);
        this.vfx.spawnRing(p, def.color, 0.6, 4.4, 0.48);
        this.vfx.spawnBurst(new THREE.Vector3(p.x, 1.2, p.z), def.accentColor, 12, 9, 1.2, 16);
      }
      this.addShake(0.78);
      this.dealAoeDamage(target, def.aoeRadius, damage, 'fire', 10);
    } else if (def.id === 'arcane_nova') {
      this.vfx.spawnRing(this.player.pos, def.color, 1.0, def.aoeRadius, 0.58);
      this.vfx.spawnRing(this.player.pos, def.accentColor, 0.6, def.aoeRadius * 0.72, 0.42);
      this.vfx.spawnBurst(new THREE.Vector3(this.player.pos.x, 1.3, this.player.pos.z), def.accentColor, 24, 12, 1.2, 8);
      this.addShake(0.72);
      this.dealAoeDamage(this.player.pos, def.aoeRadius, damage, 'shadow', 16);
    } else if (def.id === 'tempest_vortex') {
      this.vfx.spawnRing(this.player.pos, def.color, 1.2, def.aoeRadius, 0.55);
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + this.player.yaw;
        const bp = this.player.pos.clone().add(new THREE.Vector3(Math.cos(a) * 5.2, 0, Math.sin(a) * 5.2));
        this.vfx.spawnLightningBolt(bp, def.accentColor);
      }
      this.addShake(0.8);
      this.dealAoeDamage(this.player.pos, def.aoeRadius, damage, 'lightning', 14);
    } else if (def.id === 'astral_judgment') {
      const target =
        this.lockedTarget && this.lockedTarget.state !== 'dead'
          ? this.lockedTarget.pos.clone()
          : origin.clone().addScaledVector(forward, 9);
      this.vfx.spawnLightningBolt(target, def.color);
      this.vfx.spawnLightningBolt(target.clone().add(new THREE.Vector3(1.5, 0, 1.2)), def.accentColor);
      this.vfx.spawnLightningBolt(target.clone().add(new THREE.Vector3(-1.5, 0, -1.2)), def.accentColor);
      this.vfx.spawnRing(target, def.color, 1.0, def.aoeRadius, 0.65);
      this.vfx.spawnRing(target, def.accentColor, 0.8, def.aoeRadius * 0.78, 0.5);
      this.addShake(0.95);
      this.dealAoeDamage(target, def.aoeRadius, damage, 'celestial', 18);
    }
  }

  private getAimYaw(): number | undefined {
    if (this.mode !== 'combat') return undefined;
    if (this.lockedTarget && this.lockedTarget.state !== 'dead') {
      return Math.atan2(
        this.lockedTarget.pos.x - this.player.pos.x,
        this.lockedTarget.pos.z - this.player.pos.z
      );
    }
    const auto = this.enemies.findClosest(this.player.pos, 7.5);
    if (auto) {
      return Math.atan2(auto.pos.x - this.player.pos.x, auto.pos.z - this.player.pos.z);
    }
    return undefined;
  }

  private handleSwingStart(swing: ActiveSwing): void {
    this.audio.playSwing(swing.comboStep, swing.isHeavy);
    const w = this.player.equippedWeapon;
    if (swing.isHeavy) {
      // Dramatic vertical cleave + shockwave impact
      this.vfx.spawnSlash(this.player.pos, this.player.yaw, w.glowColor, 1.32, 1.45, 1, true);
      this.vfx.spawnSlamImpact(this.player.pos, this.player.yaw, w.glowColor);
      this.addShake(0.42);
    } else if (swing.comboStep === 4) {
      // Double-ring 360° cyclone finisher!
      this.vfx.spawnSlash(this.player.pos, this.player.yaw, w.glowColor, 0.08, 1.55, 1, true);
      this.vfx.spawnSlash(this.player.pos, this.player.yaw + Math.PI, w.glowColor, -0.08, 1.42, 1, false);
      this.vfx.spawnRing(this.player.pos, w.glowColor, 0.8, 4.4, 0.34);
      this.addShake(0.28);
    } else {
      const tilt = swing.comboStep === 1 ? 0.38 : swing.comboStep === 2 ? -0.45 : 0.14;
      const spinDir = swing.comboStep % 2 === 1 ? 1 : -1;
      const scale = 1.05 + swing.comboStep * 0.08;
      this.vfx.spawnSlash(this.player.pos, this.player.yaw, w.glowColor, tilt, scale, spinDir, false);
    }
  }

  private handleSwingTrail(swing: ActiveSwing): void {
    const w = this.player.equippedWeapon;
    const fwd = this.player.getForward();
    const trailPos = this.player.pos.clone().addScaledVector(fwd, swing.isHeavy ? 2.1 : 1.7);
    trailPos.y += 1.35;
    this.vfx.spawnBurst(trailPos, w.glowColor, swing.isHeavy || swing.comboStep === 4 ? 10 : 5, 5.5, 0.65, 4);
  }

  private checkPlayerMeleeHits(): void {
    const swing = this.player.activeSwing;
    if (!swing) return;
    if (swing.elapsed < swing.hitStart || swing.elapsed > swing.hitEnd) return;

    const fwd = this.player.getForward();
    const weapon = this.player.equippedWeapon;

    // Lobby training dummy hit feedback!
    if (this.mode === 'lobby') {
      if (!swing.hasHitIds.has('dummy')) {
        const d = Math.hypot(
          this.lobby.dummy.pos.x - this.player.pos.x,
          this.lobby.dummy.pos.z - this.player.pos.z
        );
        if (d <= swing.range + 1.0) {
          swing.hasHitIds.add('dummy');
          const isCrit = Math.random() < weapon.critChance;
          const raw = Math.round(weapon.damage * swing.damageMult * (isCrit ? GAME_CONFIG.combat.critMultiplier : 1));
          this.lobby.dummy.hitTimer = 0.35;
          this.audio.playHit(isCrit, swing.isHeavy);
          this.vfx.spawnBurst(
            new THREE.Vector3(this.lobby.dummy.pos.x, 1.6, this.lobby.dummy.pos.z),
            weapon.glowColor,
            isCrit ? 12 : 7,
            6,
            0.9
          );
          this.emitDamageNumber(
            new THREE.Vector3(this.lobby.dummy.pos.x, 2.9, this.lobby.dummy.pos.z),
            raw,
            isCrit,
            false,
            isCrit ? '#facc15' : '#ffffff'
          );
        }
      }
      return;
    }

    for (const enemy of this.enemies.enemies) {
      if (enemy.state === 'dead' || swing.hasHitIds.has(enemy.uid)) continue;
      const toEnemy = new THREE.Vector3().subVectors(enemy.pos, this.player.pos);
      toEnemy.y = 0;
      const dist = toEnemy.length();
      if (dist > swing.range + enemy.getHitRadius()) continue;

      if (swing.comboStep !== 4 && dist > 0.1) {
        const dot = fwd.dot(toEnemy.normalize());
        if (dot < -0.25) continue;
      }

      swing.hasHitIds.add(enemy.uid);
      const isCrit = Math.random() < weapon.critChance;
      const dmg = Math.round(weapon.damage * swing.damageMult * this.player.damageMult * (isCrit ? GAME_CONFIG.combat.critMultiplier : 1));
      this.applyDamageToEnemy(enemy, dmg, isCrit, swing.isHeavy, swing.knockback, weapon.element, true);
    }
  }

  private dealAoeDamage(center: THREE.Vector3, radius: number, baseDmg: number, element: string, knockback: number): void {
    for (const enemy of this.enemies.enemies) {
      if (enemy.state === 'dead') continue;
      const dist = Math.hypot(enemy.pos.x - center.x, enemy.pos.z - center.z);
      if (dist <= radius + enemy.getHitRadius()) {
        this.applyDamageToEnemy(enemy, baseDmg, false, true, knockback, element, false);
      }
    }
  }

  private applyDamageToEnemy(
    enemy: EnemyEntity,
    amount: number,
    isCrit: boolean,
    heavy: boolean,
    knockback: number,
    element: string,
    fromWeapon: boolean
  ): void {
    let finalDmg = amount;
    if (element === 'ice' && enemy.def.iceResist) {
      finalDmg = Math.round(finalDmg * (1 - enemy.def.iceResist));
    }
    if (element === 'fire' && enemy.def.fireResist) {
      finalDmg = Math.round(finalDmg * (1 - enemy.def.fireResist));
    }

    const died = enemy.takeDamage(finalDmg, this.player.pos, knockback);
    this.save.data.stats.damageDealt += finalDmg;

    const hitPos = new THREE.Vector3(enemy.pos.x, 1.45 * enemy.def.scale, enemy.pos.z);
    const fxColor =
      element === 'fire'
        ? '#f97316'
        : element === 'ice'
          ? '#38bdf8'
          : element === 'lightning'
            ? '#facc15'
            : isCrit
              ? '#fde047'
              : '#ffffff';

    this.vfx.spawnBurst(hitPos, fxColor, isCrit ? 12 : 7, isCrit ? 8 : 5.5, isCrit ? 1.15 : 0.85);
    this.audio.playHit(isCrit, heavy);
    if (isCrit || heavy) {
      this.hitstopTimer = heavy ? GAME_CONFIG.combat.hitstopHeavy : GAME_CONFIG.combat.hitstopLight;
      this.addShake(heavy ? 0.34 : 0.18);
    }
    this.emitDamageNumber(
      new THREE.Vector3(enemy.pos.x, 2.5 * enemy.def.scale, enemy.pos.z),
      finalDmg,
      isCrit,
      false,
      fxColor
    );

    // Weapon passives & elemental effects
    const passive = this.player.equippedWeapon.passive;
    if (element === 'fire' || (fromWeapon && (passive === 'ember_burn' || passive === 'celestial_surge'))) {
      enemy.applyBurn(Math.max(6, Math.round(finalDmg * 0.2)), 3.2);
    }
    if (element === 'ice' || (fromWeapon && passive === 'chill_bite')) {
      enemy.applySlow(2.6);
    }
    if (fromWeapon && isCrit && (passive === 'shadow_rend' || passive === 'celestial_surge')) {
      const healAmt = Math.max(4, Math.round(finalDmg * 0.12));
      this.player.heal(healAmt);
      this.emitDamageNumber(new THREE.Vector3(this.player.pos.x, 2.8, this.player.pos.z), `+${healAmt}`, false, false, '#4ade80', true);
    }
    if (fromWeapon && isCrit && (passive === 'thunder_arc' || passive === 'celestial_surge') && !died) {
      this.vfx.spawnLightningBolt(enemy.pos, '#fde047');
      const shock = Math.round(finalDmg * 0.35);
      enemy.takeDamage(shock);
      this.emitDamageNumber(new THREE.Vector3(enemy.pos.x, 3.1 * enemy.def.scale, enemy.pos.z), shock, true, false, '#fde047');
    }

    if (died) {
      this.handleEnemyKilled(enemy);
    }
  }

  private handleEnemyKilled(enemy: EnemyEntity): void {
    this.audio.playEnemyDeath();
    this.runEnemiesDefeated += 1;
    this.save.data.stats.enemiesDefeated += 1;
    this.vfx.spawnBurst(
      new THREE.Vector3(enemy.pos.x, 1.3 * enemy.def.scale, enemy.pos.z),
      enemy.def.accentColor,
      enemy.def.isBoss ? 28 : 14,
      enemy.def.isBoss ? 11 : 7,
      enemy.def.isBoss ? 1.4 : 0.95
    );
    this.loot.rollAndSpawn(enemy.def.loot, enemy.pos);

    if (this.lockedTarget === enemy) {
      this.lockedTarget = null;
    }

    if (enemy.def.isBoss) {
      this.bossDefeatedInRun = true;
      if (this.activeDuelist) {
        this.save.data.duelWins[this.activeDuelist.id] = (this.save.data.duelWins[this.activeDuelist.id] ?? 0) + 1;
      } else {
        this.save.data.stats.bossesDefeated += 1;
        if (!this.save.data.completedBosses.includes(enemy.def.id)) {
          this.save.data.completedBosses.push(enemy.def.id);
        }
      }
      this.finishLevelVictory();
    }
  }

  private finishLevelVictory(): void {
    if (!this.currentLevel || this.mode !== 'combat') return;
    this.mode = 'victory';
    this.player.victory = true;

    this.loot.collectAllImmediate((notif) => this.recordLoot(notif));

    if (this.activeDuelist) {
      for (const rew of this.activeDuelist.rewards) {
        this.economy.addMaterial(rew.materialId, rew.qty);
        this.runMaterialsGained[rew.materialId] = (this.runMaterialsGained[rew.materialId] ?? 0) + rew.qty;
      }
      void this.save.flush();
      this.audio.playVictory();
      this.audio.setMusicTrack('lobby');
      this.setUIBlocked(true);
      this.hooks.onModeChange('victory');
      this.hooks.onCombatSummary({
        levelId: this.currentLevel.id,
        levelName: `Duel: ${this.activeDuelist.name}`,
        victory: true,
        enemiesDefeated: 1,
        bossDefeated: true,
        bossName: `${this.activeDuelist.name} (${this.activeDuelist.difficulty})`,
        materialsGained: { ...this.runMaterialsGained },
        nextLevelUnlocked: null,
        elapsedSeconds: Math.round(this.combatElapsed),
      });
      return;
    }

    // Add guaranteed level clear reward
    for (const rew of this.currentLevel.guaranteedReward) {
      this.economy.addMaterial(rew.materialId, rew.qty);
      this.runMaterialsGained[rew.materialId] = (this.runMaterialsGained[rew.materialId] ?? 0) + rew.qty;
    }

    if (!this.save.data.completedLevels.includes(this.currentLevel.id)) {
      this.save.data.completedLevels.push(this.currentLevel.id);
    }

    let nextUnlocked: number | null = null;
    if (this.currentLevel.id < GAME_CONFIG.maxLevel && this.save.data.unlockedLevel <= this.currentLevel.id) {
      this.save.data.unlockedLevel = this.currentLevel.id + 1;
      nextUnlocked = this.save.data.unlockedLevel;
    }

    void this.save.flush();
    this.audio.playVictory();
    this.audio.setMusicTrack('lobby');
    this.setUIBlocked(true);

    const bossDef = getEnemyDef(this.currentLevel.bossId);
    this.hooks.onModeChange('victory');
    this.hooks.onCombatSummary({
      levelId: this.currentLevel.id,
      levelName: this.currentLevel.name,
      victory: true,
      enemiesDefeated: this.runEnemiesDefeated,
      bossDefeated: this.bossDefeatedInRun,
      bossName: bossDef.name,
      materialsGained: { ...this.runMaterialsGained },
      nextLevelUnlocked: nextUnlocked,
      elapsedSeconds: Math.round(this.combatElapsed),
    });
  }

  private handlePlayerDefeat(): void {
    if (!this.currentLevel || this.mode !== 'combat') return;
    this.mode = 'defeat';
    this.audio.playDefeat();
    this.audio.setMusicTrack('none');
    this.setUIBlocked(true);
    void this.save.flush();

    const bossDef = getEnemyDef(this.currentLevel.bossId);
    this.hooks.onModeChange('defeat');
    this.hooks.onCombatSummary({
      levelId: this.currentLevel.id,
      levelName: this.activeDuelist ? `Duel: ${this.activeDuelist.name}` : this.currentLevel.name,
      victory: false,
      enemiesDefeated: this.runEnemiesDefeated,
      bossDefeated: false,
      bossName: this.activeDuelist ? `${this.activeDuelist.name} (${this.activeDuelist.difficulty})` : bossDef.name,
      materialsGained: { ...this.runMaterialsGained },
      nextLevelUnlocked: null,
      elapsedSeconds: Math.round(this.combatElapsed),
      canRevive: !this.reviveUsedInRun,
    });
  }

  canReviveCurrentRun(): boolean {
    return this.mode === 'defeat' && !this.reviveUsedInRun && this.currentLevel !== null;
  }

  revivePlayer(): void {
    if (!this.canReviveCurrentRun()) return;
    this.reviveUsedInRun = true;
    this.mode = 'combat';

    // Restore player to full HP with generous 3s invulnerability
    this.player.dead = false;
    this.player.victory = false;
    this.player.hp = this.player.maxHp;
    this.player.iFrameTimer = 3.0;
    this.player.hurtTimer = 0;
    this.player.activeSwing = null;
    this.player.vel.set(0, 0, 0);
    this.player.rig.bodyPivot.rotation.set(0, 0, 0);
    this.player.rig.bodyPivot.position.y = 0.9;

    // Knock nearby enemies safely back & clear incoming enemy projectiles
    for (const e of this.enemies.enemies) {
      if (e.state === 'dead') continue;
      const push = new THREE.Vector3().subVectors(e.pos, this.player.pos);
      push.y = 0;
      const dist = push.length();
      if (dist < 10 && dist > 0.001) {
        push.normalize();
        e.vel.addScaledVector(push, 18);
      }
      if (e.state === 'windup' || e.state === 'attack') {
        e.state = 'recover';
        e.stateTimer = 0.8;
      }
    }
    this.projectiles.clear();
    this.clearPendingStrikes();

    // Epic golden-cyan resurrection VFX & sound
    this.vfx.spawnLightningBolt(this.player.pos, '#38bdf8');
    this.vfx.spawnRing(this.player.pos, '#fde047', 1.0, 9.5, 0.75);
    this.vfx.spawnBurst(new THREE.Vector3(this.player.pos.x, 1.5, this.player.pos.z), '#fde047', 24, 11, 1.25, 6);
    this.addShake(0.6);
    this.audio.unlock();
    this.audio.playVictory();
    this.audio.setMusicTrack(this.enemies.getActiveBoss() ? 'boss' : 'combat');

    this.setUIBlocked(false);
    this.hooks.onModeChange('combat');
    this.hooks.onWaveBanner('REVIVED!', 'Full HP restored · 3s Shield Active');
    this.hooks.onToast('Revived with full HP and temporary shield!', 'good');
    this.emitHUD();
  }

  private recordLoot(notif: LootNotification): void {
    this.economy.addMaterial(notif.materialId, notif.qty);
    this.runMaterialsGained[notif.materialId] = (this.runMaterialsGained[notif.materialId] ?? 0) + notif.qty;
    this.audio.playPickup();
    this.hooks.onLootNotify(notif);
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles.projectiles[i];
      p.life -= dt;
      p.pos.addScaledVector(p.vel, dt);
      p.mesh.position.copy(p.pos);
      if (p.element === 'fire') {
        p.mesh.rotation.x += 8 * dt;
        p.mesh.rotation.y += 6 * dt;
      }

      if (p.life <= 0) {
        this.projectiles.removeAt(i);
        continue;
      }

      if (p.isPlayer) {
        let hit = false;
        for (const enemy of this.enemies.enemies) {
          if (enemy.state === 'dead' || p.hitIds.has(enemy.uid)) continue;
          const dist = Math.hypot(enemy.pos.x - p.pos.x, enemy.pos.z - p.pos.z);
          if (dist <= p.radius + enemy.getHitRadius()) {
            p.hitIds.add(enemy.uid);
            if (p.element === 'fire') {
              this.vfx.spawnRing(p.pos, '#f97316', 0.6, p.aoeRadius, 0.4);
              this.vfx.spawnBurst(p.pos, '#fb923c', 18, 9, 1.25);
              this.dealAoeDamage(p.pos, p.aoeRadius, p.damage, 'fire', 8);
              this.addShake(0.4);
            } else {
              this.applyDamageToEnemy(enemy, p.damage, false, p.element === 'wind', p.element === 'wind' ? 8 : 3, p.element, false);
            }
            if (!p.pierce) {
              hit = true;
              break;
            }
          }
        }
        if (hit) {
          this.projectiles.removeAt(i);
        }
      } else {
        const dist = Math.hypot(this.player.pos.x - p.pos.x, this.player.pos.z - p.pos.z);
        if (dist <= p.radius + 0.7 && this.player.pos.y < 1.8) {
          if (this.player.takeDamage(p.damage, p.pos)) {
            this.audio.playPlayerHurt();
            this.addShake(0.32);
            this.emitDamageNumber(new THREE.Vector3(this.player.pos.x, 2.7, this.player.pos.z), p.damage, false, true, '#f87171');
            if (this.player.dead) this.handlePlayerDefeat();
          }
          this.projectiles.removeAt(i);
        }
      }
    }
  }

  private computeWorldMoveDir(): THREE.Vector3 {
    const inp = this.input.getMoveInput();
    if (Math.abs(inp.x) < 0.01 && Math.abs(inp.y) < 0.01) {
      return new THREE.Vector3(0, 0, 0);
    }
    const forward = new THREE.Vector3(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw));
    const right = new THREE.Vector3(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw));
    return forward.multiplyScalar(inp.y).addScaledVector(right, inp.x).normalize();
  }

  private updateCamera(dt: number): void {
    if (this.mode === 'menu') {
      this.menuOrbitAngle += dt * 0.14;
      const radius = 36;
      this.camera.position.set(
        Math.sin(this.menuOrbitAngle) * radius,
        14.8,
        Math.cos(this.menuOrbitAngle) * radius - 3
      );
      this.camera.lookAt(0, 2.8, -5);
      return;
    }

    const look = this.input.consumeLookDelta();
    const sens = this.save.data.settings.cameraSensitivity * 0.0048;
    this.camYaw -= look.x * sens;
    this.camPitch = Math.max(0.24, Math.min(1.02, this.camPitch + look.y * sens));

    if (this.lockedTarget && this.lockedTarget.state !== 'dead' && this.mode === 'combat') {
      const targetYaw = Math.atan2(
        this.player.pos.x - this.lockedTarget.pos.x,
        this.player.pos.z - this.lockedTarget.pos.z
      );
      let diff = ((targetYaw - this.camYaw + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (diff < -Math.PI) diff += Math.PI * 2;
      this.camYaw += diff * Math.min(1, 5.5 * dt);

      this.lockRing.visible = true;
      this.lockRing.position.set(this.lockedTarget.pos.x, 0.12, this.lockedTarget.pos.z);
      this.lockRing.scale.setScalar(this.lockedTarget.def.scale * 0.92 + Math.sin(performance.now() * 0.008) * 0.08);
    } else {
      this.lockRing.visible = false;
    }

    const target = new THREE.Vector3(this.player.pos.x, this.player.pos.y + 1.85, this.player.pos.z);
    const desiredPos = new THREE.Vector3(
      target.x + Math.sin(this.camYaw) * Math.cos(this.camPitch) * this.camDist,
      target.y + Math.sin(this.camPitch) * this.camDist,
      target.z + Math.cos(this.camYaw) * Math.cos(this.camPitch) * this.camDist
    );

    if (this.shakeIntensity > 0.01 && this.save.data.settings.screenShake) {
      desiredPos.x += (Math.random() - 0.5) * this.shakeIntensity;
      desiredPos.y += (Math.random() - 0.5) * this.shakeIntensity * 0.8;
      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 2.2);
    } else {
      this.shakeIntensity = 0;
    }

    this.camera.position.lerp(desiredPos, Math.min(1, 10 * dt));
    this.camera.lookAt(target);
  }

  private addShake(amount: number): void {
    if (!this.save.data.settings.screenShake) return;
    this.shakeIntensity = Math.min(1.1, this.shakeIntensity + amount);
  }

  private emitDamageNumber(
    worldPos: THREE.Vector3,
    value: number | string,
    isCrit: boolean,
    isPlayer: boolean,
    color?: string,
    isHeal = false
  ): void {
    const projected = worldPos.clone().project(this.camera);
    if (projected.z > 1) return;
    const x = (projected.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-projected.y * 0.5 + 0.5) * window.innerHeight;
    this.hooks.onDamageNumber({ x, y, value, isCrit, isPlayer, color, isHeal });
  }

  private loop = (now: number): void => {
    this.rafId = requestAnimationFrame(this.loop);
    if (this.paused) {
      this.lastTime = now;
      return;
    }

    const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    let dt = rawDt;
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= rawDt;
      dt = rawDt * 0.22;
    }

    if (this.mode === 'lobby' || this.mode === 'menu') {
      this.lobby.update(dt);
    }

    if (this.mode === 'lobby' || this.mode === 'combat') {
      const moveDir = this.uiBlocked ? new THREE.Vector3() : this.computeWorldMoveDir();
      const arenaR = this.mode === 'combat' && this.currentLevel ? this.currentLevel.arenaRadius : this.lobby.arenaRadius;
      this.player.update(dt, moveDir, false, arenaR, this.getAimYaw());
      const activeColliders = this.mode === 'lobby' ? this.lobby.colliders : this.arena.colliders;
      resolveWorldCollisions(this.player.pos, 0.72, activeColliders);
      this.player.rig.root.position.copy(this.player.pos);
      this.checkPlayerMeleeHits();
    }

    if (this.mode === 'lobby') {
      this.nearbyNPC = this.lobby.getClosestNPC(this.player.pos, GAME_CONFIG.playerBaseStats.interactRadius);
      this.nearbyVillager = this.nearbyNPC ? null : this.lobby.getClosestVillagerDuelist(this.player.pos, 4.2);

      if (this.walkthroughActive && !this.uiBlocked) {
        const stop = this.walkthroughStops[this.walkthroughIndex];
        if (stop) {
          this.guidePath.update(dt, this.player.pos);
          const dist = Math.hypot(this.player.pos.x - stop.pos.x, this.player.pos.z - stop.pos.z);
          if (dist <= stop.arriveDist && this.walkthroughIndex < this.walkthroughStops.length - 1) {
            this.advanceWalkthrough();
          }
        }
      }
    } else {
      this.nearbyNPC = null;
      this.nearbyVillager = null;
    }

    if (this.mode === 'combat' && this.currentLevel && !this.uiBlocked) {
      this.combatElapsed += dt;
      this.enemies.update(dt, this.player.pos, this.camera.position, this.currentLevel.arenaRadius, {
        onMeleeStrike: (enemy, dmg, range, isAoe) => {
          if (!isAoe && enemy.def.archetype !== 'ranged') {
            this.vfx.spawnSlash(
              enemy.pos,
              enemy.yaw,
              enemy.def.accentColor,
              enemy.def.isBoss ? 0.25 : 0.35,
              enemy.def.isBoss ? 1.55 : 0.85 * enemy.def.scale,
              1,
              Boolean(enemy.def.isBoss)
            );
          }
          const dist = Math.hypot(this.player.pos.x - enemy.pos.x, this.player.pos.z - enemy.pos.z);
          if (isAoe) {
            this.vfx.spawnRing(enemy.pos, enemy.def.accentColor, 0.7, range + 0.4, 0.42);
            this.addShake(0.32);
          }
          if (dist <= range + 0.65 && this.player.pos.y < 1.9) {
            if (this.player.takeDamage(dmg, enemy.pos)) {
              this.audio.playPlayerHurt();
              this.addShake(0.38);
              this.emitDamageNumber(new THREE.Vector3(this.player.pos.x, 2.7, this.player.pos.z), dmg, false, true, '#f87171');
              if (this.player.dead) this.handlePlayerDefeat();
            }
          }
        },
        onRangedFire: (_enemy, origin, dir, dmg, color) => {
          this.projectiles.spawnEnemyProjectile(origin, dir, dmg, color);
        },
        onCastMagic: (enemy, magicId, origin, targetPos, dmg) => {
          const mDef = getMagic(magicId);
          const color = mDef?.color ?? enemy.def.accentColor;
          this.audio.playMagic(mDef?.element ?? 'fire');
          const dir = new THREE.Vector3().subVectors(targetPos, origin);
          dir.y = 0;
          if (dir.lengthSq() > 0.001) dir.normalize();

          if (magicId === 'ice_shards') {
            const baseYaw = Math.atan2(dir.x, dir.z);
            for (let i = -1; i <= 1; i++) {
              const a = baseYaw + i * 0.22;
              this.projectiles.spawnEnemyProjectile(origin, new THREE.Vector3(Math.sin(a), 0, Math.cos(a)), Math.round(dmg * 0.72), color, 16);
            }
          } else if (magicId === 'fireball' || magicId === 'wind_slash') {
            this.projectiles.spawnEnemyProjectile(origin, dir, dmg, color, 15.5);
          } else if (magicId === 'lightning_strike' || magicId === 'astral_judgment' || magicId === 'meteor_rain') {
            // Telegraphed ground strike locked where player stood — dash or run out before impact!
            const radius = magicId === 'astral_judgment' ? 5.2 : magicId === 'meteor_rain' ? 4.6 : 3.6;
            const delay = magicId === 'astral_judgment' ? 0.98 : magicId === 'meteor_rain' ? 0.92 : 0.85;
            this.scheduleTelegraphedStrike(targetPos, radius, Math.round(dmg * 0.85), color, delay);
          } else {
            // Earthquake / Arcane Nova / Tempest Vortex — telegraphed ground AoE around caster!
            this.scheduleTelegraphedStrike(enemy.pos, 6.2, Math.round(dmg * 0.85), color, 0.82);
          }
          this.hooks.onWaveBanner(`${enemy.duelistDef?.name ?? enemy.def.name}`, `Casts ${mDef?.name ?? magicId}!`);
        },
        onBurnDamage: (enemy, dmg) => {
          this.emitDamageNumber(new THREE.Vector3(enemy.pos.x, 2.4 * enemy.def.scale, enemy.pos.z), dmg, false, false, '#fb923c');
        },
        onDeathComplete: (enemy) => this.handleEnemyKilled(enemy),
      }, this.arena.colliders, this.player.invisTimer > 0);

      this.arena.update(dt, this.player.pos, (dmg, pos) => {
        if (this.player.takeDamage(dmg, pos)) {
          this.audio.playPlayerHurt();
          this.addShake(0.3);
          this.emitDamageNumber(new THREE.Vector3(this.player.pos.x, 2.7, this.player.pos.z), dmg, false, true, '#f97316');
          if (this.player.dead) this.handlePlayerDefeat();
        }
      });

      this.loot.update(dt, this.player.pos, GAME_CONFIG.playerBaseStats.pickupRadius, (n) => this.recordLoot(n));

      // Wave progression (skip when inside a 1v1 NPC duel)
      if (!this.activeDuelist && this.enemies.getAliveCount() === 0 && !this.bossDefeatedInRun) {
        this.waveTransitionTimer += dt;
        if (this.waveTransitionTimer >= 1.15) {
          this.waveTransitionTimer = 0;
          if (this.waveIndex + 1 < this.currentLevel.waves.length) {
            this.waveIndex += 1;
            this.spawnWave(this.waveIndex);
          } else if (!this.bossSpawned) {
            this.spawnBoss();
          }
        }
      }
    }

    if (!(this.mode === 'combat' && this.uiBlocked)) {
      this.updateProjectiles(dt);
      this.updatePendingStrikes(dt);
    }
    this.cloudGroup.rotation.y += rawDt * 0.018;
    const pAttr = this.ambientPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    const fallDir = this.currentLevel?.theme === 'cavern' ? -1.4 : this.currentLevel?.theme === 'volcano' ? 1.5 : 0.4;
    for (let i = 0; i < pAttr.count; i++) {
      let y = pAttr.getY(i) + fallDir * this.ambientVel[i] * rawDt;
      if (y > 16) y = 0.8;
      if (y < 0.6) y = 15.5;
      pAttr.setY(i, y);
    }
    pAttr.needsUpdate = true;

    // Update floating 3D companion pet following player's right shoulder
    if (this.petRig && (this.mode === 'lobby' || this.mode === 'combat')) {
      this.petTime += rawDt;
      const sideX = Math.cos(this.player.yaw) * 1.65 - Math.sin(this.player.yaw) * 0.65;
      const sideZ = -Math.sin(this.player.yaw) * 1.65 - Math.cos(this.player.yaw) * 0.65;
      const desiredPet = new THREE.Vector3(
        this.player.pos.x + sideX,
        this.player.pos.y + 1.95 + Math.sin(this.petTime * 3.1) * 0.22,
        this.player.pos.z + sideZ
      );
      this.petRig.root.position.lerp(desiredPet, Math.min(1, 7.5 * rawDt));
      this.petRig.root.rotation.y = this.player.yaw;
      this.petRig.root.visible = this.player.invisTimer <= 0 || Math.floor(this.petTime * 12) % 2 === 0;
      updatePetRig(this.petRig, this.petTime);
    }

    this.vfx.update(dt);
    this.updateCamera(rawDt);

    this.renderer.render(this.scene, this.camera);

    this.hudAccum += rawDt;
    if (this.hudAccum >= 0.08) {
      this.hudAccum = 0;
      this.emitHUD();
    }
  };

  private emitHUD(): void {
    const eqW = this.economy.getEquippedWeapon().def;
    const eqM = this.economy.getEquippedMagic();
    const boss = this.enemies.getActiveBoss();
    this.hooks.onHUDUpdate({
      mode: this.mode,
      hp: Math.ceil(this.player.hp),
      maxHp: this.player.maxHp,
      coins: this.save.data.coins,
      weaponName: eqW.name,
      weaponRarity: eqW.rarity,
      magicName: eqM?.def.name ?? null,
      magicIcon: eqM?.def.icon ?? null,
      magicCooldown: this.player.magicCooldown,
      magicMaxCooldown: this.player.magicMaxCooldown,
      heavyCooldown: this.player.heavyCooldown,
      heavyMaxCooldown: GAME_CONFIG.combat.heavyCooldown,
      dodgeCooldown: this.player.dodgeCooldown,
      dodgeMaxCooldown: GAME_CONFIG.playerBaseStats.dodgeCooldown * this.player.cooldownMult,
      petName: this.economy.getEquippedPet()?.name ?? null,
      petHasActive: Boolean(this.economy.getEquippedPet() && this.economy.getEquippedPet()!.activeType !== 'none'),
      petCooldown: this.player.petCooldown,
      petMaxCooldown: this.player.petMaxCooldown,
      petInvis: this.player.invisTimer > 0,
      comboStep: this.player.comboStep,
      levelId: this.currentLevel?.id ?? 0,
      levelName: this.activeDuelist ? `Duel: ${this.activeDuelist.name}` : this.currentLevel?.name ?? 'Soulforge Village',
      waveIndex: this.waveIndex + 1,
      totalWaves: this.currentLevel?.waves.length ?? 0,
      enemiesRemaining: this.enemies.getAliveCount(),
      bossName: boss?.def.name ?? null,
      bossHp: boss ? Math.ceil(boss.hp) : 0,
      bossMaxHp: boss?.maxHp ?? 1,
      bossPhase: boss?.phase ?? 1,
      nearbyNPC: this.nearbyNPC
        ? (() => {
            const d = getDuelistByNPC(this.nearbyNPC.id);
            return {
              id: this.nearbyNPC.id,
              name: this.nearbyNPC.name,
              role: this.nearbyNPC.role,
              icon: this.nearbyNPC.icon,
              duelDifficulty: d?.difficulty,
              duelId: d?.id,
            };
          })()
        : null,
      nearbyVillager: this.nearbyVillager
        ? { id: this.nearbyVillager.id, name: this.nearbyVillager.name, difficulty: this.nearbyVillager.difficulty }
        : null,
      lockedTargetName: this.lockedTarget && this.lockedTarget.state !== 'dead' ? this.lockedTarget.def.name : null,
      walkthrough:
        this.mode === 'lobby' && this.walkthroughActive && this.walkthroughStops[this.walkthroughIndex]
          ? (() => {
              const st = this.walkthroughStops[this.walkthroughIndex];
              return {
                step: this.walkthroughIndex + 1,
                total: this.walkthroughStops.length,
                title: st.title,
                role: st.role,
                desc: st.desc,
                accent: st.accent,
                dist: Math.max(0, Math.round(Math.hypot(this.player.pos.x - st.pos.x, this.player.pos.z - st.pos.z))),
              };
            })()
          : null,
    });
  }

  private handleResize = (): void => {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  };

  dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    this.input.dispose();
    this.audio.dispose();
    this.renderer.dispose();
  }
}
