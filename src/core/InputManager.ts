export interface MovementInput {
  x: number; // -1..1
  y: number; // -1..1 (forward is +1)
}

export class InputManager {
  private keys = new Set<string>();
  private touchMove: MovementInput = { x: 0, y: 0 };
  private lookDeltaX = 0;
  private lookDeltaY = 0;
  private isDraggingLook = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private activeLookPointerId: number | null = null;
  private uiBlocked = false;

  onAttack?: () => void;
  onHeavyAttack?: () => void;
  onJump?: () => void;
  onDodge?: () => void;
  onMagic?: () => void;
  onPetAbility?: () => void;
  onInteract?: () => void;
  onChallenge?: () => void;
  onInventory?: () => void;
  onLockOn?: () => void;
  onAnyUserGesture?: () => void;

  private canvas: HTMLCanvasElement;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.bindEvents();
  }

  setUIBlocked(blocked: boolean): void {
    this.uiBlocked = blocked;
    if (blocked) {
      this.keys.clear();
      this.touchMove = { x: 0, y: 0 };
      this.isDraggingLook = false;
      this.activeLookPointerId = null;
    }
  }

  setTouchMove(x: number, y: number): void {
    this.touchMove.x = Math.max(-1, Math.min(1, x));
    this.touchMove.y = Math.max(-1, Math.min(1, y));
  }

  getMoveInput(): MovementInput {
    if (this.uiBlocked) return { x: 0, y: 0 };
    let x = this.touchMove.x;
    let y = this.touchMove.y;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y -= 1;
    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    return { x, y };
  }

  consumeLookDelta(): { x: number; y: number } {
    const out = { x: this.lookDeltaX, y: this.lookDeltaY };
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
    return out;
  }

  isRunning(): boolean {
    return this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);

    this.canvas.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('mousemove', this.handleMouseMove);
    window.addEventListener('mouseup', this.handleMouseUp);
    this.canvas.addEventListener('contextmenu', this.handleContextMenu);

    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    this.onAnyUserGesture?.();
    if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      e.preventDefault();
    }

    if (e.code === 'Tab' && !e.repeat) {
      this.onInventory?.();
      return;
    }

    if (this.uiBlocked) return;

    this.keys.add(e.code);
    if (e.repeat) return;

    switch (e.code) {
      case 'Space':
        this.onJump?.();
        break;
      case 'ShiftLeft':
      case 'ShiftRight':
        this.onDodge?.();
        break;
      case 'KeyQ':
        this.onMagic?.();
        break;
      case 'KeyC':
        this.onPetAbility?.();
        break;
      case 'KeyE':
        this.onInteract?.();
        break;
      case 'KeyR':
        this.onChallenge?.();
        break;
      case 'KeyF':
      case 'KeyL':
        this.onLockOn?.();
        break;
      case 'KeyJ':
        this.onAttack?.();
        break;
      case 'KeyK':
        this.onHeavyAttack?.();
        break;
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handleBlur = (): void => {
    this.keys.clear();
    this.isDraggingLook = false;
    this.activeLookPointerId = null;
  };

  private handleContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private handleMouseDown = (e: MouseEvent): void => {
    this.onAnyUserGesture?.();
    if (this.uiBlocked) return;
    if (e.button === 0) {
      this.onAttack?.();
    } else if (e.button === 2) {
      this.onHeavyAttack?.();
      this.isDraggingLook = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    } else if (e.button === 1) {
      this.isDraggingLook = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    }
  };

  private handleMouseMove = (e: MouseEvent): void => {
    if (this.uiBlocked) return;
    if (document.pointerLockElement === this.canvas) {
      this.lookDeltaX += e.movementX;
      this.lookDeltaY += e.movementY;
      return;
    }
    if (this.isDraggingLook) {
      this.lookDeltaX += e.clientX - this.lastPointerX;
      this.lookDeltaY += e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    }
  };

  private handleMouseUp = (e: MouseEvent): void => {
    if (e.button === 2 || e.button === 1) {
      this.isDraggingLook = false;
    }
  };

  private handlePointerDown = (e: PointerEvent): void => {
    this.onAnyUserGesture?.();
    if (this.uiBlocked || e.pointerType === 'mouse') return;
    if (this.activeLookPointerId === null) {
      this.activeLookPointerId = e.pointerId;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.uiBlocked || e.pointerType === 'mouse') return;
    if (e.pointerId === this.activeLookPointerId) {
      this.lookDeltaX += (e.clientX - this.lastPointerX) * 1.35;
      this.lookDeltaY += (e.clientY - this.lastPointerY) * 1.2;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (e.pointerId === this.activeLookPointerId) {
      this.activeLookPointerId = null;
    }
  };

  dispose(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    this.canvas.removeEventListener('mousedown', this.handleMouseDown);
    window.removeEventListener('mousemove', this.handleMouseMove);
    window.removeEventListener('mouseup', this.handleMouseUp);
    this.canvas.removeEventListener('contextmenu', this.handleContextMenu);
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
  }
}
