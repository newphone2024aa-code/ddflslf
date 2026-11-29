// Local test: mocks Durable Object SQL storage + websockets using node:sqlite
import { DatabaseSync } from "node:sqlite";
import assert from "node:assert/strict";
import { FiguraHub } from "../src/index.js";
import { gzipSync } from "node:zlib";

// --- tiny NBT writer to build fake avatars ---
function nbtAvatar(cubes, meshFaces, padding = 0) {
  const out = [];
  const u8 = (v) => out.push(v & 255);
  const u16 = (v) => { u8(v >> 8); u8(v); };
  const i32 = (v) => { u8(v >> 24); u8(v >> 16); u8(v >> 8); u8(v); };
  const name = (s) => { const b = Buffer.from(s); u16(b.length); out.push(...b); };
  const tag = (t, n) => { u8(t); name(n); };
  tag(10, "");
  tag(10, "models"); tag(9, "chld"); u8(10); i32(cubes + 1);
  for (let c = 0; c < cubes; c++) {
    tag(8, "name"); name("cube" + c);
    tag(10, "cube_data");
    for (const f of ["n","s","e","w","u","d"]) { tag(10, f); tag(2, "tex"); u16(0); tag(9, "uv"); u8(5); i32(4); for (let k=0;k<16;k++) u8(0); u8(0); }
    u8(0); // end cube_data
    u8(0); // end part
  }
  tag(10, "mesh_data"); tag(9, "vtx"); u8(5); i32(0); tag(9, "tex"); u8(2); i32(meshFaces); for (let k=0;k<meshFaces;k++) u16(4); tag(9, "fac"); u8(1); i32(0); u8(0);
  u8(0); // end mesh part
  u8(0); // end models
  tag(7, "pad"); i32(padding); for (let k=0;k<padding;k++) u8(k % 251);
  u8(0); // end root
  return gzipSync(Buffer.from(out), { level: 0 });
}

const db = new DatabaseSync(":memory:");
const norm = (v) => (v instanceof ArrayBuffer ? new Uint8Array(v) : v);
const sql = {
  exec(query, ...binds) {
    const stmts = query.split(";").map((s) => s.trim()).filter(Boolean);
    if (stmts.length > 1) { for (const s of stmts) db.exec(s); return { toArray: () => [], [Symbol.iterator]: function* () {} }; }
    const st = db.prepare(stmts[0]);
    const isRead = /^\s*select/i.test(stmts[0]);
    const rows = isRead ? st.all(...binds.map(norm)) : (st.run(...binds.map(norm)), []);
    return { toArray: () => rows, one: () => rows[0], [Symbol.iterator]: () => rows[Symbol.iterator]() };
  },
};
const sockets = [];
const ctx = {
  storage: { sql, transactionSync: (fn) => fn() },
  getWebSockets: (tag) => sockets.filter((s) => !tag || s.tags.includes(tag)),
};
class FakeWS {
  constructor(id) { this.tags = [id]; this.att = { id, uuid: null }; this.sent = []; this.closed = null; sockets.push(this); }
  serializeAttachment(a) { this.att = structuredClone(a); }
  deserializeAttachment() { return structuredClone(this.att); }
  send(d) { this.sent.push(new Uint8Array(d)); }
  close(c, r) { this.closed = [c, r]; }
}

// mock Mojang
const PLAYERS = { Alice: "11111111222233334444555555555555", Bob: "aaaaaaaabbbbccccddddeeeeeeeeeeee" };
globalThis.fetch = async (u) => {
  const q = new URL(u).searchParams;
  const id = PLAYERS[q.get("username")];
  return id ? new Response(JSON.stringify({ id, name: q.get("username") }), { status: 200 }) : new Response(null, { status: 204 });
};

const hub = new FiguraHub(ctx, { MAX_AVATAR_MB: "10", MOTD: "hi", ALLOWED_USERNAMES: "" });
const H = "https://x.workers.dev";
const call = (path, opts = {}) => hub.fetch(new Request(H + path, opts));

async function login(name) {
  const sid = await (await call(`/api/auth/id?username=${name}`)).text();
  const r = await call(`/api/auth/verify?id=${sid}`);
  assert.equal(r.status, 200);
  return r.text();
}

