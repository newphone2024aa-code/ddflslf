// Nexia Figura Cloud backend for Cloudflare Workers + Durable Objects (SQLite)
// Implements the Figura 0.1.x backend protocol (HTTP /api/* + WebSocket /ws)
// plus a backup panel at /admin (equip / unequip / restore / download / delete).

import { countComplexity, gunzipIfNeeded } from "./nbt.js";
import { ADMIN_HTML } from "./admin.js";

const CHUNK_SIZE = 1024 * 1024; // 1 MiB per row (SQLite DO row limit is 2 MB)
const TOKEN_TTL_MS = 24 * 60 * 60 * 1000;
const PENDING_TTL_MS = 5 * 60 * 1000;
const PING_MAX_SIZE = 1024;
const PING_RATE = 32;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const C2S = { TOKEN: 0, PING: 1, SUB: 2, UNSUB: 3 };
const S2C = { AUTH: 0, PING: 1, EVENT: 2, TOAST: 3, CHAT: 4, NOTICE: 5 };

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const p = url.pathname;
    if (p === "/admin" || p === "/admin/") {
      return new Response(ADMIN_HTML, { headers: { "content-type": "text/html; charset=utf-8" } });
    }
    if (p === "/ws" || p === "/api" || p.startsWith("/api/") || p.startsWith("/admin/api/")) {
      const stub = env.HUB.get(env.HUB.idFromName("hub"));
      return stub.fetch(request);
    }
    return new Response("Nexia Figura Cloud is running.", { status: 200 });
  },
};

// ---------- helpers ----------
const text = (body, status = 200) =>
  new Response(body, { status, headers: { "content-type": "text/plain; charset=utf-8" } });
const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json" } });

