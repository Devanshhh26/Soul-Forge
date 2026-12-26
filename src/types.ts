export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';

export type ElementType = 'physical' | 'fire' | 'ice' | 'lightning' | 'wind' | 'earth' | 'shadow' | 'celestial';

export type GraphicsQuality = 'low' | 'medium' | 'high';

export type GameMode = 'loading' | 'menu' | 'lobby' | 'combat' | 'victory' | 'defeat';

export type NPCId = 'blacksmith' | 'weapon_merchant' | 'magic_merchant' | 'material_merchant' | 'level_guide' | 'pet_shop';

export type WeaponPassive =
  | 'none'
  | 'swift_edge'
  | 'chill_bite'
  | 'ember_burn'
  | 'shadow_rend'
  | 'celestial_surge'
  | 'thunder_arc'
  | 'titan_cleave';

export interface MaterialDef {
  id: string;
  name: string;
  rarity: Rarity;
  description: string;
  color: string;
  sellPrice: number;
  buyPrice?: number;
}

export interface WeaponDef {
  id: string;
  name: string;
  rarity: Rarity;
  damage: number;
  attackSpeed: number; // multiplier around 1.0
  critChance: number; // 0..1
  range: number;
  element: ElementType;
  passive: WeaponPassive;
  passiveLabel: string;
  description: string;
  sellPrice: number;
  buyPrice?: number;
  bladeColor: string;
  glowColor: string;
  guardColor: string;
  handleColor: string;
  bladeLength: number;
  bladeWidth: number;
  isKatana?: boolean;
}

export interface OwnedWeapon {
  uid: string;
  defId: string;
}

export interface RecipeDef {
  id: string;
  weaponId: string;
  ingredients: Array<{ materialId: string; qty: number }>;
  craftHint: string;
}

export interface MagicDef {
  id: string;
  name: string;
  element: ElementType;
  icon: string;
  description: string;
  price: number;
  damage: number;
  cooldown: number;
  range: number;
  aoeRadius: number;
  color: string;
  accentColor: string;
  upgradeBaseCost: number;
  upgradeDamagePerLevel: number;
  maxLevel: number;
  requiredLevel?: number;
  requiredBoss?: string;
}

export type EnemyArchetype = 'swordsman' | 'assassin' | 'brute' | 'ranged' | 'elite' | 'boss';

export interface LootEntry {
  materialId: string;
  min: number;
  max: number;
  chance: number;
}

export interface EnemyDef {
  id: string;
  name: string;
  archetype: EnemyArchetype;
  maxHp: number;
  damage: number;
  moveSpeed: number;
  attackRange: number;
  attackCooldown: number;
  telegraphTime: number;
  detectRadius: number;
  scale: number;
  bodyColor: string;
  accentColor: string;
  weaponColor: string;
  element: ElementType;
  iceResist?: number;
  fireResist?: number;
  loot: LootEntry[];
  isBoss?: boolean;
  magicIds?: string[];
  magicCooldown?: number;
}

export interface WaveSpawn {
  enemyId: string;
  count: number;
}

export interface LevelDef {
  id: number;
  name: string;
  theme: 'forest' | 'outpost' | 'cavern' | 'volcano' | 'fortress' | 'storm' | 'abyss' | 'astral';
  description: string;
  difficulty: string;
  recommendedPower: number;
  arenaRadius: number;
  skyTop: string;
  skyBottom: string;
  groundColor: string;
  groundAccent: string;
  fogColor: string;
  fogDensity: number;
  propColor: string;
  propAccent: string;
  waves: WaveSpawn[][];
  bossId: string;
  hazard?: 'lava_vents' | 'ice_patches' | 'none';
  enemyHpMult: number;
  enemyDmgMult: number;
  guaranteedReward: Array<{ materialId: string; qty: number }>;
}

export interface EconomyConfig {
  rarityColors: Record<Rarity, string>;
  rarityLabels: Record<Rarity, string>;
  materialBuyEnabled: string[];
  weaponMerchantStock: string[];
}

export interface GameSettings {
  sfxVolume: number;
  musicVolume: number;
  quality: GraphicsQuality;
  cameraSensitivity: number;
  screenShake: boolean;
  performanceMode: boolean;
}