const ta = await login("Alice");
const tb = await login("Bob");
assert.equal((await call("/api/auth/verify?id=nope")).status, 401);
assert.equal((await call("/api/")).status, 401);
assert.equal((await call("/api/", { headers: { token: ta } })).status, 200);
const lim = await (await call("/api/limits", { headers: { token: ta } })).json();
assert.equal(lim.limits.maxAvatarSize, 10 * 1024 * 1024);
assert.equal(await (await call("/api/motd", { headers: { token: ta } })).text(), "hi");
assert.deepEqual(await (await call("/api/assets/v2")).json(), {});

// upload ~3.5MB avatar (multi-chunk), 10 cubes*6 + 100 mesh = 160 faces
const avatar = new Uint8Array(nbtAvatar(10, 100, 3.5 * 1024 * 1024));
let r = await call("/api/avatar", { method: "PUT", headers: { token: ta }, body: avatar });
assert.equal(r.status, 200);
// too big
r = await call("/api/avatar", { method: "PUT", headers: { token: ta }, body: new Uint8Array(10 * 1024 * 1024 + 1) });
assert.equal(r.status, 413);
// complexity: 800 cubes * 6 = 4800 + 200 mesh = 5000 -> ok ; +1 -> rejected
r = await call("/api/avatar", { method: "PUT", headers: { token: tb }, body: nbtAvatar(800, 201) });
assert.equal(r.status, 413);
assert.match(await r.text(), /complexity 5001/);
r = await call("/api/avatar", { method: "PUT", headers: { token: tb }, body: nbtAvatar(800, 200) });
assert.equal(r.status, 200);
// garbage file
r = await call("/api/avatar", { method: "PUT", headers: { token: tb }, body: new Uint8Array([1,2,3]) });
assert.equal(r.status, 400);

// ws: Bob subscribes to Alice
const wa = new FiguraWS("wa"), wb = new FiguraWS("wb");
function FiguraWS(id) { return new FakeWS(id); }
await hub.webSocketMessage(wa, new Uint8Array([0, ...new TextEncoder().encode(ta)]));
await hub.webSocketMessage(wb, new Uint8Array([0, ...new TextEncoder().encode(tb)]));
assert.deepEqual([...wa.sent[0]], [0]);
const aliceUuid = "11111111-2222-3333-4444-555555555555";
const aliceBytes = Uint8Array.from(Buffer.from(aliceUuid.replace(/-/g, ""), "hex"));
await hub.webSocketMessage(wb, new Uint8Array([2, ...aliceBytes]));

// equip -> Bob gets event
r = await call("/api/equip", { method: "POST", headers: { token: ta }, body: JSON.stringify([{ id: "avatar", owner: aliceUuid }]) });
assert.equal(r.status, 200);
assert.deepEqual([...wb.sent.at(-1)], [2, ...aliceBytes]);

// user info + download
const user = await (await call(`/api/${aliceUuid}`, { headers: { token: tb } })).json();
assert.equal(user.equipped.length, 1);
const dl = new Uint8Array(await (await call(`/api/${aliceUuid}/avatar`, { headers: { token: tb } })).arrayBuffer());
assert.deepEqual(Buffer.from(dl), Buffer.from(avatar));
assert.equal(user.equipped[0].hash, (await import("node:crypto")).createHash("sha256").update(avatar).digest("hex"));

// ping from Alice -> Bob (not sync -> Alice doesn't get echo)
const before = wa.sent.length;
await hub.webSocketMessage(wa, new Uint8Array([1, 0, 0, 0, 7, 0, 42, 43]));
assert.deepEqual([...wb.sent.at(-1)], [1, ...aliceBytes, 0, 0, 0, 7, 0, 42, 43]);
assert.equal(wa.sent.length, before);
// sync ping echoes to sender
await hub.webSocketMessage(wa, new Uint8Array([1, 0, 0, 0, 8, 1, 9]));
assert.deepEqual([...wa.sent.at(-1)], [1, ...aliceBytes, 0, 0, 0, 8, 1, 9]);
// oversized ping -> notice
await hub.webSocketMessage(wa, new Uint8Array([1, 0, 0, 0, 9, 0, ...new Uint8Array(1025)]));
assert.deepEqual([...wa.sent.at(-1)], [5, 0]);
// bad token -> close
const wc = new FakeWS("wc");
await hub.webSocketMessage(wc, new Uint8Array([0, 65]));
assert.equal(wc.closed[0], 4000);

