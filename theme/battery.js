// The menu bar battery: a menu with the real level, power source and time left, Low Power Mode, and low battery warnings.
// The numbers come from the browser. Chrome, Edge and Opera share them; Safari and Firefox do not.
;(function () {
  var html = document.documentElement, KEY = 'ls:low-power', battery = null, menu = null, button = null, known = !navigator.getBattery

  function saver(on) {
    if (on) html.dataset.lowPower = ''
    else delete html.dataset.lowPower
    try { on ? localStorage.setItem(KEY, '1') : localStorage.removeItem(KEY) } catch (e) { /* storage is off */ }
  }
  try { if (localStorage.getItem(KEY)) saver(true) } catch (e) { /* storage is off */ }

  function make(tag, cls, text) {
    var el = document.createElement(tag)
    if (cls) el.className = cls
    if (text) el.textContent = text
    return el
  }
  function percent() { return Math.round(battery.level * 100) }
  function time(seconds) {
    var m = Math.max(1, Math.round(seconds / 60)), h = Math.floor(m / 60)
    return h ? h + ' hr' + (m % 60 ? ' ' + m % 60 + ' min' : '') : m + ' min'
  }
  function status() {
    if (battery.charging) {
      if (battery.level >= 1) return 'Fully charged'
      return isFinite(battery.chargingTime) && battery.chargingTime > 0 ? time(battery.chargingTime) + ' until full' : 'Charging'
    }
    return isFinite(battery.dischargingTime) && battery.dischargingTime > 0 ? time(battery.dischargingTime) + ' left' : 'Working out time left…'
  }

  // ---- The menu ----
  function fill() {
    if (!menu) return
    var body = menu.querySelector('.ls-bat-info')
    body.textContent = ''
    var head = make('div', 'ls-bat-head')
    head.append(make('b', '', 'Battery'))
    if (battery) head.append(make('span', '', percent() + '%'))
    body.append(head)
    if (!battery) {
      body.append(make('p', '', known ? 'This browser doesn’t share the battery level. Chrome and Edge do.' : 'Checking the battery…'))
      return
    }
    var bar = make('div', 'ls-bat-bar'), level = make('i')
    level.style.width = percent() + '%'
    bar.dataset.state = battery.charging ? 'charging' : battery.level <= .1 ? 'low' : ''
    bar.append(level)
    body.append(bar, make('p', '', 'Power Source: ' + (battery.charging ? 'Power Adapter' : 'Battery')), make('p', '', status()))
  }
  function close(focus) {
    if (!menu) return
    menu.remove()
    menu = null
    button.setAttribute('aria-expanded', 'false')
    if (focus) button.focus()
  }
  function open() {
    menu = make('div', 'ls-bat-menu')
    menu.setAttribute('role', 'dialog')
    menu.setAttribute('aria-label', 'Battery')
    var row = make('label', 'ls-bat-row'), words = make('span', '', 'Low Power Mode'), box = make('input')
    words.append(make('small', '', 'Stops the snow and edge glow'))
    box.type = 'checkbox'
    box.setAttribute('role', 'switch')
    box.checked = 'lowPower' in html.dataset
    box.onchange = function () { saver(box.checked) }
    row.append(words, box)
    menu.append(make('div', 'ls-bat-info'), row)
    fill()
    document.querySelector('.desktop').append(menu)
    var r = button.getBoundingClientRect()
    menu.style.top = r.bottom + 6 + 'px'
    menu.style.left = Math.max(8, Math.min(r.left, innerWidth - menu.offsetWidth - 8)) + 'px'
    button.setAttribute('aria-expanded', 'true')
    box.focus({ preventScroll: true })
  }
  document.addEventListener('click', function (e) {
    if (button && button.contains(e.target)) return menu ? close() : open()
    if (menu && !menu.contains(e.target)) close()
  }, true)
  document.addEventListener('keydown', function (e) {
    if (menu && e.key === 'Escape') { e.stopPropagation(); close(true) }
    else if (button && e.target === button && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); menu ? close() : open() }
  }, true)
  addEventListener('resize', function () { close() })

  // The desktop draws the battery once it knows the level. Without one, add an empty battery so the menu is still there.
  function place() {
    var right = document.querySelector('.mb-right')
    if (!right) return
    var own = right.querySelector('.sf-battery')
    var spare = right.querySelector('.ls-bat-none')
    if (own && spare) spare.remove()
    var found = own ? own.closest('.mb-status') : spare
    if (!found && known && !battery) {
      found = make('span', 'mb-status ls-bat-none')
      found.title = 'Battery'
      found.append(make('i'))
      right.prepend(found)
    }
    if (!found || found === button) return
    close()
    button = found
    button.classList.add('ls-bat')
    button.setAttribute('role', 'button')
    button.setAttribute('aria-haspopup', 'dialog')
    button.setAttribute('aria-expanded', 'false')
    button.tabIndex = 0
  }
  new MutationObserver(place).observe(document.getElementById('root'), { childList: true, subtree: true })
  place()

  // ---- Low battery warnings, once each time the level drops to 20% and 10% ----
  var warned = 100
  function warn() {
    if (battery.charging) { warned = 100; return }
    var mark = percent() <= 10 ? 10 : percent() <= 20 ? 20 : 100
    if (mark >= warned) return
    if (!document.querySelector('.desktop') || document.getElementById('ls-intro')) return void setTimeout(warn, 1000)
    warned = mark
    var old = document.querySelector('.ls-bat-note')
    if (old) old.remove()
    var note = make('div', 'ls-bat-note'), words = make('div'), shut = make('button', '', 'Close')
    note.setAttribute('role', 'status')
    words.append(make('b', '', 'Low Battery'), make('span', '', percent() + '% left. Plug in soon.'))
    shut.type = 'button'
    shut.onclick = function () { note.remove() }
    note.append(words)
    if (!('lowPower' in html.dataset)) {
      var on = make('button', '', 'Low Power Mode')
      on.type = 'button'
      on.onclick = function () { saver(true); note.remove() }
      note.append(on)
    }
    note.append(shut)
    document.querySelector('.desktop').append(note)
    setTimeout(function () { note.remove() }, 15000)
  }

  if (!navigator.getBattery) return
  navigator.getBattery().then(function (b) {
    battery = b
    known = true
    var update = function () { place(); fill(); warn() }
    ;['levelchange', 'chargingchange', 'chargingtimechange', 'dischargingtimechange'].forEach(function (k) { b.addEventListener(k, update) })
    update()
  }).catch(function () { known = true; place(); fill() })
})()
