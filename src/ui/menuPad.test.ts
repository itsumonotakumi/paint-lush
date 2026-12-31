// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ScreenId } from '../engine/ports';
import { menuController } from './menuPad';

function setup(initial: ScreenId) {
  let screen: ScreenId | null = initial;
  const go = (id: ScreenId | null) => {
    screen = id;
  };
  const root = document.createElement('div');
  document.body.append(root);
  const panel = document.createElement('div');
  panel.className = 'pr-screen';
  root.append(panel);
  function place<T extends HTMLElement>(el: T, x: number, y: number) {
    panel.append(el);
    const rect = new DOMRect(x, y, 100, 45);
    el.getBoundingClientRect = () => rect;
    el.getClientRects = () => Object.assign([rect], { item: () => rect });
    el.scrollIntoView = vi.fn();
    return el;
  }
  const nav = menuController(root, { current: () => screen, go });
  const tick = (button = -1, time = 0, axes = [0, 0]) =>
    nav.poll(
      {
        connected: true,
        axes,
        buttons: Array.from({ length: 16 }, (_, i) => ({
          pressed: i === button,
          value: Number(i === button),
        })),
      },
      time,
    );
  return { go, tick, place, nav, current: () => screen };
}

afterEach(() => document.body.replaceChildren());

describe('gamepad menus', () => {
  it('moves spatially, ignores drift, and repeats only directions after a delay', () => {
    const { place, tick } = setup('menu');
    place(document.createElement('button'), 0, 0);
    const right = place(document.createElement('button'), 120, 0);
    const lower = place(document.createElement('button'), 120, 60);
    const last = place(document.createElement('button'), 120, 120);
    tick(-1, 0, [0.25, 0.25]);
    expect(document.querySelector('[data-pad-focus]')).toBeNull();
    tick(15);
    expect(document.activeElement).toBe(right);
    tick(-1, 5, [0, 0.9]);
    expect(document.activeElement).toBe(lower);
    tick(13, 200);
    expect(document.activeElement).toBe(lower);
    tick(13, 410);
    expect(document.activeElement).toBe(last);
    tick(12, 450);
    expect(document.activeElement).toBe(lower);
  });

  it('does not confirm twice across transitions or quit twice on held B', () => {
    const { place, tick, go, current } = setup('boot');
    const click = vi.fn(() => go('title'));
    place(document.createElement('button'), 0, 0).onclick = click;
    tick(0);
    tick(0, 700);
    expect(click).toHaveBeenCalledTimes(1);
    go(null);
    tick(1, 800);
    go('menu');
    tick(1, 820);
    expect(current()).toBe('menu');
    tick();
    tick(1);
    expect(current()).toBe('title');
  });

  it('starts from the selected character and reaches a centered launch button', () => {
    const { place, tick } = setup('setup');
    place(document.createElement('button'), 0, 0);
    const hero = place(document.createElement('button'), 440, 0);
    hero.className = 'pr-character-card is-selected';
    const start = place(document.createElement('button'), 220, 70);
    start.className = 'pr-setup__start';
    const play = vi.fn();
    start.onclick = play;
    tick(0);
    expect(document.activeElement).toBe(hero);
    tick(9);
    tick(9, 900);
    expect(play).toHaveBeenCalledTimes(1);
    tick(13);
    expect(document.activeElement).toBe(start);
  });

  it('adjusts settings via the same events as the keyboard and clears on disconnect', () => {
    const { place, tick, nav } = setup('settings');
    const slider = place(document.createElement('input'), 0, 0);
    slider.type = 'range';
    slider.min = '0';
    slider.max = '10';
    slider.step = '1';
    slider.value = '5';
    // happy-dom does not implement native slider stepping.
    const step = vi.spyOn(slider, 'stepUp');
    const onInput = vi.fn();
    slider.addEventListener('input', onInput);
    const toggle = place(document.createElement('input'), 0, 60);
    toggle.type = 'checkbox';
    const select = place(document.createElement('select'), 0, 120);
    select.append(document.createElement('option'), document.createElement('option'));
    select.selectedIndex = 0;
    const change = vi.fn();
    select.addEventListener('change', change);
    tick(15);
    expect(step).toHaveBeenCalledTimes(1);
    expect(onInput).toHaveBeenCalledTimes(1);
    tick(13);
    tick(0);
    expect(toggle.checked).toBe(true);
    tick(13);
    tick(15);
    expect(select.selectedIndex).toBe(1);
    expect(change).toHaveBeenCalledTimes(1);
    nav.poll(null, 800);
    expect(document.querySelector('[data-pad-focus]')).toBeNull();
    expect(document.querySelector('.pr-pad-hint')).toBeNull();
  });
});
