import type { GamepadLike } from './engine/input/inputManager';

declare global {
  interface Window {
    rushPad?: {
      read(): GamepadLike[];
      menu(root: Element, action: string, first: string, back: () => void): void;
      listen(fn: (action: string) => void): void;
    };
  }
}

// Match controls (including pause and resume) stay with the input manager.
window.rushPad?.listen((action) => {
  const root = document.querySelector('.pr-screens, .pr-settings');
  if (!root) return;
  const start = root.querySelector<HTMLButtonElement>('.pr-setup__start');
  if (action === 'start' && start) return start.click();
  window.rushPad?.menu(root, action, '.pr-btn--primary,.pr-menu__button,input', () => {
    root.querySelector<HTMLButtonElement>(
      '.pr-setup__back,.pr-settings__back,.pr-credits__back,.pr-result .pr-btn--ghost',
    )?.click();
  });
});
