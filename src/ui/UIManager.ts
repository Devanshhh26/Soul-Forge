import { GAME_CONFIG } from '../config';
import type { Game, HUDSnapshot } from '../core/Game';
import {
  DUELISTS,
  ECONOMY_CONFIG,
  LEVELS,
  MATERIALS,
  RECIPES,
  getDuelistByNPC,
  getEnemyDef,
  getMagic,
  getMaterial,
  getWeapon,
} from '../data/database';
import { getCosmeticThumbHTML, getGearThumbHTML, getLevelThumbHTML, getMagicThumbHTML, getMaterialThumbHTML, getPetThumbHTML, getWeaponThumbHTML } from './ItemIcons';
import { HUD_ICON } from './HudIcons';

type GuideSlideKey =
  | 'portal'
  | 'blacksmith'
  | 'weapon_shop'
  | 'material_shop'
  | 'magic_shop'
  | 'pet_shop'
  | 'style_shop'
  | 'duels';
import type {
  CombatSummary,
  CosmeticSlot,
  FloatingDamageEvent,
  GameMode,
  LootNotification,
  NPCId,
} from '../types';

type ActiveModal =
  | null
  | 'blacksmith'
  | 'weapon_merchant'
  | 'magic_merchant'
  | 'material_merchant'
  | 'level_guide'
  | 'style_shop'
  | 'pet_shop'
  | 'duels'
  | 'inventory'
  | 'settings'
  | 'controls'
  | 'credits';

export class UIManager {
  private root: HTMLElement;
  private damageLayer: HTMLElement;
  private game!: Game;

