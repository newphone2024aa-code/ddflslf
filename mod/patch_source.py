#!/usr/bin/env python3
"""Apply Nexia settings to the official Figura source before building.

usage: python3 patch_source.py <figura-source-dir> <nexia.properties>
"""
import json
import pathlib
import re
import sys

root = pathlib.Path(sys.argv[1])
cfg = {}
for line in pathlib.Path(sys.argv[2]).read_text(encoding="utf-8").splitlines():
    line = line.strip()
    if line and not line.startswith("#") and "=" in line:
        k, v = line.split("=", 1)
        cfg[k.strip()] = v.strip()

server = cfg["server"]
complexity = int(cfg["max_complexity"])
display = cfg.get("display_name", "Figura Nexia")
credit = cfg.get("credit", "")
discord = cfg.get("discord", "")
common = root / "common/src/main/java/org/figuramc/figura"


def patch(path, old, new, required=True, regex=False):
    p = root / path if not isinstance(path, pathlib.Path) else path
    s = p.read_text(encoding="utf-8")
    s2, n = (re.subn(old, new, s) if regex else (s.replace(old, new), s.count(old)))
    if n == 0:
        if required:
            sys.exit(f"[patch] FAILED: pattern not found in {p}")
        print(f"[patch] skipped (not found): {p}")
        return
    p.write_text(s2, encoding="utf-8")
    print(f"[patch] {p.relative_to(root)}: {n} change(s)")


# 1) backend server -> Nexia Cloud
patch(common / "config/Configs.java",
      'new ConfigType.IPConfig("server_ip", DEV, "figura.moonlight-devs.org")',
      f'new ConfigType.IPConfig("server_ip", DEV, "{server}")')

# 2) complexity: slider tops out at the limit, MAX level = limit (not infinite)
patch(common / "permissions/Permissions.java",
      'new Permissions("COMPLEXITY", 0, 8191, 0, 512, 2048, 4096, Integer.MAX_VALUE)',
      f'new Permissions("COMPLEXITY", 0, {complexity}, 0, 512, 2048, 4096, {complexity})')

# 3) mod name shown in the mod list
patch("forge/src/main/resources/META-INF/mods.toml",
      'displayName = "Figura"', f'displayName = "{display}"', required=False)

# 3b) credit + Discord (original Figura authors stay listed)
if credit:
    patch("forge/src/main/resources/META-INF/mods.toml",
          r"description\s*=\s*'''[ \t]*\n",
          lambda m: m.group(0) + f"{credit} - {discord}\n\n", required=False, regex=True)
if discord:
    patch("forge/src/main/resources/META-INF/mods.toml",
          'displayURL = "https://github.com/FiguraMC/Figura"', f'displayURL = "{discord}"', required=False)
    # the "Discord" button in Figura's help screen opens the Nexia Discord
    patch(common / "FiguraMod.java",
          '"https://discord.figuramc.org/"', f'"{discord}"', required=False)

# 4) clearer upload error (server also rejects complexity > limit with 413)
lang = root / "common/src/main/resources/assets/figura/lang/en_us.json"
if lang.exists():
    data = json.loads(lang.read_text(encoding="utf-8"))
    key = "figura.backend.upload_too_big"
    if key in data:
        data[key] = f"Avatar too big! (max 10 MB, complexity {complexity})"
        lang.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
        print("[patch] en_us.json: upload_too_big message")

print("[patch] done")
