// A single shortcut on the landing page; no game bundle until activation.
(() => {
  const play = document.querySelector('a.play');
  if (!play || typeof navigator.getGamepads !== 'function' || window.self !== window.top) return;
  let held = false;
  function poll() {
    if (!document.hidden && document.hasFocus()) {
      try {
        const pad = navigator.getGamepads().find((item) => item?.connected);
        const confirm = Boolean(pad?.buttons[0]?.pressed || pad?.buttons[9]?.pressed);
        if (
          confirm &&
          !held &&
          (document.activeElement === document.body || document.activeElement === play)
        ) {
          play.click();
        }
        held = confirm;
      } catch {
        return;
      }
    }
    requestAnimationFrame(poll);
  }
  requestAnimationFrame(poll);
})();
