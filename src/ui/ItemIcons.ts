import { ECONOMY_CONFIG, getCosmetic, getGear, getMagic, getMaterial, getPet, getWeapon } from '../data/database';
import type { LevelDef } from '../types';

export function getWeaponThumbHTML(weaponId: string): string {
  const w = getWeapon(weaponId);
  const rc = ECONOMY_CONFIG.rarityColors[w.rarity];
  let art = '';

  switch (weaponId) {
    case 'training_blade':
      art = `
        <path d="M19 46 L25 52 L16 58 Z" fill="#38bdf8"/>
        <rect x="20" y="39" width="7" height="12" rx="2" transform="rotate(45 23 45)" fill="#78350f"/>
        <rect x="22" y="31" width="18" height="4.5" rx="2" transform="rotate(45 31 33)" fill="#64748b"/>
        <path d="M29 31 L48 12 L52 10 L50 16 L33 35 Z" fill="#cbd5e1" stroke="#475569" stroke-width="1.5"/>
        <path d="M31 33 L48 15" stroke="#fff" stroke-width="1.8" opacity="0.75"/>
      `;
      break;
    case 'iron_sword':
      art = `
        <rect x="16" y="42" width="6" height="13" rx="2" transform="rotate(45 19 48)" fill="#5c3a21"/>
        <path d="M18 35 L27 29 L33 35 L29 44 L25 38 Z" fill="#475569"/>
        <circle cx="26" cy="37" r="2.6" fill="#38bdf8"/>
        <path d="M27 32 L51 8 L56 12 L33 38 Z" fill="#dbeafe" stroke="#64748b" stroke-width="1.3"/>
        <path d="M31 33 L48 15" stroke="#38bdf8" stroke-width="2.4"/>
      `;
      break;
    case 'silver_blade':
      art = `
        <rect x="13" y="44" width="6" height="13" rx="2" transform="rotate(45 16 50)" fill="#1e3a8a"/>
        <circle cx="23" cy="39" r="6" fill="none" stroke="#e2e8f0" stroke-width="2.8"/>
        <path d="M26 35 Q42 22 52 7 Q54 14 39 29 Q32 35 28 38 Z" fill="#f1f5f9" stroke="#38bdf8" stroke-width="1.2"/>
        <path d="M22 26 L30 22 L27 30 Z" fill="#67e8f9"/>
        <polygon points="44,12 47,9 49,13 46,15" fill="#67e8f9"/>
        <polygon points="36,36 39,34 40,38 37,40" fill="#a5f3fc"/>
      `;
      break;
    case 'fang_cleaver':
      art = `
        <rect x="12" y="45" width="7" height="13" rx="2" transform="rotate(45 15 51)" fill="#451a03"/>
        <path d="M16 36 L26 28 L31 33 L29 44 L22 40 Z" fill="#78350f"/>
        <path d="M24 34 L46 7 L56 15 L36 42 Z" fill="#fef3c7" stroke="#b45309" stroke-width="1.5"/>
        <path d="M29 27 L25 22 L33 22 Z M35 21 L31 15 L39 16 Z M41 14 L38 8 L45 10 Z" fill="#fbbf24"/>
      `;
      break;
    case 'frostblade':
      art = `
        <rect x="13" y="44" width="6" height="13" rx="2" transform="rotate(45 16 50)" fill="#0c4a6e"/>
        <polygon points="18,34 26,30 34,38 26,44" fill="#38bdf8" stroke="#e0f2fe" stroke-width="1.2"/>
        <polygon points="26,35 52,6 56,12 33,40" fill="#7dd3fc" stroke="#e0f2fe" stroke-width="1.5"/>
        <path d="M32 23 L24 19 L30 29 Z M40 28 L49 32 L38 34 Z" fill="#bae6fd"/>
        <polygon points="44,10 47,7 49,11 46,14" fill="#fff"/>
        <circle cx="38" cy="14" r="2" fill="#e0f2fe"/>
      `;
      break;
    case 'flame_katana':
      art = `
        <rect x="13" y="44" width="6" height="13" rx="2" transform="rotate(45 16 50)" fill="#1c1917"/>
        <circle cx="23" cy="39" r="5" fill="#dc2626" stroke="#fde047" stroke-width="1.5"/>
        <path d="M25 36 Q41 24 53 7 Q56 15 41 31 Q33 37 28 40 Z" fill="#f97316" stroke="#7c2d12" stroke-width="1.2"/>
        <path d="M27 36 Q42 24 52 10" stroke="#fef08a" stroke-width="2.4" fill="none"/>
        <path d="M31 24 L27 18 L36 20 Z M39 17 L36 10 L44 13 Z" fill="#fb923c"/>
        <circle cx="48" cy="24" r="2.2" fill="#fde047"/>
      `;
      break;
    case 'storm_reaver':
      art = `
        <rect x="12" y="45" width="6" height="12" rx="2" transform="rotate(45 15 51)" fill="#1e1b4b"/>
        <circle cx="22" cy="40" r="6.5" fill="none" stroke="#3b82f6" stroke-width="3"/>
        <polygon points="24,38 34,26 28,24 41,12 36,10 53,6 42,20 47,22 33,34 38,36 27,42" fill="#fde047" stroke="#eab308" stroke-width="1.2"/>
        <circle cx="46" cy="28" r="2.2" fill="#60a5fa"/>
        <circle cx="26" cy="18" r="2" fill="#fef08a"/>
      `;
      break;
    case 'shadowfang':
      art = `
        <ellipse cx="37" cy="25" rx="14" ry="8" transform="rotate(-45 37 25)" fill="none" stroke="#c084fc" stroke-width="2" opacity="0.8"/>
        <rect x="12" y="45" width="6" height="13" rx="2" transform="rotate(45 15 51)" fill="#09090b"/>
        <path d="M16 34 L25 32 L32 39 L30 48 L22 40 Z" fill="#312e81"/>
        <path d="M25 36 Q33 17 53 7 Q48 25 32 40 Z" fill="#a855f7" stroke="#1e1b4b" stroke-width="1.5"/>
        <circle cx="24" cy="39" r="3.2" fill="#f0abfc"/>
        <circle cx="24" cy="39" r="1.4" fill="#09090b"/>
      `;
      break;
    case 'celestial_edge':
      art = `
        <ellipse cx="39" cy="24" rx="16" ry="7" transform="rotate(-45 39 24)" fill="none" stroke="#fef08a" stroke-width="2.4"/>
        <rect x="12" y="45" width="6" height="13" rx="2" transform="rotate(45 15 51)" fill="#f8fafc"/>
        <path d="M14 29 L26 31 L22 43 L27 37 L35 45 L33 34 L18 22 Z" fill="#fbbf24"/>
        <polygon points="24,33 52,5 56,11 29,40" fill="#fef9c3" stroke="#fbbf24" stroke-width="1.4"/>
        <line x1="27" y1="36" x2="52" y2="9" stroke="#38bdf8" stroke-width="3.2"/>
        <polygon points="48,26 51,23 53,27 50,29" fill="#38bdf8"/>
        <polygon points="24,18 27,15 29,19 26,21" fill="#fde047"/>
      `;
      break;
    case 'tempest_glaive':
      art = `
        <ellipse cx="39" cy="24" rx="14" ry="6" transform="rotate(-45 39 24)" fill="none" stroke="#fde047" stroke-width="2.2"/>
        <line x1="12" y1="52" x2="50" y2="14" stroke="#1e3a8a" stroke-width="4.5"/>
        <polygon points="33,31 53,8 56,15 39,35" fill="#bfdbfe" stroke="#38bdf8" stroke-width="1.5"/>
        <path d="M27 23 L38 22 L31 32 Z M41 37 L42 26 L32 33 Z" fill="#fde047"/>
      `;
      break;
    case 'crimson_reaper':
      art = `
        <rect x="13" y="45" width="6" height="12" rx="2" transform="rotate(45 16 51)" fill="#18181b"/>
        <path d="M24 38 Q36 16 54 12 Q48 28 32 42 Z" fill="#fda4af" stroke="#e11d48" stroke-width="1.6"/>
        <path d="M36 12 Q24 8 18 20 Q28 18 39 19 Z" fill="#e11d48"/>
        <circle cx="24" cy="39" r="3.6" fill="#f43f5e"/>
      `;
      break;
    case 'void_monarch':
      art = `
        <polygon points="37,10 53,24 37,38 21,24" fill="none" stroke="#c084fc" stroke-width="2.2"/>
        <rect x="12" y="45" width="6" height="12" rx="2" transform="rotate(45 15 51)" fill="#09090b"/>
        <polygon points="22,35 49,7 55,14 29,42" fill="#180528" stroke="#a855f7" stroke-width="2"/>
        <line x1="26" y1="36" x2="50" y2="11" stroke="#f43f5e" stroke-width="2.4"/>
      `;
      break;
    case 'solar_phoenix':
      art = `
        <ellipse cx="38" cy="25" rx="16" ry="7" transform="rotate(-45 38 25)" fill="none" stroke="#f97316" stroke-width="2.5"/>
        <path d="M12 28 L27 32 L22 45 L29 38 L37 46 L35 33 L16 20 Z" fill="#f97316"/>
        <polygon points="24,33 52,5 56,12 31,40" fill="#fef08a" stroke="#f59e0b" stroke-width="1.6"/>
        <circle cx="32" cy="32" r="4.5" fill="#fde047"/>
      `;
      break;
    case 'infinity_katana':
      art = `
        <ellipse cx="38" cy="25" rx="18" ry="6" transform="rotate(-45 38 25)" fill="none" stroke="#38bdf8" stroke-width="2.2"/>
        <ellipse cx="38" cy="25" rx="13" ry="6" transform="rotate(45 38 25)" fill="none" stroke="#c084fc" stroke-width="2"/>
        <rect x="12" y="45" width="6" height="13" rx="2" transform="rotate(45 15 51)" fill="#312e81"/>
        <polygon points="24,36 53,5 57,10 29,41" fill="#f0f9ff" stroke="#fde047" stroke-width="1.6"/>
        <line x1="27" y1="36" x2="52" y2="10" stroke="#38bdf8" stroke-width="2.8"/>
      `;
      break;
    default:
      art = `<line x1="16" y1="48" x2="48" y2="14" stroke="${w.bladeColor}" stroke-width="6" stroke-linecap="round"/>`;
  }

  return `
    <div class="item-thumb" style="--thumb-glow:${rc};border-color:${rc}55;">
      <svg viewBox="0 0 64 64" width="46" height="46" aria-hidden="true">${art}</svg>
    </div>
  `;
}

