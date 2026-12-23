// LanschoolsucksOS layer over the built apps: start screen, snow, edge glow and naming.
(function () {
  var NAME = 'LanschoolsucksOS'
  var html = document.documentElement
  var make = function (tag, props) { return Object.assign(document.createElement(tag), props) }

  // ---- Start screen ----
  var intro = make('div', { id: 'ls-intro' })
  var puzzle = make('div', { className: 'ls-puzzle' })
  // A 6x4 grid of logo pieces that fly in and lock together.
  for (var i = 0; i < 24; i++) {
    var p = make('i'), c = i % 6, r = Math.floor(i / 6), a = (i / 23) * Math.PI * 2
    // Overlap neighbours by half a percent so no seams show.
    var x1 = c / 6 * 100 - .5, x2 = (c + 1) / 6 * 100 + .5, y1 = r / 4 * 100 - .5, y2 = (r + 1) / 4 * 100 + .5
    p.style.clipPath = 'polygon(' + [[x1, y1], [x2, y1], [x2, y2], [x1, y2]].map(function (q) { return q[0] + '% ' + q[1] + '%' }).join(',') + ')'
    p.style.setProperty('--px', Math.round(Math.cos(a) * 110) + 'px')
    p.style.setProperty('--py', Math.round(Math.sin(a) * 110) + 'px')
    p.style.setProperty('--pr', (i % 2 ? -45 : 45) + 'deg')
    p.style.animationDelay = (.08 + i * .03).toFixed(2) + 's'
    puzzle.appendChild(p)
  }
  var foot = make('div', { className: 'ls-foot' })
  var start = make('button', { id: 'ls-start', type: 'button', textContent: 'Start' })
  var bar = make('div', { className: 'ls-bar', hidden: true })
  bar.appendChild(make('i'))
  foot.append(start, bar)
  intro.append(puzzle, make('div', { className: 'ls-name', textContent: NAME }), foot)
  document.body.appendChild(intro)
  start.focus({ preventScroll: true, focusVisible: false })
  // Once the pieces have landed, swap in the whole logo so no joins show.
  setTimeout(function () {
    var whole = make('i')
    whole.style.cssText = 'animation:none;opacity:1'
    puzzle.replaceChildren(whole)
  }, 2200)

  var wait = function (ms) { return new Promise(function (ok) { setTimeout(ok, ms) }) }
  start.onclick = async function () {
    start.hidden = true
    bar.hidden = false
    bar.offsetWidth // lay out first, so the fill animates
    bar.dataset.go = ''
    await wait(1700)
    // The desktop fades and removes #boot when the desktop is ready. Give up after 20s so its own boot screen shows instead.
    for (var n = 0; n < 200; n++) {
      var boot = document.getElementById('boot')
      if (!boot || boot.dataset.done === 'true') break
      await wait(100)
    }
    intro.dataset.leaving = ''
    await wait(900)
    intro.remove()
  }

  // ---- Snow and edge glow ----
  var canvas = make('canvas', { id: 'ls-snow' })
  var glow = make('div', { id: 'ls-glow' })
  canvas.setAttribute('aria-hidden', 'true')
  var ctx = canvas.getContext('2d'), w, h, angle = 0, last = 0
  var size = function () { w = canvas.width = innerWidth; h = canvas.height = innerHeight }
  size()
  addEventListener('resize', size)
  var flakes = Array.from({ length: 90 }, function () {
    return { x: Math.random() * w, y: Math.random() * h, r: Math.random() * 2.2 + .8, d: Math.random() * 90, v: Math.random() * .7 + .4 }
  })
  // Off when the system, or Reduce Motion in Settings, or Low Power Mode asks for less movement.
  var calm = matchMedia('(prefers-reduced-motion: reduce)')
  ;(function draw(now) {
    requestAnimationFrame(draw)
    if (now - last < 30) return // about 30fps, to stay light on slow laptops
    var step = Math.min((now - last) / 16.7, 4) || 1
    last = now
    // They live inside the desktop, so windows and the dock stay in front. Put them back if the desktop redraws it.
    var desk = document.querySelector('.desktop')
    if (!desk) return
    if (canvas.parentNode !== desk) desk.append(canvas, glow)
    ctx.clearRect(0, 0, w, h)
    if (calm.matches || html.dataset.motion === 'reduced' || 'lowPower' in html.dataset) return
    angle += .01 * step
    ctx.fillStyle = 'rgba(255,255,255,.75)'
    ctx.beginPath()
    flakes.forEach(function (f) {
      f.y += f.v * step
      f.x += Math.sin(angle + f.d) * .4 * step
      if (f.y > h + 10) { f.y = -10; f.x = Math.random() * w }
      ctx.moveTo(f.x + f.r, f.y)
      ctx.arc(f.x, f.y, f.r, 0, 7)
    })
    ctx.fill()
  })(0)

  // ---- Naming ----
  // Visitors from before the name was changed have the starter files, songs and events saved under the old one.
  try {
    var STARTERS = /(Welcome to |Explore |# )BrowOS|BrowOS( Sessions| is an independent project)/g
    Object.keys(localStorage).forEach(function (k) {
      if (k.indexOf('browos') !== 0) return
      var v = localStorage.getItem(k), w = v.replace(STARTERS, function (all) { return all.replace('BrowOS', NAME) })
      if (w !== v) localStorage.setItem(k, w)
    })
  } catch (e) { /* storage is off */ }
  // The name is already changed in the built apps. This catches text that arrives from elsewhere, such as saved data.
  // Anything typed by people is left alone.
  var OLD = /BrowOS/g, SKIP = 'input,textarea,[contenteditable],script,style,.msg-text'
  function text(n) {
    // Movies names its server in its connection error.
    if (n.nodeValue.indexOf('(api.daylit.net)') >= 0) n.nodeValue = n.nodeValue.replace(/\s*\(api\.daylit\.net\)/, '')
    if (n.nodeValue.indexOf('BrowOS') < 0) return
    if (n.parentElement && n.parentElement.closest(SKIP)) return
    n.nodeValue = n.nodeValue.replace(OLD, NAME)
  }
  function attrs(el) {
    ['aria-label', 'title', 'placeholder', 'alt'].forEach(function (k) {
      var v = el.getAttribute(k)
      if (v && v.indexOf('BrowOS') >= 0) el.setAttribute(k, v.replace(OLD, NAME))
    })
  }
  function walk(n) {
    if (n.nodeType === 3) return text(n)
    if (n.nodeType !== 1) return
    attrs(n)
    var t = document.createTreeWalker(n, 5)
    while (t.nextNode()) t.currentNode.nodeType === 3 ? text(t.currentNode) : attrs(t.currentNode)
  }
  walk(html)
  new MutationObserver(function (list) {
    list.forEach(function (m) {
      if (m.type === 'childList') m.addedNodes.forEach(walk)
      else if (m.type === 'attributes') attrs(m.target)
      else text(m.target)
    })
  }).observe(html, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['aria-label', 'title', 'placeholder', 'alt'] })
})()
