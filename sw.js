/* BOB JUMP offline cache.
   Load the game once with internet, and from then on the icon opens it with no network.
   Bump CACHE when the game changes so the new build replaces the old one. */
var CACHE = "bobjump-v59-20261222";
var ASSETS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./icon-192.png",
  "./icon-512.png",
  "./apple-touch-icon.png"
];

self.addEventListener("install", function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      return Promise.all(ASSETS.map(function (u) {
        return c.add(new Request(u, { cache: "reload" })).catch(function () {});
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) { return k === CACHE ? null : caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var isDoc = req.mode === "navigate";
  if (isDoc) {
    /* network first, so updates show on the next open; cached copy after 3s or offline */
    var net = fetch(req.url, { cache: "no-cache" }).then(function (r) {
      if (!r.ok) throw 0;
      var copy = r.clone();
      return caches.open(CACHE).then(function (c) { return c.put("./index.html", copy); }).then(function () { return r; });
    });
    e.waitUntil(net.catch(function () {}));
    e.respondWith(caches.match("./index.html").then(function (hit) {
      if (!hit) return net;
      return Promise.race([net, new Promise(function (ok) { setTimeout(function () { ok(hit); }, 3000); })]).catch(function () { return hit; });
    }));
    return;
  }
  e.respondWith(
    caches.open(CACHE).then(function (cache) {
      var key = isDoc ? "./index.html" : req;
      return cache.match(key, { ignoreSearch: true }).then(function (hit) {
        if (hit) {
          /* serve from cache straight away, refresh in the background when online */
          e.waitUntil(fetch(req).then(function (r) {
            if (r && r.ok) cache.put(isDoc ? "./index.html" : req, r.clone());
          }).catch(function () {}));
          return hit;
        }
        return fetch(req).then(function (r) {
          if (r && r.ok && new URL(req.url).origin === self.location.origin) {
            cache.put(isDoc ? "./index.html" : req, r.clone());
          }
          return r;
        }).catch(function () {
          return cache.match("./index.html", { ignoreSearch: true }).then(function (fb) {
            if (fb) return fb;
            return new Response("BOB JUMP needs one online open to cache itself.", { status: 503, headers: { "content-type": "text/plain" } });
          });
        });
      });
    })
  );
});
