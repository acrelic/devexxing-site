// devexxing — local server
// serves /public and proxies the Roblox APIs (they block browser CORS, so the page asks us instead)
// run: node server.js   ->   http://localhost:3000

const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = process.env.PORT || 3000;
const ROOT = path.join(__dirname, "public");
const CACHE_MS = 20_000;

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".wav": "audio/wav",
  ".m4a": "audio/mp4",
};

const universeCache = new Map(); // placeId -> universeId (never changes)
let gameCache = { key: "", at: 0, body: null };

async function getJSON(url) {
  const res = await fetch(url, { headers: { accept: "application/json" } });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}

async function universeFor(placeId) {
  if (universeCache.has(placeId)) return universeCache.get(placeId);
  const j = await getJSON(`https://apis.roblox.com/universes/v1/places/${placeId}/universe`);
  universeCache.set(placeId, j.universeId);
  return j.universeId;
}

async function loadGames(placeIds) {
  const universeIds = await Promise.all(placeIds.map(universeFor));
  const ids = universeIds.join(",");

  const [games, thumbs, icons] = await Promise.all([
    getJSON(`https://games.roblox.com/v1/games?universeIds=${ids}`),
    getJSON(
      `https://thumbnails.roblox.com/v1/games/multiget/thumbnails?universeIds=${ids}&countPerUniverse=10&defaults=true&size=768x432&format=Png&isCircular=false`
    ),
    getJSON(`https://thumbnails.roblox.com/v1/games/icons?universeIds=${ids}&size=512x512&format=Png&isCircular=false`),
  ]);

  return universeIds.map((uid, i) => {
    const g = games.data.find((x) => x.id === uid) || {};
    const t = thumbs.data.find((x) => x.universeId === uid);
    const ic = icons.data.find((x) => x.targetId === uid);
    return {
      placeId: placeIds[i],
      universeId: uid,
      name: g.name,
      creator: g.creator ? { name: g.creator.name, verified: g.creator.hasVerifiedBadge } : null,
      playing: g.playing ?? 0,
      visits: g.visits ?? 0,
      favorites: g.favoritedCount ?? 0,
      maxPlayers: g.maxPlayers,
      created: g.created,
      updated: g.updated,
      url: `https://www.roblox.com/games/${placeIds[i]}`,
      thumbnails: (t?.thumbnails || []).filter((x) => x.state === "Completed").map((x) => x.imageUrl),
      icon: ic?.imageUrl || null,
    };
  });
}

async function handleApi(req, res, url) {
  const placeIds = (url.searchParams.get("placeIds") || "88057678316920")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => /^\d+$/.test(s))
    .slice(0, 20);

  const key = placeIds.join(",");
  const fresh = gameCache.key === key && Date.now() - gameCache.at < CACHE_MS;

  try {
    if (!fresh) {
      gameCache = { key, at: Date.now(), body: { games: await loadGames(placeIds), fetchedAt: Date.now() } };
    }
    send(res, 200, JSON.stringify(gameCache.body), TYPES[".json"]);
  } catch (err) {
    console.error("[api]", err.message);
    // serve stale data if we have any, the page shouldn't go blank because roblox hiccuped
    if (gameCache.key === key && gameCache.body) return send(res, 200, JSON.stringify(gameCache.body), TYPES[".json"]);
    send(res, 502, JSON.stringify({ error: "roblox api unavailable" }), TYPES[".json"]);
  }
}

function send(res, code, body, type) {
  res.writeHead(code, { "content-type": type, "cache-control": "no-store" });
  res.end(body);
}

function serveStatic(req, res, url) {
  let p = decodeURIComponent(url.pathname);
  if (p.endsWith("/")) p += "index.html";
  const file = path.normalize(path.join(ROOT, p));
  if (!file.startsWith(ROOT)) return send(res, 403, "nope", "text/plain");

  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return send(res, 404, "not found", "text/plain");
    const type = TYPES[path.extname(file)] || "application/octet-stream";
    const range = req.headers.range && /^bytes=(\d*)-(\d*)$/.exec(req.headers.range);

    // byte ranges let the audio player seek (the rewind jumps the song to the drop)
    if (range) {
      let start = range[1] === "" ? st.size - +range[2] : +range[1];
      let end = range[1] !== "" && range[2] !== "" ? +range[2] : st.size - 1;
      if (isNaN(start) || start < 0 || start >= st.size || end < start) {
        res.writeHead(416, { "content-range": `bytes */${st.size}` });
        return res.end();
      }
      end = Math.min(end, st.size - 1);
      res.writeHead(206, {
        "content-type": type,
        "content-range": `bytes ${start}-${end}/${st.size}`,
        "accept-ranges": "bytes",
        "content-length": end - start + 1,
      });
      if (req.method === "HEAD") return res.end();
      return fs.createReadStream(file, { start, end }).pipe(res);
    }

    res.writeHead(200, { "content-type": type, "content-length": st.size, "accept-ranges": "bytes" });
    if (req.method === "HEAD") return res.end();
    fs.createReadStream(file).pipe(res);
  });
}

http
  .createServer((req, res) => {
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (url.pathname === "/api/games") return handleApi(req, res, url);
    serveStatic(req, res, url);
  })
  .listen(PORT, () => console.log(`devexxing live -> http://localhost:${PORT}`));
