// Minimal NBT reader used only to measure Figura avatar complexity.
// Complexity = number of faces Figura would build for the avatar:
//   - every cube face present in "cube_data" (n, s, e, w, u, d)
//   - every face of a mesh ("mesh_data" -> length of "tex" list)

const CUBE_FACES = new Set(["n", "s", "e", "w", "u", "d"]);

export async function gunzipIfNeeded(bytes) {
  if (bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b) {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  return bytes;
}

export function countComplexity(data) {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const dec = new TextDecoder();
  let pos = 0;
  let faces = 0;

  const u8 = () => view.getUint8(pos++);
  const i32 = () => { const v = view.getInt32(pos); pos += 4; return v; };
  const u16 = () => { const v = view.getUint16(pos); pos += 2; return v; };
  const str = () => { const n = u16(); const s = dec.decode(data.subarray(pos, pos + n)); pos += n; return s; };

  // skip a payload; for compounds/lists we recurse so we can find nested parts
  function payload(type, key) {
    switch (type) {
      case 1: pos += 1; return;
      case 2: pos += 2; return;
      case 3: pos += 4; return;
      case 4: pos += 8; return;
      case 5: pos += 4; return;
      case 6: pos += 8; return;
      case 7: { const n = i32(); pos += n; return; }
      case 8: { const n = u16(); pos += n; return; }
      case 9: {
        const t = u8();
        const n = i32();
        if (key === "tex" && inMesh > 0) faces += n;
        for (let i = 0; i < n; i++) payload(t, null);
        return;
      }
      case 10: compound(key); return;
      case 11: { const n = i32(); pos += n * 4; return; }
      case 12: { const n = i32(); pos += n * 8; return; }
      default: throw new Error("bad NBT tag " + type);
    }
  }

  let inMesh = 0;
  function compound(key) {
    const isCube = key === "cube_data";
    const isMesh = key === "mesh_data";
    if (isMesh) inMesh++;
    for (;;) {
      const t = u8();
      if (t === 0) break;
      const name = str();
      if (isCube && CUBE_FACES.has(name)) faces++;
      payload(t, name);
    }
    if (isMesh) inMesh--;
  }

  const rootType = u8();
  if (rootType !== 10) throw new Error("not an NBT compound");
  str();
  compound(null);
  return faces;
}