export function getMaterialThumbHTML(materialId: string): string {
  const m = getMaterial(materialId);
  const rc = ECONOMY_CONFIG.rarityColors[m.rarity];
  let art = '';

  switch (materialId) {
    case 'iron_ore':
    case 'silver_ore': {
      const c1 = materialId === 'silver_ore' ? '#e2e8f0' : '#94a3b8';
      const c2 = materialId === 'silver_ore' ? '#94a3b8' : '#475569';
      const glint = materialId === 'silver_ore' ? '#38bdf8' : '#cbd5e1';
      art = `
        <polygon points="14,44 22,22 42,18 52,36 38,48" fill="${c2}" stroke="#1e293b" stroke-width="2"/>
        <polygon points="22,22 36,24 42,18 32,38 14,44" fill="${c1}"/>
        <polygon points="34,26 42,24 44,31 37,33" fill="${glint}"/>
      `;
      break;
    }
    case 'wood':
      art = `
        <rect x="14" y="24" width="36" height="18" rx="6" fill="#92400e" stroke="#451a03" stroke-width="2"/>
        <ellipse cx="46" cy="33" rx="6" ry="9" fill="#d97706" stroke="#451a03" stroke-width="2"/>
        <ellipse cx="46" cy="33" rx="2.5" ry="4" fill="#fde68a"/>
        <line x1="20" y1="30" x2="36" y2="30" stroke="#78350f" stroke-width="2"/>
        <line x1="18" y1="36" x2="38" y2="36" stroke="#78350f" stroke-width="2"/>
      `;
      break;
    case 'leather':
    case 'hardened_leather': {
      const base = materialId === 'hardened_leather' ? '#78350f' : '#b45309';
      const stud = materialId === 'hardened_leather' ? '#cbd5e1' : '#fde68a';
      art = `
        <path d="M16 18 Q32 12 48 18 L46 46 Q32 52 18 46 Z" fill="${base}" stroke="#451a03" stroke-width="2"/>
        <path d="M22 26 Q32 22 42 26" stroke="${stud}" stroke-width="2.5" fill="none"/>
        <circle cx="24" cy="38" r="2.4" fill="${stud}"/>
        <circle cx="40" cy="38" r="2.4" fill="${stud}"/>
      `;
      break;
    }
    case 'stone':
      art = `
        <polygon points="12,42 18,22 36,16 52,26 48,46 26,48" fill="#64748b" stroke="#334155" stroke-width="2"/>
        <polygon points="18,22 36,16 40,30 22,36" fill="#94a3b8"/>
      `;
      break;
    case 'monster_fang':
      art = `
        <path d="M20 48 Q22 22 48 12 Q42 36 28 50 Z" fill="#fef3c7" stroke="#b45309" stroke-width="2"/>
        <path d="M24 46 Q27 30 43 18" stroke="#ffffff" stroke-width="2.4" fill="none"/>
      `;
      break;
    case 'frost_crystal':
      art = `
        <polygon points="32,8 42,24 38,52 26,52 22,24" fill="#38bdf8" stroke="#e0f2fe" stroke-width="2"/>
        <polygon points="16,28 24,20 26,48 16,44" fill="#7dd3fc" stroke="#e0f2fe" stroke-width="1.5"/>
        <polygon points="48,26 40,18 38,48 48,44" fill="#0ea5e9" stroke="#e0f2fe" stroke-width="1.5"/>
      `;
      break;
    case 'flame_essence':
      art = `
        <path d="M32 10 Q48 24 46 38 Q44 52 32 52 Q20 52 18 38 Q16 24 32 10 Z" fill="#f97316" stroke="#7c2d12" stroke-width="1.8"/>
        <path d="M32 22 Q40 30 39 40 Q38 47 32 47 Q26 47 25 40 Q24 30 32 22 Z" fill="#fde047"/>
      `;
      break;
    case 'shadow_fragment':
      art = `
        <polygon points="32,8 48,26 40,54 20,48 16,24" fill="#4c1d95" stroke="#c084fc" stroke-width="2"/>
        <polygon points="32,12 42,28 32,48 22,28" fill="#8b5cf6"/>
        <circle cx="32" cy="30" r="4" fill="#f5d0fe"/>
      `;
      break;
    case 'dragon_scale':
      art = `
        <path d="M32 10 L50 24 L42 50 L22 50 L14 24 Z" fill="#dc2626" stroke="#7f1d1d" stroke-width="2"/>
        <path d="M32 16 L43 26 L37 44 L27 44 L21 26 Z" fill="#ef4444" stroke="#fca5a5" stroke-width="1.5"/>
        <path d="M32 18 L32 44" stroke="#fbbf24" stroke-width="2"/>
      `;
      break;
    case 'lightning_core':
      art = `
        <circle cx="32" cy="32" r="18" fill="#1e3a8a" stroke="#fde047" stroke-width="3"/>
        <polygon points="34,15 24,33 32,33 29,49 41,29 33,29" fill="#fde047"/>
      `;
      break;
    case 'ancient_core':
      art = `
        <circle cx="32" cy="32" r="20" fill="none" stroke="#f59e0b" stroke-width="3" stroke-dasharray="6 4"/>
        <polygon points="32,12 48,32 32,52 16,32" fill="#fbbf24" stroke="#78350f" stroke-width="2"/>
        <circle cx="32" cy="32" r="6" fill="#fef9c3"/>
      `;
      break;
    case 'celestial_shard':
      art = `
        <polygon points="32,6 38,24 56,32 38,40 32,58 26,40 8,32 26,24" fill="#fef08a" stroke="#38bdf8" stroke-width="2.5"/>
        <circle cx="32" cy="32" r="5" fill="#ffffff"/>
      `;
      break;
    case 'tempest_feather':
      art = `
        <path d="M18 50 Q22 18 50 12 Q42 36 22 50 Z" fill="#60a5fa" stroke="#fde047" stroke-width="2"/>
        <line x1="20" y1="48" x2="46" y2="16" stroke="#e0f2fe" stroke-width="2.4"/>
      `;
      break;
    case 'void_heart':
      art = `
        <path d="M32 52 Q12 36 16 20 Q24 10 32 22 Q40 10 48 20 Q52 36 32 52 Z" fill="#9f1239" stroke="#fb7185" stroke-width="2"/>
        <circle cx="32" cy="32" r="6" fill="#fda4af"/>
      `;
      break;
    case 'abyssal_shard':
      art = `
        <polygon points="32,8 46,28 38,56 26,56 18,28" fill="#581c87" stroke="#c084fc" stroke-width="2"/>
        <polygon points="32,14 40,29 32,50 24,29" fill="#a855f7"/>
      `;
      break;
    case 'starforged_sigil':
      art = `
        <circle cx="32" cy="32" r="19" fill="none" stroke="#38bdf8" stroke-width="3"/>
        <polygon points="32,10 37,26 54,32 37,38 32,54 27,38 10,32 27,26" fill="#7dd3fc" stroke="#fef08a" stroke-width="1.6"/>
      `;
      break;
    case 'mythic_crown':
      art = `
        <polygon points="10,46 14,20 26,32 32,14 38,32 50,20 54,46" fill="#fbbf24" stroke="#78350f" stroke-width="2"/>
        <circle cx="32" cy="36" r="4" fill="#38bdf8"/>
      `;
      break;
    default:
      art = `<polygon points="32,12 48,32 32,52 16,32" fill="${m.color}"/>`;
  }

  return `
    <div class="item-thumb" style="--thumb-glow:${rc};border-color:${rc}55;">
      <svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">${art}</svg>
    </div>
  `;
}

