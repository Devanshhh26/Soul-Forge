import { GAME_CONFIG } from '../config';
import type { EquippedCosmetics, EquippedGear, GameSettings, OwnedWeapon, SaveData } from '../types';
import { getCosmetic, getGear, getMagic, getMaterial, getPet, getWeapon } from '../data/database';
import type { PlayablesSDK } from './PlayablesSDK';

export const DEFAULT_COSMETICS: EquippedCosmetics = {
  hat: 'hat_none',
  cape: 'cape_blue',
  outfit: 'outfit_hero',
  pants: 'pants_slate',
};

export function detectDefaultQuality(): GameSettings['quality'] {
  const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  const cores = navigator.hardwareConcurrency || 4;
  if (isTouch && cores <= 4) return 'low';
  if (isTouch) return 'medium';
  return 'high';
}

export function createDefaultSave(): SaveData {
  const starterWeapon: OwnedWeapon = { uid: 'starter_training_blade', defId: 'training_blade' };
  return {
    version: GAME_CONFIG.saveSchemaVersion,
    coins: 0, // Coins are strictly earned by selling forged equipment!
    unlockedLevel: 1,
    completedLevels: [],
    completedBosses: [],
    materials: {
      // Tiny starter crafting pouch so players understand the forge UI immediately,
      // while still needing to enter Level 1 to gather enough for their first Iron Sword.
      iron_ore: 2,
      wood: 1,
    },
    weapons: [starterWeapon],
    equippedWeaponUid: starterWeapon.uid,
    unlockedMagic: {}, // Players start with NO free magic!
    equippedMagicId: null,
    ownedCosmetics: Object.values(DEFAULT_COSMETICS),
    equippedCosmetics: { ...DEFAULT_COSMETICS },
    ownedGear: [],
    equippedGear: { armor: null, knee_pads: null, hand_guards: null },
    ownedPets: [],
    equippedPetId: null,
    hasSeenTutorial: false,
    hasCompletedWalkthrough: false,
    duelWins: {},
    settings: {
      sfxVolume: 0.75,
      musicVolume: 0.4,
      quality: detectDefaultQuality(),
      cameraSensitivity: 1.0,
      screenShake: true,
      performanceMode: false,
    },
    stats: {
      enemiesDefeated: 0,
      bossesDefeated: 0,
      weaponsForged: 0,
      weaponsSold: 0,
      coinsEarned: 0,
      damageDealt: 0,
      magicCasts: 0,
    },
  };
}

