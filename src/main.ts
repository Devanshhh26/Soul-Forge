import './ui/styles.css';
import { Game } from './core/Game';
import { UIManager } from './ui/UIManager';

// Prevent iOS Safari & Android Chrome pinch-zoom / double-tap zoom during multitouch gameplay
function installMobileZoomGuards(): void {
  const prevent = (e: Event) => e.preventDefault();

  // iOS Safari proprietary pinch-gesture events
  document.addEventListener('gesturestart', prevent, { passive: false });
  document.addEventListener('gesturechange', prevent, { passive: false });
  document.addEventListener('gestureend', prevent, { passive: false });

  // Block multi-finger pinch zoom globally (still allows 1-finger scrolling inside .modal-body)
  document.addEventListener(
    'touchmove',
    (e: TouchEvent) => {
      if (e.touches.length > 1) {
        e.preventDefault();
        return;
      }
      const target = e.target as HTMLElement | null;
      if (!target?.closest('.modal-body, .icon-btn, .btn, .interact-prompt')) {
        e.preventDefault();
      }
    },
    { passive: false }
  );

  // Block multi-touch start zoom on gameplay controls & canvas
  document.addEventListener(
    'touchstart',
    (e: TouchEvent) => {
      if (e.touches.length > 1) {
        e.preventDefault();
      }
    },
    { passive: false }
  );

  // Block double-tap zoom outside modals/inputs while leaving UI clicks responsive
  let lastTouchEnd = 0;
  document.addEventListener(
    'touchend',
    (e: TouchEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('.modal-panel, button, input, select')) {
        const now = Date.now();
        if (target.closest('.controls-layer') && now - lastTouchEnd < 320) {
          e.preventDefault();
        }
        lastTouchEnd = now;
        return;
      }
      const now = Date.now();
      if (now - lastTouchEnd < 320) {
        e.preventDefault();
      }
      lastTouchEnd = now;
    },
    { passive: false }
  );

  // Also prevent Ctrl+Wheel / trackpad pinch zoom on desktop laptops
  document.addEventListener(
    'wheel',
    (e: WheelEvent) => {
      if (e.ctrlKey) e.preventDefault();
    },
    { passive: false }
  );
}

installMobileZoomGuards();

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const ui = new UIManager();

const game = new Game(canvas, {
  onModeChange: (mode) => ui.onModeChange(mode),
  onHUDUpdate: (snapshot) => ui.onHUDUpdate(snapshot),
  onDamageNumber: (evt) => ui.showDamageNumber(evt),
  onLootNotify: (notif) => ui.showLootNotify(notif),
  onToast: (msg, tone) => ui.showToast(msg, tone),
  onOpenNPC: (npcId) => ui.openNPC(npcId),
  onToggleInventory: () => ui.toggleInventory(),
  onCombatSummary: (summary) => ui.showCombatSummary(summary),
  onWaveBanner: (title, sub) => ui.showWaveBanner(title, sub),
});

ui.attachGame(game);

void game.init((pct, label) => {
  ui.setLoadingProgress(pct, label);
});
