import type { Router } from '../app/router';
import type { GamepadLike } from '../engine/input/inputManager';
import type { ScreenId } from '../engine/ports';

type Direction = 'up' | 'down' | 'left' | 'right';
type Command = Direction | 'ok' | 'back' | 'start';

function command(pad: GamepadLike): Command | null {
  const down = (i: number) => pad.buttons[i]?.pressed;
  if (down(1)) return 'back';
  if (down(0)) return 'ok';
  if (down(9)) return 'start';
  if (down(12)) return 'up';
  if (down(13)) return 'down';
  if (down(14)) return 'left';
  if (down(15)) return 'right';
  const x = pad.axes[0] ?? 0;
  const y = pad.axes[1] ?? 0;
  if (Math.abs(x) > Math.abs(y) && Math.abs(x) >= 0.55) return x < 0 ? 'left' : 'right';
  if (Math.abs(y) >= 0.55) return y < 0 ? 'up' : 'down';
  return null;
}

// Use the rendered layout: setup, menu and result rows reflow in landscape.
function neighbor(from: HTMLElement, choices: HTMLElement[], dir: Direction): HTMLElement {
  const vertical = dir === 'up' || dir === 'down';
  const sign = dir === 'up' || dir === 'left' ? -1 : 1;
  const a = from.getBoundingClientRect();
  let best = from;
  let cost = Infinity;
  for (const el of choices) {
    if (el === from) continue;
    const b = el.getBoundingClientRect();
    const dx = b.left + b.width / 2 - (a.left + a.width / 2);
    const dy = b.top + b.height / 2 - (a.top + a.height / 2);
    const forward = sign * (vertical ? dy : dx);
    const side = Math.abs(vertical ? dx : dy);
    const overlap = vertical ? (a.width + b.width) / 2 : (a.height + b.height) / 2;
    // Controls in the same row can differ slightly in height or hover offset.
    const span = vertical ? a.height + b.height : a.width + b.width;
    if (forward < span * 0.4 || (!vertical && side >= overlap)) continue;
    const score = forward + side * 0.35 + Math.max(0, side - overlap) * 3;
    if (score < cost) {
      cost = score;
      best = el;
    }
  }
  return best;
}

function adjust(el: HTMLElement, delta: number): boolean {
  if (el instanceof HTMLInputElement && el.type === 'range') {
    if (delta > 0) el.stepUp();
    else el.stepDown();
    el.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  }
  if (el instanceof HTMLSelectElement) {
    const index = el.selectedIndex + delta;
    if (index >= 0 && index < el.options.length) {
      el.selectedIndex = index;
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }
    return true;
  }
  return false;
}

export function menuController(root: HTMLElement, router: Pick<Router, 'current' | 'go'>) {
  let previous: ScreenId | null = null;
  let held: Command | null = null;
  let repeatAt = 0;
  let active = false;
  let focused: HTMLElement | null = null;
  let remembered = '';
  const hint = document.createElement('div');
  hint.className = 'pr-pad-hint';
  hint.setAttribute('aria-hidden', 'true');

  const clear = () => {
    focused?.removeAttribute('data-pad-focus');
    focused = null;
    hint.remove();
    active = false;
  };

  function focus(el: HTMLElement, screen: ScreenId) {
    if (focused !== el) focused?.removeAttribute('data-pad-focus');
    focused = el;
    active = true;
    el.dataset.padFocus = '';
    el.focus({ preventScroll: true });
    if (screen !== 'credits') el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    hint.textContent =
      screen === 'setup'
        ? '十字キー / 左スティック　A 決定　B 戻る　START 開始'
        : screen === 'settings'
          ? '上下 移動　左右 調整　A 切替　B 戻る'
          : screen === 'boot'
            ? 'A スタート'
            : '十字キー / 左スティック　A 決定　B 戻る';
    if (!hint.isConnected) root.append(hint);
  }

  function poll(pad: GamepadLike | null, time: number) {
    const screen = router.current();
    const changed = screen !== previous;
    previous = screen;
    const next = pad?.connected ? command(pad) : null;
    const edge = next !== held;
    held = next;
    if (!pad?.connected || !screen || screen === 'loading') {
      if (active) clear();
      return;
    }
    if (changed) repeatAt = time + 400;
    const direction = next === 'up' || next === 'down' || next === 'left' || next === 'right';
    const fire = next && (edge || (direction && time >= repeatAt));
    if (!fire && !(changed && active)) return;
    const controls = Array.from(
      root.querySelectorAll<HTMLElement>(
        '.pr-screen button:not(.pr-key-button), .pr-screen input, .pr-screen select',
      ),
    ).filter((el) => !el.matches(':disabled') && !el.closest('[hidden]') && el.getClientRects().length);
    const initial =
      screen === 'setup'
        ? controls.find((el) => el.matches('.pr-character-card.is-selected'))
        : screen === 'menu'
          ? controls.find((el) => el.getAttribute('aria-label') === remembered)
          : undefined;
    const current = controls.find((el) => el === document.activeElement) ?? initial ?? controls[0];
    if (!current) return;
    if (changed || focused !== current) focus(current, screen);
    if (!fire) return;
    repeatAt = time + (edge ? 380 : 125);
    if (next === 'back') {
      if (screen === 'menu') router.go('title');
      else if (screen === 'title') router.go('boot');
      else if (screen === 'settings') root.querySelector<HTMLButtonElement>('.pr-settings__back')?.click();
      else if (screen !== 'boot') router.go('menu');
    } else if (next === 'start' && screen === 'setup') {
      root.querySelector<HTMLButtonElement>('.pr-setup__start')?.click();
    } else if (next === 'ok' || next === 'start') {
      if (screen === 'menu') remembered = current.getAttribute('aria-label') ?? '';
      if (!(current instanceof HTMLSelectElement)) current.click();
    } else if (direction) {
      if ((next === 'left' || next === 'right') && adjust(current, next === 'left' ? -1 : 1)) return;
      if (screen === 'credits') {
        root.querySelector('.pr-screens')?.scrollBy(0, next === 'up' ? -120 : 120);
        return;
      }
      const target = neighbor(current, controls, next);
      if (target !== current) focus(target, screen);
    }
  }
  return { poll, clear };
}

export function installMenuPad(root: HTMLElement, router: Router): () => void {
  if (typeof navigator.getGamepads !== 'function') return () => {};
  const controller = menuController(root, router);
  let frame = 0;
  const tick = (now: number) => {
    frame = requestAnimationFrame(tick);
    if (document.hidden || !document.hasFocus()) return;
    let pad: GamepadLike | null = null;
    try {
      pad = navigator.getGamepads().find((item) => item?.connected) ?? null;
    } catch {
      // Permissions Policy can block the API. Other input methods still work.
      cancelAnimationFrame(frame);
      controller.clear();
      return;
    }
    controller.poll(pad, now);
  };
  frame = requestAnimationFrame(tick);
  window.addEventListener('pointerdown', controller.clear);
  window.addEventListener('keydown', controller.clear);
  return () => {
    cancelAnimationFrame(frame);
    window.removeEventListener('pointerdown', controller.clear);
    window.removeEventListener('keydown', controller.clear);
    controller.clear();
  };
}
