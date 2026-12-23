// Sends everything that needs an account (and online chess) to this site's own Cloudflare server instead of BrowOS's.
// The BrowOS build asks window.LSO_ACCOUNTS before each request it makes; everything else still goes where it did.
;(function () {
  // Leave empty when Cloudflare hosts the whole site. If the site is hosted somewhere else (GitHub Pages, Netlify),
  // put the Cloudflare address here, such as 'https://lanschoolsucksos.example.workers.dev'
  var SERVER = ''

  var OURS = /^(?:https?:\/\/[^/]+)?(\/api\/(?:account|messages|sync|stats|room|chess)\/.*)$/
  window.LSO_ACCOUNTS = function (url, options) {
    var path = OURS.exec(url)
    if (!path) return null
    return fetch(SERVER.replace(/\/$/, '') + path[1], options).then(function (r) {
      // Without the server, the web host answers with a page of its own.
      var type = r.headers.get('content-type') || ''
      if (/^(application\/json|image\/|video\/)/.test(type)) return r
      return new Response(JSON.stringify({ error: 'Accounts aren’t set up on this address yet.' }), { status: 503, headers: { 'content-type': 'application/json' } })
    })
  }
})()
