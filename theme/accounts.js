// Sends everything that needs an account (and online chess) to this site's own Cloudflare server instead of the original ones.
// The built apps ask window.LSO_ACCOUNTS before each request it makes; everything else still goes where it did.
;(function () {
  // The Cloudflare address that keeps the accounts. The site itself can be on any host (jsDelivr, S3, GitHub Pages).
  var SERVER = 'https://lanschoolsucksos.henryrinderknecht75.workers.dev'

  var OURS = /^(?:https?:\/\/[^/]+)?(\/api\/(?:account|messages|sync|stats|room|chess)\/.*)$/
  window.LSO_ACCOUNTS = function (url, options) {
    // The sponsored desktop card: answer that there is none.
    if (/\/api\/card(\/|$|\?)/.test(url)) return Promise.resolve(new Response('{"card":null}', { headers: { 'content-type': 'application/json' } }))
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