export interface PlayerStatsRecord {
  enemiesDefeated: number;
  bossesDefeated: number;
  weaponsForged: number;
  weaponsSold: number;
  coinsEarned: number;
  damageDealt: number;
  magicCasts: number;
}

export type CosmeticSlot = 'hat' | 'cape' | 'outfit' | 'pants';

export interface CosmeticDef {
  id: string;
  slot: CosmeticSlot;
  name: string;
  rarity: Rarity;
  price: number;
  description: string;
  primaryColor: string;
  accentColor: string;
}

export interface EquippedCosmetics {
  hat: string;
  cape: string;
  outfit: string;
  pants: string;
}

export interface DuelistDef {
  id: string;
  npcId?: NPCId;
  name: string;
  title: string;
  difficulty: 'Easy' | 'Normal' | 'Hard' | 'Master' | 'Mythic';
  recommendedPower: number;
  weaponId: string;
  magicIds: string[];
  maxHp: number;
  damage: number;
  moveSpeed: number;
  attackCooldown: number;
  magicCooldown: number;
  bodyColor: string;
  accentColor: string;
  hairColor: string;
  arenaLevelId: number;
  rewards: Array<{ materialId: string; qty: number }>;
}

export type GearSlot = 'armor' | 'knee_pads' | 'hand_guards';

export interface GearDef {
  id: string;
  slot: GearSlot;
  name: string;
  rarity: Rarity;
  damageReduction: number; // 0.04..0.36
  description: string;
  buyPrice?: number;
  sellPrice: number;
  ingredients: Array<{ materialId: string; qty: number }>;
  primaryColor: string;
  accentColor: string;
}

export interface EquippedGear {
  armor: string | null;
  knee_pads: string | null;
  hand_guards: string | null;
}

export type PetActiveType = 'none' | 'invisibility' | 'howl_heal' | 'starbreath';

export interface PetDef {
  id: string;
  name: string;
  rarity: Rarity;
  price: number;
  description: string;
  abilityLabel: string;
  speedMult?: number; // e.g. 1.24 for +24%
  jumpMult?: number; // e.g. 1.38 for +38%
  damageMult?: number; // e.g. 1.22 for +22%
  extraDef?: number; // e.g. 0.15 for +15%
  bonusMaxHp?: number; // e.g. 40
  cooldownMult?: number; // e.g. 0.75 for -25% cooldowns
  activeType: PetActiveType;
  activeCooldown?: number;
  activeDuration?: number;
  primaryColor: string;
  accentColor: string;
}

export interface SaveData {
  version: number;
  coins: number;
  unlockedLevel: number;
  completedLevels: number[];
  completedBosses: string[];
  materials: Record<string, number>;
  weapons: OwnedWeapon[];
  equippedWeaponUid: string;
  unlockedMagic: Record<string, number>; // magicId -> level (1+)
  equippedMagicId: string | null;
  ownedCosmetics: string[];
  equippedCosmetics: EquippedCosmetics;
  ownedGear: string[];
  equippedGear: EquippedGear;
  ownedPets: string[];
  equippedPetId: string | null;
  hasSeenTutorial: boolean;
  hasCompletedWalkthrough: boolean;
  duelWins: Record<string, number>;
  settings: GameSettings;
  stats: PlayerStatsRecord;
}

export interface FloatingDamageEvent {
  x: number;
  y: number;
  value: number | string;
  isCrit?: boolean;
  isHeal?: boolean;
  isPlayer?: boolean;
  color?: string;
}

export interface LootNotification {
  materialId: string;
  name: string;
  rarity: Rarity;
  qty: number;
}

export interface CombatSummary {
  levelId: number;
  levelName: string;
  victory: boolean;
  enemiesDefeated: number;
  bossDefeated: boolean;
  bossName: string;
  materialsGained: Record<string, number>;
  nextLevelUnlocked: number | null;
  elapsedSeconds: number;
  canRevive?: boolean;
}

export const RARITY_ORDER: Record<Rarity, number> = {
  common: 0,
  uncommon: 1,
  rare: 2,
  epic: 3,
  legendary: 4,
};
