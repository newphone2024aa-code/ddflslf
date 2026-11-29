export const ADMIN_HTML = `<!DOCTYPE html>
<html lang="th">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Nexia Figura Admin</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+Thai:wght@400;500;600;700&family=Space+Grotesk:wght@500;700&display=swap" rel="stylesheet">
<style>
  :root {
    --bg:#050505; --panel:rgba(20,20,20,.7); --panel2:#0d0d0d; --line:rgba(255,255,255,.07); --line2:rgba(255,255,255,.12);
    --text:#f5f5f5; --muted:#8a8a8a; --acc:#ffffff; --acc2:#bdbdbd; --ok:#ffffff; --bad:#ef6b6b; --vip:#ffffff;
  }
  * { box-sizing:border-box; }
  html,body { margin:0; min-height:100%; }
  body { font-family:"Noto Sans Thai", system-ui, sans-serif; background:var(--bg); color:var(--text); font-size:14px; }
  body::before { content:""; position:fixed; inset:0; z-index:-1; pointer-events:none;
    background:radial-gradient(900px 520px at 15% -15%, rgba(255,255,255,.09), transparent 60%),
               radial-gradient(700px 480px at 105% 5%, rgba(255,255,255,.05), transparent 60%); }
  .wrap { max-width:1180px; margin:0 auto; padding:0 24px; }
  header { position:sticky; top:0; z-index:5; backdrop-filter:blur(14px); background:rgba(5,5,5,.72); border-bottom:1px solid var(--line); }
  header .wrap { display:flex; align-items:center; gap:14px; height:64px; }
  .logo { width:34px; height:34px; border-radius:10px; display:grid; place-items:center; font:700 16px "Space Grotesk",system-ui,sans-serif;
    background:linear-gradient(145deg,#fff,#9a9a9a); color:#000; box-shadow:0 6px 24px rgba(255,255,255,.12); }
  .brand b { font:700 16px "Space Grotesk",system-ui,sans-serif; letter-spacing:.5px; display:block; line-height:1.1; }
  .brand span { color:var(--muted); font-size:12px; }
  .spacer { flex:1; }
  input, select { background:var(--panel2); color:var(--text); border:1px solid var(--line2); border-radius:10px; padding:10px 12px; font:inherit; outline:none; transition:border .15s, box-shadow .15s; }
  input:focus, select:focus { border-color:var(--acc); box-shadow:0 0 0 3px rgba(255,255,255,.12); }
  button { font:inherit; font-weight:500; border:0; border-radius:10px; padding:8px 14px; cursor:pointer; color:#000;
    background:linear-gradient(180deg,#ffffff,#d9d9d9); transition:transform .12s, filter .2s, opacity .2s, background .2s; white-space:nowrap; }
  button:hover:not(:disabled) { filter:brightness(.92); } button:active:not(:disabled) { transform:scale(.97); }
  button.ghost { background:rgba(255,255,255,.03); border:1px solid var(--line2); color:var(--text); }
  button.bad { background:transparent; border:1px solid rgba(239,107,107,.35); color:var(--bad); }
  button:disabled { opacity:.4; cursor:default; }
  button.sm { padding:6px 10px; font-size:12.5px; }
  .muted { color:var(--muted); font-size:12px; }

  /* login */
  #login { max-width:400px; margin:12vh auto 0; text-align:center; padding:36px 32px; }
  #login .logo { width:56px; height:56px; font-size:26px; margin:0 auto 16px; border-radius:16px; }
  #login h2 { margin:0 0 6px; font:700 22px "Space Grotesk",system-ui,sans-serif; }
  #login p { margin:0 0 22px; color:var(--muted); }
  #login input { width:100%; margin-bottom:12px; }
  #login button { width:100%; padding:12px; }
  #msg { color:var(--bad); font-size:13px; min-height:18px; margin-top:10px; }
  .card { background:var(--panel); border:1px solid var(--line); border-radius:18px; backdrop-filter:blur(10px); }

  /* stats */
  #app { display:none; padding:24px 0 40px; }
  .stats { display:grid; grid-template-columns:repeat(auto-fit,minmax(170px,1fr)); gap:12px; margin-bottom:18px; }
  .stat { padding:16px 18px; }
  .stat .k { color:var(--muted); font-size:12px; } .stat .v { font:700 26px "Space Grotesk",system-ui,sans-serif; margin-top:4px; }
  .stat .v small { font-size:13px; color:var(--muted); font-weight:500; }
  .limits { display:flex; gap:8px; flex-wrap:wrap; margin-bottom:18px; }
  .chip { font-size:12px; padding:5px 11px; border-radius:99px; border:1px solid var(--line2); color:var(--muted); background:rgba(255,255,255,.02); }
  .chip b { color:var(--text); font-weight:600; }

  /* toolbar */
  .toolbar { display:flex; gap:10px; align-items:center; flex-wrap:wrap; margin-bottom:16px; }
  .toolbar input { flex:1; min-width:200px; }
  .seg { display:inline-flex; background:var(--panel2); border:1px solid var(--line2); border-radius:12px; padding:3px; gap:2px; }
  .seg button { background:transparent; color:var(--muted); padding:7px 12px; border-radius:9px; font-size:13px; }
  .seg button.active { background:#fff; color:#000; box-shadow:0 2px 10px rgba(255,255,255,.12); }

  /* players */
  #list { display:grid; grid-template-columns:repeat(auto-fill,minmax(520px,1fr)); gap:14px; }
  @media (max-width:640px) { #list { grid-template-columns:1fr; } .wrap { padding:0 14px; } }
  .player { padding:18px; transition:border-color .3s, transform .3s, box-shadow .3s; animation:up .45s ease both; }
  .player:hover { border-color:rgba(255,255,255,.16); transform:translateY(-2px); box-shadow:0 14px 40px rgba(0,0,0,.45); }
  @keyframes up { from { opacity:0; transform:translateY(8px); } }
  .phead img { filter:grayscale(1); transition:filter .3s; } .player:hover .phead img { filter:none; }
  .player.t-vip { box-shadow:inset 0 0 0 1px rgba(255,255,255,.28); }
  .player.t-banned { box-shadow:inset 0 0 0 1px rgba(239,107,107,.22); }
  .phead { display:flex; align-items:center; gap:14px; }
  .phead img { width:52px; height:52px; border-radius:12px; image-rendering:pixelated; background:var(--panel2); border:1px solid var(--line2); }
  .pname { font-weight:600; font-size:16px; display:flex; align-items:center; gap:8px; flex-wrap:wrap; }
  .uuid { font-family:ui-monospace,monospace; font-size:11px; color:var(--muted); cursor:pointer; }
  .uuid:hover { color:var(--text); }
  .badge { white-space:nowrap; font-size:11px; font-weight:600; padding:2px 8px; border-radius:99px; letter-spacing:.2px; }
  .badge.on { color:#fff; background:rgba(255,255,255,.1); } .badge.off { color:var(--muted); background:rgba(255,255,255,.05); }
  .badge.vip { color:#000; background:#fff; } .badge.ban { color:var(--bad); background:rgba(239,107,107,.1); }
  .dot { width:7px; height:7px; border-radius:50%; display:inline-block; margin-right:5px; background:currentColor; }
  .badge.on .dot { box-shadow:0 0 8px #fff; animation:pulse 2s ease-in-out infinite; }
  @keyframes pulse { 50% { opacity:.35; } }

  .backups { margin-top:14px; display:flex; flex-direction:column; gap:8px; }
  .bk { display:flex; align-items:center; gap:12px; padding:10px 12px; border-radius:12px; background:rgba(255,255,255,.025); border:1px solid var(--line); flex-wrap:wrap; }
  .bk .info { flex:1; min-width:180px; }
  .bk .info b { font-weight:600; }
  .bar { height:5px; border-radius:99px; background:rgba(255,255,255,.07); margin-top:7px; overflow:hidden; }
  .bar i { display:block; height:100%; border-radius:99px; background:linear-gradient(90deg,#6b6b6b,#fff); transition:width .6s ease; }
  .bar i.over { background:var(--bad); }
  .bk .acts { display:flex; gap:6px; }
  .empty { margin-top:14px; padding:14px; border-radius:12px; border:1px dashed var(--line2); color:var(--muted); text-align:center; font-size:13px; }

  .tier { margin-top:14px; padding-top:14px; border-top:1px solid var(--line); display:flex; align-items:center; gap:10px; flex-wrap:wrap; }
  .tier .seg button[data-t="vip"].active { background:#fff; color:#000; }
  .tier .seg button[data-t="banned"].active { background:rgba(239,107,107,.14); box-shadow:inset 0 0 0 1px rgba(239,107,107,.45); color:var(--bad); }
  .vipf { display:none; align-items:center; gap:6px; }
  .tier.is-vip .vipf { display:flex; }
  .vipf input { width:92px; padding:7px 9px; font-size:13px; }
  .now { width:100%; }

  .blank { grid-column:1/-1; text-align:center; padding:48px; color:var(--muted); }
  footer { text-align:center; padding:28px 0 36px; color:var(--muted); font-size:12.5px; }
  footer a { color:#fff; text-decoration:none; } footer a:hover { text-decoration:underline; }

  #toast { position:fixed; left:50%; bottom:26px; transform:translateX(-50%) translateY(20px); opacity:0; pointer-events:none;
    padding:11px 18px; border-radius:12px; background:#161616; border:1px solid var(--line2); box-shadow:0 10px 40px rgba(0,0,0,.5);
    transition:all .25s; font-size:13.5px; z-index:20; }
  #toast.show { opacity:1; transform:translateX(-50%) translateY(0); }
  #toast.err { border-color:rgba(239,107,107,.5); color:#ffd0d0; }
  .spin { display:inline-block; width:14px; height:14px; border:2px solid rgba(0,0,0,.2); border-top-color:#000; border-radius:50%; animation:sp .7s linear infinite; vertical-align:-2px; }
  @keyframes sp { to { transform:rotate(360deg); } }
</style>
</head>
<body>
<header><div class="wrap">
  <div class="logo">N</div>
  <div class="brand"><b>NEXIA FIGURA</b><span>Cloud Admin</span></div>
  <span class="spacer"></span>
  <button class="ghost sm" id="refresh" style="display:none">รีเฟรช</button>
  <button class="ghost sm" id="logout" style="display:none">ออกจากระบบ</button>
</div></header>

<div class="wrap">
  <div class="card" id="login">
    <div class="logo">N</div>
    <h2>Nexia Figura Admin</h2>
    <p>ใส่รหัสผ่านแอดมินเพื่อจัดการ avatar ของผู้เล่น</p>
    <input id="pw" type="password" placeholder="รหัสผ่าน" autocomplete="current-password">
    <button id="go">เข้าสู่ระบบ</button>
    <div id="msg"></div>
  </div>

  <div id="app">
    <div class="stats" id="stats"></div>
    <div class="limits" id="limits"></div>
    <div class="toolbar">
      <input id="q" placeholder="ค้นหาชื่อผู้เล่นหรือ UUID">
      <div class="seg" id="filter">
        <button data-f="all" class="active">ทั้งหมด</button>
        <button data-f="on">ใส่อยู่</button>
        <button data-f="vip">VIP</button>
        <button data-f="banned">โดนแบน</button>
      </div>
    </div>
    <div id="list"></div>
  </div>
</div>

<footer>Figura By <b>Nexia Studio</b> · <a href="https://discord.gg/AJ8rfCVcCP" target="_blank" rel="noopener">discord.gg/AJ8rfCVcCP</a></footer>
<div id="toast"></div>

<script>
let PW = "", DATA = null, FILTER = "all";
const $ = (id) => document.getElementById(id);
const store = {
  get(){ try { return sessionStorage.getItem("nx_pw") || ""; } catch { return ""; } },
  set(v){ try { v ? sessionStorage.setItem("nx_pw", v) : sessionStorage.removeItem("nx_pw"); } catch {} }
};
const fmtSize = (n) => n >= 1048576 ? (n/1048576).toFixed(n >= 10485760 ? 0 : 1) + " MB" : (n/1024).toFixed(0) + " KB";
const fmtDate = (t) => new Date(t).toLocaleString("th-TH", { dateStyle:"medium", timeStyle:"short" });
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const pct = (a, b) => Math.min(100, Math.round(a / b * 100));

let toastT;
function toast(text, err) {
  const t = $("toast"); t.textContent = text; t.className = "show" + (err ? " err" : "");
  clearTimeout(toastT); toastT = setTimeout(() => t.className = "", 2600);
}

async function api(path, opts = {}) {
  const r = await fetch("/admin/api/" + path, { ...opts, headers: { ...(opts.headers||{}), authorization: "Bearer " + encodeURIComponent(PW) } });
  if (!r.ok) throw new Error(await r.text());
  return r;
}

async function load() {
  try {
    DATA = await (await api("users")).json();
    store.set(PW);
    $("login").style.display = "none"; $("app").style.display = "block";
    $("refresh").style.display = ""; $("logout").style.display = "";
    renderTop(); render();
  } catch (e) {
    $("msg").textContent = e.message; $("login").style.display = ""; $("app").style.display = "none";
  }
}

function renderTop() {
  const u = DATA.users, l = DATA.limits;
  const on = u.filter(isOn).length;
  const vip = u.filter((x) => x.tier === "vip").length, ban = u.filter((x) => x.tier === "banned").length;
  const bytes = u.reduce((s, x) => s + x.backups.reduce((a, b) => a + b.size, 0), 0);
  const stat = (k, v) => '<div class="card stat"><div class="k">' + k + '</div><div class="v">' + v + '</div></div>';
  $("stats").innerHTML = stat("ผู้เล่นทั้งหมด", u.length) + stat("ใส่ Figura อยู่", on + ' <small>/ ' + u.length + '</small>') +
    stat("VIP", vip) + stat("โดนแบน", ban) + stat("พื้นที่ที่ใช้", fmtSize(bytes));
  const chip = (k, v) => '<span class="chip">' + k + ' <b>' + v + '</b></span>';
  $("limits").innerHTML = chip("ปกติ", fmtSize(l.maxAvatarSize)) + chip("complexity", l.maxComplexity) +
    chip("โดนแบน", fmtSize(l.bannedSize)) + chip("VIP สูงสุด", fmtSize(l.vipMaxSize)) + chip("backup/คน", l.maxBackups);
}

function isOn(u) { const c = u.backups.find((b) => b.id === u.current); return !!(u.equipped && c && c.fits); }

function render() {
  const q = $("q").value.trim().toLowerCase();
  const users = DATA.users.filter((u) =>
    (!q || (u.username||"").toLowerCase().includes(q) || u.uuid.includes(q)) &&
    (FILTER === "all" || (FILTER === "on" ? isOn(u) : u.tier === FILTER)));
  if (!users.length) {
    $("list").innerHTML = '<div class="blank">' + (DATA.users.length ? "ไม่พบผู้เล่นที่ตรงกับเงื่อนไข" : "ยังไม่มีผู้เล่น — ให้ผู้เล่นเข้าเกมแล้วเชื่อม Figura Cloud ก่อน") + '</div>';
    return;
  }
  $("list").innerHTML = users.map(card).join("");
}

function card(u) {
  const on = isOn(u), lim = u.limits;
  const tierBadge = u.tier === "banned" ? '<span class="badge ban">โดนแบน</span>' : u.tier === "vip" ? '<span class="badge vip">VIP</span>' : "";
  const state = on ? '<span class="badge on"><span class="dot"></span>ใส่ Figura อยู่</span>' : '<span class="badge off">สกินปกติ</span>';
  const bks = u.backups.map((b) => {
    const isCur = b.id === u.current;
    const sp = pct(b.size, lim.size), cp = pct(b.complexity, lim.complexity);
    return '<div class="bk"><div class="info">' +
      '<div><b>' + fmtSize(b.size) + '</b> · complexity <b>' + b.complexity + '</b>' +
        (isCur ? ' <span class="badge ' + (on ? 'on">ใส่อยู่' : 'off">ตัวล่าสุด') + '</span>' : '') +
        (b.fits ? '' : ' <span class="badge ban">เกินลิมิต</span>') + '</div>' +
      '<div class="muted">' + fmtDate(b.created) + '</div>' +
      '<div class="bar" title="ขนาด ' + sp + '% ของลิมิต"><i class="' + (b.size > lim.size ? 'over' : '') + '" style="width:' + sp + '%"></i></div>' +
      '<div class="bar" title="complexity ' + cp + '% ของลิมิต"><i class="' + (b.complexity > lim.complexity ? 'over' : '') + '" style="width:' + cp + '%"></i></div>' +
      '</div><div class="acts">' +
      '<button class="sm" data-a="equip" data-u="' + u.uuid + '" data-id="' + b.id + '"' + ((isCur && on) || !b.fits ? ' disabled' : '') + '>ใส่ตัวนี้</button>' +
      '<button class="ghost sm" data-a="dl" data-id="' + b.id + '">ดาวน์โหลด</button>' +
      '<button class="bad sm" data-a="delete" data-u="' + u.uuid + '" data-id="' + b.id + '">ลบ</button>' +
      '</div></div>';
  }).join("");
  const vipMb = u.vip_size ? String(+(u.vip_size / 1048576).toFixed(1)) : "20";
  const vipCx = u.vip_complexity || 10000;
  const segBtn = (t, label) => '<button data-t="' + t + '" class="' + (u.tier === t ? 'active' : '') + '">' + label + '</button>';
  return '<div class="card player t-' + u.tier + '">' +
    '<div class="phead"><img src="https://mc-heads.net/avatar/' + u.uuid + '/52" alt="" loading="lazy">' +
      '<div style="flex:1;min-width:0"><div class="pname">' + esc(u.username) + ' ' + tierBadge + state + '</div>' +
      '<div class="uuid" data-copy="' + u.uuid + '" title="คลิกเพื่อคัดลอก">' + u.uuid + '</div></div>' +
      '<button class="ghost sm" data-a="unequip" data-u="' + u.uuid + '"' + (on ? '' : ' disabled') + '>ถอด (กลับเป็นปกติ)</button></div>' +
    (bks ? '<div class="backups">' + bks + '</div>' : '<div class="empty">ยังไม่มี backup</div>') +
    '<div class="tier' + (u.tier === "vip" ? ' is-vip' : '') + '">' +
      '<span class="muted">สิทธิ์</span>' +
      '<div class="seg">' + segBtn("normal", "ปกติ") + segBtn("banned", "แบน 100 KB") + segBtn("vip", "VIP") + '</div>' +
      '<span class="vipf"><input data-k="mb" type="number" min="0.1" step="0.1" value="' + vipMb + '"><span class="muted">MB</span>' +
        '<input data-k="cx" type="number" min="1" step="1" value="' + vipCx + '"><span class="muted">complexity</span></span>' +
      '<span class="spacer"></span>' +
      '<button class="sm" data-a="tier" data-u="' + u.uuid + '">บันทึกสิทธิ์</button>' +
      '<div class="now muted">ลิมิตตอนนี้: ' + fmtSize(lim.size) + ' · complexity ' + lim.complexity + '</div>' +
    '</div></div>';
}

$("list").addEventListener("click", async (e) => {
  const cp = e.target.closest("[data-copy]");
  if (cp) { try { await navigator.clipboard.writeText(cp.dataset.copy); toast("คัดลอก UUID แล้ว"); } catch {} return; }
  const tb = e.target.closest(".tier .seg button");
  if (tb) {
    const box = tb.closest(".tier");
    box.querySelectorAll(".seg button").forEach((x) => x.classList.toggle("active", x === tb));
    box.classList.toggle("is-vip", tb.dataset.t === "vip");
    return;
  }
  const b = e.target.closest("button[data-a]"); if (!b) return;
  const a = b.dataset.a, label = b.innerHTML;
  try {
    if (a === "dl") {
      const blob = await (await api("download/" + b.dataset.id)).blob();
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob); link.download = "avatar-" + b.dataset.id + ".moon"; link.click();
      return;
    }
    let body = { uuid: b.dataset.u, id: b.dataset.id }, done = "";
    if (a === "tier") {
      const box = b.closest(".tier");
      const tier = (box.querySelector(".seg button.active") || {}).dataset?.t || "normal";
      if (tier === "banned" && !confirm("แบนผู้เล่นคนนี้? avatar ที่ใหญ่กว่า 100 KB จะหายจากเกมทันที")) return;
      body = { uuid: b.dataset.u, tier, vipSizeMb: box.querySelector('[data-k="mb"]').value, vipComplexity: box.querySelector('[data-k="cx"]').value };
      done = "บันทึกสิทธิ์แล้ว";
    } else if (a === "delete") {
      if (!confirm("ลบ backup นี้ถาวร?")) return;
      done = "ลบ backup แล้ว";
    } else done = a === "equip" ? "ใส่ avatar แล้ว (อัปเดตในเกมทันที)" : "ถอดแล้ว กลับเป็นสกินปกติ";
    b.disabled = true; b.innerHTML = '<span class="spin"></span>';
    await api(a, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    await load(); toast(done);
  } catch (err) { toast(err.message, true); b.disabled = false; b.innerHTML = label; }
});
$("filter").addEventListener("click", (e) => {
  const b = e.target.closest("button"); if (!b) return;
  FILTER = b.dataset.f;
  $("filter").querySelectorAll("button").forEach((x) => x.classList.toggle("active", x === b));
  render();
});
$("go").onclick = () => { PW = $("pw").value; $("msg").textContent = ""; load(); };
$("pw").onkeydown = (e) => { if (e.key === "Enter") $("go").click(); };
$("q").oninput = () => render();
$("refresh").onclick = async () => { await load(); toast("อัปเดตแล้ว"); };
$("logout").onclick = () => { store.set(""); PW = ""; location.reload(); };
PW = store.get(); if (PW) load();
</script>
</body>
</html>`;