export function getMagicThumbHTML(magicId: string): string {
  const m = getMagic(magicId);
  const color = m?.color ?? '#38bdf8';
  const accent = m?.accentColor ?? '#ffffff';
  const icon = m?.icon ?? '✨';
  return `
    <div class="item-thumb magic-thumb" style="--thumb-glow:${color};border-color:${color}88;background:radial-gradient(circle,${accent}44 0%,${color}33 55%,rgba(15,23,42,0.92) 100%);">
      <span style="font-size:26px;filter:drop-shadow(0 0 6px ${color});">${icon}</span>
    </div>
  `;
}

export function getLevelThumbHTML(level: LevelDef): string {
  const icons: Record<LevelDef['theme'], string> = {
    forest: `<polygon points="32,10 14,42 50,42" fill="#22c55e"/><polygon points="32,18 18,46 46,46" fill="#15803d"/><rect x="28" y="46" width="8" height="10" fill="#78350f"/>`,
    outpost: `<polygon points="10,48 32,18 54,48" fill="#d97706"/><rect x="29" y="10" width="4" height="32" fill="#78350f"/><polygon points="33,12 50,18 33,24" fill="#ef4444"/>`,
    cavern: `<polygon points="32,8 46,32 38,54 24,54 16,32" fill="#38bdf8" stroke="#e0f2fe" stroke-width="2"/><polygon points="32,14 38,32 32,48 26,32" fill="#bae6fd"/>`,
    volcano: `<polygon points="10,50 26,18 38,18 54,50" fill="#44403c"/><path d="M26,18 Q32,26 38,18 Q42,28 32,42 Q22,28 26,18 Z" fill="#f97316"/>`,
    fortress: `<circle cx="32" cy="24" r="14" fill="#a855f7"/><circle cx="36" cy="21" r="11" fill="#1e1b4b"/><polygon points="16,52 24,30 32,52 40,26 48,52" fill="#312e81"/>`,
    storm: `<polygon points="36,8 18,34 32,34 26,56 46,28 32,28" fill="#fde047" stroke="#38bdf8" stroke-width="2"/>`,
    abyss: `<circle cx="32" cy="32" r="18" fill="#3b0764" stroke="#e11d48" stroke-width="3"/><circle cx="32" cy="32" r="8" fill="#f43f5e"/>`,
    astral: `<polygon points="32,6 39,25 58,32 39,39 32,58 25,39 6,32 25,25" fill="#fef08a" stroke="#38bdf8" stroke-width="2"/>`,
  };
  return `
    <div class="item-thumb" style="--thumb-glow:${level.groundAccent};border-color:${level.groundAccent}77;background:linear-gradient(180deg,${level.skyTop}66 0%,${level.groundColor}44 100%);">
      <svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">${icons[level.theme]}</svg>
    </div>
  `;
}

