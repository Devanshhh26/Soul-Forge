import type { SaveManager } from '../core/SaveManager';
import { COSMETICS, ECONOMY_CONFIG, GEAR, MAGIC_ABILITIES, PETS, getCosmetic, getEnemyDef, getGear, getMagic, getMaterial, getPet, getRecipe, getWeapon } from '../data/database';
import type { CosmeticDef, GearDef, MagicDef, OwnedWeapon, PetDef, RecipeDef, WeaponDef } from '../types';

export interface ActionResult {
  ok: boolean;
  message: string;
  weapon?: OwnedWeapon;
  coinsDelta?: number;
}

export class EconomySystem {
  constructor(private save: SaveManager) {}

  getEquippedWeapon(): { owned: OwnedWeapon; def: WeaponDef } {
    const owned =
      this.save.data.weapons.find((w) => w.uid === this.save.data.equippedWeaponUid) ??
      this.save.data.weapons[0];
    return { owned, def: getWeapon(owned.defId) };
  }

  getEquippedMagic(): { def: MagicDef; level: number; damage: number } | null {
    const id = this.save.data.equippedMagicId;
    if (!id) return null;
    const level = this.save.data.unlockedMagic[id];
    const def = getMagic(id);
    if (!def || !level) return null;
    return {
      def,
      level,
      damage: def.damage + (level - 1) * def.upgradeDamagePerLevel,
    };
  }

  getMaterialQty(materialId: string): number {
    return this.save.data.materials[materialId] ?? 0;
  }

  addMaterial(materialId: string, qty: number): void {
    if (qty <= 0) return;
    this.save.data.materials[materialId] = (this.save.data.materials[materialId] ?? 0) + Math.floor(qty);
    this.save.scheduleSave();
  }

  canCraft(recipe: RecipeDef): { ok: boolean; missing: string[] } {
    const missing: string[] = [];
    for (const ing of recipe.ingredients) {
      const owned = this.getMaterialQty(ing.materialId);
      if (owned < ing.qty) {
        const mat = getMaterial(ing.materialId);
        missing.push(`${mat.name} (${owned}/${ing.qty})`);
      }
    }
    return { ok: missing.length === 0, missing };
  }

  forgeWeapon(recipeId: string): ActionResult {
    const recipe = getRecipe(recipeId);
    if (!recipe) return { ok: false, message: 'Unknown crafting recipe.' };

    const check = this.canCraft(recipe);
    if (!check.ok) {
      return { ok: false, message: `Missing: ${check.missing.join(', ')}` };
    }

    for (const ing of recipe.ingredients) {
      const next = this.getMaterialQty(ing.materialId) - ing.qty;
      if (next <= 0) {
        delete this.save.data.materials[ing.materialId];
      } else {
        this.save.data.materials[ing.materialId] = next;
      }
    }

    const def = getWeapon(recipe.weaponId);
    const uid = `w_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const owned: OwnedWeapon = { uid, defId: def.id };
    this.save.data.weapons.push(owned);
    this.save.data.stats.weaponsForged += 1;
    this.save.scheduleSave();

    return { ok: true, message: `Forged ${def.name}!`, weapon: owned };
  }

  equipWeapon(uid: string): ActionResult {
    const owned = this.save.data.weapons.find((w) => w.uid === uid);
    if (!owned) return { ok: false, message: 'Weapon not found in inventory.' };
    this.save.data.equippedWeaponUid = uid;
    this.save.scheduleSave();
    return { ok: true, message: `Equipped ${getWeapon(owned.defId).name}.`, weapon: owned };
  }

  sellWeapon(uid: string): ActionResult {
    const idx = this.save.data.weapons.findIndex((w) => w.uid === uid);
    if (idx === -1) return { ok: false, message: 'Weapon not found.' };
    if (uid === this.save.data.equippedWeaponUid) {
      return { ok: false, message: 'Unequip or equip another sword before selling.' };
    }
    if (this.save.data.weapons.length <= 1) {
      return { ok: false, message: 'You must keep at least one sword.' };
    }

    const [removed] = this.save.data.weapons.splice(idx, 1);
    const def = getWeapon(removed.defId);
    this.save.data.coins += def.sellPrice;
    this.save.data.stats.weaponsSold += 1;
    this.save.data.stats.coinsEarned += def.sellPrice;
    this.save.scheduleSave();

    return {
      ok: true,
      message: `Sold ${def.name} for ${def.sellPrice} coins.`,
      coinsDelta: def.sellPrice,
    };
  }

  buyWeapon(defId: string): ActionResult {
    if (!ECONOMY_CONFIG.weaponMerchantStock.includes(defId)) {
      return { ok: false, message: 'This weapon is not for sale.' };
    }
    const def = getWeapon(defId);
    if (!def.buyPrice) return { ok: false, message: 'Not purchasable.' };
    if (this.save.data.coins < def.buyPrice) {
      return { ok: false, message: `Need ${def.buyPrice} coins (have ${this.save.data.coins}).` };
    }
    this.save.data.coins -= def.buyPrice;
    const uid = `w_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const owned: OwnedWeapon = { uid, defId: def.id };
    this.save.data.weapons.push(owned);
    this.save.scheduleSave();
    return { ok: true, message: `Purchased ${def.name}.`, weapon: owned, coinsDelta: -def.buyPrice };
  }

