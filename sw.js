/*
  sw.js — the "service worker".

  This small script runs in the background, separate from the page.
  Its job: keep a copy of MYDAY's files, so the app still opens
  when there is no internet.

  Strategy: "network first".
    - Online:  get the newest file from the internet, and save a copy.
    - Offline: use the saved copy.
  This way, when you change your code, you always see the new version.
*/

// Change this name (e.g. "myday-v2") if you ever want to throw away all old copies.
const CACHE_NAME = "myday-v2";

// The files MYDAY needs to work
const APP_FILES = [
    "./",
    "./index.html",
    "./style.css",
    "./script.js",
    "./manifest.webmanifest",
    "./icon.svg",
    "./icon-192.png",
    "./icon-512.png",
    "./apple-touch-icon.png"
];

// 1. "install": runs once, when the browser first sees this service worker.
//    We save a copy of every app file.
self.addEventListener("install", function (event) {
    event.waitUntil(
        caches.open(CACHE_NAME).then(function (cache) {
            return cache.addAll(APP_FILES);
        })
    );
    self.skipWaiting(); // start working right away
});

// 2. "activate": delete copies saved under an OLD cache name.
self.addEventListener("activate", function (event) {
    event.waitUntil(
        caches.keys().then(function (names) {
            return Promise.all(
                names
                    .filter(function (name) { return name !== CACHE_NAME; })
                    .map(function (name) { return caches.delete(name); })
            );
        })
    );
    self.clients.claim(); // take control of open pages right away
});

// 3. "fetch": runs every time the page asks for a file.
self.addEventListener("fetch", function (event) {
    const request = event.request;

    // Only handle normal "get a file" requests from our own site
    if (request.method !== "GET") return;
    if (new URL(request.url).origin !== self.location.origin) return;

    event.respondWith(
        fetch(request)
            .then(function (response) {
                // Online: save a fresh copy, then use it
                const copy = response.clone();
                caches.open(CACHE_NAME).then(function (cache) {
                    cache.put(request, copy);
                });
                return response;
            })
            .catch(function () {
                // Offline: use the saved copy (or the main page as a last resort)
                return caches.match(request).then(function (saved) {
                    return saved || caches.match("./index.html");
                });
            })
    );
});

// 4. When you click a reminder notification, open (or focus) MYDAY.
self.addEventListener("notificationclick", function (event) {
    event.notification.close();
    event.waitUntil(
        self.clients.matchAll({ type: "window" }).then(function (openWindows) {
            if (openWindows.length > 0) {
                return openWindows[0].focus();
            }
            return self.clients.openWindow("./index.html");
        })
    );
});