export function getCosmeticThumbHTML(id: string): string {
  const c = getCosmetic(id);
  const rc = c ? ECONOMY_CONFIG.rarityColors[c.rarity] : '#94a3b8';
  const p = c?.primaryColor ?? '#38bdf8';
  const a = c?.accentColor ?? '#ffffff';
  let art = '';

  if (id === 'straw_hat') {
    art = `<ellipse cx="32" cy="40" rx="26" ry="7" fill="${p}" stroke="#b45309" stroke-width="2"/><path d="M18 39 Q32 10 46 39 Z" fill="${p}"/><rect x="19" y="31" width="26" height="6" rx="2" fill="${a}"/>`;
  } else if (id === 'kitsune_mask') {
    art = `<polygon points="14,48 20,12 32,34" fill="${p}" stroke="#cbd5e1" stroke-width="2"/><polygon points="50,48 44,12 32,34" fill="${p}" stroke="#cbd5e1" stroke-width="2"/><polygon points="18,40 22,20 28,34" fill="${a}"/><polygon points="46,40 42,20 36,34" fill="${a}"/>`;
  } else if (id === 'cyber_visor') {
    art = `<rect x="8" y="24" width="48" height="16" rx="6" fill="${a}" stroke="#0e7490" stroke-width="2"/><rect x="14" y="28" width="22" height="5" rx="2" fill="#ffffff" opacity="0.8"/><rect x="52" y="14" width="6" height="26" rx="2" fill="#0ea5e9"/>`;
  } else if (id === 'demon_horns') {
    art = `<path d="M22 48 Q12 28 24 10 Q28 26 28 46 Z" fill="${p}" stroke="#7f1d1d" stroke-width="1.6"/><path d="M42 48 Q52 28 40 10 Q36 26 36 46 Z" fill="${p}" stroke="#7f1d1d" stroke-width="1.6"/><polygon points="22,12 26,20 19,20" fill="${a}"/><polygon points="42,12 45,20 38,20" fill="${a}"/>`;
  } else if (id === 'celestial_halo') {
    art = `<ellipse cx="32" cy="18" rx="18" ry="6" fill="none" stroke="${a}" stroke-width="3.5"/><polygon points="14,48 18,28 26,38 32,24 38,38 46,28 50,48" fill="${p}" stroke="#92400e" stroke-width="1.8"/>`;
  } else if (c?.slot === 'hat') {
    art = `<polygon points="18,46 24,18 32,34 38,14 46,46" fill="${p}" stroke="${a}" stroke-width="2"/>`;
  } else if (id === 'angel_wings') {
    art = `<path d="M32 36 Q12 12 6 28 Q16 32 10 44 Q24 40 32 46 Z" fill="${p}" stroke="${a}" stroke-width="2"/><path d="M32 36 Q52 12 58 28 Q48 32 54 44 Q40 40 32 46 Z" fill="${p}" stroke="${a}" stroke-width="2"/>`;
  } else if (id === 'dragon_wings') {
    art = `<path d="M32 38 L8 14 L14 34 L6 46 L24 42 L32 50 Z" fill="${p}" stroke="${a}" stroke-width="2"/><path d="M32 38 L56 14 L50 34 L58 46 L40 42 L32 50 Z" fill="${p}" stroke="${a}" stroke-width="2"/>`;
  } else if (c?.slot === 'cape') {
    art = `<path d="M22 14 L42 14 L50 52 L32 46 L14 52 Z" fill="${p}" stroke="#0f172a" stroke-width="2"/><rect x="29" y="14" width="6" height="33" fill="${a}"/>`;
  } else if (c?.slot === 'outfit') {
    art = `<path d="M18 16 L26 12 L38 12 L46 16 L54 28 L44 32 L42 52 L22 52 L20 32 L10 28 Z" fill="${p}" stroke="#0f172a" stroke-width="2"/><rect x="28" y="14" width="8" height="36" fill="${a}"/><rect x="16" y="16" width="8" height="8" rx="2" fill="${a}"/><rect x="40" y="16" width="8" height="8" rx="2" fill="${a}"/>`;
  } else {
    art = `<path d="M18 14 L46 14 L48 44 L34 44 L32 28 L30 44 L16 44 Z" fill="${p}" stroke="#0f172a" stroke-width="2"/><rect x="15" y="42" width="16" height="10" rx="2" fill="${a}"/><rect x="33" y="42" width="16" height="10" rx="2" fill="${a}"/>`;
  }

  return `
    <div class="item-thumb" style="--thumb-glow:${rc};border-color:${rc}66;">
      <svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">${art}</svg>
    </div>
  `;
}