  buyMaterial(materialId: string, qty = 1): ActionResult {
    if (!ECONOMY_CONFIG.materialBuyEnabled.includes(materialId)) {
      return { ok: false, message: 'This rare material can only be looted from combat!' };
    }
    const mat = getMaterial(materialId);
    if (!mat.buyPrice) return { ok: false, message: 'Not available to buy.' };
    const totalCost = mat.buyPrice * qty;
    if (this.save.data.coins < totalCost) {
      return { ok: false, message: `Need ${totalCost} coins (have ${this.save.data.coins}).` };
    }
    this.save.data.coins -= totalCost;
    this.addMaterial(materialId, qty);
    this.save.scheduleSave();
    return { ok: true, message: `Bought ${qty}× ${mat.name}.`, coinsDelta: -totalCost };
  }

  sellMaterial(materialId: string, qty = 1): ActionResult {
    const owned = this.getMaterialQty(materialId);
    if (owned < qty || qty <= 0) {
      return { ok: false, message: 'Not enough material to sell.' };
    }
    const mat = getMaterial(materialId);
    const total = mat.sellPrice * qty;
    const next = owned - qty;
    if (next <= 0) delete this.save.data.materials[materialId];
    else this.save.data.materials[materialId] = next;
    this.save.data.coins += total;
    this.save.data.stats.coinsEarned += total;
    this.save.scheduleSave();
    return { ok: true, message: `Sold ${qty}× ${mat.name} for ${total} coins.`, coinsDelta: total };
  }

  getTotalMaterialsSellValue(): { count: number; totalCoins: number } {
    let count = 0;
    let totalCoins = 0;
    for (const [id, qty] of Object.entries(this.save.data.materials)) {
      if (qty <= 0) continue;
      count += qty;
      totalCoins += getMaterial(id).sellPrice * qty;
    }
    return { count, totalCoins };
  }

  sellAllMaterials(): ActionResult {
    const { count, totalCoins } = this.getTotalMaterialsSellValue();
    if (count <= 0) {
      return { ok: false, message: 'No materials to sell.' };
    }
    this.save.data.materials = {};
    this.save.data.coins += totalCoins;
    this.save.data.stats.coinsEarned += totalCoins;
    this.save.scheduleSave();
    return {
      ok: true,
      message: `Sold all ${count} materials for ${totalCoins} coins!`,
      coinsDelta: totalCoins,
    };
  }

  checkMagicUnlock(def: MagicDef): { unlocked: boolean; reason: string } {
    if (def.requiredLevel && this.save.data.unlockedLevel < def.requiredLevel) {
      return { unlocked: false, reason: `Unlock Level ${def.requiredLevel} first` };
    }
    if (def.requiredBoss && !this.save.data.completedBosses.includes(def.requiredBoss)) {
      const bossName = getEnemyDef(def.requiredBoss).name;
      return { unlocked: false, reason: `Defeat ${bossName}` };
    }
    return { unlocked: true, reason: '' };
  }

