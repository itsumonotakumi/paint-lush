import { emptyActions } from '../../core/actions';
import type { InputActions, InputDevice } from '../../core/actions';
import { FIXED_DT } from '../../core/types';
import type { KeyBindings } from '../../game/data/schemas';
import type { IInputSource, ITouchControls } from '../ports';

/** Minimum subset of the browser Gamepad shape (standard mapping). */
export interface GamepadLike {
  axes: readonly number[];
  buttons: readonly { pressed: boolean; value: number }[];
  connected: boolean;
}

export interface InputDeps {
  keyboardTarget: EventTarget;
  pointerTarget: EventTarget;
  getGamepads: () => readonly (GamepadLike | null)[];
  isPointerLocked: () => boolean;
  bindings: KeyBindings;
  sensitivity: { mouse: number; stick: number; invertY: boolean };
  /** Optional on-screen controls; read once per poll and merged into actions. */
  touch?: ITouchControls;
  /**
   * Optional vertical mouse tuning. `scale` multiplies the pitch delta and
   * `slackPx` is a backlash band in pixels that absorbs small vertical jitter
   * before the view starts to tilt. Omitted means raw 1:1 vertical movement.
   */
  mouseVertical?: MouseVerticalTuning;
}

export interface MouseVerticalTuning {
  scale: number;
  slackPx: number;
}

/**
 * Tuning used in matches: vertical mouse movement is halved and the first few
 * pixels of vertical travel are absorbed, so sweeping sideways no longer
 * drags the view up and down.
 */
export const MOUSE_VERTICAL_TUNING: Readonly<MouseVerticalTuning> = { scale: 0.5, slackPx: 6 };

/**
 * Arrow keys always move as well as the bound keys, unless the player bound
 * an arrow to some other action.
 */
const ARROW_MOVE_CODES = {
  forward: 'ArrowUp',
  back: 'ArrowDown',
  left: 'ArrowLeft',
  right: 'ArrowRight',
} as const;

/** Radial stick deadzone. Values inside it read as zero and are rescaled outside. */
const STICK_DEADZONE = 0.15;
/** Analog trigger threshold for the fire/dive buttons. */
const TRIGGER_THRESHOLD = 0.3;

const MOUSE_CODE_LIMIT = 4;
/**
 * Upper bound for a single mouse delta. Some browsers report an enormous
 * movement when pointer lock is acquired; clamping keeps the view stable.
 */
const MAX_MOUSE_DELTA = 300;

function clampMouseDelta(value: number): number {
  if (value > MAX_MOUSE_DELTA) return MAX_MOUSE_DELTA;
  if (value < -MAX_MOUSE_DELTA) return -MAX_MOUSE_DELTA;
  return value;
}

