import './ui/styles.css';
import { Game } from './core/Game';
import { UIManager } from './ui/UIManager';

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