function randomHex(bytes) {
  const b = crypto.getRandomValues(new Uint8Array(bytes));
  return [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
}

async function sha256Hex(buf) {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", buf));
  return [...d].map((x) => x.toString(16).padStart(2, "0")).join("");
}

function dashUuid(hex) {
  const h = hex.replace(/-/g, "").toLowerCase();
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

function uuidToBytes(uuid) {
  const h = uuid.replace(/-/g, "");
  const out = new Uint8Array(16);
  for (let i = 0; i < 16; i++) out[i] = parseInt(h.substr(i * 2, 2), 16);
  return out;
}

function bytesToUuid(b) {
  return dashUuid([...b].map((x) => x.toString(16).padStart(2, "0")).join(""));
}

function toBytes(message) {
  if (typeof message === "string") return new TextEncoder().encode(message);
  if (message instanceof ArrayBuffer) return new Uint8Array(message);
  return new Uint8Array(message.buffer, message.byteOffset, message.byteLength);
}

function safeEqual(a, b) {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  if (x.length !== y.length) return false;
  let r = 0;
  for (let i = 0; i < x.length; i++) r |= x[i] ^ y[i];
  return r === 0;
}

// ---------- Durable Object ----------
export class FiguraHub {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.sql = ctx.storage.sql;
    this.buckets = new Map();

    this.maxAvatarSize = Math.floor(parseFloat(env.MAX_AVATAR_MB || "10") * 1024 * 1024);
    this.maxComplexity = parseInt(env.MAX_COMPLEXITY || "5000", 10);
    this.maxBackups = Math.max(1, parseInt(env.MAX_BACKUPS || "3", 10));
    this.bannedSize = Math.floor(parseFloat(env.BANNED_AVATAR_KB || "100") * 1024);
    this.vipMaxSize = Math.floor(parseFloat(env.VIP_MAX_MB || "50") * 1024 * 1024);
    this.allowed = (env.ALLOWED_USERNAMES || "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS pending (server_id TEXT PRIMARY KEY, username TEXT NOT NULL, created INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS tokens  (token TEXT PRIMARY KEY, uuid TEXT NOT NULL, username TEXT NOT NULL, created INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS users   (uuid TEXT PRIMARY KEY, username TEXT, current INTEGER, equipped INTEGER DEFAULT 0, updated INTEGER DEFAULT 0);
      CREATE TABLE IF NOT EXISTS avatars (id INTEGER PRIMARY KEY AUTOINCREMENT, uuid TEXT NOT NULL, hash TEXT NOT NULL,
                                          size INTEGER NOT NULL, complexity INTEGER NOT NULL, created INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS avatars_uuid ON avatars (uuid);
      CREATE TABLE IF NOT EXISTS chunks  (avatar_id INTEGER NOT NULL, idx INTEGER NOT NULL, data BLOB NOT NULL, PRIMARY KEY (avatar_id, idx));
      CREATE TABLE IF NOT EXISTS subs    (ws_id TEXT NOT NULL, uuid TEXT NOT NULL, PRIMARY KEY (ws_id, uuid));
      CREATE INDEX IF NOT EXISTS subs_uuid ON subs (uuid);
    `);

    // player tiers: normal / banned (tiny avatars only) / vip (custom limits)
    const cols = new Set(this.sql.exec("PRAGMA table_info(users)").toArray().map((c) => c.name));
    if (!cols.has("tier")) this.sql.exec("ALTER TABLE users ADD COLUMN tier TEXT DEFAULT 'normal'");
    if (!cols.has("vip_size")) this.sql.exec("ALTER TABLE users ADD COLUMN vip_size INTEGER");
    if (!cols.has("vip_complexity")) this.sql.exec("ALTER TABLE users ADD COLUMN vip_complexity INTEGER");

    const live = new Set(this.ctx.getWebSockets().map((ws) => ws.deserializeAttachment()?.id).filter(Boolean));
    for (const { ws_id } of this.sql.exec("SELECT DISTINCT ws_id FROM subs").toArray()) {
      if (!live.has(ws_id)) this.sql.exec("DELETE FROM subs WHERE ws_id = ?", ws_id);
    }
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === "/ws") return this.upgrade(request);
    if (url.pathname.startsWith("/admin/api/")) return this.admin(request, url);

    // the mod builds URLs like "/api//auth/id" (double slash), so collapse repeated slashes first
    const path = url.pathname.replace(/\/{2,}/g, "/").replace(/^\/api\/?/, "").replace(/\/$/, "");
    const method = request.method;

    try {
      if (path === "auth/id") return this.authId(url);
      if (path === "auth/verify") return await this.authVerify(url);
      if (path.startsWith("assets")) return path.split("/").length <= 2 ? json({}) : text("Not found", 404);

      const session = this.session(request.headers.get("token"));
      if (!session) return text("Unauthorized", 401);

      if (path === "") return text("ok");
      if (path === "limits") return json(this.limits(session.uuid));
      if (path === "version") {
        const v = this.env.MOD_VERSION || "0.1.6";
        return json({ release: v, prerelease: v });
      }
      if (path === "motd") return text(this.env.MOTD || "");

      if (path === "avatar" && method === "PUT") return await this.upload(request, session);
      if (path === "avatar" && method === "DELETE") return this.unequipOwn(session);
      if (path === "equip" && method === "POST") return await this.equip(request, session);
      if (path === "temp_badges" && method === "POST") return text("ok");

      const parts = path.split("/");
      if (parts.length === 1 && UUID_RE.test(parts[0]) && method === "GET") return this.getUser(parts[0].toLowerCase());
      if (parts.length === 2 && UUID_RE.test(parts[0]) && method === "GET") return this.getAvatar(parts[0].toLowerCase());

      return text("Not found", 404);
    } catch (e) {
      console.error(e);
      return text("Internal error", 500);
    }
  }

  // ---------- auth ----------
  authId(url) {
    const username = (url.searchParams.get("username") || "").trim();
    if (!/^[A-Za-z0-9_]{1,16}$/.test(username)) return text("Invalid username", 400);
    if (this.allowed.length && !this.allowed.includes(username.toLowerCase())) {
      return text("You are not allowed on Nexia Figura Cloud", 403);
    }
    const now = Date.now();
    this.sql.exec("DELETE FROM pending WHERE created < ?", now - PENDING_TTL_MS);
    const serverId = randomHex(20);
    this.sql.exec("INSERT INTO pending (server_id, username, created) VALUES (?, ?, ?)", serverId, username, now);
    return text(serverId);
  }

  async authVerify(url) {
    const serverId = url.searchParams.get("id") || "";
    const row = this.sql.exec("SELECT username FROM pending WHERE server_id = ?", serverId).toArray()[0];
    if (!row) return text("Unknown or expired auth request", 401);
    this.sql.exec("DELETE FROM pending WHERE server_id = ?", serverId);

    // Mojang sometimes answers slowly right after joinServer, or rate-limits shared
    // Cloudflare IPs, so retry a few times and log what Mojang actually said.
    // MOJANG_PROXY (optional): a relay outside Cloudflare, because Mojang blocks Workers
    const base = this.env.MOJANG_PROXY || "https://sessionserver.mojang.com/session/minecraft/hasJoined";
    const mojangUrl = `${base}?username=${encodeURIComponent(row.username)}&serverId=${encodeURIComponent(serverId)}`;
    let res = null;
    let lastStatus = 0;
    for (let attempt = 1; attempt <= 4; attempt++) {
      try {
        res = await fetch(mojangUrl, { headers: { "user-agent": "NexiaFiguraCloud/1.0 (+https://discord.gg/AJ8rfCVcCP)", accept: "application/json" } });
        lastStatus = res.status;
        if (res.status === 200) break;
        const body = (await res.text()).slice(0, 200);
        console.log(`hasJoined attempt ${attempt} for ${row.username}: HTTP ${res.status} ${body}`);
      } catch (e) {
        lastStatus = -1;
        console.log(`hasJoined attempt ${attempt} for ${row.username}: ${e}`);
      }
      res = null;
      await new Promise((r) => setTimeout(r, 400 * attempt));
    }
    if (!res) return text(`Failed to verify Minecraft session (Mojang ${lastStatus})`, 401);
    const profile = await res.json();
    const uuid = dashUuid(profile.id);
    const name = profile.name;

    const now = Date.now();
    this.sql.exec("DELETE FROM tokens WHERE created < ?", now - TOKEN_TTL_MS);
    const token = randomHex(32);
    this.sql.exec("INSERT INTO tokens (token, uuid, username, created) VALUES (?, ?, ?, ?)", token, uuid, name, now);
    this.sql.exec(
      `INSERT INTO users (uuid, username, updated) VALUES (?, ?, ?)
       ON CONFLICT(uuid) DO UPDATE SET username = excluded.username`,
      uuid, name, now
    );
    return text(token);
  }

  session(token) {
    if (!token) return null;
    const row = this.sql.exec("SELECT uuid, username, created FROM tokens WHERE token = ?", token).toArray()[0];
    if (!row || row.created < Date.now() - TOKEN_TTL_MS) return null;
    return row;
  }

  // effective limits for one player, based on their tier
  limitsFor(uuid) {
    const u = this.sql.exec("SELECT tier, vip_size, vip_complexity FROM users WHERE uuid = ?", uuid).toArray()[0] || {};
    if (u.tier === "banned") return { tier: "banned", size: this.bannedSize, complexity: this.maxComplexity };
    if (u.tier === "vip") {
      return {
        tier: "vip",
        size: Math.min(u.vip_size || this.maxAvatarSize, this.vipMaxSize),
        complexity: u.vip_complexity || this.maxComplexity,
      };
    }
    return { tier: "normal", size: this.maxAvatarSize, complexity: this.maxComplexity };
  }

  fits(avatar, lim) {
    return avatar.size <= lim.size && avatar.complexity <= lim.complexity;
  }

  limits(uuid) {
    const lim = this.limitsFor(uuid);
    return {
      rate: { pingSize: PING_MAX_SIZE, pingRate: PING_RATE, equip: 1, download: 50, upload: 1 },
      limits: {
        maxAvatarSize: lim.size,
        maxAvatars: 1,
        allowedBadges: { special: [0, 0, 0, 0, 0, 0], pride: [] },
      },
    };
  }

  // ---------- avatar storage ----------
  current(uuid) {
    return this.sql
      .exec(
        `SELECT u.equipped, u.updated, a.id, a.hash, a.size, a.complexity FROM users u
         LEFT JOIN avatars a ON a.id = u.current WHERE u.uuid = ?`,
        uuid
      )
      .toArray()[0];
  }

  readAvatar(id, size) {
    const out = new Uint8Array(size);
    let off = 0;
    for (const c of this.sql.exec("SELECT data FROM chunks WHERE avatar_id = ? ORDER BY idx", id)) {
      const part = new Uint8Array(c.data);
      out.set(part, off);
      off += part.byteLength;
    }
    return out;
  }

  deleteBackup(id) {
    this.sql.exec("DELETE FROM chunks WHERE avatar_id = ?", id);
    this.sql.exec("DELETE FROM avatars WHERE id = ?", id);
    this.sql.exec("UPDATE users SET current = NULL, equipped = 0 WHERE current = ?", id);
  }

  async upload(request, session) {
    const lim = this.limitsFor(session.uuid);
    const tooBig = () => text(`Avatar too big (your limit is ${Math.round(lim.size / 1024)} KB)`, 413);
    const declared = parseInt(request.headers.get("content-length") || "0", 10);
    if (declared > lim.size) return tooBig();

    const buf = await request.arrayBuffer();
    if (buf.byteLength === 0) return text("Empty avatar", 400);
    if (buf.byteLength > lim.size) return tooBig();

    let complexity;
    try {
      complexity = countComplexity(await gunzipIfNeeded(new Uint8Array(buf)));
    } catch (e) {
      return text("Invalid avatar file", 400);
    }
    // 413 makes the client show its "too big" toast; the body explains why
    if (complexity > lim.complexity) {
      return text(`Avatar complexity ${complexity} is over the limit of ${lim.complexity}`, 413);
    }

    const hash = await sha256Hex(buf);
    const uuid = session.uuid;
    const now = Date.now();
    this.ctx.storage.transactionSync(() => {
      let row = this.sql.exec("SELECT id FROM avatars WHERE uuid = ? AND hash = ?", uuid, hash).toArray()[0];
      let id;
      if (row) {
        id = row.id;
        this.sql.exec("UPDATE avatars SET created = ? WHERE id = ?", now, id);
      } else {
        this.sql.exec(
          "INSERT INTO avatars (uuid, hash, size, complexity, created) VALUES (?, ?, ?, ?, ?)",
          uuid, hash, buf.byteLength, complexity, now
        );
        id = this.sql.exec("SELECT last_insert_rowid() AS id").one().id;
        for (let i = 0, off = 0; off < buf.byteLength; i++, off += CHUNK_SIZE) {
          this.sql.exec("INSERT INTO chunks (avatar_id, idx, data) VALUES (?, ?, ?)", id, i, buf.slice(off, off + CHUNK_SIZE));
        }
      }
      this.sql.exec(
        `INSERT INTO users (uuid, username, current, updated) VALUES (?, ?, ?, ?)
         ON CONFLICT(uuid) DO UPDATE SET current = excluded.current, updated = excluded.updated`,
        uuid, session.username, id, now
      );
      // keep only the newest backups
      const old = this.sql
        .exec("SELECT id FROM avatars WHERE uuid = ? AND id != ? ORDER BY created DESC LIMIT -1 OFFSET ?", uuid, id, this.maxBackups - 1)
        .toArray();
      for (const o of old) this.deleteBackup(o.id);
    });
    return text("ok");
  }

  // client "delete avatar": take it off, but keep the backup
  unequipOwn(session) {
    const cur = this.current(session.uuid);
    if (!cur || !cur.id) return text("Avatar not found", 404);
    this.setEquip(session.uuid, null, false);
    return text("ok");
  }

  async equip(request, session) {
    let list;
    try {
      list = await request.json();
    } catch {
      return text("Bad JSON", 400);
    }
    const on = Array.isArray(list) && list.length > 0;
    this.sql.exec("UPDATE users SET equipped = ?, updated = ? WHERE uuid = ?", on ? 1 : 0, Date.now(), session.uuid);
    this.broadcastEvent(session.uuid);
    return text("ok");
  }

  // avatarId: null = keep current; equipped: true/false
  setEquip(uuid, avatarId, equipped) {
    if (avatarId !== null) this.sql.exec("UPDATE users SET current = ? WHERE uuid = ?", avatarId, uuid);
    this.sql.exec("UPDATE users SET equipped = ?, updated = ? WHERE uuid = ?", equipped ? 1 : 0, Date.now(), uuid);
    this.broadcastEvent(uuid);
  }

  getUser(uuid) {
    const cur = this.current(uuid);
    const ok = cur && cur.id && cur.equipped && this.fits(cur, this.limitsFor(uuid));
    const equipped = ok ? [{ id: "avatar", owner: uuid, hash: cur.hash }] : [];
    return json({
      uuid,
      rank: "default",
      lastUsed: cur ? new Date(cur.updated).toISOString() : null,
      equipped,
      equippedBadges: { special: [], pride: [] },
      version: this.env.MOD_VERSION || "0.1.6",
      banned: false,
    });
  }

  getAvatar(uuid) {
    const cur = this.current(uuid);
    if (!cur || !cur.id || !this.fits(cur, this.limitsFor(uuid))) return text("Avatar not found", 404);
    return new Response(this.readAvatar(cur.id, cur.size), {
      status: 200,
      headers: { "content-type": "application/octet-stream" },
    });
  }

  // ---------- backup panel API ----------
  async admin(request, url) {
    const pw = this.env.ADMIN_PASSWORD || "";
    if (!pw) return text("Panel disabled: set the ADMIN_PASSWORD secret first", 503);
    const auth = request.headers.get("authorization") || "";
    // the panel sends the password URI-encoded so Thai / non-ASCII passwords work in a header
    if (!safeEqual(auth, "Bearer " + encodeURIComponent(pw))) return text("Wrong password", 401);

    const route = url.pathname.slice("/admin/api/".length);
    const method = request.method;
    try {
      if (route === "users" && method === "GET") {
        const users = this.sql
          .exec("SELECT uuid, username, current, equipped, updated, tier, vip_size, vip_complexity FROM users ORDER BY updated DESC")
          .toArray();
        const backups = this.sql
          .exec("SELECT id, uuid, hash, size, complexity, created FROM avatars ORDER BY created DESC")
          .toArray();
        for (const u of users) {
          u.tier = u.tier || "normal";
          u.limits = this.limitsFor(u.uuid);
          u.backups = backups.filter((b) => b.uuid === u.uuid).map((b) => ({ ...b, fits: this.fits(b, u.limits) }));
        }
        return json({
          users,
          limits: {
            maxAvatarSize: this.maxAvatarSize,
            maxComplexity: this.maxComplexity,
            maxBackups: this.maxBackups,
            bannedSize: this.bannedSize,
            vipMaxSize: this.vipMaxSize,
          },
        });
      }

      if (method === "POST" && (route === "equip" || route === "unequip" || route === "delete" || route === "tier")) {
        const body = await request.json();
        const uuid = String(body.uuid || "").toLowerCase();
        if (!UUID_RE.test(uuid)) return text("Bad uuid", 400);
        const user = this.sql.exec("SELECT uuid, current FROM users WHERE uuid = ?", uuid).toArray()[0];
        if (!user) return text("Unknown player", 404);

        if (route === "unequip") {
          this.setEquip(uuid, null, false);
          return text("ok");
        }
        if (route === "tier") {
          const tier = String(body.tier || "");
          if (!["normal", "banned", "vip"].includes(tier)) return text("Bad tier", 400);
          let vipSize = null;
          let vipComplexity = null;
          if (tier === "vip") {
            const mb = parseFloat(body.vipSizeMb);
            const cx = parseInt(body.vipComplexity, 10);
            if (!(mb > 0) || !(cx > 0)) return text("VIP size and complexity must be positive numbers", 400);
            vipSize = Math.min(Math.floor(mb * 1024 * 1024), this.vipMaxSize);
            vipComplexity = cx;
          }
          this.sql.exec("UPDATE users SET tier = ?, vip_size = ?, vip_complexity = ? WHERE uuid = ?", tier, vipSize, vipComplexity, uuid);
          this.broadcastEvent(uuid); // players nearby reload: a banned player's big avatar disappears right away
          return text("ok");
        }
        const id = parseInt(body.id, 10);
        const backup = this.sql.exec("SELECT id FROM avatars WHERE id = ? AND uuid = ?", id, uuid).toArray()[0];
        if (!backup) return text("Unknown backup", 404);
        if (route === "equip") {
          const a = this.sql.exec("SELECT size, complexity FROM avatars WHERE id = ?", id).toArray()[0];
          if (!this.fits(a, this.limitsFor(uuid))) return text("This backup is over this player's limit", 409);
          this.setEquip(uuid, id, true);
        } else {
          const wasCurrent = user.current === id;
          this.ctx.storage.transactionSync(() => this.deleteBackup(id));
          if (wasCurrent) this.broadcastEvent(uuid);
        }
        return text("ok");
      }

      const dl = route.match(/^download\/(\d+)$/);
      if (dl && method === "GET") {
        const a = this.sql.exec("SELECT id, uuid, size FROM avatars WHERE id = ?", parseInt(dl[1], 10)).toArray()[0];
        if (!a) return text("Not found", 404);
        return new Response(this.readAvatar(a.id, a.size), {
          headers: {
            "content-type": "application/octet-stream",
            "content-disposition": `attachment; filename="avatar-${a.uuid}-${a.id}.moon"`,
          },
        });
      }
      return text("Not found", 404);
    } catch (e) {
      console.error(e);
      return text("Internal error", 500);
    }
  }

  // ---------- websocket ----------
  upgrade(request) {
    if (request.headers.get("Upgrade") !== "websocket") return text("Expected websocket", 426);
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    const id = crypto.randomUUID();
    this.ctx.acceptWebSocket(server, [id]);
    server.serializeAttachment({ id, uuid: null });
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, message) {
    const b = toBytes(message);
    if (b.length === 0) return;
    const att = ws.deserializeAttachment() || {};

    if (b[0] === C2S.TOKEN) {
      const token = new TextDecoder().decode(b.subarray(1));
      const s = this.session(token);
      if (!s) return ws.close(4000, "Re-auth");
      att.uuid = s.uuid;
      ws.serializeAttachment(att);
      ws.send(new Uint8Array([S2C.AUTH]));
      return;
    }
    if (!att.uuid) return ws.close(4000, "Re-auth");

    switch (b[0]) {
      case C2S.PING: {
        if (b.length < 6) return;
        const data = b.subarray(6);
        if (data.length > PING_MAX_SIZE) return ws.send(new Uint8Array([S2C.NOTICE, 0]));
        if (!this.takeToken(att.id)) return ws.send(new Uint8Array([S2C.NOTICE, 1]));
        const sync = b[5] !== 0;
        const out = new Uint8Array(1 + 16 + 4 + 1 + data.length);
        out[0] = S2C.PING;
        out.set(uuidToBytes(att.uuid), 1);
        out.set(b.subarray(1, 6), 17);
        out.set(data, 22);
        this.sendToSubscribers(att.uuid, out, sync ? null : att.id);
        if (sync) this.safeSend(ws, out);
        return;
      }
      case C2S.SUB:
      case C2S.UNSUB: {
        if (b.length < 17) return;
        const target = bytesToUuid(b.subarray(1, 17));
        if (b[0] === C2S.SUB) this.sql.exec("INSERT OR IGNORE INTO subs (ws_id, uuid) VALUES (?, ?)", att.id, target);
        else this.sql.exec("DELETE FROM subs WHERE ws_id = ? AND uuid = ?", att.id, target);
        return;
      }
    }
  }

  async webSocketClose(ws, code, reason) {
    this.cleanup(ws);
    try {
      ws.close(code === 1005 || code === 1006 ? 1000 : code, reason);
    } catch {}
  }

  async webSocketError(ws) {
    this.cleanup(ws);
  }

  cleanup(ws) {
    const att = ws.deserializeAttachment();
    if (att?.id) {
      this.sql.exec("DELETE FROM subs WHERE ws_id = ?", att.id);
      this.buckets.delete(att.id);
    }
  }

  takeToken(wsId) {
    const now = Date.now();
    const b = this.buckets.get(wsId) || { tokens: PING_RATE, last: now };
    b.tokens = Math.min(PING_RATE, b.tokens + ((now - b.last) / 1000) * PING_RATE);
    b.last = now;
    const ok = b.tokens >= 1;
    if (ok) b.tokens -= 1;
    this.buckets.set(wsId, b);
    return ok;
  }

  safeSend(ws, data) {
    try {
      ws.send(data);
    } catch {}
  }

  sendToSubscribers(uuid, data, skipWsId) {
    for (const { ws_id } of this.sql.exec("SELECT ws_id FROM subs WHERE uuid = ?", uuid).toArray()) {
      if (ws_id === skipWsId) continue;
      const sockets = this.ctx.getWebSockets(ws_id);
      if (sockets.length === 0) {
        this.sql.exec("DELETE FROM subs WHERE ws_id = ?", ws_id);
        continue;
      }
      for (const s of sockets) this.safeSend(s, data);
    }
  }

  broadcastEvent(uuid) {
    const msg = new Uint8Array(17);
    msg[0] = S2C.EVENT;
    msg.set(uuidToBytes(uuid), 1);
    this.sendToSubscribers(uuid, msg, null);
  }
}
