// Tiny relay for Mojang's hasJoined check.
// Mojang blocks requests that come from Cloudflare Workers, so the Nexia
// Figura Cloud server asks this function (running on Vercel) instead.
// It only forwards this one read-only lookup and returns Mojang's answer as-is.
export default async function handler(req, res) {
  const username = String(req.query.username || "");
  const serverId = String(req.query.serverId || "");
  if (!/^[A-Za-z0-9_]{1,16}$/.test(username) || !/^-?[0-9a-f]{1,64}$/i.test(serverId)) {
    res.status(400).send("bad request");
    return;
  }
  try {
    const r = await fetch(
      `https://sessionserver.mojang.com/session/minecraft/hasJoined?username=${username}&serverId=${serverId}`,
      { headers: { "user-agent": "NexiaFiguraCloud/1.0 (+https://discord.gg/AJ8rfCVcCP)" } }
    );
    res.setHeader("cache-control", "no-store");
    if (r.status === 200) {
      res.setHeader("content-type", "application/json");
      res.status(200).send(await r.text());
    } else {
      res.status(r.status).end();
    }
  } catch (e) {
    res.status(502).send("mojang unreachable");
  }
}
