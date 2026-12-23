# SOULFORGE — Anime Sword RPG

A complete, playable 3D anime/Roblox-inspired low-poly sword-fighting RPG built with **TypeScript**, **Three.js**, **Vite**, and procedural **Web Audio**, engineered primarily for **YouTube Playables** with full mobile touchscreen and desktop browser support.

## Features Implemented
- **Central Lobby (`Soulforge Village`)**: Explorable low-poly village with **Master Kuro (Blacksmith)**, **Rina Steel (Weapon Marketplace)**, **Sage Lyra (Magic Shop)**, **Torin (Material Merchant)**, **Portal Guide (Level Select)**, a **Training Dummy**, fountain, buildings, and glowing portal.
- **Responsive Sword Combat**: 4-hit light combo with 360° finisher, heavy overhead slam, animation-driven hit windows, directional dodge with invulnerability frames, target lock-on, hitstop, screen shake, floating damage numbers, critical hits, weapon passives, and pooled slash/spark VFX.
- **Crafting & Economy Loop**: Enemies drop configurable material loot orbs (no free coins for ordinary kills). Forge 8 unique swords at the Blacksmith, equip them, or sell forged weapons to Rina Steel to earn coins.
- **Elemental Magic System**: Players start with **no magic**. Purchase and upgrade **Fireball**, **Ice Shards**, **Wind Slash**, **Lightning Strike**, and **Earthquake** from Sage Lyra using coins earned by selling forged weapons.
- **5 Progressive Levels & Multi-Phase Bosses**:
  1. **Forgotten Forest** — *Bramble Warden*
  2. **Bandit Outpost** — *Ironclad Warlord*
  3. **Frozen Cavern** — *Glacier Monarch* (ice-resistant)
  4. **Volcanic Wasteland** — *Cinder Colossus* (lava vent hazards)
  5. **Shadow Fortress** — *Eclipse Sovereign* (elites & radial barrage phase 2)
- **YouTube Playables SDK Integration**: Loads `https://www.youtube.com/game_api/v1` and integrates `firstFrameReady()`, `gameReady()`, `loadData()` / `saveData()` (with `localStorage` fallback), `isAudioEnabled()`, `onAudioEnabledChange()`, `onPause()`, `onResume()`, and rewarded-ad revive via `ytgame.ads.requestRewardedAd("soulforge-combat-revive-v1")` (with a 3-second local dev preview fallback outside YouTube Playables).
- **Mobile & Desktop Controls**: Multitouch virtual joystick + action buttons on mobile; full keyboard/mouse controls on desktop. Includes landscape rotate prompt, graphics quality selector, and performance mode.

## Local Development & Testing

```bash
npm install
npm run dev
```

Open the local URL shown by Vite (default `http://localhost:5173`).

### Controls
- **Desktop**: `WASD`/Arrows move · `Right-drag` camera · `Left Click`/`J` slash combo · `Right Click`/`K` heavy slam · `Space` jump · `Shift` dodge · `Q` cast magic · `E` interact · `F` lock-on · `Tab` inventory.
- **Mobile**: Left virtual joystick · Drag empty screen to rotate camera · Right buttons for Slash, Heavy, Dash, Jump, Magic, and Lock-On.

## Production Build

```bash
npm run typecheck
npm run build
npm run preview
```

Outputs a clean static bundle to `dist/` with relative asset paths (`base: './'`).

## Preparing for YouTube Playables Submission
Based on official YouTube Playables technical guidelines:
1. Build with `npm run build`.
2. Ensure `dist/index.html` is at the **root** of your submission `.zip` (zip the *contents* of `dist/`, not the `dist/` folder itself).
3. Verify bundle limits:
   - Initial download < 15 MiB recommended (max 30 MiB).
   - Individual files < 512 KiB recommended (max 30 MiB).
   - Cloud save payload < 3 MiB (`SOULFORGE` JSON save is only a few KiB).
4. Upload the ZIP in the **Playables Developer Portal** and verify in the official test suite:
   - `firstFrameReady()` fires on initial loading render.
   - `gameReady()` fires once the Main Menu is interactive.
   - Audio responds dynamically to YouTube mute toggles (`isAudioEnabled` / `onAudioEnabledChange`).
   - Game pauses and saves cleanly on `onPause()` and resumes on `onResume()`.
   - Save progress persists across reloads via `loadData()` / `saveData()`.
   - Works smoothly on both portrait/landscape viewports, touch, and mouse.

## Configurable Data Files
All core balance data is cleanly separated inside `src/data/`:
- `materials.json` — rarities, descriptions, buy/sell prices
- `weapons.json` — damage, attack speed, crit chance, range, passives, 3D colors/dimensions
- `recipes.json` — crafting ingredients
- `magic.json` — prices, damage, cooldowns, AoE, upgrades
- `enemies.json` — archetypes, AI ranges, telegraph timing, boss stats, loot tables
- `levels.json` — biome themes, waves, bosses, hazards, guaranteed clear rewards
- `economy.json` — rarity colors, merchant stock