function sanitizeSave(raw: unknown): SaveData {
  const fallback = createDefaultSave();
  if (!raw || typeof raw !== 'object') return fallback;
  const d = raw as Partial<SaveData>;

  const coins = Number.isFinite(d.coins) && (d.coins as number) >= 0 ? Math.floor(d.coins as number) : 0;
  const unlockedLevel =
    Number.isFinite(d.unlockedLevel)
      ? Math.max(1, Math.min(GAME_CONFIG.maxLevel, Math.floor(d.unlockedLevel as number)))
      : 1;

  const completedLevels = Array.isArray(d.completedLevels)
    ? Array.from(new Set(d.completedLevels.filter((x) => typeof x === 'number' && x >= 1 && x <= GAME_CONFIG.maxLevel)))
    : [];

  const completedBosses = Array.isArray(d.completedBosses)
    ? Array.from(new Set(d.completedBosses.filter((x): x is string => typeof x === 'string')))
    : [];

  const materials: Record<string, number> = {};
  if (d.materials && typeof d.materials === 'object') {
    for (const [k, v] of Object.entries(d.materials)) {
      if (typeof v === 'number' && Number.isFinite(v) && v > 0 && getMaterial(k).id === k) {
        materials[k] = Math.floor(v);
      }
    }
  }

  let weapons: OwnedWeapon[] = [];
  if (Array.isArray(d.weapons)) {
    const seen = new Set<string>();
    for (const w of d.weapons) {
      if (
        w &&
        typeof w === 'object' &&
        typeof w.uid === 'string' &&
        typeof w.defId === 'string' &&
        !seen.has(w.uid) &&
        getWeapon(w.defId).id === w.defId
      ) {
        seen.add(w.uid);
        weapons.push({ uid: w.uid, defId: w.defId });
      }
    }
  }
  if (weapons.length === 0) {
    weapons = fallback.weapons;
  }

  const equippedWeaponUid = weapons.some((w) => w.uid === d.equippedWeaponUid)
    ? (d.equippedWeaponUid as string)
    : weapons[0].uid;

  const unlockedMagic: Record<string, number> = {};
  if (d.unlockedMagic && typeof d.unlockedMagic === 'object') {
    for (const [k, v] of Object.entries(d.unlockedMagic)) {
      const def = getMagic(k);
      if (def && typeof v === 'number' && Number.isFinite(v) && v >= 1) {
        unlockedMagic[k] = Math.min(def.maxLevel, Math.floor(v));
      }
    }
  }

  const equippedMagicId =
    typeof d.equippedMagicId === 'string' && unlockedMagic[d.equippedMagicId]
      ? d.equippedMagicId
      : Object.keys(unlockedMagic)[0] ?? null;

  const baseOwned = new Set(Object.values(DEFAULT_COSMETICS));
  if (Array.isArray(d.ownedCosmetics)) {
    for (const id of d.ownedCosmetics) {
      if (typeof id === 'string' && getCosmetic(id)) baseOwned.add(id);
    }
  }
  const eqCos = (d.equippedCosmetics ?? {}) as Partial<EquippedCosmetics>;
  const equippedCosmetics: EquippedCosmetics = {
    hat: typeof eqCos.hat === 'string' && baseOwned.has(eqCos.hat) ? eqCos.hat : DEFAULT_COSMETICS.hat,
    cape: typeof eqCos.cape === 'string' && baseOwned.has(eqCos.cape) ? eqCos.cape : DEFAULT_COSMETICS.cape,
    outfit: typeof eqCos.outfit === 'string' && baseOwned.has(eqCos.outfit) ? eqCos.outfit : DEFAULT_COSMETICS.outfit,
    pants: typeof eqCos.pants === 'string' && baseOwned.has(eqCos.pants) ? eqCos.pants : DEFAULT_COSMETICS.pants,
  };

  const ownedGearSet = new Set<string>();
  if (Array.isArray(d.ownedGear)) {
    for (const id of d.ownedGear) {
      if (typeof id === 'string' && getGear(id)) ownedGearSet.add(id);
    }
  }
  const eqG = (d.equippedGear ?? {}) as Partial<EquippedGear>;
  const equippedGear: EquippedGear = {
    armor: typeof eqG.armor === 'string' && ownedGearSet.has(eqG.armor) ? eqG.armor : null,
    knee_pads: typeof eqG.knee_pads === 'string' && ownedGearSet.has(eqG.knee_pads) ? eqG.knee_pads : null,
    hand_guards: typeof eqG.hand_guards === 'string' && ownedGearSet.has(eqG.hand_guards) ? eqG.hand_guards : null,
  };

  const ownedPetsSet = new Set<string>();
  if (Array.isArray(d.ownedPets)) {
    for (const id of d.ownedPets) {
      if (typeof id === 'string' && getPet(id)) ownedPetsSet.add(id);
    }
  }
  const equippedPetId =
    typeof d.equippedPetId === 'string' && ownedPetsSet.has(d.equippedPetId)
      ? d.equippedPetId
      : null;

  const duelWins: Record<string, number> = {};
  if (d.duelWins && typeof d.duelWins === 'object') {
    for (const [k, v] of Object.entries(d.duelWins)) {
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
        duelWins[k] = Math.floor(v);
      }
    }
  }

  const s = (d.settings ?? {}) as Partial<GameSettings>;
  const settings: GameSettings = {
    sfxVolume: typeof s.sfxVolume === 'number' ? Math.max(0, Math.min(1, s.sfxVolume)) : fallback.settings.sfxVolume,
    musicVolume: typeof s.musicVolume === 'number' ? Math.max(0, Math.min(1, s.musicVolume)) : fallback.settings.musicVolume,
    quality: s.quality === 'low' || s.quality === 'medium' || s.quality === 'high' ? s.quality : fallback.settings.quality,
    cameraSensitivity:
      typeof s.cameraSensitivity === 'number'
        ? Math.max(0.4, Math.min(2.2, s.cameraSensitivity))
        : fallback.settings.cameraSensitivity,
    screenShake: typeof s.screenShake === 'boolean' ? s.screenShake : true,
    performanceMode: typeof s.performanceMode === 'boolean' ? s.performanceMode : false,
  };

  const st = (d.stats ?? {}) as Partial<SaveData['stats']>;
  const stats = {
    enemiesDefeated: typeof st.enemiesDefeated === 'number' ? Math.max(0, Math.floor(st.enemiesDefeated)) : 0,
    bossesDefeated: typeof st.bossesDefeated === 'number' ? Math.max(0, Math.floor(st.bossesDefeated)) : 0,
    weaponsForged: typeof st.weaponsForged === 'number' ? Math.max(0, Math.floor(st.weaponsForged)) : 0,
    weaponsSold: typeof st.weaponsSold === 'number' ? Math.max(0, Math.floor(st.weaponsSold)) : 0,
    coinsEarned: typeof st.coinsEarned === 'number' ? Math.max(0, Math.floor(st.coinsEarned)) : 0,
    damageDealt: typeof st.damageDealt === 'number' ? Math.max(0, Math.floor(st.damageDealt)) : 0,
    magicCasts: typeof st.magicCasts === 'number' ? Math.max(0, Math.floor(st.magicCasts)) : 0,
  };

  return {
    version: GAME_CONFIG.saveSchemaVersion,
    coins,
    unlockedLevel,
    completedLevels,
    completedBosses,
    materials,
    weapons,
    equippedWeaponUid,
    unlockedMagic,
    equippedMagicId,
    ownedCosmetics: Array.from(baseOwned),
    equippedCosmetics,
    ownedGear: Array.from(ownedGearSet),
    equippedGear,
    ownedPets: Array.from(ownedPetsSet),
    equippedPetId,
    hasSeenTutorial: Boolean(d.hasSeenTutorial),
    hasCompletedWalkthrough: Boolean(d.hasCompletedWalkthrough),
    duelWins,
    settings,
    stats,
  };
}