function finiteOr(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

function nonNegativeFinite(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

/** True when a source produced any input this poll. */
function hasActivity(actions: InputActions): boolean {
  return (
    actions.move[0] !== 0 ||
    actions.move[1] !== 0 ||
    actions.look[0] !== 0 ||
    actions.look[1] !== 0 ||
    actions.fire ||
    actions.jump ||
    actions.dive ||
    actions.sub ||
    actions.special ||
    actions.pause
  );
}

/** Reads a possibly-missing axis without trusting the array length. */
function readAxis(axes: readonly number[], index: number): number {
  const value = axes[index];
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function buttonPressed(
  buttons: readonly { pressed: boolean; value: number }[],
  index: number,
): boolean {
  const button = buttons[index];
  return button !== undefined && button.pressed === true;
}

function buttonValue(
  buttons: readonly { pressed: boolean; value: number }[],
  index: number,
): number {
  const button = buttons[index];
  if (button === undefined) return 0;
  return Number.isFinite(button.value) ? button.value : 0;
}

/**
 * Applies a radial deadzone and writes the result into `out` so polling does
 * not allocate per tick. Output magnitude never exceeds 1.
 */
function radialDeadzone(x: number, y: number, out: { x: number; y: number }): void {
  const vx = finiteOr(x, 0);
  const vy = finiteOr(y, 0);
  const magnitude = Math.hypot(vx, vy);
  if (!(magnitude > STICK_DEADZONE)) {
    out.x = 0;
    out.y = 0;
    return;
  }
  const clamped = magnitude > 1 ? 1 : magnitude;
  const scale = ((clamped - STICK_DEADZONE) / (1 - STICK_DEADZONE)) / magnitude;
  out.x = vx * scale;
  out.y = vy * scale;
}

/**
 * Collects keyboard, mouse and gamepad state into the device-independent
 * InputActions consumed once per fixed simulation tick.
 */
export function createInputManager(deps: InputDeps): IInputSource {
  const { keyboardTarget, pointerTarget, getGamepads, isPointerLocked, bindings, sensitivity } = deps;
  const touchSource = deps.touch;

  const heldCodes = new Set<string>();
  const boundCodes = new Set<string>(Object.values(bindings));

  // An arrow key moves unless the player assigned it to a different action.
  const arrowFor = (direction: keyof typeof ARROW_MOVE_CODES): string | null => {
    const code = ARROW_MOVE_CODES[direction];
    if (bindings[direction] === code) return null;
    return boundCodes.has(code) ? null : code;
  };
  const arrowForward = arrowFor('forward');
  const arrowBack = arrowFor('back');
  const arrowLeft = arrowFor('left');
  const arrowRight = arrowFor('right');
  for (const code of [arrowForward, arrowBack, arrowLeft, arrowRight]) {
    if (code !== null) boundCodes.add(code);
  }
  const held = (primary: string, alternate: string | null): boolean =>
    heldCodes.has(primary) || (alternate !== null && heldCodes.has(alternate));

  const verticalScale = nonNegativeFinite(deps.mouseVertical?.scale ?? 1);
  const verticalSlack = nonNegativeFinite(deps.mouseVertical?.slackPx ?? 0);
  /** Position inside the backlash band, in [-verticalSlack, verticalSlack]. */
  let slackY = 0;

  /**
   * Feeds vertical pixels through the backlash band and returns the pixels
   * that pass beyond it. Reversing direction must first cross the band again.
   */
  const absorbVertical = (dy: number): number => {
    if (verticalSlack === 0) return dy;
    const next = slackY + dy;
    if (next > verticalSlack) {
      slackY = verticalSlack;
      return next - verticalSlack;
    }
    if (next < -verticalSlack) {
      slackY = -verticalSlack;
      return next + verticalSlack;
    }
    slackY = next;
    return 0;
  };

  const moveStick = { x: 0, y: 0 };
  const lookStick = { x: 0, y: 0 };

  let lookX = 0;
  let lookY = 0;
  let device: InputDevice = 'keyboard';
  let disposed = false;

  // Initialise from the current lock so entering the manager while already
  // locked is not mistaken for a fresh transition.
  let wasPointerLocked = isPointerLocked() === true;
  let skipNextMouseMove = false;

  /**
   * Records the current pointer-lock state. A false -> true transition marks
   * the next mousemove to be discarded, since browsers often emit one large
   * delta at the moment the lock is acquired.
   */
  const syncPointerLock = (): boolean => {
    const locked = isPointerLocked() === true;
    if (locked) {
      if (!wasPointerLocked) skipNextMouseMove = true;
    } else {
      skipNextMouseMove = false;
      slackY = 0;
    }
    wasPointerLocked = locked;
    return locked;
  };

  const isBound = (code: string): boolean => boundCodes.has(code);

  const onKeyDown = (event: Event): void => {
    if (disposed) return;
    const key = event as KeyboardEvent;
    if (key.repeat === true) return;
    const code = typeof key.code === 'string' ? key.code : '';
    if (code === '') return;
    device = 'keyboard';
    heldCodes.add(code);
    if (isBound(code)) event.preventDefault();
  };

  const onKeyUp = (event: Event): void => {
    if (disposed) return;
    const key = event as KeyboardEvent;
    const code = typeof key.code === 'string' ? key.code : '';
    if (code === '') return;
    device = 'keyboard';
    heldCodes.delete(code);
    if (isBound(code)) event.preventDefault();
  };

  const onBlur = (): void => {
    if (disposed) return;
    heldCodes.clear();
  };

  const onMouseDown = (event: Event): void => {
    if (disposed) return;
    const mouse = event as MouseEvent;
    device = 'keyboard';
    const button = mouse.button;
    if (!Number.isInteger(button) || button < 0 || button > MOUSE_CODE_LIMIT) return;
    const code = `Mouse${button}`;
    heldCodes.add(code);
    if (isBound(code)) event.preventDefault();
  };

  const onMouseUp = (event: Event): void => {
    if (disposed) return;
    const mouse = event as MouseEvent;
    device = 'keyboard';
    const button = mouse.button;
    if (!Number.isInteger(button) || button < 0 || button > MOUSE_CODE_LIMIT) return;
    const code = `Mouse${button}`;
    heldCodes.delete(code);
    if (isBound(code)) event.preventDefault();
  };

  const onMouseMove = (event: Event): void => {
    if (disposed) return;
    device = 'keyboard';
    if (!syncPointerLock()) return;
    // The first move after locking is discarded to avoid a snapshot jump.
    if (skipNextMouseMove) {
      skipNextMouseMove = false;
      return;
    }
    const mouse = event as MouseEvent;
    // A malformed delta invalidates the whole move rather than injecting garbage.
    if (!Number.isFinite(mouse.movementX) || !Number.isFinite(mouse.movementY)) return;
    const movementX = clampMouseDelta(mouse.movementX);
    const movementY = absorbVertical(clampMouseDelta(mouse.movementY)) * verticalScale;
    const mouseSensitivity = nonNegativeFinite(sensitivity.mouse);
    // Screen-down movement looks down; invertY flips the pitch direction.
    const pitchSign = sensitivity.invertY === true ? 1 : -1;
    const deltaYaw = movementX * mouseSensitivity;
    const deltaPitch = movementY * mouseSensitivity * pitchSign;
    if (Number.isFinite(deltaYaw) && Number.isFinite(deltaPitch)) {
      lookX = finiteOr(lookX + deltaYaw, 0);
      lookY = finiteOr(lookY + deltaPitch, 0);
    }
  };

  keyboardTarget.addEventListener('keydown', onKeyDown);
  keyboardTarget.addEventListener('keyup', onKeyUp);
  keyboardTarget.addEventListener('blur', onBlur);
  pointerTarget.addEventListener('mousedown', onMouseDown);
  pointerTarget.addEventListener('mouseup', onMouseUp);
  pointerTarget.addEventListener('mousemove', onMouseMove);

  const readPads = (): readonly (GamepadLike | null)[] => {
    try {
      const pads = getGamepads();
      return Array.isArray(pads) ? pads : [];
    } catch {
      return [];
    }
  };

  const firstConnectedPad = (): GamepadLike | null => {
    const pads = readPads();
    for (let i = 0; i < pads.length; i += 1) {
      const pad = pads[i];
      if (pad !== null && pad !== undefined && pad.connected === true) return pad;
    }
    return null;
  };

  const poll = (context?: 'paused'): InputActions => {
    const actions = emptyActions();
    if (disposed) {
      lookX = 0;
      lookY = 0;
      return actions;
    }

    syncPointerLock();

    const keyboardX =
      (held(bindings.right, arrowRight) ? 1 : 0) - (held(bindings.left, arrowLeft) ? 1 : 0);
    const keyboardY =
      (held(bindings.forward, arrowForward) ? 1 : 0) - (held(bindings.back, arrowBack) ? 1 : 0);
    let moveX = keyboardX;
    let moveY = keyboardY;
    const keyboardMagnitude = Math.hypot(moveX, moveY);
    if (keyboardMagnitude > 1) {
      moveX /= keyboardMagnitude;
      moveY /= keyboardMagnitude;
    }

    let stickX = 0;
    let stickY = 0;
    let gameLookX = 0;
    let gameLookY = 0;
    let fire = false;
    let jump = false;
    let dive = false;
    let sub = false;
    let special = false;
    let pause = false;
    let touchLookX = 0;
    let touchLookY = 0;

    const pad = firstConnectedPad();
    if (pad !== null) {
      const axes = pad.axes;
      const buttons = pad.buttons;

      radialDeadzone(readAxis(axes, 0), readAxis(axes, 1), moveStick);
      stickX = moveStick.x;
      // Standard mapping: pushing the left stick up gives axis 1 = -1, which is forward.
      stickY = -moveStick.y;

      radialDeadzone(readAxis(axes, 2), readAxis(axes, 3), lookStick);
      const stickSensitivity = nonNegativeFinite(sensitivity.stick);
      const stickPitchSign = sensitivity.invertY === true ? 1 : -1;
      gameLookX = lookStick.x * stickSensitivity * FIXED_DT;
      gameLookY = lookStick.y * stickSensitivity * stickPitchSign * FIXED_DT;

      fire = buttonValue(buttons, 7) > TRIGGER_THRESHOLD;
      // B (1) mirrors the left trigger so the pause overlay can map it to やめる.
      dive = buttonPressed(buttons, 1) ||
        (context !== 'paused' && buttonValue(buttons, 6) > TRIGGER_THRESHOLD);
      jump = buttonPressed(buttons, 0);
      sub = buttonPressed(buttons, 5);
      special = buttonPressed(buttons, 3);
      pause = buttonPressed(buttons, 9);

      let padActive = fire || dive || stickX !== 0 || stickY !== 0 || lookStick.x !== 0 || lookStick.y !== 0;
      if (!padActive) {
        for (let i = 0; i < buttons.length; i += 1) {
          const button = buttons[i];
          if (button !== undefined && button.pressed === true) {
            padActive = true;
            break;
          }
        }
      }
      if (padActive) device = 'gamepad';
    }

    moveX += stickX;
    moveY += stickY;
    const magnitude = Math.hypot(moveX, moveY);
    if (magnitude > 1) {
      moveX /= magnitude;
      moveY /= magnitude;
    }

    if (touchSource !== undefined) {
      const touch = touchSource.read();
      // Whichever movement vector is pushed further wins; they never add up.
      const touchMagnitude = Math.hypot(touch.move[0], touch.move[1]);
      const currentMagnitude = Math.hypot(moveX, moveY);
      if (Number.isFinite(touchMagnitude) && touchMagnitude > currentMagnitude) {
        moveX = finiteOr(touch.move[0], 0);
        moveY = finiteOr(touch.move[1], 0);
      }
      touchLookX = finiteOr(touch.look[0], 0);
      touchLookY = finiteOr(touch.look[1], 0);
      fire = fire || touch.fire === true;
      jump = jump || touch.jump === true;
      dive = dive || touch.dive === true;
      sub = sub || touch.sub === true;
      special = special || touch.special === true;
      pause = pause || touch.pause === true;
      if (hasActivity(touch)) device = 'touch';
    }

    const finalMagnitude = Math.hypot(moveX, moveY);
    if (finalMagnitude > 1) {
      moveX /= finalMagnitude;
      moveY /= finalMagnitude;
    }

    actions.move = [finiteOr(moveX, 0), finiteOr(moveY, 0)];
    actions.look = [
      finiteOr(lookX + gameLookX + touchLookX, 0),
      finiteOr(lookY + gameLookY + touchLookY, 0),
    ];
    actions.fire = fire || heldCodes.has(bindings.fire);
    actions.jump = jump || heldCodes.has(bindings.jump);
    actions.dive = dive || heldCodes.has(bindings.dive);
    actions.sub = sub || heldCodes.has(bindings.sub);
    actions.special = special || heldCodes.has(bindings.special);
    actions.pause = pause || heldCodes.has(bindings.pause);

    // Look deltas are consumed by this poll; the next tick starts fresh.
    lookX = 0;
    lookY = 0;

    return actions;
  };

  /**
   * Forgets keyboard/mouse state and any look delta queued since the last
   * poll. Gamepad state is read live on every poll, so it needs no reset.
   * Used when pausing, where a keyup that happens outside the page would
   * otherwise leave a key stuck down forever.
   */
  const reset = (): void => {
    heldCodes.clear();
    slackY = 0;
    lookX = 0;
    lookY = 0;
    touchSource?.reset();
  };

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    heldCodes.clear();
    lookX = 0;
    lookY = 0;
    keyboardTarget.removeEventListener('keydown', onKeyDown);
    keyboardTarget.removeEventListener('keyup', onKeyUp);
    keyboardTarget.removeEventListener('blur', onBlur);
    pointerTarget.removeEventListener('mousedown', onMouseDown);
    pointerTarget.removeEventListener('mouseup', onMouseUp);
    pointerTarget.removeEventListener('mousemove', onMouseMove);
  };

  const lastDevice = (): InputDevice => device;

  return { poll, reset, lastDevice, dispose };
}
