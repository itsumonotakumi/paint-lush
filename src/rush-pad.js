// Shared browser input adapter. Keep physical mappings local to this origin.
;(() => {
  const en = document.documentElement.lang === 'en'
  const names = ['a','b','x','y','lb','rb','lt','rt','select','start','l3','r3','up','down','left','right']
  const profiles = new Map()
  const key = pad => 'rush-pad-v1:' + pad.id + ':' + pad.mapping
  const released = {pressed:false, value:0}
  let setup, active, tip, timeout, handler, hint, marked
  const states = new Map()
  const centered = new Set()
  let blocked = false, wasConnected = false
  const status = document.createElement('output')
  status.id = 'pad-status'
  status.setAttribute('aria-live','polite')
  const game = document.getElementById('game')
  const host = document.querySelector('main .hero small') || document.querySelector('main')
  if (game) {
    status.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);top:max(3px,env(safe-area-inset-top));z-index:30;pointer-events:none;padding:3px 10px;border-radius:14px;background:#21234ee6;color:white;font:600 12px/1.5 system-ui;text-align:center;width:max-content;max-width:94vw'
    document.body.append(status)
  } else if (host) {
    status.style.cssText = 'display:block;margin:.5rem auto;font:600 .85rem/1.6 system-ui'
    host.append(status)
  }
  function raw() {
    try {
      const list = Array.from(navigator.getGamepads()).filter(p => p?.connected)
      blocked = false
      return list
    } catch { blocked = true; return [] }
  }
  function report(devices) {
    const pad = devices.find(p=>p.index===active) || devices[0]
    const screen = game && document.querySelector('.pr-screens,.pr-settings')
    const detail = !game || screen?.matches('.pr-settings,.pr-screens--boot,.pr-screens--title')
    const message = !navigator.getGamepads
      ? (en?'Gamepad API unavailable. Use HTTPS and update your browser.':'ゲームパッド非対応。HTTPSとブラウザの更新を確認してください')
      : blocked ? (en?'Gamepad access blocked. Open in a separate tab.':'ゲームパッドの使用が制限されています。別タブで開いてください')
      : !document.hasFocus() ? (en?'Focus this tab':'このタブを選択してください')
      : pad ? (/xbox|xinput|045e/i.test(pad.id)?'Xbox ':'') + (en?'Connected':'接続中') +
        (detail ? ' · '+(profile(pad).length ? (en?'Custom':'設定済み') : pad.mapping || (en?'Non-standard':'非標準')) +
        ' · '+pad.buttons.length+(en?' buttons':'ボタン')+' / '+pad.axes.length+(en?' axes':'軸') : '')
      : (wasConnected ? (en?'Disconnected. ':'切断しました。') : (en?'Not detected. ':'未認識。')) +
        (en?'Check USB or Bluetooth and press A.':'USB・Bluetoothの接続を確認して A を押してください')
    if (pad) wasConnected = true
    const hide = !!game && !screen && (!wasConnected || !!pad)
    if (status.hidden !== hide) status.hidden = hide
    if (status.textContent !== '🎮 '+message) status.textContent = '🎮 '+message
  }
  if (!navigator.getGamepads) { report([]); return }

  function profile(pad) {
    const id = key(pad)
    if (!profiles.has(id)) {
      let map
      try {
        const stored = localStorage.getItem(id)
        const parsed = stored && JSON.parse(stored)
        if (Array.isArray(parsed) && parsed.length <= names.length && parsed.every(v =>
          v === null || (Number.isInteger(v) && v >= 0 && v < pad.buttons.length) ||
          (typeof v === 'string' && /^\d+:-?1:-?[0-9.]+$/.test(v) && Number(v.split(':')[0]) < pad.axes.length)
        )) map = parsed
      } catch {}
      profiles.set(id, Array.isArray(map) ? map : [])
    }
    return profiles.get(id)
  }
  function normalize(pad) {
    const map = profile(pad)
    // Windows DirectInput layout with shared triggers, Rx/Ry and a POV hat.
    const sharedZ = !pad.mapping && /xbox|xinput|vendor: 045e|045e[:-]/i.test(pad.id) &&
      [10,11].includes(pad.buttons.length) && pad.axes.length === 10
    const buttons = names.map((_, i) => {
      // Custom bindings refer to raw inputs. Keep the device layout for skipped steps.
      if (sharedZ && map[i] == null && (i === 6 || i === 7)) {
        const value = Math.max(0, pad.axes[2] * (i === 6 ? 1 : -1))
        return {pressed:value > .55, value}
      }
      const source = map[i] ?? (sharedZ && i >= 8 && i <= 11 ? i - 2 : i)
      if (map[i] == null && map.includes(source)) return released
      if (typeof source === 'string') {
        const [axis, sign, rest] = source.split(':').map(Number)
        const value = ((pad.axes[axis] ?? rest) - rest) * sign
        return {pressed:value > .55, value:Math.max(0, Math.min(1,value))}
      }
      return pad.buttons[source] || released
    })
    const axes = Array.from(pad.axes)
    for (const source of map) {
      if (typeof source === 'string') axes[Number(source.split(':')[0])] = 0
    }
    if (sharedZ) {
      axes[2] = axes[3]
      axes[3] = axes[4]
    }
    // Generic Bluetooth pads can expose a hat switch or two digital axes.
    if (pad.mapping === '' && !map.slice(12).some(v => v != null)) {
      const press = i => { buttons[i] = {pressed:true,value:1} }
      const hat = axes[9]
      const sector = ((hat+1)*7)/2
      const n = Math.round(sector)
      if (Math.abs(hat) <= 1 && Math.abs(sector-n) < .08) {
        if ([7,0,1].includes(n)) press(12)
        if ([1,2,3].includes(n)) press(15)
        if ([3,4,5].includes(n)) press(13)
        if ([5,6,7].includes(n)) press(14)
      }
      if (axes.length === 8 && centered.has(pad.index)) {
        if (axes[6] < -.75) press(14)
        if (axes[6] > .75) press(15)
        if (axes[7] < -.75) press(12)
        if (axes[7] > .75) press(13)
      }
    }
    return {index:pad.index, id:pad.id, mapping:pad.mapping, configured:map.length > 0, connected:true, buttons, axes}
  }
  function read(devices) {
    if (setup || document.hidden || !document.hasFocus()) return []
    return (devices ? Array.from(devices).filter(p => p?.connected) : raw()).sort((a,b) => Number(b.index === active) - Number(a.index === active)).map(normalize)
  }
  function configure(pad) {
    const dialog = document.createElement('dialog')
    dialog.style.cssText = 'background:#171332;color:white;padding:24px;border:3px solid #51ffe8;border-radius:18px;font: bold 16px sans-serif;max-width:90vw;position:fixed;margin:auto'
    const label = document.createElement('p')
    dialog.append(label)
    const steps = [0,1,9,12,13,14,15,2,3,4,5,6,7,8]
    let i = 0, ready = false
    const rest = Array.from(pad.axes)
    const map = []
    function save(value) {
      profiles.set(key(pad),value)
      try { localStorage.setItem(key(pad),JSON.stringify(value)) } catch {}
      dialog.close()
    }
    function prompt() {
      if (i === steps.length) return save(map)
      label.textContent = (en ? 'Press ' : '押してください　') + names[steps[i]].toUpperCase() + '  (' + (i+1) + '/' + steps.length + ')'
      ready = false
    }
    for (const [title, action] of [
      [en?'Skip':'スキップ', () => { i++; prompt() }],
      [en?'Save':'保存', () => save(map)],
      [en?'Reset':'標準に戻す', () => save([])],
      [en?'Cancel':'取消', () => dialog.close()]
    ]) {
      const button = document.createElement('button')
      button.textContent = title
      button.style.cssText = 'color:white;background:#4935bd;padding:9px;margin:5px;border-radius:9px;width:auto;height:auto'
      button.onclick = action
      dialog.append(button)
    }
    setup = devices => {
      const current = devices.find(p => p.index === pad.index && p.id === pad.id)
      if (!current) return dialog.close()
      let source = current.buttons.findIndex(b => b.pressed || b.value > .6)
      if (source < 0) {
        const axis = current.axes.findIndex((v,j) => Math.abs(v-rest[j]) > .65)
        if (axis < 0) { ready = true; return }
        source = [axis,Math.sign(current.axes[axis]-rest[axis]),rest[axis]].join(':')
      }
      if (!ready || map.includes(source)) return
      map[steps[i++]] = source
      prompt()
    }
    dialog.onclose = () => { setup = null; dialog.remove() }
    document.body.append(dialog)
    prompt()
    dialog.showModal()
  }
  function show(pad) {
    if (!tip) {
      tip = document.createElement('button')
      tip.type = 'button'
      tip.dataset.padSetup = 'true'
      tip.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:8px;z-index:2147483646;background:#171332;color:#fff;border:2px solid #51ffe8;border-radius:18px;padding:7px 12px;font:bold 12px sans-serif;width:max-content;max-width:96vw;height:auto;pointer-events:auto'
    }
    const host = document.querySelector('dialog[open]') || document.body
    host.append(tip)
    tip.textContent = '🎮 ' + (hint || (en?'D-pad Move · A OK · B Back':'十字 移動　A 決定　B 戻る')) + (en?'　⚙ Setup':'　⚙ 設定')
    tip.onclick = () => { tip.remove(); configure(pad) }
    clearTimeout(timeout)
    timeout = setTimeout(() => tip.remove(),6500)
  }
  function focus(el) {
    if (!el) return
    if (marked && marked !== el) {
      delete marked.dataset.padFocus
      marked.style.outline = ''
      marked.style.outlineOffset = ''
    }
    marked = el
    el.dataset.padFocus = ''
    el.style.outline = '4px solid #ffad00'
    el.style.outlineOffset = '-3px'
    el.focus({preventScroll:true})
    el.scrollIntoView({block:'nearest',inline:'nearest'})
  }
  function menu(root, action, first, back) {
    const items = [...root.querySelectorAll('button,a[href],summary,input,select')].filter(el =>
      el !== tip && !el.disabled && !el.closest('[inert],[hidden]') && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden')
    const current = items.includes(document.activeElement) ? document.activeElement : null
    const initial = items.find(el => el.matches(first)) || items[0]
    if (action === 'b') return back?.()
    if (action === 'a' || action === 'start') return (current || initial)?.click()
    if (!['up','left','lb','down','right','rb'].includes(action) || !initial) return
    const delta = ['up','left','lb'].includes(action) ? -1 : 1
    if (current && ['left','right'].includes(action) && (current.type === 'range' || current.tagName === 'SELECT')) {
      if (current.type === 'range') current.stepUp(delta)
      else current.selectedIndex = Math.max(0,Math.min(current.length-1,current.selectedIndex+delta))
      for (const type of ['input','change']) current.dispatchEvent(new Event(type,{bubbles:true}))
      return
    }
    focus(current ? items[(items.indexOf(current)+delta+items.length)%items.length] : initial)
  }
  function poll(now) {
    requestAnimationFrame(poll)
    if (document.hidden) { states.clear(); return }
    if (!document.hasFocus()) { report([]); states.clear(); return }
    const devices = raw()
    report(devices)
    if (setup) return setup(devices)
    for (const index of states.keys()) if (!devices.some(p => p.index === index)) { states.delete(index); centered.delete(index) }
    if (!devices.length) { tip?.remove(); active = undefined; return }
    for (const physical of devices) {
      if (physical.axes[6] === 0 && physical.axes[7] === 0) centered.add(physical.index)
      const pad = normalize(physical)
      const previous = states.get(pad.index)
      if (pad.axes.slice(2,4).some(v=>Math.abs(v)>.3) || pad.buttons.slice(6,8).some(b=>b.value>.25))
        active = pad.index
      const down = new Set(names.filter((_,i) => pad.buttons[i].pressed || pad.buttons[i].value > .55))
      const [x,y] = pad.axes
      if (![...down].some(k => ['up','down','left','right'].includes(k))) {
        if (Math.abs(x) > Math.abs(y) && Math.abs(x) > .55) down.add(x < 0 ? 'left' : 'right')
        else if (Math.abs(y) > .55) down.add(y < 0 ? 'up' : 'down')
      }
      const next = previous?.next || {}
      states.set(pad.index,{down,next})
      if (!previous) show(physical)
      for (const action of down) {
        const held = previous?.down.has(action)
        if (held && (!next[action] || now < next[action])) continue
        active = pad.index
        next[action] = ['up','down','left','right'].includes(action) ? now+(held?135:380) : 0
        if (action === 'select' && !held) show(physical)
        // Dispatch just one command per frame so A + a direction cannot
        // also act on the screen that was just opened.
        handler?.(action,held,pad)
        break
      }
    }
  }
  window.rushPad = {read, focus, menu, listen(fn,text) {handler=fn; hint=text}}
  requestAnimationFrame(poll)
})()

if (!document.getElementById('game')) {
  window.rushPad?.listen(action => {
    const play = document.querySelector('a.play')
    if (action === 'start') return play?.click()
    window.rushPad.menu(document,action,'a.play',() => window.rushPad.focus(play))
  })
}