export function getGearThumbHTML(id: string): string {
  const g = getGear(id);
  const rc = g ? ECONOMY_CONFIG.rarityColors[g.rarity] : '#94a3b8';
  const p = g?.primaryColor ?? '#64748b';
  const a = g?.accentColor ?? '#fde047';
  let art = '';

  if (g?.slot === 'armor') {
    art = `
      <path d="M16 14 L26 10 L38 10 L48 14 L54 26 L44 30 L42 52 L22 52 L20 30 L10 26 Z" fill="${p}" stroke="#0f172a" stroke-width="2"/>
      <polygon points="32,18 40,26 32,44 24,26" fill="${a}" opacity="0.9"/>
      <rect x="20" y="42" width="24" height="6" rx="2" fill="${a}"/>
    `;
  } else if (g?.slot === 'knee_pads') {
    art = `
      <path d="M14 20 L28 16 L30 46 L16 48 Z" fill="${p}" stroke="#0f172a" stroke-width="2"/>
      <path d="M36 16 L50 20 L48 48 L34 46 Z" fill="${p}" stroke="#0f172a" stroke-width="2"/>
      <circle cx="22" cy="32" r="6" fill="${a}" stroke="#0f172a" stroke-width="1.5"/>
      <circle cx="42" cy="32" r="6" fill="${a}" stroke="#0f172a" stroke-width="1.5"/>
    `;
  } else {
    // hand_guards
    art = `
      <rect x="12" y="20" width="16" height="28" rx="5" fill="${p}" stroke="#0f172a" stroke-width="2"/>
      <rect x="36" y="20" width="16" height="28" rx="5" fill="${p}" stroke="#0f172a" stroke-width="2"/>
      <rect x="11" y="24" width="18" height="6" rx="2" fill="${a}"/>
      <rect x="35" y="24" width="18" height="6" rx="2" fill="${a}"/>
      <rect x="14" y="38" width="12" height="4" rx="1" fill="${a}"/>
      <rect x="38" y="38" width="12" height="4" rx="1" fill="${a}"/>
    `;
  }

  return `
    <div class="item-thumb" style="--thumb-glow:${rc};border-color:${rc}66;">
      <svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">${art}</svg>
    </div>
  `;
}

