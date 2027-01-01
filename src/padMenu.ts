import type { Router } from "./app/router";
import type { GamepadLike } from "./engine/input/inputManager";

declare global {
  interface Window {
    rushPad?: {
      read(): GamepadLike[];
      focus(el: HTMLElement): void;
      listen(fn: (action: string) => void, hint: string): void;
    };
  }
}

type Direction = "up" | "down" | "left" | "right";
// Use the rendered layout: setup, menu and result rows reflow in landscape.
function neighbor(
  from: HTMLElement,
  choices: HTMLElement[],
  dir: Direction,
): HTMLElement {
  const vertical = dir === "up" || dir === "down";
  const sign = dir === "up" || dir === "left" ? -1 : 1;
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
    const overlap = vertical
      ? (a.width + b.width) / 2
      : (a.height + b.height) / 2;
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
  if (el instanceof HTMLInputElement && el.type === "range") {
    if (delta > 0) el.stepUp();
    else el.stepDown();
    el.dispatchEvent(new Event("input", { bubbles: true }));
    return true;
  }
  if (el instanceof HTMLSelectElement) {
    const index = el.selectedIndex + delta;
    if (index >= 0 && index < el.options.length) {
      el.selectedIndex = index;
      el.dispatchEvent(new Event("change", { bubbles: true }));
    }
    return true;
  }
  return false;
}

export function installPadMenu(router: Router): void {
  const pad = window.rushPad;
  if (!pad) return;
  let remembered = "";
  const root = () =>
    document.querySelector<HTMLElement>(".pr-screens, .pr-settings");
  const choices = (screen: HTMLElement) =>
    Array.from(
      screen.querySelectorAll<HTMLElement>(
        "button:not(.pr-key-button),input,select,a[href]",
      ),
    ).filter(
      (el) =>
        !el.matches(":disabled") &&
        !el.closest("[inert],[hidden]") &&
        el.getClientRects().length,
    );
  const initial = (items: HTMLElement[]) =>
    items.find((el) => el.matches(".pr-character-card.is-selected")) ??
    items.find(
      (el) =>
        remembered &&
        el.matches(".pr-menu__button") &&
        el.getAttribute("aria-label") === remembered,
    ) ??
    items[0];

  pad.listen((action) => {
    const screen = root();
    if (!screen) {
      // The tutorial runs over a live match. Leave combat buttons alone.
      const button =
        action === "x"
          ? ".pr-tut__skip"
          : action === "lb"
            ? ".pr-tut__quit"
            : null;
      if (button)
        document
          .querySelector<HTMLButtonElement>(
            ".pr-tut:not([hidden]) " + button + ":not([hidden])",
          )
          ?.click();
      return;
    }
    if (router.current() === "loading") return;
    const items = choices(screen);
    const current =
      items.find((el) => el === document.activeElement) ?? initial(items);
    if (!current) return;
    if (action === "b") {
      if (router.current() === "title") router.go("boot");
      else if (router.current() === "menu") router.go("title");
      else
        screen
          .querySelector<HTMLButtonElement>(
            ".pr-setup__back,.pr-settings__back,.pr-credits__back,.pr-result .pr-btn--ghost",
          )
          ?.click();
    } else if (action === "start" && router.current() === "setup") {
      screen.querySelector<HTMLButtonElement>(".pr-setup__start")?.click();
    } else if (action === "a" || action === "start") {
      if (router.current() === "menu")
        remembered = current.getAttribute("aria-label") ?? "";
      if (!(current instanceof HTMLSelectElement)) current.click();
    } else if (action === "lb" || action === "rb") {
      pad.focus(
        items[
          (items.indexOf(current) + (action === "lb" ? -1 : 1) + items.length) %
            items.length
        ] ?? current,
      );
    } else if (
      action === "up" ||
      action === "down" ||
      action === "left" ||
      action === "right"
    ) {
      if (router.current() === "credits") {
        screen.scrollBy(0, action === "up" || action === "left" ? -120 : 120);
      } else if (
        (action === "left" || action === "right") &&
        adjust(current, action === "left" ? -1 : 1)
      ) {
        pad.focus(current);
      } else {
        pad.focus(neighbor(current, items, action));
      }
    }
    const next = root();
    if (next && next !== screen && router.current() !== "credits") {
      const target = initial(choices(next));
      if (target) pad.focus(target);
    }
  }, "十字キー / 左スティック　A 決定　B 戻る　☰ 開始");
}
