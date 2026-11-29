export const ADMIN_HTML = `<!DOCTYPE html>
<html lang="th">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Nexia Figura Backup</title>
<style>
  :root { --bg:#0f1115; --card:#181b22; --line:#262a33; --text:#e8eaf0; --muted:#8a90a0; --acc:#7c5cff; --ok:#2fbf71; --bad:#e5484d; }
  * { box-sizing: border-box; }
  body { margin:0; font-family: system-ui, "Noto Sans Thai", sans-serif; background:var(--bg); color:var(--text); }
  header { padding:20px 24px; border-bottom:1px solid var(--line); display:flex; align-items:center; gap:12px; }
  header h1 { font-size:18px; margin:0; } header .tag { color:var(--muted); font-size:13px; }
  main { max-width:960px; margin:0 auto; padding:24px; }
  .card { background:var(--card); border:1px solid var(--line); border-radius:12px; padding:16px; margin-bottom:14px; }
  input { background:#0c0e12; color:var(--text); border:1px solid var(--line); border-radius:8px; padding:10px 12px; font-size:14px; width:100%; }
  button { background:var(--acc); color:#fff; border:0; border-radius:8px; padding:8px 14px; font-size:13px; cursor:pointer; }
  button.ghost { background:transparent; border:1px solid var(--line); color:var(--text); }
  button.bad { background:transparent; border:1px solid var(--bad); color:var(--bad); }
  button:disabled { opacity:.5; cursor:default; }
  .row { display:flex; gap:10px; align-items:center; flex-wrap:wrap; }
  .player { display:flex; gap:14px; align-items:center; }
  .player img { width:40px; height:40px; border-radius:6px; image-rendering:pixelated; background:#0c0e12; }
  .player .name { font-weight:600; } .muted { color:var(--muted); font-size:12px; }
  .pill { font-size:12px; padding:2px 8px; border-radius:99px; border:1px solid var(--line); }
  .pill.on { color:var(--ok); border-color:var(--ok); } .pill.off { color:var(--muted); }
  table { width:100%; border-collapse:collapse; margin-top:12px; font-size:13px; }
  th, td { text-align:left; padding:8px 6px; border-top:1px solid var(--line); }
  th { color:var(--muted); font-weight:500; }
  .pill.ban { color:var(--bad); border-color:var(--bad); } .pill.vip { color:#f5c542; border-color:#f5c542; }
  .tierbox { margin-top:12px; padding-top:12px; border-top:1px dashed var(--line); }
  .tierbox select, .tierbox input { width:auto; padding:6px 8px; font-size:13px; }
  .tierbox input { max-width:110px; }
  .spacer { flex:1; } #msg { color:var(--bad); font-size:13px; min-height:18px; }
</style>
</head>
<body>
<header><h1>Nexia Figura Backup</h1><span class="tag" id="limits"></span><span class="spacer"></span>
  <input id="q" placeholder="ค้นหาชื่อผู้เล่น" style="max-width:220px;display:none"></header>
<main>
  <div class="card" id="login">
    <p style="margin-top:0">ใส่รหัสผ่านแอดมินเพื่อจัดการ avatar ของผู้เล่น</p>
    <div class="row"><input id="pw" type="password" placeholder="รหัสผ่าน" style="max-width:320px">
      <button id="go">เข้าสู่ระบบ</button></div>
    <div id="msg"></div>
  </div>
  <div id="list"></div>
</main>
<script>
let PW = "";
const $ = (id) => document.getElementById(id);
const store = { get(){ try { return sessionStorage.getItem("nx_pw") || ""; } catch { return ""; } },
                set(v){ try { sessionStorage.setItem("nx_pw", v); } catch {} } };
const fmtSize = (n) => n > 1048576 ? (n/1048576).toFixed(2)+" MB" : (n/1024).toFixed(1)+" KB";
const fmtDate = (t) => new Date(t).toLocaleString("th-TH");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

async function api(path, opts = {}) {
  const r = await fetch("/admin/api/" + path, { ...opts, headers: { ...(opts.headers||{}), authorization: "Bearer " + encodeURIComponent(PW) } });
  if (!r.ok) throw new Error(await r.text());
  return r;
}

let DATA = null;
async function load() {
  try {
    DATA = await (await api("users")).json();
    store.set(PW);
    $("login").style.display = "none"; $("q").style.display = "";
    const l = DATA.limits;
    $("limits").textContent = "ปกติ " + fmtSize(l.maxAvatarSize) + " · complexity " + l.maxComplexity + " · โดนแบน " + fmtSize(l.bannedSize) + " · VIP สูงสุด " + fmtSize(l.vipMaxSize);
    render();
  } catch (e) { $("msg").textContent = e.message; $("login").style.display = ""; }
}

function render() {
  const q = $("q").value.trim().toLowerCase();
  const users = DATA.users.filter((u) => !q || (u.username||"").toLowerCase().includes(q));
  if (!users.length) { $("list").innerHTML = '<div class="card muted">ยังไม่มีผู้เล่น</div>'; return; }
  $("list").innerHTML = users.map((u) => {
    const cur = u.backups.find((b) => b.id === u.current);
    const on = u.equipped && cur && cur.fits;
    const tierPill = u.tier === "banned" ? '<span class="pill ban">โดนแบน</span>' : u.tier === "vip" ? '<span class="pill vip">VIP</span>' : '';
    const vipMb = u.vip_size ? String(+(u.vip_size / 1048576).toFixed(1)) : "20";
    const vipCx = u.vip_complexity || 10000;
    const tierBox = '<div class="tierbox row">' +
      '<span class="muted">สิทธิ์:</span>' +
      '<select data-k="tier">' +
        '<option value="normal"' + (u.tier === "normal" ? " selected" : "") + '>ปกติ</option>' +
        '<option value="banned"' + (u.tier === "banned" ? " selected" : "") + '>แบน (100 KB)</option>' +
        '<option value="vip"' + (u.tier === "vip" ? " selected" : "") + '>VIP</option>' +
      '</select>' +
      '<span class="muted">VIP ขนาด (MB)</span><input data-k="mb" type="number" min="0.1" step="0.1" value="' + vipMb + '">' +
      '<span class="muted">complexity</span><input data-k="cx" type="number" min="1" step="1" value="' + vipCx + '">' +
      '<button class="ghost" data-a="tier" data-u="' + u.uuid + '">บันทึกสิทธิ์</button>' +
      '<span class="muted">ตอนนี้: ' + fmtSize(u.limits.size) + ' · complexity ' + u.limits.complexity + '</span>' +
      '</div>';
    const rows = u.backups.map((b) => {
      const isCur = b.id === u.current;
      return '<tr><td>' + fmtDate(b.created) + (isCur ? ' <span class="pill ' + (on ? 'on">ใส่อยู่' : 'off">ตัวล่าสุด') + '</span>' : '') +
        '</td><td>' + fmtSize(b.size) + '</td><td>' + b.complexity + '</td><td class="row">' +
        (b.fits ? '' : '<span class="pill ban">เกินลิมิต</span> ') +
        '<button data-a="equip" data-u="' + u.uuid + '" data-id="' + b.id + '"' + ((isCur && on) || !b.fits ? ' disabled' : '') + '>ใส่ตัวนี้</button>' +
        '<button class="ghost" data-a="dl" data-id="' + b.id + '">ดาวน์โหลด</button>' +
        '<button class="bad" data-a="delete" data-u="' + u.uuid + '" data-id="' + b.id + '">ลบ</button></td></tr>';
    }).join("");
    return '<div class="card"><div class="row"><div class="player">' +
      '<img src="https://mc-heads.net/avatar/' + u.uuid + '/40" alt="">' +
      '<div><div class="name">' + esc(u.username) + '</div><div class="muted">' + u.uuid + '</div></div></div>' +
      '<span class="spacer"></span>' + tierPill + '<span class="pill ' + (on ? 'on">ใส่ Figura อยู่' : 'off">สกินปกติ') + '</span>' +
      '<button class="ghost" data-a="unequip" data-u="' + u.uuid + '"' + (on ? '' : ' disabled') + '>ถอด (กลับเป็นปกติ)</button></div>' +
      (rows ? '<table><tr><th>backup</th><th>ขนาด</th><th>complexity</th><th></th></tr>' + rows + '</table>'
            : '<div class="muted" style="margin-top:10px">ยังไม่มี backup</div>') + tierBox + '</div>';
  }).join("");
}

$("list").addEventListener("click", async (e) => {
  const b = e.target.closest("button"); if (!b) return;
  const a = b.dataset.a;
  try {
    if (a === "dl") {
      const blob = await (await api("download/" + b.dataset.id)).blob();
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob); link.download = "avatar-" + b.dataset.id + ".moon"; link.click();
      return;
    }
    if (a === "tier") {
      const box = b.closest(".tierbox");
      const tier = box.querySelector('[data-k="tier"]').value;
      if (tier === "banned" && !confirm("แบนผู้เล่นคนนี้? avatar ที่ใหญ่กว่า 100 KB จะหายจากเกมทันที")) return;
      b.disabled = true;
      await api("tier", { method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ uuid: b.dataset.u, tier, vipSizeMb: box.querySelector('[data-k="mb"]').value, vipComplexity: box.querySelector('[data-k="cx"]').value }) });
      await load();
      return;
    }
    if (a === "delete" && !confirm("ลบ backup นี้ถาวร?")) return;
    b.disabled = true;
    await api(a, { method: "POST", headers: { "content-type": "application/json" },
                   body: JSON.stringify({ uuid: b.dataset.u, id: b.dataset.id }) });
    await load();
  } catch (err) { alert(err.message); b.disabled = false; }
});
$("go").onclick = () => { PW = $("pw").value; load(); };
$("pw").onkeydown = (e) => { if (e.key === "Enter") $("go").click(); };
$("q").oninput = () => render();
PW = store.get(); if (PW) load();
</script>
</body>
</html>`;