  private mode: GameMode = 'loading';
  private activeModal: ActiveModal = null;
  private invTab: 'weapons' | 'gear' | 'materials' | 'magic' = 'weapons';
  private forgeTab: 'swords' | 'gear' = 'swords';
  private weaponShopTab: 'sell' | 'buy' | 'gear' = 'sell';
  private matShopTab: 'buy' | 'sell' = 'buy';
  private styleTab: CosmeticSlot = 'hat';
  private lastSummary: CombatSummary | null = null;
  private pendingSellUid: string | null = null;
  private confirmSellAllMats = false;
  private confirmReset = false;
  private guideActive = false;
  private guideIndex = 0;
  private guideEl!: HTMLElement;
  private readonly guideSlides: Array<{
    key: GuideSlideKey;
    badge: string;
    title: string;
    location: string;
    body: string;
    tip: string;
  }> = [
    {
      key: 'portal',
      badge: 'Story · Realm Portal',
      title: 'Defend Soulforge Village',
      location: 'North Edge of the Plaza · Portal Guide',
      body: 'After dark, monsters crawl out of the Realm Portal to haunt Soulforge Village. Step inside and defeat every wave and boss beyond the portal so your village can live in peace!',
      tip: 'Clear each realm to unlock stronger enemies, bosses, and rarer forging materials.',
    },
    {
      key: 'blacksmith',
      badge: 'Shop 1 of 6 · Blacksmith',
      title: 'Master Kuro — Forge',
      location: 'West of the Plaza',
      body: 'Bring materials looted inside the portal to forge stronger swords and protective Armor, Knee Pads, and Hand Guards that reduce incoming damage.',
      tip: 'Different material combos unlock elemental blades with special passives!',
    },
    {
      key: 'weapon_shop',
      badge: 'Shop 2 of 6 · Marketplace',
      title: 'Rina Steel — Weapon Shop',
      location: 'South-East of the Plaza',
      body: 'Sell the swords you forge to earn gold coins, compare weapon stats, and buy starter defensive Armor, Knee Pads, and Hand Guards.',
      tip: 'Selling forged swords is your main way to earn coins for magic and pets!',
    },
    {
      key: 'material_shop',
      badge: 'Shop 3 of 6 · Merchant',
      title: 'Torin — Material Merchant',
      location: 'North-West (Left of the Portal)',
      body: 'Trade crafting materials like Iron Ore, Wood, and Monster Fangs whenever you need extra supplies—or cash out spares with Sell All.',
      tip: 'Use the per-item Sell All button to clear extra loot quickly.',
    },
    {
      key: 'magic_shop',
      badge: 'Shop 4 of 6 · Arcane Tower',
      title: 'Sage Lyra — Magic Shop',
      location: 'East of the Plaza',
      body: 'Spend coins earned from forged swords to unlock and upgrade elemental spells—Fireball, Ice Shards, Lightning Strike, Wind Slash, Earthquake, and more!',
      tip: 'Press Q (or tap Magic) in combat to unleash your equipped spell.',
    },
    {
      key: 'pet_shop',
      badge: 'Shop 5 of 6 · Sanctuary',
      title: 'Mina — Pets Shop',
      location: 'North-East (Right of the Portal)',
      body: 'Adopt rare 3D companion pets like the Sky Eagle for huge jumps, Shadow Cat for speed, Prism Chameleon for temporary invisibility, or the Celestial Dragon!',
      tip: 'Pets with active abilities trigger on C (or the green Pet button in combat).',
    },
    {
      key: 'style_shop',
      badge: 'Shop 6 of 6 · Wardrobe',
      title: 'Hero Wardrobe — Style Shop',
      location: 'Open Anytime from the Top-Right Dock',
      body: 'Customize your 3D hero with funky hats, masks, angel & dragon wings, capes, outfits, and boots using your coins.',
      tip: 'Show off your unique look around the village and in 1v1 duels!',
    },
    {
      key: 'duels',
      badge: 'Bonus · Practice & Rewards',
      title: 'Challenge NPCs to Duels',
      location: 'Walk Up to Shopkeepers or Strolling Villagers',
      body: 'Want to master your sword combos, dodging, and magic? Challenge wandering villagers (E) or shopkeepers (R) to 1v1 duels—each has their own difficulty, sword, and spells!',
      tip: 'Defeat duelists to earn bonus crafting materials and prove your strength.',
    },
  ];
  private guideKeyHandler = (e: KeyboardEvent) => {
    if (!this.guideActive) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      this.closeGuide();
    } else if (e.key === 'ArrowRight' || e.key === 'Enter') {
      e.preventDefault();
      if (this.guideIndex < this.guideSlides.length - 1) {
        this.guideIndex += 1;
        this.game.audio.playUI();
        this.renderGuide();
      } else {
        this.closeGuide();
      }
    } else if (e.key === 'ArrowLeft' && this.guideIndex > 0) {
      e.preventDefault();
      this.guideIndex -= 1;
      this.game.audio.playUI();
      this.renderGuide();
    }
  };

  // Persistent DOM refs for zero-flicker HUD updates
  private loadingEl!: HTMLElement;
  private loadingBar!: HTMLElement;
  private loadingText!: HTMLElement;
  private menuEl!: HTMLElement;
  private hudEl!: HTMLElement;
  private modalHost!: HTMLElement;
  private toastHost!: HTMLElement;
  private lootFeed!: HTMLElement;
  private waveBanner!: HTMLElement;
  private waveBannerTitle!: HTMLElement;
  private waveBannerSub!: HTMLElement;
  private comboEl!: HTMLElement;
  private interactGroup!: HTMLElement;
  private interactBtn!: HTMLButtonElement;
  private challengeBtn!: HTMLButtonElement;
  private walkthroughCard!: HTMLElement;
  private controlsLayer!: HTMLElement;

  // HUD inner refs
  private hpText!: HTMLElement;
  private hpFill!: HTMLElement;
  private coinText!: HTMLElement;
  private weaponText!: HTMLElement;
  private weaponSlotEl!: HTMLElement;
  private lastWeaponSlotId = '';
  private levelText!: HTMLElement;
  private bossWrap!: HTMLElement;
  private bossNameText!: HTMLElement;
  private bossHpText!: HTMLElement;
  private bossFill!: HTMLElement;
  private lobbyReturnBtn!: HTMLButtonElement;
  private magicIconEl!: HTMLElement;
  private magicLabelEl!: HTMLElement;
  private magicCdEl!: HTMLElement;
  private heavyCdEl!: HTMLElement;
  private dodgeCdEl!: HTMLElement;
  private dkMagicIconEl!: HTMLElement;
  private dkMagicLabelEl!: HTMLElement;
  private dkMagicCdEl!: HTMLElement;
  private dkHeavyCdEl!: HTMLElement;
  private dkDodgeCdEl!: HTMLElement;
  private petBtnEl!: HTMLElement;
  private petLabelEl!: HTMLElement;
  private petCdEl!: HTMLElement;
  private dkPetBtnEl!: HTMLElement;
  private dkPetLabelEl!: HTMLElement;
  private dkPetCdEl!: HTMLElement;
  private lockBtnLabel!: HTMLElement;

  private waveBannerTimer: number | null = null;
  private joyPointerId: number | null = null;
  private joyCenter = { x: 0, y: 0 };

  constructor() {
    this.root = document.getElementById('ui-root')!;
    this.damageLayer = document.getElementById('damage-layer')!;
    this.setupRotateDismiss();
    this.buildStaticDOM();
  }

  attachGame(game: Game): void {
    this.game = game;
  }

  private setupRotateDismiss(): void {
    const btn = document.getElementById('rotate-dismiss');
    const overlay = document.getElementById('rotate-overlay');
    btn?.addEventListener('click', () => overlay?.classList.add('dismissed'));
  }

  private buildStaticDOM(): void {
    this.root.innerHTML = '';

    // Loading Screen
    this.loadingEl = document.createElement('div');
    this.loadingEl.className = 'loading-screen';
    this.loadingEl.innerHTML = `
      <div class="logo-title">${GAME_CONFIG.title}</div>
      <div class="logo-sub">${GAME_CONFIG.subtitle}</div>
      <div class="progress-track"><div class="progress-fill" id="sf-load-bar"></div></div>
      <div id="sf-load-text" style="color:#94a3b8;font-size:13px;font-weight:600;">Initializing engine…</div>
    `;
    this.root.appendChild(this.loadingEl);
    this.loadingBar = this.loadingEl.querySelector('#sf-load-bar')!;
    this.loadingText = this.loadingEl.querySelector('#sf-load-text')!;

    // Main Menu
    this.menuEl = document.createElement('div');
    this.menuEl.className = 'menu-overlay';
    this.menuEl.style.display = 'none';
    this.menuEl.innerHTML = `
      <div class="logo-title">${GAME_CONFIG.title}</div>
      <div class="logo-sub">${GAME_CONFIG.subtitle}</div>
      <button class="btn btn-play" id="btn-play">PLAY</button>
      <div class="menu-buttons">
        <button class="btn btn-secondary" id="btn-menu-controls">Controls</button>
        <button class="btn btn-secondary" id="btn-menu-settings">Settings</button>
      </div>
    `;
    this.root.appendChild(this.menuEl);
    this.menuEl.querySelector('#btn-play')!.addEventListener('click', () => {
      this.game.audio.unlock();
      this.game.audio.playUI();
      this.game.enterLobby();
    });
    this.menuEl.querySelector('#btn-menu-controls')!.addEventListener('click', () => this.openModal('controls'));
    this.menuEl.querySelector('#btn-menu-settings')!.addEventListener('click', () => this.openModal('settings'));

    // In-game HUD
    this.hudEl = document.createElement('div');
    this.hudEl.style.display = 'none';
    this.hudEl.innerHTML = `
      <div class="hud-top">
        <div class="hud-player">
          <div class="hud-weapon-slot" id="hud-weapon-slot"></div>
          <div class="hud-vitals">
            <div class="hp-row"><span>HP</span><span id="hud-hp-text">120 / 120</span></div>
            <div class="hp-track"><div class="hp-fill" id="hud-hp-fill" style="width:100%"></div></div>
            <div class="hud-substats">
              <span id="hud-weapon" style="color:#cbd5e1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:110px;">Training Blade</span>
              <span class="hud-coin-wrap">${HUD_ICON.coin}<span id="hud-coins">0</span></span>
            </div>
          </div>
        </div>

        <div class="hud-center">
          <div class="level-badge" id="hud-level">Soulforge Village</div>
          <div class="boss-bar-wrap" id="hud-boss-wrap" style="display:none;">
            <div class="boss-bar-title">
              <span id="hud-boss-name">Boss</span>
              <span id="hud-boss-hp">0 / 0</span>
            </div>
            <div class="boss-track"><div class="boss-fill" id="hud-boss-fill" style="width:100%"></div></div>
          </div>
        </div>

        <div class="hud-right">
          <button class="icon-btn" id="hud-btn-forge" title="Blacksmith Forge">${HUD_ICON.forge}<span>Forge</span></button>
          <button class="icon-btn" id="hud-btn-wshop" title="Sell Swords">${HUD_ICON.sell}<span>Sell</span></button>
          <button class="icon-btn" id="hud-btn-magic" title="Magic Shop">${HUD_ICON.spark}<span>Magic</span></button>
          <button class="icon-btn" id="hud-btn-style" title="Hero Wardrobe">${HUD_ICON.style}<span>Style</span></button>
          <button class="icon-btn" id="hud-btn-pets" title="Companion Pets">${HUD_ICON.pet}<span>Pets</span></button>
          <button class="icon-btn accent-danger" id="hud-btn-duel" title="NPC Duels">${HUD_ICON.duel}<span>Duels</span></button>
          <button class="icon-btn" id="hud-btn-portal" title="Realm Levels">${HUD_ICON.levels}<span>Levels</span></button>
          <button class="icon-btn" id="hud-btn-inv" title="Inventory">${HUD_ICON.bag}<span>Bag</span></button>
          <button class="icon-btn" id="hud-btn-settings" title="Settings">${HUD_ICON.settings}<span>Menu</span></button>
          <button class="icon-btn accent-danger" id="hud-btn-lobby" style="display:none;" title="Return to Lobby">${HUD_ICON.lobby}<span>Lobby</span></button>
        </div>
      </div>

      <div class="wave-banner" id="wave-banner">
        <h3 id="wave-banner-title">Wave 1</h3>
        <p id="wave-banner-sub"></p>
      </div>

      <div class="combo-badge" id="combo-badge">2 HIT!</div>
      <div class="walkthrough-banner" id="walkthrough-banner" style="display:none;">
        <div class="wt-head">
          <span class="wt-step" id="wt-step">1 / 7</span>
          <span class="wt-dist" id="wt-dist">18m</span>
          <div class="wt-actions">
            <button type="button" class="wt-btn wt-next" id="wt-next">Next →</button>
            <button type="button" class="wt-btn wt-skip" id="wt-skip">Skip</button>
          </div>
        </div>
        <div class="wt-title" id="wt-title">Master Kuro — Forge</div>
        <div class="wt-desc" id="wt-desc">Follow the glowing arrows!</div>
      </div>
      <div class="loot-feed" id="loot-feed"></div>
      <div class="interact-group" id="interact-group">
        <button class="interact-prompt" id="interact-btn" type="button">
          <span class="keycap">E</span>
          <span id="interact-label">Talk</span>
        </button>
        <button class="interact-prompt duel-btn" id="challenge-btn" type="button" style="display:none;">
          <span class="keycap">R</span>
          <span id="challenge-label">Duel</span>
        </button>
      </div>

      <div class="controls-layer" id="controls-layer">
        <div class="joystick-zone" id="joy-zone">
          <div class="joystick-ticks"></div>
          <div class="joystick-knob" id="joy-knob"></div>
        </div>
        <div class="action-pad">
          <button class="act-btn pet" id="act-pet" type="button" style="display:none;">
            ${HUD_ICON.pet}<span class="lbl" id="act-pet-lbl">Pet</span>
            <span class="key-pip">C</span>
            <div class="cd-overlay" id="cd-pet" style="display:none;"></div>
          </button>
          <button class="act-btn lock" id="act-lock" type="button">${HUD_ICON.lock}<span class="lbl" id="act-lock-lbl">Lock</span><span class="key-pip">F</span></button>
          <button class="act-btn magic" id="act-magic" type="button">
            <span id="act-magic-ico" style="display:flex;width:22px;height:22px;align-items:center;justify-content:center;">${HUD_ICON.magicLock}</span>
            <span class="lbl" id="act-magic-lbl">Magic</span>
            <span class="key-pip">Q</span>
            <div class="cd-overlay" id="cd-magic" style="display:none;"></div>
          </button>
          <button class="act-btn jump" id="act-jump" type="button">${HUD_ICON.jump}<span class="lbl">Jump</span><span class="key-pip">␣</span></button>
          <button class="act-btn dodge" id="act-dodge" type="button">
            ${HUD_ICON.dash}<span class="lbl">Dash</span>
            <span class="key-pip">⇧</span>
            <div class="cd-overlay" id="cd-dodge" style="display:none;"></div>
          </button>
          <button class="act-btn heavy" id="act-heavy" type="button">
            ${HUD_ICON.heavy}<span class="lbl">Heavy</span>
            <span class="key-pip">K</span>
            <div class="cd-overlay" id="cd-heavy" style="display:none;"></div>
          </button>
          <button class="act-btn attack" id="act-attack" type="button">${HUD_ICON.slash}<span class="lbl">Slash</span><span class="key-pip">J</span></button>
        </div>

        <div class="desktop-hotbar" id="desktop-hotbar">
          <button class="dk-slot primary" id="dk-attack" type="button"><span class="key-pip">J</span>${HUD_ICON.slash}<span>Slash</span></button>
          <button class="dk-slot" id="dk-heavy" type="button"><span class="key-pip">K</span>${HUD_ICON.heavy}<span>Heavy</span><div class="cd-overlay" id="dk-cd-heavy" style="display:none;"></div></button>
          <button class="dk-slot" id="dk-dodge" type="button"><span class="key-pip">⇧</span>${HUD_ICON.dash}<span>Dash</span><div class="cd-overlay" id="dk-cd-dodge" style="display:none;"></div></button>
          <button class="dk-slot magic" id="dk-magic" type="button"><span class="key-pip">Q</span><span id="dk-magic-ico" style="display:flex;width:17px;height:17px;">${HUD_ICON.magicLock}</span><span id="dk-magic-lbl">Magic</span><div class="cd-overlay" id="dk-cd-magic" style="display:none;"></div></button>
          <button class="dk-slot pet" id="dk-pet" type="button" style="display:none;"><span class="key-pip">C</span>${HUD_ICON.pet}<span id="dk-pet-lbl">Pet</span><div class="cd-overlay" id="dk-cd-pet" style="display:none;"></div></button>
          <button class="dk-slot" id="dk-jump" type="button"><span class="key-pip">␣</span>${HUD_ICON.jump}<span>Jump</span></button>
          <button class="dk-slot" id="dk-lock" type="button"><span class="key-pip">F</span>${HUD_ICON.lock}<span>Lock</span></button>
        </div>
      </div>
    `;
    this.root.appendChild(this.hudEl);

    this.hpText = this.hudEl.querySelector('#hud-hp-text')!;
    this.hpFill = this.hudEl.querySelector('#hud-hp-fill')!;
    this.coinText = this.hudEl.querySelector('#hud-coins')!;
    this.weaponText = this.hudEl.querySelector('#hud-weapon')!;
    this.weaponSlotEl = this.hudEl.querySelector('#hud-weapon-slot')!;
    this.levelText = this.hudEl.querySelector('#hud-level')!;
    this.bossWrap = this.hudEl.querySelector('#hud-boss-wrap')!;
    this.bossNameText = this.hudEl.querySelector('#hud-boss-name')!;
    this.bossHpText = this.hudEl.querySelector('#hud-boss-hp')!;
    this.bossFill = this.hudEl.querySelector('#hud-boss-fill')!;
    this.lobbyReturnBtn = this.hudEl.querySelector('#hud-btn-lobby')!;
    this.waveBanner = this.hudEl.querySelector('#wave-banner')!;
    this.waveBannerTitle = this.hudEl.querySelector('#wave-banner-title')!;
    this.waveBannerSub = this.hudEl.querySelector('#wave-banner-sub')!;
    this.comboEl = this.hudEl.querySelector('#combo-badge')!;
    this.lootFeed = this.hudEl.querySelector('#loot-feed')!;
    this.interactGroup = this.hudEl.querySelector('#interact-group')!;
    this.interactBtn = this.hudEl.querySelector('#interact-btn')!;
    this.challengeBtn = this.hudEl.querySelector('#challenge-btn')!;
    this.walkthroughCard = this.hudEl.querySelector('#walkthrough-banner')!;
    this.controlsLayer = this.hudEl.querySelector('#controls-layer')!;
    this.magicIconEl = this.hudEl.querySelector('#act-magic-ico')!;
    this.magicLabelEl = this.hudEl.querySelector('#act-magic-lbl')!;
    this.magicCdEl = this.hudEl.querySelector('#cd-magic')!;
    this.heavyCdEl = this.hudEl.querySelector('#cd-heavy')!;
    this.dodgeCdEl = this.hudEl.querySelector('#cd-dodge')!;
    this.dkMagicIconEl = this.hudEl.querySelector('#dk-magic-ico')!;
    this.dkMagicLabelEl = this.hudEl.querySelector('#dk-magic-lbl')!;
    this.dkMagicCdEl = this.hudEl.querySelector('#dk-cd-magic')!;
    this.dkHeavyCdEl = this.hudEl.querySelector('#dk-cd-heavy')!;
    this.dkDodgeCdEl = this.hudEl.querySelector('#dk-cd-dodge')!;
    this.petBtnEl = this.hudEl.querySelector('#act-pet')!;
    this.petLabelEl = this.hudEl.querySelector('#act-pet-lbl')!;
    this.petCdEl = this.hudEl.querySelector('#cd-pet')!;
    this.dkPetBtnEl = this.hudEl.querySelector('#dk-pet')!;
    this.dkPetLabelEl = this.hudEl.querySelector('#dk-pet-lbl')!;
    this.dkPetCdEl = this.hudEl.querySelector('#dk-cd-pet')!;
    this.lockBtnLabel = this.hudEl.querySelector('#act-lock-lbl')!;

    this.bindHUDButtons();
    this.bindJoystick();

    // Toasts & Modal Host
    this.toastHost = document.createElement('div');
    this.toastHost.className = 'toast-bar';
    this.root.appendChild(this.toastHost);

    this.modalHost = document.createElement('div');
    this.modalHost.style.display = 'none';
    this.root.appendChild(this.modalHost);

    this.guideEl = document.createElement('div');
    this.guideEl.style.display = 'none';
    this.root.appendChild(this.guideEl);
  }

  private bindHUDButtons(): void {
    const bindInstantBtn = (id: string, fn: () => void) => {
      const el = this.hudEl.querySelector(id) as HTMLElement | null;
      if (!el) return;
      let handledAt = 0;
      el.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        e.preventDefault();
        e.stopPropagation();
        handledAt = performance.now();
        this.game.audio.unlock();
        fn();
      });
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        if (performance.now() - handledAt < 450) return;
        this.game.audio.unlock();
        fn();
      });
    };

    bindInstantBtn('#hud-btn-forge', () => this.openModal('blacksmith'));
    bindInstantBtn('#hud-btn-wshop', () => this.openModal('weapon_merchant'));
    bindInstantBtn('#hud-btn-magic', () => this.openModal('magic_merchant'));
    bindInstantBtn('#hud-btn-style', () => this.openModal('style_shop'));
    bindInstantBtn('#hud-btn-pets', () => this.openModal('pet_shop'));
    bindInstantBtn('#hud-btn-duel', () => this.openModal('duels'));
    bindInstantBtn('#hud-btn-portal', () => this.openModal('level_guide'));
    bindInstantBtn('#hud-btn-inv', () => this.toggleInventory());
    bindInstantBtn('#hud-btn-settings', () => this.openModal('settings'));
    bindInstantBtn('#hud-btn-lobby', () => {
      this.closeModal();
      this.game.enterLobby();
    });

    bindInstantBtn('#interact-btn', () => this.game.triggerInteract());
    bindInstantBtn('#challenge-btn', () => this.game.triggerChallenge());
    bindInstantBtn('#wt-next', () => this.game.advanceWalkthrough());
    bindInstantBtn('#wt-skip', () => this.game.skipWalkthrough());

    const bindAction = (id: string, fn: () => void) => {
      const el = this.hudEl.querySelector(id)!;
      el.addEventListener(
        'touchstart',
        (e) => {
          e.preventDefault();
        },
        { passive: false }
      );
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.game.audio.unlock();
        fn();
      });
    };
    bindAction('#act-attack', () => this.game.triggerLightAttack());
    bindAction('#act-heavy', () => this.game.triggerHeavyAttack());
    bindAction('#act-dodge', () => this.game.triggerDodge());
    bindAction('#act-jump', () => this.game.triggerJump());
    bindAction('#act-magic', () => this.game.triggerMagic());
    bindAction('#act-pet', () => this.game.triggerPetAbility());
    bindAction('#act-lock', () => this.game.toggleLockOn());

    bindAction('#dk-attack', () => this.game.triggerLightAttack());
    bindAction('#dk-heavy', () => this.game.triggerHeavyAttack());
    bindAction('#dk-dodge', () => this.game.triggerDodge());
    bindAction('#dk-jump', () => this.game.triggerJump());
    bindAction('#dk-magic', () => this.game.triggerMagic());
    bindAction('#dk-pet', () => this.game.triggerPetAbility());
    bindAction('#dk-lock', () => this.game.toggleLockOn());
  }

  private bindJoystick(): void {
    const zone = this.hudEl.querySelector('#joy-zone') as HTMLElement;
    const knob = this.hudEl.querySelector('#joy-knob') as HTMLElement;
    const maxR = 38;

    const updateStick = (clientX: number, clientY: number) => {
      const dx = clientX - this.joyCenter.x;
      const dy = clientY - this.joyCenter.y;
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(dist, maxR);
      const angle = Math.atan2(dy, dx);
      const ox = Math.cos(angle) * clamped;
      const oy = Math.sin(angle) * clamped;
      knob.style.transform = `translate(${ox}px, ${oy}px)`;
      this.game.input.setTouchMove(ox / maxR, -oy / maxR);
    };

    const resetStick = () => {
      this.joyPointerId = null;
      knob.style.transform = 'translate(0px, 0px)';
      this.game.input.setTouchMove(0, 0);
    };

    zone.addEventListener(
      'touchstart',
      (e) => {
        e.preventDefault();
      },
      { passive: false }
    );
    zone.addEventListener(
      'touchmove',
      (e) => {
        e.preventDefault();
      },
      { passive: false }
    );
    zone.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.game.audio.unlock();
      if (this.joyPointerId !== null) return;
      this.joyPointerId = e.pointerId;
      zone.setPointerCapture(e.pointerId);
      const rect = zone.getBoundingClientRect();
      this.joyCenter = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      updateStick(e.clientX, e.clientY);
    });

    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId === this.joyPointerId) {
        updateStick(e.clientX, e.clientY);
      }
    });

    zone.addEventListener('pointerup', (e) => {
      if (e.pointerId === this.joyPointerId) resetStick();
    });
    zone.addEventListener('pointercancel', (e) => {
      if (e.pointerId === this.joyPointerId) resetStick();
    });
  }

  setLoadingProgress(pct: number, label: string): void {
    this.loadingBar.style.width = `${Math.max(0, Math.min(100, pct))}%`;
    this.loadingText.textContent = label;
  }

  onModeChange(mode: GameMode): void {
    this.mode = mode;
    this.loadingEl.style.display = mode === 'loading' ? 'flex' : 'none';
    this.menuEl.style.display = mode === 'menu' ? 'flex' : 'none';
    this.hudEl.style.display = mode === 'lobby' || mode === 'combat' ? 'block' : 'none';

    const inLobby = mode === 'lobby';
    (this.hudEl.querySelector('#hud-btn-forge') as HTMLElement).style.display = inLobby ? 'inline-flex' : 'none';
    (this.hudEl.querySelector('#hud-btn-wshop') as HTMLElement).style.display = inLobby ? 'inline-flex' : 'none';
    (this.hudEl.querySelector('#hud-btn-magic') as HTMLElement).style.display = inLobby ? 'inline-flex' : 'none';
    (this.hudEl.querySelector('#hud-btn-style') as HTMLElement).style.display = inLobby ? 'inline-flex' : 'none';
    (this.hudEl.querySelector('#hud-btn-pets') as HTMLElement).style.display = inLobby ? 'inline-flex' : 'none';
    (this.hudEl.querySelector('#hud-btn-duel') as HTMLElement).style.display = inLobby ? 'inline-flex' : 'none';
    (this.hudEl.querySelector('#hud-btn-portal') as HTMLElement).style.display = inLobby ? 'inline-flex' : 'none';
    this.lobbyReturnBtn.style.display = mode === 'combat' ? 'inline-flex' : 'none';

    if (mode !== 'lobby' && mode !== 'combat' && mode !== 'victory' && mode !== 'defeat') {
      this.closeModal();
      this.guideActive = false;
      this.guideEl.style.display = 'none';
      window.removeEventListener('keydown', this.guideKeyHandler);
    }
  }

  onHUDUpdate(s: HUDSnapshot): void {
    this.hpText.textContent = `${s.hp} / ${s.maxHp}`;
    const hpPct = Math.max(0, Math.min(100, (s.hp / s.maxHp) * 100));
    this.hpFill.style.width = `${hpPct}%`;
    const defPct = Math.round(this.game.economy.getDamageReduction() * 100);
    const hpRowLeft = this.hudEl.querySelector('.hp-row span');
    if (hpRowLeft) {
      hpRowLeft.textContent = defPct > 0 ? `HP · DEF ${defPct}%` : 'HP';
    }
    const playerCard = this.hudEl.querySelector('.hud-player');
    if (playerCard) {
      playerCard.classList.toggle('low-hp', s.mode === 'combat' && hpPct <= 30 && s.hp > 0);
    }
    this.coinText.textContent = String(s.coins);
    this.weaponText.textContent = s.weaponName;
    this.weaponText.style.color = ECONOMY_CONFIG.rarityColors[s.weaponRarity as keyof typeof ECONOMY_CONFIG.rarityColors] ?? '#e2e8f0';

    const eqWeaponId = this.game.economy.getEquippedWeapon().def.id;
    if (eqWeaponId !== this.lastWeaponSlotId) {
      this.lastWeaponSlotId = eqWeaponId;
      this.weaponSlotEl.innerHTML = getWeaponThumbHTML(eqWeaponId);
    }

    if (s.mode === 'combat') {
      this.levelText.textContent = s.levelName.startsWith('Duel:')
        ? `${s.levelName} · 1v1`
        : `${s.levelName} · W${Math.min(s.waveIndex, s.totalWaves)}/${s.totalWaves} · ${s.enemiesRemaining} left`;
    } else {
      this.levelText.textContent = `Soulforge Village`;
    }

    if (s.bossName) {
      this.bossWrap.style.display = 'block';
      this.bossNameText.textContent = `${s.bossName}${s.bossPhase === 2 ? ' (PHASE 2)' : ''}`;
      this.bossHpText.textContent = `${s.bossHp} / ${s.bossMaxHp}`;
      this.bossFill.style.width = `${Math.max(0, Math.min(100, (s.bossHp / s.bossMaxHp) * 100))}%`;
    } else {
      this.bossWrap.style.display = 'none';
    }

    if (s.comboStep >= 2) {
      this.comboEl.textContent = s.comboStep === 4 ? 'FINISHER!' : `${s.comboStep} HIT COMBO!`;
      this.comboEl.classList.add('active');
    } else {
      this.comboEl.classList.remove('active');
    }

    const diffClasses = ['diff-easy', 'diff-normal', 'diff-hard', 'diff-master', 'diff-mythic'];
    const applyDiffClass = (el: HTMLElement, difficulty?: string) => {
      el.classList.remove(...diffClasses);
      if (difficulty) {
        el.classList.add(`diff-${difficulty.toLowerCase()}`);
      }
    };

    if (!this.activeModal && !this.guideActive && s.mode === 'lobby' && s.nearbyNPC) {
      this.interactGroup.classList.add('visible');
      applyDiffClass(this.interactBtn);
      this.interactBtn.querySelector('#interact-label')!.textContent = `${s.nearbyNPC.name} · ${s.nearbyNPC.role}`;
      if (s.nearbyNPC.duelId) {
        this.challengeBtn.style.display = 'inline-flex';
        applyDiffClass(this.challengeBtn, s.nearbyNPC.duelDifficulty);
        this.challengeBtn.querySelector('#challenge-label')!.textContent = `Duel · ${s.nearbyNPC.duelDifficulty}`;
      } else {
        this.challengeBtn.style.display = 'none';
      }
    } else if (!this.activeModal && !this.guideActive && s.mode === 'lobby' && s.nearbyVillager) {
      this.interactGroup.classList.add('visible');
      applyDiffClass(this.interactBtn, s.nearbyVillager.difficulty);
      this.interactBtn.querySelector('#interact-label')!.textContent = `Duel ${s.nearbyVillager.name} · ${s.nearbyVillager.difficulty}`;
      this.challengeBtn.style.display = 'none';
    } else {
      this.interactGroup.classList.remove('visible');
    }

    const shortSpellNames: Record<string, string> = {
      Fireball: 'Fire',
      'Ice Shards': 'Ice',
      'Wind Slash': 'Wind',
      'Lightning Strike': 'Bolt',
      Earthquake: 'Quake',
      'Meteor Rain': 'Meteor',
      'Arcane Nova': 'Nova',
      'Tempest Vortex': 'Vortex',
      'Astral Judgment': 'Astral',
    };
    const magicIconHtml = s.magicName ? HUD_ICON.spark : HUD_ICON.magicLock;
    const magicLabel = s.magicName ? (shortSpellNames[s.magicName] ?? s.magicName.slice(0, 6)) : 'Magic';
    this.magicIconEl.innerHTML = magicIconHtml;
    this.magicLabelEl.textContent = magicLabel;
    this.dkMagicIconEl.innerHTML = magicIconHtml;
    this.dkMagicLabelEl.textContent = magicLabel;
    this.setCdOverlay(this.magicCdEl, s.magicCooldown, s.magicMaxCooldown);
    this.setCdOverlay(this.heavyCdEl, s.heavyCooldown, s.heavyMaxCooldown);
    this.setCdOverlay(this.dodgeCdEl, s.dodgeCooldown, s.dodgeMaxCooldown);
    this.setCdOverlay(this.dkMagicCdEl, s.magicCooldown, s.magicMaxCooldown);
    this.setCdOverlay(this.dkHeavyCdEl, s.heavyCooldown, s.heavyMaxCooldown);
    this.setCdOverlay(this.dkDodgeCdEl, s.dodgeCooldown, s.dodgeMaxCooldown);
    if (s.petHasActive) {
      this.petBtnEl.style.display = 'flex';
      this.dkPetBtnEl.style.display = 'flex';
      const petLbl = s.petInvis ? 'Cloak!' : s.petName?.includes('Chameleon') ? 'Cloak' : s.petName?.includes('Wolf') ? 'Howl' : s.petName?.includes('Dragon') ? 'Star' : 'Pet';
      this.petLabelEl.textContent = petLbl;
      this.dkPetLabelEl.textContent = petLbl;
      this.petBtnEl.classList.toggle('is-active', s.petInvis);
      this.dkPetBtnEl.classList.toggle('is-active', s.petInvis);
      this.setCdOverlay(this.petCdEl, s.petCooldown, s.petMaxCooldown);
      this.setCdOverlay(this.dkPetCdEl, s.petCooldown, s.petMaxCooldown);
    } else {
      this.petBtnEl.style.display = 'none';
      this.dkPetBtnEl.style.display = 'none';
    }
    this.lockBtnLabel.textContent = s.lockedTargetName ? 'Locked' : 'Lock';
    if (s.walkthrough && !this.activeModal && !this.guideActive && s.mode === 'lobby') {
      const wt = s.walkthrough;
      this.walkthroughCard.style.display = 'flex';
      this.walkthroughCard.style.borderColor = wt.accent;
      this.walkthroughCard.querySelector('#wt-step')!.textContent = wt.role.toUpperCase();
      (this.walkthroughCard.querySelector('#wt-step') as HTMLElement).style.color = wt.accent;
      this.walkthroughCard.querySelector('#wt-dist')!.textContent = wt.dist <= 5 ? 'Here!' : `${wt.dist}m →`;
      this.walkthroughCard.querySelector('#wt-title')!.textContent = wt.title;
      this.walkthroughCard.querySelector('#wt-desc')!.textContent = wt.desc;
      this.walkthroughCard.querySelector('#wt-next')!.textContent = wt.step >= wt.total ? 'Got It!' : 'Next →';
    } else {
      this.walkthroughCard.style.display = 'none';
    }
    this.controlsLayer.style.display = this.activeModal || this.guideActive ? 'none' : 'block';
  }

  private setCdOverlay(el: HTMLElement, cd: number, maxCd: number): void {
    if (cd > 0.05) {
      const pct = Math.max(0, Math.min(100, (cd / Math.max(0.1, maxCd)) * 100));
      el.style.display = 'flex';
      el.style.background = `conic-gradient(rgba(5,7,12,0.82) ${pct}%, rgba(5,7,12,0.18) ${pct}%)`;
      el.textContent = cd.toFixed(1);
    } else {
      el.style.display = 'none';
    }
  }

  showDamageNumber(evt: FloatingDamageEvent): void {
    const el = document.createElement('div');
    el.className = `dmg-num${evt.isCrit ? ' crit' : ''}${evt.isPlayer ? ' player' : ''}`;
    el.textContent = evt.isCrit ? `${evt.value}!` : String(evt.value);
    el.style.left = `${evt.x}px`;
    el.style.top = `${evt.y}px`;
    if (evt.color) el.style.color = evt.color;
    this.damageLayer.appendChild(el);
    window.setTimeout(() => el.remove(), 740);
  }

  showLootNotify(notif: LootNotification): void {
    const chip = document.createElement('div');
    chip.className = 'loot-chip';
    chip.style.borderLeftColor = ECONOMY_CONFIG.rarityColors[notif.rarity];
    chip.textContent = `+${notif.qty} ${notif.name}`;
    this.lootFeed.appendChild(chip);
    while (this.lootFeed.children.length > 4) {
      this.lootFeed.firstElementChild?.remove();
    }
    window.setTimeout(() => chip.remove(), 2900);
  }

  showToast(msg: string, tone: 'info' | 'good' | 'warn' = 'info'): void {
    const t = document.createElement('div');
    t.className = `toast ${tone}`;
    t.textContent = msg;
    this.toastHost.appendChild(t);
    window.setTimeout(() => t.remove(), 2700);
  }

  showWaveBanner(title: string, sub?: string): void {
    this.waveBannerTitle.textContent = title;
    this.waveBannerSub.textContent = sub ?? '';
    this.waveBanner.classList.add('show');
    if (this.waveBannerTimer !== null) window.clearTimeout(this.waveBannerTimer);
    this.waveBannerTimer = window.setTimeout(() => {
      this.waveBanner.classList.remove('show');
    }, 2400);
  }

  openNPC(npcId: NPCId): void {
    this.openModal(npcId);
  }

  toggleInventory(): void {
    if (this.activeModal === 'inventory') {
      this.closeModal();
    } else {
      this.openModal('inventory');
    }
  }

  openModal(modal: ActiveModal): void {
    if (!modal) {
      this.closeModal();
      return;
    }
    this.game.audio.unlock();
    this.game.audio.playUI();
    this.activeModal = modal;
    this.pendingSellUid = null;
    this.confirmSellAllMats = false;
    this.confirmReset = false;
    this.game.setUIBlocked(true);
    this.renderModal();
  }

  closeModal(): void {
    this.activeModal = null;
    this.pendingSellUid = null;
    this.confirmSellAllMats = false;
    this.confirmReset = false;
    this.modalHost.style.display = 'none';
    this.modalHost.innerHTML = '';
    if (!this.guideActive && (this.mode === 'lobby' || this.mode === 'combat')) {
      this.game.setUIBlocked(false);
    }
  }

  openGuide(): void {
    this.closeModal();
    this.guideActive = true;
    this.guideIndex = 0;
    this.game.setUIBlocked(true);
    this.controlsLayer.style.display = 'none';
    this.interactGroup.classList.remove('visible');
    window.addEventListener('keydown', this.guideKeyHandler);
    this.renderGuide();
  }

  closeGuide(): void {
    this.guideActive = false;
    this.guideEl.style.display = 'none';
    this.guideEl.innerHTML = '';
    window.removeEventListener('keydown', this.guideKeyHandler);
    if (!this.game.save.data.hasSeenTutorial) {
      this.game.save.data.hasSeenTutorial = true;
      this.game.save.scheduleSave();
    }
    if (this.mode === 'lobby' || this.mode === 'combat') {
      this.game.setUIBlocked(false);
    }
    this.game.audio.playUI();
  }

  private renderGuide(): void {
    const slide = this.guideSlides[this.guideIndex];
    const total = this.guideSlides.length;
    const isLast = this.guideIndex === total - 1;
    const dots = this.guideSlides
      .map(
        (s, i) =>
          `<button type="button" class="guide-dot ${i === this.guideIndex ? 'active' : ''}" data-gdot="${i}" aria-label="${s.title}"></button>`
      )
      .join('');

    this.guideEl.className = 'modal-backdrop guide-backdrop';
    this.guideEl.style.display = 'flex';
    this.guideEl.innerHTML = `
      <div class="guide-card">
        <div class="guide-top-row">
          <span class="guide-badge">${slide.badge}</span>
          <button type="button" class="btn btn-secondary btn-sm" id="guide-skip">Skip Tour ✕</button>
        </div>
        <div class="guide-main">
          <div class="guide-art"><img src="./guide/${slide.key}.jpg" alt="${slide.title}" loading="eager" /></div>
          <div class="guide-copy">
            <h2>${slide.title}</h2>
            <div class="guide-loc">📍 ${slide.location}</div>
            <p class="guide-body">${slide.body}</p>
            <div class="guide-tip">💡 ${slide.tip}</div>
          </div>
        </div>
        <div class="guide-footer">
          <div class="guide-dots">${dots}</div>
          <div class="guide-nav">
            <button type="button" class="btn btn-secondary btn-sm" id="guide-prev" ${this.guideIndex === 0 ? 'disabled' : ''}>← Back</button>
            <button type="button" class="btn ${isLast ? 'btn-play' : 'btn-primary'} btn-sm guide-next-btn" id="guide-next">
              ${isLast ? 'Defend Village!' : 'Next →'}
            </button>
          </div>
        </div>
      </div>
    `;

    this.guideEl.querySelector('#guide-skip')!.addEventListener('click', () => this.closeGuide());
    this.guideEl.querySelector('#guide-prev')?.addEventListener('click', () => {
      if (this.guideIndex > 0) {
        this.guideIndex -= 1;
        this.game.audio.playUI();
        this.renderGuide();
      }
    });
    this.guideEl.querySelector('#guide-next')!.addEventListener('click', () => {
      if (isLast) {
        this.closeGuide();
      } else {
        this.guideIndex += 1;
        this.game.audio.playUI();
        this.renderGuide();
      }
    });
    this.guideEl.querySelectorAll('[data-gdot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number((btn as HTMLElement).dataset.gdot);
        if (Number.isFinite(idx)) {
          this.guideIndex = idx;
          this.game.audio.playUI();
          this.renderGuide();
        }
      });
    });
  }

  showCombatSummary(summary: CombatSummary): void {
    this.lastSummary = summary;
    this.activeModal = null;
    this.modalHost.style.display = 'flex';
    this.modalHost.className = 'modal-backdrop';

    const gainedEntries = Object.entries(summary.materialsGained);
    const lootHtml =
      gainedEntries.length > 0
        ? gainedEntries
            .map(([matId, qty]) => {
              const m = getMaterial(matId);
              const col = ECONOMY_CONFIG.rarityColors[m.rarity];
              return `<div class="loot-chip" style="border-left-color:${col}">+${qty} ${m.name}</div>`;
            })
            .join('')
        : `<p class="card-desc">No materials collected this run.</p>`;

    this.modalHost.innerHTML = `
      <div class="modal-panel" style="max-width:560px;">
        <div class="modal-header">
          <h2 style="color:${summary.victory ? '#4ade80' : '#f87171'}">
            ${summary.victory ? '🏆 VICTORY!' : '💀 DEFEATED'} — ${summary.levelName}
          </h2>
        </div>
        <div class="modal-body">
          <div class="summary-stats">
            <div class="summary-box"><div class="big">${summary.enemiesDefeated}</div><div class="lbl">Enemies Slain</div></div>
            <div class="summary-box"><div class="big">${summary.bossDefeated ? 'YES' : 'NO'}</div><div class="lbl">${summary.bossName}</div></div>
            <div class="summary-box"><div class="big">${summary.elapsedSeconds}s</div><div class="lbl">Time</div></div>
          </div>
          ${summary.nextLevelUnlocked ? `<div class="toast good" style="text-align:center;">🔓 Level ${summary.nextLevelUnlocked} Unlocked!</div>` : ''}
          <div>
            <h4 style="font-size:13px;margin-bottom:6px;">Materials Obtained</h4>
            <div style="display:flex;flex-wrap:wrap;gap:6px;">${lootHtml}</div>
          </div>
          ${
            !summary.victory && summary.canRevive
              ? `<div style="display:flex;justify-content:center;margin-top:4px;">
                   <button class="btn btn-success" id="sum-revive" style="padding:12px 24px;font-size:15px;box-shadow:0 8px 24px rgba(34,197,94,0.38);">
                     📺 Watch Ad to Revive (Full HP)
                   </button>
                 </div>`
              : !summary.victory
                ? `<div style="text-align:center;font-size:12px;color:#94a3b8;">Revive already used this run (1 per battle).</div>`
                : ''
          }
          <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:8px;">
            <button class="btn btn-primary" id="sum-lobby">🏠 Return to Lobby</button>
            <button class="btn btn-secondary" id="sum-retry">🔄 ${summary.levelName.startsWith('Duel:') ? 'Rematch Duelist' : summary.victory ? 'Replay Level' : 'Retry Level'}</button>
            ${
              summary.victory && summary.nextLevelUnlocked
                ? `<button class="btn btn-success" id="sum-next">⚔️ Enter Level ${summary.nextLevelUnlocked}</button>`
                : ''
            }
          </div>
        </div>
      </div>
    `;

    this.modalHost.querySelector('#sum-lobby')!.addEventListener('click', () => {
      this.closeModal();
      this.game.enterLobby();
    });
    this.modalHost.querySelector('#sum-retry')!.addEventListener('click', () => {
      const duelDef = this.game.getActiveDuelistDef();
      const id = this.lastSummary?.levelId ?? 1;
      this.closeModal();
      if (duelDef) {
        this.game.startDuel(duelDef);
      } else {
        this.game.startLevel(id);
      }
    });
    const reviveBtn = this.modalHost.querySelector('#sum-revive') as HTMLButtonElement | null;
    if (reviveBtn) {
      reviveBtn.addEventListener('click', () => {
        void this.handleWatchAdToRevive(reviveBtn);
      });
    }
    const nextBtn = this.modalHost.querySelector('#sum-next');
    if (nextBtn && summary.nextLevelUnlocked) {
      nextBtn.addEventListener('click', () => {
        const nextId = summary.nextLevelUnlocked!;
        this.closeModal();
        this.game.startLevel(nextId);
      });
    }
  }

  private async handleWatchAdToRevive(btn: HTMLButtonElement): Promise<void> {
    if (!this.game.canReviveCurrentRun()) return;
    btn.disabled = true;
    btn.textContent = '⏳ Loading Ad…';
    this.game.audio.setPaused(true);

    const res = await this.game.sdk.requestRewardedAd('soulforge-combat-revive-v1');
    if (res.unavailable) {
      // Local browser dev preview (real ads run inside YouTube Playables)
      const earned = await this.showLocalAdPreviewModal();
      this.game.audio.setPaused(false);
      if (earned) {
        this.closeModal();
        this.game.revivePlayer();
      } else {
        btn.disabled = false;
        btn.textContent = '📺 Watch Ad to Revive (Full HP)';
        this.showToast('Ad cancelled — revive not granted.', 'warn');
      }
      return;
    }

    this.game.audio.setPaused(false);
    if (res.earned) {
      this.closeModal();
      this.game.revivePlayer();
    } else {
      btn.disabled = false;
      btn.textContent = '📺 Watch Ad to Revive (Full HP)';
      this.showToast(res.error ? `Ad unavailable: ${res.error}` : 'Ad dismissed — revive not granted.', 'warn');
    }
  }

  private showLocalAdPreviewModal(): Promise<boolean> {
    return new Promise((resolve) => {
      const overlay = document.createElement('div');
      overlay.className = 'modal-backdrop';
      overlay.style.zIndex = '80';
      let remaining = 3;
      overlay.innerHTML = `
        <div class="modal-panel" style="max-width:400px;text-align:center;">
          <div class="modal-header" style="justify-content:center;">
            <h2>📺 Rewarded Ad Preview</h2>
          </div>
          <div class="modal-body" style="align-items:center;">
            <p class="card-desc">Local dev simulation (real ads run via <code>ytgame.ads.requestRewardedAd</code> inside YouTube Playables).</p>
            <div style="font-size:38px;font-weight:900;color:#fde047;" id="ad-cd">${remaining}</div>
            <div class="progress-track" style="width:100%;">
              <div class="progress-fill" id="ad-bar" style="width:0%;transition:width 0.95s linear;"></div>
            </div>
            <button class="btn btn-secondary btn-sm" id="ad-cancel">✕ Close Early (No Revive)</button>
          </div>
        </div>
      `;
      this.root.appendChild(overlay);
      const cdEl = overlay.querySelector('#ad-cd')!;
      const barEl = overlay.querySelector('#ad-bar') as HTMLElement;
      window.setTimeout(() => { barEl.style.width = '33%'; }, 40);

      let done = false;
      const finish = (earned: boolean) => {
        if (done) return;
        done = true;
        window.clearInterval(timer);
        overlay.remove();
        resolve(earned);
      };

      const timer = window.setInterval(() => {
        remaining -= 1;
        if (remaining <= 0) {
          finish(true);
          return;
        }
        cdEl.textContent = String(remaining);
        barEl.style.width = `${((3 - remaining) / 3) * 100}%`;
      }, 1000);

      overlay.querySelector('#ad-cancel')!.addEventListener('click', () => finish(false));
    });
  }

  private renderModal(): void {
    if (!this.activeModal) return;
    this.modalHost.style.display = 'flex';
    this.modalHost.className = 'modal-backdrop';

    let title = '';
    let body = '';

    switch (this.activeModal) {
      case 'blacksmith':
        title = '⚒️ Master Kuro — Blacksmith Forge';
        body = this.renderBlacksmithBody();
        break;
      case 'weapon_merchant':
        title = '⚔️ Rina Steel — Weapon Marketplace';
        body = this.renderWeaponMerchantBody();
        break;
      case 'magic_merchant':
        title = '✨ Sage Lyra — Magic Shop';
        body = this.renderMagicShopBody();
        break;
      case 'material_merchant':
        title = '💎 Torin — Material Merchant';
        body = this.renderMaterialMerchantBody();
        break;
      case 'level_guide':
        title = '🌀 Realm Portal — Level Select';
        body = this.renderLevelSelectBody();
        break;
      case 'style_shop':
        title = '🎨 Hero Wardrobe — Funky Style Shop';
        body = this.renderStyleShopBody();
        break;
      case 'pet_shop':
        title = '🐾 Mina — Pets Shop';
        body = this.renderPetShopBody();
        break;
      case 'duels':
        title = '⚔️ Soulforge Duel Arena — Challenge NPCs';
        body = this.renderDuelsBody();
        break;
      case 'inventory':
        title = '🎒 Inventory';
        body = this.renderInventoryBody();
        break;
      case 'settings':
        title = '⚙️ Settings';
        body = this.renderSettingsBody();
        break;
      case 'controls':
        title = '🎮 Controls';
        body = this.renderControlsBody();
        break;
      case 'credits':
        title = '⭐ Credits';
        body = this.renderCreditsBody();
        break;
    }

    const duelTarget = this.activeModal ? getDuelistByNPC(this.activeModal) : undefined;
    const duelBtnHtml = duelTarget
      ? `<button class="btn btn-danger btn-sm" id="modal-duel-npc" data-duel="${duelTarget.id}">⚔️ Duel ${duelTarget.name}</button>`
      : '';

    this.modalHost.innerHTML = `
      <div class="modal-panel">
        <div class="modal-header">
          <h2>${title}</h2>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;justify-content:flex-end;">
            ${duelBtnHtml}
            <span class="coin-pill">🪙 ${this.game.save.data.coins}</span>
            <button class="btn btn-secondary btn-sm" id="modal-close">✕ Close</button>
          </div>
        </div>
        <div class="modal-body">${body}</div>
      </div>
    `;

    this.modalHost.querySelector('#modal-close')!.addEventListener('click', () => this.closeModal());
    this.bindModalActions();
  }

  private renderBlacksmithBody(): string {
    const tabs = `
      <div class="modal-tabs">
        <button class="btn btn-sm ${this.forgeTab === 'swords' ? 'btn-primary' : 'btn-secondary'}" data-ftab="swords">Swords</button>
        <button class="btn btn-sm ${this.forgeTab === 'gear' ? 'btn-primary' : 'btn-secondary'}" data-ftab="gear">Armor & Gear</button>
      </div>
    `;

    if (this.forgeTab === 'gear') {
      const slotLabel: Record<string, string> = { armor: 'Armor', knee_pads: 'Knee Pads', hand_guards: 'Hand Guards' };
      const cards = this.game.economy.getAllGear().map((g) => {
        const col = ECONOMY_CONFIG.rarityColors[g.rarity];
        const owned = this.game.economy.ownsGear(g.id);
        const check = this.game.economy.canCraftGear(g);
        const reqs = g.ingredients
          .map((ing) => {
            const m = getMaterial(ing.materialId);
            const have = this.game.economy.getMaterialQty(ing.materialId);
            const ok = have >= ing.qty;
            return `<div class="${ok ? 'req-ok' : 'req-miss'}">${ok ? '✓' : '✗'} ${m.name}: ${have} / ${ing.qty}</div>`;
          })
          .join('');
        return `
          <div class="item-card ${owned ? 'equipped' : ''}">
            <div class="card-header-with-thumb">
              ${getGearThumbHTML(g.id)}
              <div class="card-header-meta">
                <div class="card-title-row"><span class="card-name" style="color:${col}">${g.name}</span></div>
                <span class="rarity-tag" style="color:${col};align-self:flex-start;">${slotLabel[g.slot]} · -${Math.round(g.damageReduction * 100)}% DMG</span>
              </div>
            </div>
            <div class="card-desc">${g.description}</div>
            <div class="req-list">${reqs}</div>
            <div class="card-actions">
              ${owned ? `<button class="btn btn-success btn-sm" disabled>Owned</button>` : `<button class="btn btn-primary btn-sm" data-forge-gear="${g.id}" ${check.ok ? '' : 'disabled'}>Forge ${slotLabel[g.slot]}</button>`}
            </div>
          </div>
        `;
      }).join('');
      return `${tabs}<p class="card-desc">Forge Armor, Knee Pads, and Hand Guards to reduce all incoming damage (up to 72% total).</p><div class="card-grid">${cards}</div>`;
    }

    const cards = RECIPES.map((r) => {
      const w = getWeapon(r.weaponId);
      const col = ECONOMY_CONFIG.rarityColors[w.rarity];
      const check = this.game.economy.canCraft(r);
      const reqs = r.ingredients
        .map((ing) => {
          const m = getMaterial(ing.materialId);
          const have = this.game.economy.getMaterialQty(ing.materialId);
          const ok = have >= ing.qty;
          return `<div class="${ok ? 'req-ok' : 'req-miss'}">${ok ? '✓' : '✗'} ${m.name}: ${have} / ${ing.qty}</div>`;
        })
        .join('');

      return `
        <div class="item-card">
          <div class="card-header-with-thumb">
            ${getWeaponThumbHTML(w.id)}
            <div class="card-header-meta">
              <div class="card-title-row">
                <span class="card-name" style="color:${col}">${w.name}</span>
              </div>
              <span class="rarity-tag" style="color:${col};align-self:flex-start;">${ECONOMY_CONFIG.rarityLabels[w.rarity]}</span>
            </div>
          </div>
          <div class="stat-row">
            <span>DMG ${w.damage}</span>
            <span>SPD ${Math.round(w.attackSpeed * 100)}%</span>
            <span>CRIT ${Math.round(w.critChance * 100)}%</span>
            <span style="color:var(--gold)">Sell: ${w.sellPrice}🪙</span>
          </div>
          <div class="card-desc">${w.passiveLabel} · ${r.craftHint}</div>
          <div class="req-list">${reqs}</div>
          <div class="card-actions">
            <button class="btn btn-primary btn-sm" data-craft="${r.id}" ${check.ok ? '' : 'disabled'}>
              ⚒️ Forge Sword
            </button>
          </div>
        </div>
      `;
    }).join('');

    return `
      ${tabs}
      <p class="card-desc">Gather materials from combat waves & bosses to forge swords. Sell forged swords to Rina Steel to earn coins for Magic!</p>
      <div class="card-grid">${cards}</div>
    `;
  }

  private renderWeaponMerchantBody(): string {
    const tabs = `
      <div class="modal-tabs">
        <button class="btn btn-sm ${this.weaponShopTab === 'sell' ? 'btn-primary' : 'btn-secondary'}" data-wtab="sell">Sell Forged Swords</button>
        <button class="btn btn-sm ${this.weaponShopTab === 'buy' ? 'btn-primary' : 'btn-secondary'}" data-wtab="buy">Buy Swords</button>
        <button class="btn btn-sm ${this.weaponShopTab === 'gear' ? 'btn-primary' : 'btn-secondary'}" data-wtab="gear">Buy Armor & Gear</button>
      </div>
    `;

    if (this.weaponShopTab === 'gear') {
      const slotLabel: Record<string, string> = { armor: 'Armor', knee_pads: 'Knee Pads', hand_guards: 'Hand Guards' };
      const buyable = this.game.economy.getAllGear().filter((g) => Boolean(g.buyPrice));
      const cards = buyable.map((g) => {
        const col = ECONOMY_CONFIG.rarityColors[g.rarity];
        const owned = this.game.economy.ownsGear(g.id);
        const canBuy = !owned && this.game.save.data.coins >= (g.buyPrice ?? 99999);
        return `
          <div class="item-card ${owned ? 'equipped' : ''}">
            <div class="card-header-with-thumb">
              ${getGearThumbHTML(g.id)}
              <div class="card-header-meta">
                <div class="card-title-row"><span class="card-name" style="color:${col}">${g.name}</span></div>
                <span class="rarity-tag" style="color:${col};align-self:flex-start;">${slotLabel[g.slot]} · -${Math.round(g.damageReduction * 100)}% DMG</span>
              </div>
            </div>
            <div class="card-desc">${g.description}</div>
            <div class="card-actions">
              ${owned ? `<button class="btn btn-success btn-sm" disabled>Owned</button>` : `<button class="btn btn-primary btn-sm" data-buy-gear="${g.id}" ${canBuy ? '' : 'disabled'}>Buy (${g.buyPrice}🪙)</button>`}
            </div>
          </div>
        `;
      }).join('');
      return `${tabs}<p class="card-desc">Buy starter Armor, Knee Pads, and Hand Guards here — or forge Rare/Epic/Legendary sets at Master Kuro's Blacksmith!</p><div class="card-grid">${cards}</div>`;
    }

    if (this.weaponShopTab === 'sell') {
      const eq = this.game.economy.getEquippedWeapon().def;
      const cards = this.game.save.data.weapons
        .map((ow) => {
          const w = getWeapon(ow.defId);
          const col = ECONOMY_CONFIG.rarityColors[w.rarity];
          const isEq = ow.uid === this.game.save.data.equippedWeaponUid;
          const diff = w.damage - eq.damage;
          const confirming = this.pendingSellUid === ow.uid;
          return `
            <div class="item-card ${isEq ? 'equipped' : ''}">
              <div class="card-header-with-thumb">
                ${getWeaponThumbHTML(w.id)}
                <div class="card-header-meta">
                  <div class="card-title-row">
                    <span class="card-name" style="color:${col}">${w.name}</span>
                  </div>
                  <span class="rarity-tag" style="color:${col};align-self:flex-start;">${isEq ? 'EQUIPPED' : w.rarity}</span>
                </div>
              </div>
              <div class="stat-row">
                <span>DMG ${w.damage} (${diff >= 0 ? '+' : ''}${diff})</span>
                <span>CRIT ${Math.round(w.critChance * 100)}%</span>
                <span style="color:var(--gold)">Value: ${w.sellPrice}🪙</span>
              </div>
              <div class="card-desc">${w.passiveLabel}</div>
              <div class="card-actions">
                ${
                  isEq
                    ? `<button class="btn btn-secondary btn-sm" disabled>Equipped</button>`
                    : confirming
                      ? `<button class="btn btn-danger btn-sm" data-sell-confirm="${ow.uid}">Confirm Sell (${w.sellPrice}🪙)</button>
                         <button class="btn btn-secondary btn-sm" data-sell-cancel="1">Cancel</button>`
                      : `<button class="btn btn-success btn-sm" data-sell="${ow.uid}" data-rarity="${w.rarity}">Sell for ${w.sellPrice}🪙</button>
                         <button class="btn btn-secondary btn-sm" data-equip-weapon="${ow.uid}">Equip</button>`
                }
              </div>
            </div>
          `;
        })
        .join('');
      return `${tabs}<p class="card-desc">Selling forged swords is the main way to earn coins for unlocking elemental magic.</p><div class="card-grid">${cards}</div>`;
    }

    const buyCards = ECONOMY_CONFIG.weaponMerchantStock
      .map((id) => {
        const w = getWeapon(id);
        const col = ECONOMY_CONFIG.rarityColors[w.rarity];
        const canAfford = this.game.save.data.coins >= (w.buyPrice ?? 99999);
        return `
          <div class="item-card">
            <div class="card-header-with-thumb">
              ${getWeaponThumbHTML(w.id)}
              <div class="card-header-meta">
                <div class="card-title-row">
                  <span class="card-name" style="color:${col}">${w.name}</span>
                </div>
                <span class="rarity-tag" style="color:${col};align-self:flex-start;">${w.rarity}</span>
              </div>
            </div>
            <div class="stat-row"><span>DMG ${w.damage}</span><span>SPD ${Math.round(w.attackSpeed * 100)}%</span><span>Sell ${w.sellPrice}🪙</span></div>
            <div class="card-desc">${w.description}</div>
            <div class="card-actions">
              <button class="btn btn-primary btn-sm" data-buy-weapon="${w.id}" ${canAfford ? '' : 'disabled'}>Buy (${w.buyPrice}🪙)</button>
            </div>
          </div>
        `;
      })
      .join('');
    return `${tabs}<div class="card-grid">${buyCards}</div>`;
  }

  private renderMagicShopBody(): string {
    const cards = this.game.economy
      .getAllMagic()
      .map((m) => {
        const lvl = this.game.save.data.unlockedMagic[m.id] ?? 0;
        const unlocked = lvl > 0;
        const isEq = this.game.save.data.equippedMagicId === m.id;
        const dmg = unlocked ? m.damage + (lvl - 1) * m.upgradeDamagePerLevel : m.damage;
        const upgCost = unlocked ? this.game.economy.getMagicUpgradeCost(m, lvl) : 0;
        const req = this.game.economy.checkMagicUnlock(m);
        const canBuy = req.unlocked && this.game.save.data.coins >= m.price;
        const canUpg = unlocked && lvl < m.maxLevel && this.game.save.data.coins >= upgCost;

        return `
          <div class="item-card ${isEq ? 'equipped' : ''}">
            <div class="card-header-with-thumb">
              ${getMagicThumbHTML(m.id)}
              <div class="card-header-meta">
                <div class="card-title-row">
                  <span class="card-name">${m.name}</span>
                </div>
                <span class="rarity-tag" style="color:${m.color};align-self:flex-start;">${unlocked ? `Lv.${lvl}/${m.maxLevel}` : 'LOCKED'}</span>
              </div>
            </div>
            <div class="stat-row">
              <span>DMG ${dmg}</span>
              <span>CD ${m.cooldown}s</span>
              <span>${m.element.toUpperCase()}</span>
            </div>
            <div class="card-desc">${m.description}</div>
            ${!unlocked && !req.unlocked ? `<div class="req-miss" style="font-size:11px;font-weight:700;">🔒 Requirement: ${req.reason}</div>` : ''}
            <div class="card-actions">
              ${
                !unlocked
                  ? `<button class="btn btn-primary btn-sm" data-buy-magic="${m.id}" ${canBuy ? '' : 'disabled'}>${req.unlocked ? `Unlock (${m.price}🪙)` : `Locked (${m.price}🪙)`}</button>`
                  : `
                    <button class="btn ${isEq ? 'btn-success' : 'btn-secondary'} btn-sm" data-equip-magic="${m.id}" ${isEq ? 'disabled' : ''}>
                      ${isEq ? 'Equipped' : 'Equip'}
                    </button>
                    ${
                      lvl < m.maxLevel
                        ? `<button class="btn btn-primary btn-sm" data-upg-magic="${m.id}" ${canUpg ? '' : 'disabled'}>Upgrade (${upgCost}🪙)</button>`
                        : `<span style="font-size:11px;color:var(--gold);font-weight:800;">MAX</span>`
                    }
                  `
              }
            </div>
          </div>
        `;
      })
      .join('');

    return `
      <p class="card-desc">Magic abilities can <strong>only</strong> be unlocked using coins earned from selling forged equipment.</p>
      <div class="card-grid">${cards}</div>
    `;
  }

  private renderMaterialMerchantBody(): string {
    const tabs = `
      <div class="modal-tabs">
        <button class="btn btn-sm ${this.matShopTab === 'buy' ? 'btn-primary' : 'btn-secondary'}" data-mtab="buy">🛒 Buy Common Materials</button>
        <button class="btn btn-sm ${this.matShopTab === 'sell' ? 'btn-primary' : 'btn-secondary'}" data-mtab="sell">💰 Sell Owned Materials</button>
      </div>
    `;

    if (this.matShopTab === 'buy') {
      const cards = ECONOMY_CONFIG.materialBuyEnabled
        .map((id) => {
          const m = getMaterial(id);
          const col = ECONOMY_CONFIG.rarityColors[m.rarity];
          const have = this.game.economy.getMaterialQty(m.id);
          const canBuy = this.game.save.data.coins >= (m.buyPrice ?? 9999);
          return `
            <div class="item-card">
              <div class="card-header-with-thumb">
                ${getMaterialThumbHTML(m.id)}
                <div class="card-header-meta">
                  <div class="card-title-row">
                    <span class="card-name" style="color:${col}">${m.name}</span>
                  </div>
                  <span class="rarity-tag" style="align-self:flex-start;">Owned: ${have}</span>
                </div>
              </div>
              <div class="card-desc">${m.description}</div>
              <div class="card-actions">
                <button class="btn btn-primary btn-sm" data-buy-mat="${m.id}" ${canBuy ? '' : 'disabled'}>Buy 1 (${m.buyPrice}🪙)</button>
              </div>
            </div>
          `;
        })
        .join('');
      return `${tabs}<p class="card-desc">Rare, Epic, and Legendary materials can only be dropped by tough enemies & bosses.</p><div class="card-grid">${cards}</div>`;
    }

    const ownedMats = MATERIALS.filter((m) => this.game.economy.getMaterialQty(m.id) > 0);
    if (ownedMats.length === 0) {
      return `${tabs}<p class="card-desc">Your material pouch is empty. Enter a level to gather loot!</p>`;
    }
    const { count: totalCount, totalCoins } = this.game.economy.getTotalMaterialsSellValue();
    const sellAllBar = `
      <div class="setting-row" style="padding:10px 14px;">
        <span>Total Pouch Value: <strong>${totalCount}</strong> items (<span class="coin-pill">🪙 ${totalCoins}</span>)</span>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          ${
            this.confirmSellAllMats
              ? `<button class="btn btn-danger btn-sm" id="btn-sell-all-mats-confirm">Confirm Sell All (${totalCoins}🪙)</button>
                 <button class="btn btn-secondary btn-sm" id="btn-sell-all-mats-cancel">Cancel</button>`
              : `<button class="btn btn-success btn-sm" id="btn-sell-all-mats">💰 Sell All Items (${totalCoins}🪙)</button>`
          }
        </div>
      </div>
    `;
    const cards = ownedMats
      .map((m) => {
        const col = ECONOMY_CONFIG.rarityColors[m.rarity];
        const qty = this.game.economy.getMaterialQty(m.id);
        const stackTotal = m.sellPrice * qty;
        return `
          <div class="item-card">
            <div class="card-header-with-thumb">
              ${getMaterialThumbHTML(m.id)}
              <div class="card-header-meta">
                <div class="card-title-row">
                  <span class="card-name" style="color:${col}">${m.name}</span>
                </div>
                <span class="rarity-tag" style="align-self:flex-start;">×${qty}</span>
              </div>
            </div>
            <div class="card-desc">Sells for ${m.sellPrice}🪙 each (Stack: ${stackTotal}🪙)</div>
            <div class="card-actions">
              <button class="btn btn-success btn-sm" data-sell-mat="${m.id}">Sell 1 (${m.sellPrice}🪙)</button>
              <button class="btn btn-primary btn-sm" data-sell-mat-all="${m.id}">Sell All (${stackTotal}🪙)</button>
            </div>
          </div>
        `;
      })
      .join('');
    return `${tabs}${sellAllBar}<div class="card-grid">${cards}</div>`;
  }

  private renderLevelSelectBody(): string {
    const eqW = this.game.economy.getEquippedWeapon().def;
    const cards = LEVELS.map((lvl) => {
      const unlocked = lvl.id <= this.game.save.data.unlockedLevel;
      const cleared = this.game.save.data.completedLevels.includes(lvl.id);
      const boss = getEnemyDef(lvl.bossId);
      const powerOk = eqW.damage >= lvl.recommendedPower;
      return `
        <div class="item-card ${cleared ? 'equipped' : ''}">
          <div class="card-header-with-thumb">
            ${getLevelThumbHTML(lvl)}
            <div class="card-header-meta">
              <div class="card-title-row">
                <span class="card-name">Lv.${lvl.id}: ${lvl.name}</span>
              </div>
              <span class="rarity-tag" style="color:${unlocked ? (cleared ? '#4ade80' : '#38bdf8') : '#94a3b8'};align-self:flex-start;">
                ${cleared ? 'CLEARED' : unlocked ? lvl.difficulty : 'LOCKED'}
              </span>
            </div>
          </div>
          <div class="card-desc">${lvl.description}</div>
          <div class="stat-row">
            <span>Boss: ${boss.name}</span>
            <span style="color:${powerOk ? '#86efac' : '#fca5a5'}">Rec. DMG: ${lvl.recommendedPower} (You: ${eqW.damage})</span>
          </div>
          <div class="card-actions">
            <button class="btn ${unlocked ? 'btn-primary' : 'btn-secondary'} btn-sm" data-enter-level="${lvl.id}" ${unlocked ? '' : 'disabled'}>
              ${unlocked ? '⚔️ Enter Battle' : '🔒 Locked'}
            </button>
          </div>
        </div>
      `;
    }).join('');
    return `<div class="card-grid">${cards}</div>`;
  }

  private renderDuelsBody(): string {
    const eqW = this.game.economy.getEquippedWeapon().def;
    const diffColor: Record<string, string> = {
      Easy: '#4ade80',
      Normal: '#38bdf8',
      Hard: '#f97316',
      Master: '#c084fc',
      Mythic: '#fde047',
    };
    const cards = DUELISTS.map((d) => {
      const w = getWeapon(d.weaponId);
      const wins = this.game.save.data.duelWins[d.id] ?? 0;
      const spells = d.magicIds.map((mid) => {
        const m = getMagic(mid);
        return m ? `${m.icon} ${m.name}` : mid;
      }).join(' · ');
      const rewards = d.rewards.map((r) => `${getMaterial(r.materialId).name} ×${r.qty}`).join(', ');
      const col = diffColor[d.difficulty] ?? '#38bdf8';
      const powerOk = eqW.damage >= d.recommendedPower;

      return `
        <div class="item-card ${wins > 0 ? 'equipped' : ''}">
          <div class="card-header-with-thumb">
            ${getWeaponThumbHTML(w.id)}
            <div class="card-header-meta">
              <div class="card-title-row">
                <span class="card-name">${d.name}</span>
              </div>
              <span class="rarity-tag" style="color:${col};align-self:flex-start;">
                ${d.difficulty}${wins > 0 ? ` · 🏆 ${wins}W` : ''}
              </span>
            </div>
          </div>
          <div class="card-desc"><strong>${d.title}</strong> · Wields <span style="color:${ECONOMY_CONFIG.rarityColors[w.rarity]}">${w.name}</span></div>
          <div class="stat-row">
            <span>HP ${d.maxHp}</span>
            <span style="color:${powerOk ? '#86efac' : '#fca5a5'}">Rec. DMG: ${d.recommendedPower}</span>
          </div>
          <div class="card-desc">✨ Spells: ${spells}</div>
          <div class="card-desc" style="color:#fde68a;">🎁 Rewards: ${rewards}</div>
          <div class="card-actions">
            <button class="btn btn-danger btn-sm" data-duel="${d.id}">⚔️ Challenge ${d.name}</button>
          </div>
        </div>
      `;
    }).join('');
    return `<p class="card-desc">Test your skills in 1v1 duels against Soulforge's residents! Each NPC wields their own funky sword & real magic spells with scaling difficulty and rare material rewards.</p><div class="card-grid">${cards}</div>`;
  }

  private renderStyleShopBody(): string {
    const slots: Array<{ id: CosmeticSlot; label: string }> = [
      { id: 'hat', label: '👑 Hats' },
      { id: 'cape', label: '🪽 Capes & Wings' },
      { id: 'outfit', label: '🥋 Outfits' },
      { id: 'pants', label: '🥾 Pants & Boots' },
    ];
    const tabs = `<div class="modal-tabs">${slots
      .map(
        (s) =>
          `<button class="btn btn-sm ${this.styleTab === s.id ? 'btn-primary' : 'btn-secondary'}" data-stab="${s.id}">${s.label}</button>`
      )
      .join('')}</div>`;

    const equippedId = this.game.save.data.equippedCosmetics[this.styleTab];
    const cards = this.game.economy
      .getAllCosmetics()
      .filter((c) => c.slot === this.styleTab)
      .map((c) => {
        const col = ECONOMY_CONFIG.rarityColors[c.rarity];
        const owned = this.game.economy.ownsCosmetic(c.id);
        const isEq = equippedId === c.id;
        const canAfford = this.game.save.data.coins >= c.price;
        return `
          <div class="item-card ${isEq ? 'equipped' : ''}">
            <div class="card-header-with-thumb">
              ${getCosmeticThumbHTML(c.id)}
              <div class="card-header-meta">
                <div class="card-title-row">
                  <span class="card-name" style="color:${col}">${c.name}</span>
                </div>
                <span class="rarity-tag" style="color:${col};align-self:flex-start;">${isEq ? 'EQUIPPED' : c.rarity}</span>
              </div>
            </div>
            <div class="card-desc">${c.description}</div>
            <div class="card-actions">
              ${
                owned
                  ? `<button class="btn ${isEq ? 'btn-success' : 'btn-primary'} btn-sm" data-equip-cos="${c.id}" ${isEq ? 'disabled' : ''}>${isEq ? 'Equipped' : 'Wear'}</button>`
                  : `<button class="btn btn-primary btn-sm" data-buy-cos="${c.id}" ${canAfford ? '' : 'disabled'}>Buy (${c.price}🪙)</button>`
              }
            </div>
          </div>
        `;
      })
      .join('');
    return `${tabs}<p class="card-desc">Customize your 3D hero with funky hats, wings, armor, and boots using coins from selling forged swords!</p><div class="card-grid">${cards}</div>`;
  }

  private renderPetShopBody(): string {
    const equippedId = this.game.save.data.equippedPetId;
    const eqPet = this.game.economy.getEquippedPet();
    const cards = this.game.economy.getAllPets().map((pet) => {
      const col = ECONOMY_CONFIG.rarityColors[pet.rarity];
      const owned = this.game.economy.ownsPet(pet.id);
      const isEq = equippedId === pet.id;
      const canAfford = this.game.save.data.coins >= pet.price;
      const activeBadge = pet.activeType !== 'none' ? `<span class="rarity-tag" style="color:#4ade80;">ACTIVE (C)</span>` : `<span class="rarity-tag" style="color:#7dd3fc;">PASSIVE</span>`;
      return `
        <div class="item-card ${isEq ? 'equipped' : ''}">
          <div class="card-header-with-thumb">
            ${getPetThumbHTML(pet.id)}
            <div class="card-header-meta">
              <div class="card-title-row">
                <span class="card-name" style="color:${col}">${pet.name}</span>
              </div>
              <div style="display:flex;gap:4px;flex-wrap:wrap;">
                <span class="rarity-tag" style="color:${col};">${isEq ? 'EQUIPPED' : pet.rarity}</span>
                ${activeBadge}
              </div>
            </div>
          </div>
          <div class="stat-row" style="color:#fde68a;">${pet.abilityLabel}</div>
          <div class="card-desc">${pet.description}</div>
          <div class="card-actions">
            ${
              owned
                ? isEq
                  ? `<button class="btn btn-success btn-sm" disabled>Following You</button>
                     <button class="btn btn-secondary btn-sm" data-dismiss-pet="1">Dismiss</button>`
                  : `<button class="btn btn-primary btn-sm" data-equip-pet="${pet.id}">Summon</button>`
                : `<button class="btn btn-primary btn-sm" data-buy-pet="${pet.id}" ${canAfford ? '' : 'disabled'}>Adopt (${pet.price}🪙)</button>`
            }
          </div>
        </div>
      `;
    }).join('');
    const banner = eqPet
      ? `<div class="toast good" style="position:static;margin-bottom:4px;">Active Companion: <strong>${eqPet.name}</strong> — ${eqPet.abilityLabel}</div>`
      : `<p class="card-desc">Adopt ultra-rare companion pets using coins earned from selling forged swords! Each pet follows you in 3D and grants powerful passive boosts or active <strong>(C)</strong> skills.</p>`;
    return `${banner}<div class="card-grid">${cards}</div>`;
  }

  private renderInventoryBody(): string {
    const defPct = Math.round(this.game.economy.getDamageReduction() * 100);
    const tabs = `
      <div class="modal-tabs">
        <button class="btn btn-sm ${this.invTab === 'weapons' ? 'btn-primary' : 'btn-secondary'}" data-itab="weapons">Swords (${this.game.save.data.weapons.length})</button>
        <button class="btn btn-sm ${this.invTab === 'gear' ? 'btn-primary' : 'btn-secondary'}" data-itab="gear">Gear (${this.game.save.data.ownedGear.length}) · -${defPct}%</button>
        <button class="btn btn-sm ${this.invTab === 'materials' ? 'btn-primary' : 'btn-secondary'}" data-itab="materials">Materials</button>
        <button class="btn btn-sm ${this.invTab === 'magic' ? 'btn-primary' : 'btn-secondary'}" data-itab="magic">Magic (${Object.keys(this.game.save.data.unlockedMagic).length})</button>
      </div>
    `;

    if (this.invTab === 'gear') {
      const ownedList = this.game.economy.getAllGear().filter((g) => this.game.economy.ownsGear(g.id));
      if (ownedList.length === 0) {
        return `${tabs}<p class="card-desc">No protective gear yet. Buy starter Armor, Knee Pads, or Hand Guards from Rina Steel or forge them at Master Kuro's Blacksmith!</p>`;
      }
      const slotLabel: Record<string, string> = { armor: 'Armor', knee_pads: 'Knee Pads', hand_guards: 'Hand Guards' };
      const eq = this.game.save.data.equippedGear;
      const cards = ownedList.map((g) => {
        const col = ECONOMY_CONFIG.rarityColors[g.rarity];
        const isEq = eq[g.slot] === g.id;
        return `
          <div class="item-card ${isEq ? 'equipped' : ''}">
            <div class="card-header-with-thumb">
              ${getGearThumbHTML(g.id)}
              <div class="card-header-meta">
                <div class="card-title-row"><span class="card-name" style="color:${col}">${g.name}</span></div>
                <span class="rarity-tag" style="color:${col};align-self:flex-start;">${isEq ? 'EQUIPPED' : slotLabel[g.slot]} · -${Math.round(g.damageReduction * 100)}% DMG</span>
              </div>
            </div>
            <div class="card-desc">${g.description}</div>
            <div class="card-actions">
              <button class="btn ${isEq ? 'btn-success' : 'btn-primary'} btn-sm" data-equip-gear="${g.id}" ${isEq ? 'disabled' : ''}>${isEq ? 'Equipped' : 'Equip'}</button>
            </div>
          </div>
        `;
      }).join('');
      return `${tabs}<p class="card-desc">Total Damage Reduction: <strong>${defPct}%</strong> (capped at 72%)</p><div class="card-grid">${cards}</div>`;
    }

    if (this.invTab === 'weapons') {
      const cards = this.game.save.data.weapons
        .map((ow) => {
          const w = getWeapon(ow.defId);
          const col = ECONOMY_CONFIG.rarityColors[w.rarity];
          const isEq = ow.uid === this.game.save.data.equippedWeaponUid;
          return `
            <div class="item-card ${isEq ? 'equipped' : ''}">
              <div class="card-header-with-thumb">
                ${getWeaponThumbHTML(w.id)}
                <div class="card-header-meta">
                  <div class="card-title-row">
                    <span class="card-name" style="color:${col}">${w.name}</span>
                  </div>
                  <span class="rarity-tag" style="color:${col};align-self:flex-start;">${isEq ? 'EQUIPPED' : w.rarity}</span>
                </div>
              </div>
              <div class="stat-row"><span>DMG ${w.damage}</span><span>SPD ${Math.round(w.attackSpeed * 100)}%</span><span>CRIT ${Math.round(w.critChance * 100)}%</span></div>
              <div class="card-desc">${w.passiveLabel}</div>
              <div class="card-actions">
                <button class="btn ${isEq ? 'btn-success' : 'btn-primary'} btn-sm" data-equip-weapon="${ow.uid}" ${isEq ? 'disabled' : ''}>
                  ${isEq ? 'Equipped' : 'Equip Sword'}
                </button>
              </div>
            </div>
          `;
        })
        .join('');
      return `${tabs}<div class="card-grid">${cards}</div>`;
    }

    if (this.invTab === 'materials') {
      const list = MATERIALS.filter((m) => this.game.economy.getMaterialQty(m.id) > 0);
      if (list.length === 0) {
        return `${tabs}<p class="card-desc">No materials yet. Defeat enemies in combat realms to collect crafting drops!</p>`;
      }
      const cards = list
        .map((m) => {
          const col = ECONOMY_CONFIG.rarityColors[m.rarity];
          return `
            <div class="item-card">
              <div class="card-header-with-thumb">
                ${getMaterialThumbHTML(m.id)}
                <div class="card-header-meta">
                  <div class="card-title-row">
                    <span class="card-name" style="color:${col}">${m.name}</span>
                  </div>
                  <span class="rarity-tag" style="align-self:flex-start;">×${this.game.economy.getMaterialQty(m.id)}</span>
                </div>
              </div>
              <div class="card-desc">${m.description}</div>
            </div>
          `;
        })
        .join('');
      return `${tabs}<div class="card-grid">${cards}</div>`;
    }

    const ids = Object.keys(this.game.save.data.unlockedMagic);
    if (ids.length === 0) {
      return `${tabs}<p class="card-desc">No magic unlocked yet. Forge & sell swords, then visit Sage Lyra in the lobby!</p>`;
    }
    const cards = ids
      .map((id) => {
        const m = getMagic(id)!;
        const lvl = this.game.save.data.unlockedMagic[id];
        const isEq = this.game.save.data.equippedMagicId === id;
        return `
          <div class="item-card ${isEq ? 'equipped' : ''}">
            <div class="card-header-with-thumb">
              ${getMagicThumbHTML(m.id)}
              <div class="card-header-meta">
                <div class="card-title-row">
                  <span class="card-name">${m.name}</span>
                </div>
                <span class="rarity-tag" style="align-self:flex-start;">Lv.${lvl}</span>
              </div>
            </div>
            <div class="card-desc">${m.description}</div>
            <div class="card-actions">
              <button class="btn ${isEq ? 'btn-success' : 'btn-primary'} btn-sm" data-equip-magic="${m.id}" ${isEq ? 'disabled' : ''}>
                ${isEq ? 'Equipped' : 'Equip'}
              </button>
            </div>
          </div>
        `;
      })
      .join('');
    return `${tabs}<div class="card-grid">${cards}</div>`;
  }

  private renderSettingsBody(): string {
    const s = this.game.save.data.settings;
    return `
      <div class="setting-row"><span>SFX Volume</span><input type="range" id="set-sfx" min="0" max="1" step="0.05" value="${s.sfxVolume}" /></div>
      <div class="setting-row"><span>Music Volume</span><input type="range" id="set-music" min="0" max="1" step="0.05" value="${s.musicVolume}" /></div>
      <div class="setting-row">
        <span>Graphics Quality</span>
        <select id="set-quality">
          <option value="low" ${s.quality === 'low' ? 'selected' : ''}>Low (Best Battery)</option>
          <option value="medium" ${s.quality === 'medium' ? 'selected' : ''}>Medium</option>
          <option value="high" ${s.quality === 'high' ? 'selected' : ''}>High</option>
        </select>
      </div>
      <div class="setting-row"><span>Camera Sensitivity</span><input type="range" id="set-sens" min="0.4" max="2.2" step="0.1" value="${s.cameraSensitivity}" /></div>
      <div class="setting-row"><span>Screen Shake</span><input type="checkbox" id="set-shake" ${s.screenShake ? 'checked' : ''} /></div>
      <div class="setting-row"><span>Performance Mode</span><input type="checkbox" id="set-perf" ${s.performanceMode ? 'checked' : ''} /></div>
      <div class="setting-row">
        <span>Village Guide</span>
        <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end;">
          <button class="btn btn-primary btn-sm" id="btn-replay-walkthrough">Replay 3D Arrow Guide</button>
          <button class="btn btn-secondary btn-sm" id="btn-replay-guide">Photo Story Tour</button>
        </div>
      </div>
      <div class="setting-row">
        <span>Save Data</span>
        <div style="display:flex;gap:8px;">
          ${
            this.confirmReset
              ? `<button class="btn btn-danger btn-sm" id="btn-reset-confirm">Confirm Reset</button>
                 <button class="btn btn-secondary btn-sm" id="btn-reset-cancel">Cancel</button>`
              : `<button class="btn btn-danger btn-sm" id="btn-reset">Reset Progress</button>`
          }
        </div>
      </div>
    `;
  }

  private renderControlsBody(): string {
    return `
      <div class="item-card">
        <div class="card-name">Desktop Controls</div>
        <div class="card-desc">
          <strong>WASD / Arrows:</strong> Move &nbsp;·&nbsp; <strong>Right-drag:</strong> Rotate Camera<br/>
          <strong>Left Click / J:</strong> Light Slash (4-Hit Combo)<br/>
          <strong>Right Click / K:</strong> Heavy Slam Attack<br/>
          <strong>Space:</strong> Jump &nbsp;·&nbsp; <strong>Shift:</strong> Directional Dodge (i-frames)<br/>
          <strong>Q:</strong> Cast Equipped Magic &nbsp;·&nbsp; <strong>C:</strong> Pet Ability &nbsp;·&nbsp; <strong>E:</strong> Interact with NPC<br/>
          <strong>F:</strong> Lock-on Target &nbsp;·&nbsp; <strong>Tab:</strong> Inventory
        </div>
      </div>
      <div class="item-card">
        <div class="card-name">Mobile Touch Controls</div>
        <div class="card-desc">
          Use the left virtual thumbstick to move, drag empty screen area to rotate camera, and tap the right multitouch buttons for Slash, Heavy, Dash, Jump, Magic, and Lock-On.
        </div>
      </div>
    `;
  }

  private renderCreditsBody(): string {
    return GAME_CONFIG.credits.map((line) => `<div class="item-card"><div class="card-desc" style="color:#e2e8f0;font-size:13px;">${line}</div></div>`).join('');
  }

  private bindModalActions(): void {
    const qAll = (sel: string, fn: (el: HTMLElement) => void) => {
      this.modalHost.querySelectorAll(sel).forEach((el) => {
        el.addEventListener('click', () => fn(el as HTMLElement));
      });
    };

    qAll('[data-craft]', (el) => {
      const res = this.game.economy.forgeWeapon(el.dataset.craft!);
      if (res.ok) {
        this.game.audio.playForge();
        this.showToast(res.message, 'good');
      } else {
        this.showToast(res.message, 'warn');
      }
      this.renderModal();
    });

    qAll('[data-wtab]', (el) => {
      this.weaponShopTab = el.dataset.wtab as 'sell' | 'buy' | 'gear';
      this.pendingSellUid = null;
      this.renderModal();
    });

    qAll('[data-ftab]', (el) => {
      this.forgeTab = el.dataset.ftab as 'swords' | 'gear';
      this.renderModal();
    });

    qAll('[data-buy-gear]', (el) => {
      const res = this.game.economy.buyGear(el.dataset.buyGear!);
      if (res.ok) {
        this.game.audio.playCoin();
        this.game.refreshGear();
      }
      this.showToast(res.message, res.ok ? 'good' : 'warn');
      this.renderModal();
    });

    qAll('[data-forge-gear]', (el) => {
      const res = this.game.economy.forgeGear(el.dataset.forgeGear!);
      if (res.ok) {
        this.game.audio.playForge();
        this.game.refreshGear();
      }
      this.showToast(res.message, res.ok ? 'good' : 'warn');
      this.renderModal();
    });

    qAll('[data-equip-gear]', (el) => {
      const res = this.game.economy.equipGear(el.dataset.equipGear!);
      if (res.ok) {
        this.game.audio.playUI();
        this.game.refreshGear();
      }
      this.showToast(res.message, res.ok ? 'good' : 'warn');
      this.renderModal();
    });

    qAll('[data-mtab]', (el) => {
      this.matShopTab = el.dataset.mtab as 'buy' | 'sell';
      this.confirmSellAllMats = false;
      this.renderModal();
    });

    qAll('[data-itab]', (el) => {
      this.invTab = el.dataset.itab as 'weapons' | 'gear' | 'materials' | 'magic';
      this.renderModal();
    });

    qAll('[data-stab]', (el) => {
      this.styleTab = el.dataset.stab as CosmeticSlot;
      this.renderModal();
    });

    qAll('[data-buy-cos]', (el) => {
      const res = this.game.economy.buyCosmetic(el.dataset.buyCos!);
      if (res.ok) {
        this.game.audio.playCoin();
        this.game.refreshCosmetics();
        this.showToast(res.message, 'good');
      } else {
        this.showToast(res.message, 'warn');
      }
      this.renderModal();
    });

    qAll('[data-equip-cos]', (el) => {
      const res = this.game.economy.equipCosmetic(el.dataset.equipCos!);
      if (res.ok) {
        this.game.audio.playUI();
        this.game.refreshCosmetics();
        this.showToast(res.message, 'good');
      }
      this.renderModal();
    });

    qAll('[data-buy-pet]', (el) => {
      const res = this.game.economy.buyPet(el.dataset.buyPet!);
      if (res.ok) {
        this.game.audio.playCoin();
        this.game.refreshPet();
      }
      this.showToast(res.message, res.ok ? 'good' : 'warn');
      this.renderModal();
    });

    qAll('[data-equip-pet]', (el) => {
      const res = this.game.economy.equipPet(el.dataset.equipPet!);
      if (res.ok) {
        this.game.audio.playUI();
        this.game.refreshPet();
      }
      this.showToast(res.message, res.ok ? 'good' : 'warn');
      this.renderModal();
    });

    qAll('[data-dismiss-pet]', () => {
      const res = this.game.economy.equipPet(null);
      if (res.ok) {
        this.game.audio.playUI();
        this.game.refreshPet();
      }
      this.showToast(res.message, 'info');
      this.renderModal();
    });

    qAll('[data-sell]', (el) => {
      const uid = el.dataset.sell!;
      const rarity = el.dataset.rarity!;
      if (rarity === 'rare' || rarity === 'epic' || rarity === 'legendary') {
        this.pendingSellUid = uid;
        this.renderModal();
        return;
      }
      const res = this.game.economy.sellWeapon(uid);
      if (res.ok) {
        this.game.audio.playCoin();
        this.showToast(res.message, 'good');
      } else {
        this.showToast(res.message, 'warn');
      }
      this.renderModal();
    });

    qAll('[data-sell-confirm]', (el) => {
      const res = this.game.economy.sellWeapon(el.dataset.sellConfirm!);
      this.pendingSellUid = null;
      if (res.ok) {
        this.game.audio.playCoin();
        this.showToast(res.message, 'good');
      } else {
        this.showToast(res.message, 'warn');
      }
      this.renderModal();
    });

    qAll('[data-sell-cancel]', () => {
      this.pendingSellUid = null;
      this.renderModal();
    });

    qAll('[data-buy-weapon]', (el) => {
      const res = this.game.economy.buyWeapon(el.dataset.buyWeapon!);
      this.showToast(res.message, res.ok ? 'good' : 'warn');
      if (res.ok) this.game.audio.playCoin();
      this.renderModal();
    });

    qAll('[data-equip-weapon]', (el) => {
      const res = this.game.economy.equipWeapon(el.dataset.equipWeapon!);
      if (res.ok) {
        this.game.audio.playUI();
        this.game.refreshEquippedWeapon();
        this.showToast(res.message, 'good');
      }
      this.renderModal();
    });

    qAll('[data-buy-magic]', (el) => {
      const res = this.game.economy.buyMagic(el.dataset.buyMagic!);
      if (res.ok) this.game.audio.playMagic('wind');
      this.showToast(res.message, res.ok ? 'good' : 'warn');
      this.renderModal();
    });

    qAll('[data-upg-magic]', (el) => {
      const res = this.game.economy.upgradeMagic(el.dataset.upgMagic!);
      if (res.ok) this.game.audio.playForge();
      this.showToast(res.message, res.ok ? 'good' : 'warn');
      this.renderModal();
    });

    qAll('[data-equip-magic]', (el) => {
      const res = this.game.economy.equipMagic(el.dataset.equipMagic!);
      if (res.ok) this.game.audio.playUI();
      this.showToast(res.message, res.ok ? 'good' : 'warn');
      this.renderModal();
    });

    qAll('[data-buy-mat]', (el) => {
      const res = this.game.economy.buyMaterial(el.dataset.buyMat!, 1);
      if (res.ok) this.game.audio.playCoin();
      this.showToast(res.message, res.ok ? 'good' : 'warn');
      this.renderModal();
    });

    qAll('[data-sell-mat]', (el) => {
      const res = this.game.economy.sellMaterial(el.dataset.sellMat!, 1);
      if (res.ok) this.game.audio.playCoin();
      this.confirmSellAllMats = false;
      this.showToast(res.message, res.ok ? 'good' : 'warn');
      this.renderModal();
    });

    qAll('[data-sell-mat-all]', (el) => {
      const id = el.dataset.sellMatAll!;
      const qty = this.game.economy.getMaterialQty(id);
      const res = this.game.economy.sellMaterial(id, qty);
      if (res.ok) this.game.audio.playCoin();
      this.confirmSellAllMats = false;
      this.showToast(res.message, res.ok ? 'good' : 'warn');
      this.renderModal();
    });

    this.modalHost.querySelector('#btn-sell-all-mats')?.addEventListener('click', () => {
      this.confirmSellAllMats = true;
      this.renderModal();
    });
    this.modalHost.querySelector('#btn-sell-all-mats-cancel')?.addEventListener('click', () => {
      this.confirmSellAllMats = false;
      this.renderModal();
    });
    this.modalHost.querySelector('#btn-sell-all-mats-confirm')?.addEventListener('click', () => {
      const res = this.game.economy.sellAllMaterials();
      if (res.ok) this.game.audio.playCoin();
      this.confirmSellAllMats = false;
      this.showToast(res.message, res.ok ? 'good' : 'warn');
      this.renderModal();
    });

    qAll('[data-enter-level]', (el) => {
      const id = Number(el.dataset.enterLevel);
      this.closeModal();
      this.game.startLevel(id);
    });

    qAll('[data-duel]', (el) => {
      const duelId = el.dataset.duel!;
      this.closeModal();
      this.game.startDuel(duelId);
    });

    // Settings bindings
    const sfx = this.modalHost.querySelector('#set-sfx') as HTMLInputElement | null;
    const music = this.modalHost.querySelector('#set-music') as HTMLInputElement | null;
    const qual = this.modalHost.querySelector('#set-quality') as HTMLSelectElement | null;
    const sens = this.modalHost.querySelector('#set-sens') as HTMLInputElement | null;
    const shake = this.modalHost.querySelector('#set-shake') as HTMLInputElement | null;
    const perf = this.modalHost.querySelector('#set-perf') as HTMLInputElement | null;

    if (sfx) sfx.addEventListener('input', () => {
      this.game.save.data.settings.sfxVolume = Number(sfx.value);
      this.game.applySettings();
      this.game.save.scheduleSave();
    });
    if (music) music.addEventListener('input', () => {
      this.game.save.data.settings.musicVolume = Number(music.value);
      this.game.applySettings();
      this.game.save.scheduleSave();
    });
    if (qual) qual.addEventListener('change', () => {
      this.game.save.data.settings.quality = qual.value as 'low' | 'medium' | 'high';
      this.game.applySettings();
      this.game.save.scheduleSave();
    });
    if (sens) sens.addEventListener('input', () => {
      this.game.save.data.settings.cameraSensitivity = Number(sens.value);
      this.game.save.scheduleSave();
    });
    if (shake) shake.addEventListener('change', () => {
      this.game.save.data.settings.screenShake = shake.checked;
      this.game.save.scheduleSave();
    });
    if (perf) perf.addEventListener('change', () => {
      this.game.save.data.settings.performanceMode = perf.checked;
      this.game.applySettings();
      this.game.save.scheduleSave();
    });

    this.modalHost.querySelector('#btn-replay-walkthrough')?.addEventListener('click', () => {
      this.closeModal();
      if (this.mode !== 'lobby') this.game.enterLobby();
      this.game.startWalkthrough();
    });

    this.modalHost.querySelector('#btn-replay-guide')?.addEventListener('click', () => {
      this.openGuide();
    });

    this.modalHost.querySelector('#btn-reset')?.addEventListener('click', () => {
      this.confirmReset = true;
      this.renderModal();
    });
    this.modalHost.querySelector('#btn-reset-cancel')?.addEventListener('click', () => {
      this.confirmReset = false;
      this.renderModal();
    });
    this.modalHost.querySelector('#btn-reset-confirm')?.addEventListener('click', async () => {
      await this.game.save.resetProgress();
      this.game.refreshEquippedWeapon();
      this.game.refreshCosmetics();
      this.game.refreshGear();
      this.game.refreshPet();
      this.confirmReset = false;
      this.showToast('Progress reset to starter state.', 'info');
      this.closeModal();
      this.game.enterLobby();
    });
  }
}
