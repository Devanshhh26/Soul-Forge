import type {
  CosmeticDef,
  DuelistDef,
  EconomyConfig,
  EnemyDef,
  GearDef,
  LevelDef,
  MagicDef,
  MaterialDef,
  PetDef,
  RecipeDef,
  WeaponDef,
} from '../types';
import economyJson from '../data/economy.json';
import materialsJson from '../data/materials.json';
import weaponsJson from '../data/weapons.json';
import recipesJson from '../data/recipes.json';
import magicJson from '../data/magic.json';
import enemiesJson from '../data/enemies.json';
import levelsJson from '../data/levels.json';
import cosmeticsJson from '../data/cosmetics.json';
import duelistsJson from '../data/duelists.json';
import gearJson from '../data/gear.json';
import petsJson from '../data/pets.json';

export const ECONOMY_CONFIG: EconomyConfig = economyJson as EconomyConfig;
export const MATERIALS: MaterialDef[] = materialsJson as MaterialDef[];
export const WEAPONS: WeaponDef[] = weaponsJson as WeaponDef[];
export const RECIPES: RecipeDef[] = recipesJson as RecipeDef[];
export const MAGIC_ABILITIES: MagicDef[] = magicJson as MagicDef[];
export const ENEMIES: EnemyDef[] = enemiesJson as EnemyDef[];
export const LEVELS: LevelDef[] = levelsJson as LevelDef[];
export const COSMETICS: CosmeticDef[] = cosmeticsJson as CosmeticDef[];
export const DUELISTS: DuelistDef[] = duelistsJson as DuelistDef[];
export const GEAR: GearDef[] = gearJson as GearDef[];
export const PETS: PetDef[] = petsJson as PetDef[];

const materialMap = new Map(MATERIALS.map((m) => [m.id, m]));
const weaponMap = new Map(WEAPONS.map((w) => [w.id, w]));
const recipeMap = new Map(RECIPES.map((r) => [r.id, r]));
const magicMap = new Map(MAGIC_ABILITIES.map((m) => [m.id, m]));
const enemyMap = new Map(ENEMIES.map((e) => [e.id, e]));
const levelMap = new Map(LEVELS.map((l) => [l.id, l]));
const cosmeticMap = new Map(COSMETICS.map((c) => [c.id, c]));
const duelistMap = new Map(DUELISTS.map((d) => [d.id, d]));
const gearMap = new Map(GEAR.map((g) => [g.id, g]));
const petMap = new Map(PETS.map((p) => [p.id, p]));

export function getCosmetic(id: string): CosmeticDef | undefined {
  return cosmeticMap.get(id);
}

export function getGear(id: string): GearDef | undefined {
  return gearMap.get(id);
}

export function getPet(id: string): PetDef | undefined {
  return petMap.get(id);
}

export function getDuelist(id: string): DuelistDef | undefined {
  return duelistMap.get(id);
}

export function getDuelistByNPC(npcId: string): DuelistDef | undefined {
  return DUELISTS.find((d) => d.npcId === npcId);
}

export function getMaterial(id: string): MaterialDef {
  return materialMap.get(id) ?? MATERIALS[0];
}

export function getWeapon(id: string): WeaponDef {
  return weaponMap.get(id) ?? WEAPONS[0];
}

export function getRecipe(id: string): RecipeDef | undefined {
  return recipeMap.get(id);
}

export function getMagic(id: string): MagicDef | undefined {
  return magicMap.get(id);
}

export function getEnemyDef(id: string): EnemyDef {
  return enemyMap.get(id) ?? ENEMIES[0];
}

export function getLevelDef(id: number): LevelDef {
  return levelMap.get(id) ?? LEVELS[0];
}