export function getPetThumbHTML(id: string): string {
  const pet = getPet(id);
  const rc = pet ? ECONOMY_CONFIG.rarityColors[pet.rarity] : '#94a3b8';
  const p = pet?.primaryColor ?? '#334155';
  const a = pet?.accentColor ?? '#38bdf8';
  let art = '';

  switch (id) {
    case 'pet_cat':
      art = `
        <path d="M44 46 Q56 44 54 28" fill="none" stroke="${p}" stroke-width="5" stroke-linecap="round"/>
        <circle cx="32" cy="36" r="15" fill="${p}" stroke="${a}" stroke-width="1.6"/>
        <polygon points="19,27 21,11 30,22" fill="${p}" stroke="${a}" stroke-width="1.4"/>
        <polygon points="45,27 43,11 34,22" fill="${p}" stroke="${a}" stroke-width="1.4"/>
        <polygon points="22,25 23,16 28,22" fill="${a}"/>
        <polygon points="42,25 41,16 36,22" fill="${a}"/>
        <ellipse cx="26" cy="35" rx="3.4" ry="4" fill="${a}"/>
        <ellipse cx="38" cy="35" rx="3.4" ry="4" fill="${a}"/>
        <rect x="25.2" y="32" width="1.6" height="6" rx="0.8" fill="#0f172a"/>
        <rect x="37.2" y="32" width="1.6" height="6" rx="0.8" fill="#0f172a"/>
        <polygon points="30,40 34,40 32,43" fill="#f472b6"/>
      `;
      break;
    case 'pet_eagle':
      art = `
        <path d="M32 34 L6 16 L12 31 L8 38 L24 38 Z" fill="${p}" stroke="${a}" stroke-width="1.5"/>
        <path d="M32 34 L58 16 L52 31 L56 38 L40 38 Z" fill="${p}" stroke="${a}" stroke-width="1.5"/>
        <ellipse cx="32" cy="38" rx="10" ry="12" fill="${p}"/>
        <circle cx="32" cy="24" r="9.5" fill="${a}" stroke="#78350f" stroke-width="1.5"/>
        <polygon points="28,25 36,25 32,33" fill="#f59e0b" stroke="#78350f" stroke-width="1.2"/>
        <circle cx="28.5" cy="22" r="2" fill="#0f172a"/>
        <circle cx="35.5" cy="22" r="2" fill="#0f172a"/>
      `;
      break;
    case 'pet_chameleon':
      art = `
        <path d="M22 44 Q10 46 10 34 Q10 24 18 24 Q24 24 22 31" fill="none" stroke="${p}" stroke-width="5" stroke-linecap="round"/>
        <ellipse cx="34" cy="36" rx="14" ry="10" fill="${p}" stroke="${a}" stroke-width="1.6"/>
        <path d="M26 26 Q34 18 42 26 Z" fill="${a}"/>
        <circle cx="44" cy="31" r="8.5" fill="${p}" stroke="${a}" stroke-width="1.5"/>
        <circle cx="45" cy="30" r="4.2" fill="#fef08a" stroke="#14532d" stroke-width="1.2"/>
        <circle cx="46" cy="30" r="1.8" fill="#0f172a"/>
        <path d="M51 35 Q56 34 57 38" fill="none" stroke="#f43f5e" stroke-width="2.2" stroke-linecap="round"/>
      `;
      break;
    case 'pet_tortoise':
      art = `
        <ellipse cx="20" cy="46" rx="5" ry="4" fill="#64748b"/>
        <ellipse cx="44" cy="46" rx="5" ry="4" fill="#64748b"/>
        <circle cx="50" cy="38" r="6" fill="#64748b" stroke="#1e293b" stroke-width="1.5"/>
        <circle cx="52" cy="36.5" r="1.6" fill="#0f172a"/>
        <path d="M12 42 Q12 18 32 18 Q52 18 50 42 Z" fill="${p}" stroke="#0f172a" stroke-width="2"/>
        <polygon points="32,22 41,29 37,38 27,38 23,29" fill="${a}" stroke="#14532d" stroke-width="1.4"/>
        <line x1="15" y1="36" x2="23" y2="29" stroke="#cbd5e1" stroke-width="1.5"/>
        <line x1="41" y1="29" x2="48" y2="36" stroke="#cbd5e1" stroke-width="1.5"/>
      `;
      break;
    case 'pet_fox':
      art = `
        <path d="M40 46 Q56 44 54 22 Q46 28 42 38 Z" fill="${p}" stroke="${a}" stroke-width="1.6"/>
        <path d="M50 28 Q53 23 54 22 Q55 27 52 30 Z" fill="${a}"/>
        <ellipse cx="30" cy="40" rx="13" ry="11" fill="${p}"/>
        <polygon points="18,32 16,12 28,24" fill="${p}" stroke="#7c2d12" stroke-width="1.4"/>
        <polygon points="42,32 44,12 32,24" fill="${p}" stroke="#7c2d12" stroke-width="1.4"/>
        <polygon points="20,28 19,17 26,24" fill="${a}"/>
        <polygon points="40,28 41,17 34,24" fill="${a}"/>
        <ellipse cx="30" cy="43" rx="7" ry="5" fill="#fff7ed"/>
        <circle cx="25" cy="34" r="2.6" fill="${a}"/>
        <circle cx="35" cy="34" r="2.6" fill="${a}"/>
        <polygon points="28,39 32,39 30,42" fill="#1c1917"/>
      `;
      break;
    case 'pet_owl':
      art = `
        <ellipse cx="32" cy="35" rx="17" ry="19" fill="${p}" stroke="${a}" stroke-width="2"/>
        <polygon points="16,23 19,10 27,20" fill="${a}"/>
        <polygon points="48,23 45,10 37,20" fill="${a}"/>
        <circle cx="25" cy="30" r="6.2" fill="#0c4a6e" stroke="${a}" stroke-width="1.6"/>
        <circle cx="39" cy="30" r="6.2" fill="#0c4a6e" stroke="${a}" stroke-width="1.6"/>
        <circle cx="25" cy="30" r="2.8" fill="#fef08a"/>
        <circle cx="39" cy="30" r="2.8" fill="#fef08a"/>
        <polygon points="29,35 35,35 32,42" fill="#f59e0b"/>
        <path d="M22 46 Q32 52 42 46" fill="none" stroke="${a}" stroke-width="2"/>
      `;
      break;
    case 'pet_wolf':
      art = `
        <polygon points="16,28 18,10 28,22" fill="${p}" stroke="${a}" stroke-width="1.4"/>
        <polygon points="48,28 46,10 36,22" fill="${p}" stroke="${a}" stroke-width="1.4"/>
        <polygon points="32,16 48,26 44,48 32,54 20,48 16,26" fill="${p}" stroke="${a}" stroke-width="1.8"/>
        <polygon points="24,29 30,32 23,35" fill="${a}"/>
        <polygon points="40,29 34,32 41,35" fill="${a}"/>
        <polygon points="29,41 35,41 32,46" fill="#0f172a"/>
        <path d="M26 20 L30 26 L27 26 L31 32" fill="none" stroke="${a}" stroke-width="2" stroke-linecap="round"/>
      `;
      break;
    case 'pet_dragon':
      art = `
        <ellipse cx="32" cy="14" rx="14" ry="4.5" fill="none" stroke="#fde047" stroke-width="2.4"/>
        <path d="M24 38 L6 18 L12 36 L6 46 L22 44 Z" fill="${p}" stroke="${a}" stroke-width="1.6"/>
        <path d="M40 38 L58 18 L52 36 L58 46 L42 44 Z" fill="${p}" stroke="${a}" stroke-width="1.6"/>
        <polygon points="22,26 20,14 28,22" fill="#fde047"/>
        <polygon points="42,26 44,14 36,22" fill="#fde047"/>
        <ellipse cx="32" cy="36" rx="13" ry="14" fill="${p}" stroke="${a}" stroke-width="1.8"/>
        <ellipse cx="32" cy="40" rx="7" ry="6" fill="#38bdf8" opacity="0.5"/>
        <circle cx="27" cy="31" r="2.8" fill="#fde047"/>
        <circle cx="37" cy="31" r="2.8" fill="#fde047"/>
        <path d="M29 44 L32 50 L35 44" fill="#38bdf8"/>
      `;
      break;
    default:
      art = `<circle cx="32" cy="32" r="16" fill="${p}" stroke="${a}" stroke-width="2"/>`;
  }

  return `
    <div class="item-thumb" style="--thumb-glow:${rc};border-color:${rc}77;">
      <svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">${art}</svg>
    </div>
  `;
}
