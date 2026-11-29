# Nexia Figura

มอด **Figura Nexia** กับเซิร์ฟเวอร์ cloud ของ Nexia เอง

| ส่วน | อยู่ที่ |
|---|---|
| เซิร์ฟเวอร์ (Cloudflare Worker `nexia-figura`) | `src/` + `wrangler.toml` |
| หน้าเว็บ backup | `https://nexia-figura.newphone2024aa.workers.dev/admin` |
| มอด (build จากซอร์สทางการของ Figura 0.1.6 / 1.20.1 Forge) | `mod/` + `.github/workflows/build-mod.yml` |

## กฎของเซิร์ฟเวอร์
- avatar ไม่เกิน **10 MB** ต่อคน
- complexity ไม่เกิน **5000** (นับหน้าของ cube + mesh) เกินแล้วอัปโหลดไม่ผ่าน
- เก็บ backup ไว้ 3 อันล่าสุดต่อคน
- ข้อความเครดิตในหน้า Figura ตั้งได้ที่ `MOTD` ใน `wrangler.toml`

## หน้าเว็บ backup (`/admin`)
- เห็นผู้เล่นทุกคนกับ backup ของแต่ละคน (ขนาด, complexity, วันที่)
- **ใส่ตัวนี้**: เปลี่ยนให้ผู้เล่นใส่ backup นั้น คนอื่นในเกมจะเห็นทันที
- **ถอด**: เอา Figura ออก ตัวละครกลับเป็นสกินปกติ แต่ backup ยังอยู่
- **ดาวน์โหลด / ลบ** backup ได้
- ตั้งรหัสผ่าน: Cloudflare → Workers → nexia-figura → Settings → Variables and secrets → Add → ประเภท **Secret** ชื่อ `ADMIN_PASSWORD`

## มอด
มอดนี้ build จากซอร์สของ [FiguraMC/Figura](https://github.com/FiguraMC/Figura) โดยตรง แก้แค่ค่าตั้งต้น 3 อย่าง (`mod/patch_source.py`):
1. Server IP ชี้ไปที่ Nexia
2. Complexity สูงสุด 5000
3. ชื่อมอดเป็น Figura Nexia
4. เครดิต "Figura By Nexia Studio" และปุ่ม Discord ในหน้า Figura ชี้ไปที่ Discord ของ Nexia

จะเปลี่ยนค่าให้แก้ `mod/nexia.properties` แล้ว push ระบบจะ build ใหม่ให้เอง
ไฟล์ jar อยู่ในแท็บ **Actions** → งานล่าสุด → Artifacts

## Deploy เซิร์ฟเวอร์
เชื่อม repo นี้กับ Cloudflare (Workers Builds) แล้ว push เมื่อไหร่ Cloudflare จะรัน `npx wrangler deploy` ให้อัตโนมัติ

## เทสต์
```bash
npm test
```

Figura ใช้สัญญาอนุญาต PolyForm Noncommercial: แจกให้ผู้เล่นใช้ฟรีได้ แต่ห้ามขาย