  buyMagic(magicId: string): ActionResult {
    const def = getMagic(magicId);
    if (!def) return { ok: false, message: 'Unknown magic ability.' };
    if (this.save.data.unlockedMagic[magicId]) {
      return { ok: false, message: `${def.name} is already unlocked.` };
    }
    const req = this.checkMagicUnlock(def);
    if (!req.unlocked) {
      return { ok: false, message: `Locked: ${req.reason}!` };
    }
    if (this.save.data.coins < def.price) {
      return { ok: false, message: `Need ${def.price} coins. Forge & sell swords to earn coins!` };
    }
    this.save.data.coins -= def.price;
    this.save.data.unlockedMagic[magicId] = 1;
    if (!this.save.data.equippedMagicId) {
      this.save.data.equippedMagicId = magicId;
    }
    this.save.scheduleSave();
    return { ok: true, message: `Unlocked ${def.name}!`, coinsDelta: -def.price };
  }

  upgradeMagic(magicId: string): ActionResult {
    const def = getMagic(magicId);
    if (!def) return { ok: false, message: 'Unknown magic ability.' };
    const currentLvl = this.save.data.unlockedMagic[magicId];
    if (!currentLvl) return { ok: false, message: 'Unlock this ability first.' };
    if (currentLvl >= def.maxLevel) return { ok: false, message: `${def.name} is already max level!` };
    const cost = this.getMagicUpgradeCost(def, currentLvl);
    if (this.save.data.coins < cost) {
      return { ok: false, message: `Need ${cost} coins to upgrade.` };
    }
    this.save.data.coins -= cost;
    this.save.data.unlockedMagic[magicId] = currentLvl + 1;
    this.save.scheduleSave();
    return { ok: true, message: `Upgraded ${def.name} to Lv.${currentLvl + 1}!`, coinsDelta: -cost };
  }

  getMagicUpgradeCost(def: MagicDef, currentLevel: number): number {
    return Math.round(def.upgradeBaseCost * Math.pow(1.45, currentLevel - 1));
  }

  equipMagic(magicId: string): ActionResult {
    if (!this.save.data.unlockedMagic[magicId]) {
      return { ok: false, message: 'Purchase this ability first.' };
    }
    this.save.data.equippedMagicId = magicId;
    this.save.scheduleSave();
    return { ok: true, message: `Equipped ${getMagic(magicId)?.name ?? magicId}.` };
  }

  getAllMagic(): MagicDef[] {
    return MAGIC_ABILITIES;
  }

  getAllCosmetics(): CosmeticDef[] {
    return COSMETICS;
  }

  ownsCosmetic(id: string): boolean {
    return this.save.data.ownedCosmetics.includes(id);
  }

  buyCosmetic(id: string): ActionResult {
    const def = getCosmetic(id);
    if (!def) return { ok: false, message: 'Unknown cosmetic item.' };
    if (this.ownsCosmetic(id)) return { ok: false, message: `You already own ${def.name}.` };
    if (this.save.data.coins < def.price) {
      return { ok: false, message: `Need ${def.price} coins (have ${this.save.data.coins}).` };
    }
    this.save.data.coins -= def.price;
    this.save.data.ownedCosmetics.push(id);
    this.save.data.equippedCosmetics[def.slot] = id;
    this.save.scheduleSave();
    return { ok: true, message: `Unlocked & equipped ${def.name}!`, coinsDelta: -def.price };
  }

  equipCosmetic(id: string): ActionResult {
    const def = getCosmetic(id);
    if (!def) return { ok: false, message: 'Unknown cosmetic item.' };
    if (!this.ownsCosmetic(id)) return { ok: false, message: 'Purchase this item first.' };
    this.save.data.equippedCosmetics[def.slot] = id;
    this.save.scheduleSave();
    return { ok: true, message: `Equipped ${def.name}!` };
  }

  getAllGear(): GearDef[] {
    return GEAR;
  }

  ownsGear(id: string): boolean {
    return this.save.data.ownedGear.includes(id);
  }

  canCraftGear(def: GearDef): { ok: boolean; missing: string[] } {
    const missing: string[] = [];
    for (const ing of def.ingredients) {
      const have = this.getMaterialQty(ing.materialId);
      if (have < ing.qty) {
        missing.push(`${getMaterial(ing.materialId).name} (${have}/${ing.qty})`);
      }
    }
    return { ok: missing.length === 0, missing };
  }

