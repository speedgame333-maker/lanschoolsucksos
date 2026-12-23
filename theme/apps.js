// The apps from the original LanschoolsucksOS page that the built apps don't include: a dock folder, Launchpad icons and windows.
(function () {
  var EMBED = 'https://bulsobk.s3.dualstack.us-east-1.amazonaws.com/index.html#/embed?w='
  var AWS = 'https://c74verlrul246sz72gyyuqqbzi0ztodz.lambda-url.us-east-1.on.aws/'
  // To add an app: put a 'name.png' in theme/icons and a line here.
  //   url   opens the page in a window
  //   site  opens it in a window through the embed page above
  //   tab   opens the real site in a new browser tab
  //   js    runs theme/apps/<name>.js in a window
  var APPS = {
    youtube: { title: 'YouTube', site: 'https://youtube.com' },
    weather: { title: 'Weather', js: true },
    canvas: { title: 'Art Studio', js: true, w: 860 },
    tiktok: { title: 'TikTok', site: 'https://tiktok.com' },
    spotify: { title: 'Spotify', site: 'https://spotify.com' },
    gemini: { title: 'Gemini', site: 'https://gemini.google.com' },
    chatgpt: { title: 'ChatGPT', site: 'https://chatgpt.com' },
    arcade: { title: 'Arcade', js: true, w: 940, h: 620 },
    discord: { title: 'Discord', site: 'https://discord.com/app' },
    duolingo: { title: 'Duolingo', site: 'https://duolingo.com' },
    github: { title: 'GitHub', site: 'https://github.com' },
    notion: { title: 'Notion', site: 'https://www.notion.so' },
    reddit: { title: 'Reddit', site: 'https://www.reddit.com' },
    chess: { title: 'Chess.com', site: 'https://www.chess.com' },
    twitter: { title: 'Twitter', site: 'https://x.com' },
    // School accounts go straight to the real site, so passwords never pass through the embed page's proxy.
    powerschool: { title: 'PowerSchool', tab: 'https://rockfordschools.powerschool.com' },
    schoology: { title: 'Schoology', tab: 'https://rockford.schoology.com/home' },
    statusapp: { title: 'Status', url: AWS + 'status' },
    launcher: { title: 'Launcher', url: AWS + 'launcher', w: 820, h: 520 },
  }
  var base = new URL('.', document.currentScript.src).href
  var make = function (tag, props, kids) {
    var el = Object.assign(document.createElement(tag), props)
    ;(kids || []).forEach(function (k) { el.appendChild(k) })
    return el
  }
  var icon = function (id, cls) { return make('img', { src: base + 'icons/' + id + '.png', alt: '', className: cls || '', draggable: false }) }

  // ---- Windows ----
  // They sit in their own layer next to the desktop's. Whichever layer was used last goes on top.
  var layer = make('div', { id: 'ls-windows' })
  var open = {}, top = 1
  function raise(on) { layer.dataset.front = on; if (!on) mark(null) }
  function mark(win) {
    Object.keys(open).forEach(function (id) { open[id].dataset.active = open[id] === win })
  }
  function focus(win) { win.style.zIndex = ++top; win.hidden = false; raise(true); mark(win) }

  function launch(id) {
    var app = APPS[id]
    toggleFolder(false)
    if (app.tab) return void window.open(app.tab, '_blank', 'noopener')
    if (open[id]) return focus(open[id])
    var frame = make('iframe', { title: app.title, allow: 'autoplay; fullscreen; clipboard-write' })
    if (app.js) {
      frame.srcdoc = '<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="' + base + 'apps/apps.css"><body><script src="' + base + 'apps/' + id + '.js"><\/script>'
    } else {
      frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-popups')
      frame.src = app.site ? EMBED + app.site : app.url
    }
    var light = function (kind, label, act) {
      var b = make('button', { type: 'button', className: 'light light-' + kind, onclick: act })
      b.setAttribute('aria-label', label)
      return b
    }
    var bar = make('div', { className: 'win-titlebar' }, [
      make('div', { className: 'lights' }, [
        light('close', 'Close window', function () { win.remove(); delete open[id]; dots() }),
        light('min', 'Minimize window', function () { win.hidden = true }),
        light('max', 'Zoom window', zoom),
      ]),
      make('div', { className: 'win-title', textContent: app.title }),
    ])
    var win = make('div', { className: 'win ls-win' }, [bar, make('div', { className: 'win-body' }, [frame]), make('div', { className: 'ls-grip' })])
    win.setAttribute('role', 'group')
    win.setAttribute('aria-label', app.title)
    win.dataset.max = false
    function zoom() { win.dataset.max = win.dataset.max !== 'true' }

    var n = Object.keys(open).length % 6 * 24
    var w = Math.min(app.w || 900, innerWidth - 24), h = Math.min(app.h || 580, innerHeight - 140)
    win.style.cssText = 'width:' + w + 'px;height:' + h + 'px;left:' + Math.max(0, Math.min((innerWidth - w) / 2 + n, innerWidth - w)) + 'px;top:' + Math.max(38, (innerHeight - h) / 2 - 30 + n) + 'px'

    win.addEventListener('pointerdown', function () { focus(win) })
    bar.addEventListener('dblclick', function (e) { if (!e.target.closest('.light')) zoom() })
    drag(bar, function (s, dx, dy) {
      if (win.dataset.max === 'true') return
      win.style.left = Math.max(80 - s.w, Math.min(s.x + dx, innerWidth - 80)) + 'px'
      win.style.top = Math.max(30, Math.min(s.y + dy, innerHeight - 60)) + 'px'
    }, win)
    drag(win.lastChild, function (s, dx, dy) {
      win.style.width = Math.max(320, s.w + dx) + 'px'
      win.style.height = Math.max(220, s.h + dy) + 'px'
    }, win)
    open[id] = win
    layer.appendChild(win)
    focus(win)
    dots()
  }
  function drag(handle, move, win) {
    handle.addEventListener('pointerdown', function (e) {
      if (e.button || e.target.closest('.light')) return
      var s = { x: win.offsetLeft, y: win.offsetTop, w: win.offsetWidth, h: win.offsetHeight }
      handle.setPointerCapture(e.pointerId)
      layer.dataset.drag = true // so frames don't swallow the pointer
      var go = function (m) { move(s, m.clientX - e.clientX, m.clientY - e.clientY) }
      handle.addEventListener('pointermove', go)
      handle.addEventListener('lostpointercapture', function () { handle.removeEventListener('pointermove', go); delete layer.dataset.drag }, { once: true })
    })
  }
  // A click inside a frame never reaches this page; it shows up as the window losing focus to that frame.
  addEventListener('blur', function () {
    setTimeout(function () {
      var f = document.activeElement, win = f && f.localName === 'iframe' && f.closest('.win')
      if (win) layer.contains(win) ? focus(win) : raise(false)
    })
  })
  document.addEventListener('pointerdown', function (e) {
    if (e.target.closest('.windows, [data-dock-app]')) raise(false)
    if (!e.target.closest('#ls-folder, #ls-more')) toggleFolder(false)
  }, true)
  addEventListener('keydown', function (e) { if (e.key === 'Escape') toggleFolder(false) })

  // ---- Dock folder ----
  var tile = function (id, cls) {
    return make('button', { type: 'button', className: cls, onclick: function () { launch(id) } }, [icon(id), make('span', { textContent: APPS[id].title })])
  }
  var folder = make('div', { id: 'ls-folder', hidden: true }, [
    make('b', { textContent: 'More Apps' }),
    make('div', { className: 'ls-tiles' }, Object.keys(APPS).map(function (id) { return tile(id, 'ls-tile') })),
  ])
  var dot = make('span', { className: 'dock-dot' })
  var more = make('button', { id: 'ls-more', type: 'button', className: 'dock-item', onclick: function () { toggleFolder(folder.hidden) } }, [
    make('span', { className: 'dock-tip', textContent: 'More Apps' }),
    make('span', { className: 'dock-icon' }, [icon('more', 'app-svg')]), dot,
  ])
  more.setAttribute('aria-label', 'More Apps')
  function toggleFolder(show) {
    folder.hidden = !show
    more.setAttribute('aria-expanded', show)
  }
  function dots() { dot.dataset.on = Object.keys(open).length > 0 }
  dots()

  // ---- Launchpad ----
  var pads = Object.keys(APPS).map(function (id, i) {
    var b = tile(id, 'lp-item ls-lp')
    b.style.setProperty('--i', 17 + i)
    b.onclick = function (e) {
      e.stopPropagation()
      dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })) // closes Launchpad
      launch(id)
    }
    return b
  })
  function filter() {
    var box = document.querySelector('.lp-search input'), q = box ? box.value.trim().toLowerCase() : '', hits = 0
    pads.forEach(function (b) { b.hidden = b.textContent.toLowerCase().indexOf(q) < 0; if (!b.hidden) hits++ })
    var none = document.querySelector('.lp-empty')
    if (none) none.style.display = hits ? 'none' : ''
  }

  // The desktop draws its desktop itself, so add our pieces whenever they're missing.
  var watched
  function place() {
    var desk = document.querySelector('.desktop')
    if (!desk) return
    if (layer.parentNode !== desk) desk.append(layer, folder)
    var bin = document.querySelector('.dock .dock-sep')
    if (bin) {
      while (bin.parentNode && !bin.parentNode.classList.contains('dock')) bin = bin.parentNode
      if (more.nextSibling !== bin) bin.before(more)
    }
    var grid = document.querySelector('.lp-grid')
    if (grid && pads[0].parentNode !== grid) grid.append.apply(grid, pads)
    if (grid) filter()
    // The desktop draws its own logo on the About icon; cover it with ours.
    if (grid) grid.querySelectorAll('.lp-item:not(.ls-lp)').forEach(function (b) {
      b.classList.toggle('ls-about', /^About /.test(b.textContent))
    })
    var wins = document.querySelector('.windows')
    if (wins && wins !== watched) {
      watched = wins
      // Bring the desktop's layer forward when one of its windows opens or becomes active, such as from Launchpad.
      new MutationObserver(function (list) {
        if (list.some(function (m) { return m.type === 'childList' ? m.target === wins && m.addedNodes.length : m.target.dataset.active === 'true' })) raise(false)
      }).observe(wins, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-active'] })
    }
  }
  new MutationObserver(place).observe(document.getElementById('root'), { childList: true, subtree: true })
  place()
})()