// close cleans subs
await hub.webSocketClose(wb, 1006, "");
assert.equal(sql.exec("SELECT * FROM subs WHERE ws_id = 'wb'").toArray().length, 0);

// client delete = unequip (backup kept)
assert.equal((await call("/api/avatar", { method: "DELETE", headers: { token: ta } })).status, 200);
assert.equal((await (await call(`/api/${aliceUuid}`, { headers: { token: tb } })).json()).equipped.length, 0);

// ---- backups + admin panel ----
const ADMIN = { authorization: "Bearer s3cret" };
const hubA = new FiguraHub(ctx, { ADMIN_PASSWORD: "s3cret", MAX_BACKUPS: "3" });
const acall = (path, opts = {}) => hubA.fetch(new Request(H + path, opts));
assert.equal((await acall("/admin/api/users")).status, 401);
assert.equal((await hub.fetch(new Request(H + "/admin/api/users", { headers: ADMIN }))).status, 503);
// upload 4 more versions for Alice -> only 3 backups kept
for (let n = 1; n <= 4; n++) {
  const rr = await acall("/api/avatar", { method: "PUT", headers: { token: ta }, body: nbtAvatar(n, 0) });
  assert.equal(rr.status, 200);
}
let data = await (await acall("/admin/api/users", { headers: ADMIN })).json();
let alice = data.users.find((u) => u.uuid === aliceUuid);
assert.equal(alice.backups.length, 3);
assert.deepEqual(alice.backups.map((b) => b.complexity), [24, 18, 12]);
// admin equips oldest backup -> Bob (subscribed again) gets event, user json shows it
const wb2 = new FakeWS("wb2");
await hubA.webSocketMessage(wb2, new Uint8Array([0, ...new TextEncoder().encode(tb)]));
await hubA.webSocketMessage(wb2, new Uint8Array([2, ...aliceBytes]));
const oldest = alice.backups[2];
assert.equal((await acall("/admin/api/equip", { method: "POST", headers: ADMIN, body: JSON.stringify({ uuid: aliceUuid, id: oldest.id }) })).status, 200);
assert.deepEqual([...wb2.sent.at(-1)], [2, ...aliceBytes]);
let u = await (await acall(`/api/${aliceUuid}`, { headers: { token: tb } })).json();
assert.equal(u.equipped[0].hash, oldest.hash);
const dlb = new Uint8Array(await (await acall(`/api/${aliceUuid}/avatar`, { headers: { token: tb } })).arrayBuffer());
assert.equal(dlb.length, oldest.size);
// download via panel
const pdl = await acall(`/admin/api/download/${oldest.id}`, { headers: ADMIN });
assert.equal(pdl.status, 200);
assert.equal((await pdl.arrayBuffer()).byteLength, oldest.size);
// unequip -> normal skin
assert.equal((await acall("/admin/api/unequip", { method: "POST", headers: ADMIN, body: JSON.stringify({ uuid: aliceUuid }) })).status, 200);
u = await (await acall(`/api/${aliceUuid}`, { headers: { token: tb } })).json();
assert.equal(u.equipped.length, 0);
// delete a backup
assert.equal((await acall("/admin/api/delete", { method: "POST", headers: ADMIN, body: JSON.stringify({ uuid: aliceUuid, id: oldest.id }) })).status, 200);
data = await (await acall("/admin/api/users", { headers: ADMIN })).json();
assert.equal(data.users.find((x) => x.uuid === aliceUuid).backups.length, 2);
// re-uploading same file reuses backup (no duplicate)
await acall("/api/avatar", { method: "PUT", headers: { token: ta }, body: nbtAvatar(4, 0) });
data = await (await acall("/admin/api/users", { headers: ADMIN })).json();
assert.equal(data.users.find((x) => x.uuid === aliceUuid).backups.length, 2);

// whitelist
const hub2 = new FiguraHub(ctx, { ALLOWED_USERNAMES: "Alice" });
assert.equal((await hub2.fetch(new Request(H + "/api/auth/id?username=Bob"))).status, 403);
console.log("ALL TESTS PASSED");