  buyGear(id: string): ActionResult {
    const def = getGear(id);
    if (!def || !def.buyPrice) return { ok: false, message: 'This gear can only be forged!' };
    if (this.ownsGear(id)) return { ok: false, message: `You already own ${def.name}.` };
    if (this.save.data.coins < def.buyPrice) {
      return { ok: false, message: `Need ${def.buyPrice} coins (have ${this.save.data.coins}).` };
    }
    this.save.data.coins -= def.buyPrice;
    this.save.data.ownedGear.push(id);
    this.save.data.equippedGear[def.slot] = id;
    this.save.scheduleSave();
    return { ok: true, message: `Bought & equipped ${def.name} (-${Math.round(def.damageReduction * 100)}% DMG)!`, coinsDelta: -def.buyPrice };
  }

  forgeGear(id: string): ActionResult {
    const def = getGear(id);
    if (!def) return { ok: false, message: 'Unknown gear item.' };
    if (this.ownsGear(id)) return { ok: false, message: `You already own ${def.name}.` };
    const check = this.canCraftGear(def);
    if (!check.ok) return { ok: false, message: `Missing: ${check.missing.join(', ')}` };
    for (const ing of def.ingredients) {
      const next = this.getMaterialQty(ing.materialId) - ing.qty;
      if (next <= 0) delete this.save.data.materials[ing.materialId];
      else this.save.data.materials[ing.materialId] = next;
    }
    this.save.data.ownedGear.push(id);
    this.save.data.equippedGear[def.slot] = id;
    this.save.scheduleSave();
    return { ok: true, message: `Forged & equipped ${def.name} (-${Math.round(def.damageReduction * 100)}% DMG)!` };
  }

  equipGear(id: string): ActionResult {
    const def = getGear(id);
    if (!def) return { ok: false, message: 'Unknown gear.' };
    if (!this.ownsGear(id)) return { ok: false, message: 'Buy or forge this gear first.' };
    this.save.data.equippedGear[def.slot] = id;
    this.save.scheduleSave();
    return { ok: true, message: `Equipped ${def.name}.` };
  }

  getDamageReduction(): number {
    const eq = this.save.data.equippedGear;
    let total = 0;
    if (eq.armor) total += getGear(eq.armor)?.damageReduction ?? 0;
    if (eq.knee_pads) total += getGear(eq.knee_pads)?.damageReduction ?? 0;
    if (eq.hand_guards) total += getGear(eq.hand_guards)?.damageReduction ?? 0;
    const pet = this.getEquippedPet();
    if (pet?.extraDef) total += pet.extraDef;
    return Math.min(0.78, total);
  }

  getAllPets(): PetDef[] {
    return PETS;
  }

  getEquippedPet(): PetDef | null {
    const id = this.save.data.equippedPetId;
    return id ? (getPet(id) ?? null) : null;
  }

  ownsPet(id: string): boolean {
    return this.save.data.ownedPets.includes(id);
  }

  buyPet(id: string): ActionResult {
    const def = getPet(id);
    if (!def) return { ok: false, message: 'Unknown pet.' };
    if (this.ownsPet(id)) return { ok: false, message: `You already own ${def.name}.` };
    if (this.save.data.coins < def.price) {
      return { ok: false, message: `Need ${def.price} coins (have ${this.save.data.coins}).` };
    }
    this.save.data.coins -= def.price;
    this.save.data.ownedPets.push(id);
    this.save.data.equippedPetId = id;
    this.save.scheduleSave();
    return { ok: true, message: `Adopted & equipped ${def.name}!`, coinsDelta: -def.price };
  }

  equipPet(id: string | null): ActionResult {
    if (id === null) {
      this.save.data.equippedPetId = null;
      this.save.scheduleSave();
      return { ok: true, message: 'Pet dismissed.' };
    }
    const def = getPet(id);
    if (!def || !this.ownsPet(id)) return { ok: false, message: 'Adopt this pet first.' };
    this.save.data.equippedPetId = id;
    this.save.scheduleSave();
    return { ok: true, message: `${def.name} is now following you!` };
  }
}