export class SaveManager {
  data: SaveData;
  private sdk: PlayablesSDK;
  private dirty = false;
  private saveTimer: number | null = null;

  constructor(sdk: PlayablesSDK) {
    this.sdk = sdk;
    this.data = createDefaultSave();
  }

  async load(): Promise<SaveData> {
    let rawStr: string | null = null;

    if (this.sdk.inPlayablesEnv) {
      rawStr = await this.sdk.loadData();
    } else {
      await this.sdk.loadData(); // marks loaded flag
      try {
        rawStr = window.localStorage.getItem(GAME_CONFIG.saveKey);
      } catch {
        rawStr = null;
      }
    }

    if (rawStr) {
      try {
        const parsed = JSON.parse(rawStr);
        this.data = sanitizeSave(parsed);
      } catch {
        this.data = createDefaultSave();
      }
    } else {
      this.data = createDefaultSave();
    }
    return this.data;
  }

  scheduleSave(): void {
    this.dirty = true;
    if (this.saveTimer !== null) return;
    this.saveTimer = window.setTimeout(() => {
      this.saveTimer = null;
      void this.flush();
    }, 350);
  }

  async flush(): Promise<void> {
    if (!this.dirty && this.saveTimer === null) return;
    this.dirty = false;
    if (this.saveTimer !== null) {
      window.clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    const payload = JSON.stringify(this.data);
    if (this.sdk.inPlayablesEnv) {
      await this.sdk.saveData(payload);
    } else {
      try {
        window.localStorage.setItem(GAME_CONFIG.saveKey, payload);
      } catch {
        // storage quota or private mode
      }
    }
  }

  async resetProgress(): Promise<SaveData> {
    const prevSettings = { ...this.data.settings };
    this.data = createDefaultSave();
    this.data.settings = prevSettings;
    this.dirty = true;
    await this.flush();
    return this.data;
  }
}
