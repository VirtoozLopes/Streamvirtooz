/**
 * Streamvirtooz — Gerador de QR Code SVG 100% offline (ISO/IEC 18004 Byte Mode, ECC-L, Versões 1-6)
 * Sem dependências externas, nítido em qualquer resolução no OBS.
 */
(function (global) {
  const EXP = new Uint8Array(512);
  const LOG = new Uint8Array(256);
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];

  function gfMul(a, b) {
    return a === 0 || b === 0 ? 0 : EXP[LOG[a] + LOG[b]];
  }

  function rsGenerator(degree) {
    let poly = [1];
    for (let i = 0; i < degree; i++) {
      const next = new Array(poly.length + 1).fill(0);
      const factor = EXP[i];
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsRemainder(data, ecLen) {
    const gen = rsGenerator(ecLen);
    const res = new Uint8Array(ecLen);
    for (const b of data) {
      const factor = b ^ res[0];
      res.copyWithin(0, 1);
      res[ecLen - 1] = 0;
      for (let i = 0; i < ecLen; i++) {
        res[i] ^= gfMul(gen[i + 1], factor);
      }
    }
    return Array.from(res);
  }

  // Tabelas para ECC Level L (Versões 1 a 6, suporta até 134 bytes — perfeito para URLs!)
  const VERSIONS = [
    null,
    { size: 21, dataBytes: 19, ecBytes: 7, blocks: 1, align: [] },
    { size: 25, dataBytes: 34, ecBytes: 10, blocks: 1, align: [6, 18] },
    { size: 29, dataBytes: 55, ecBytes: 15, blocks: 1, align: [6, 22] },
    { size: 33, dataBytes: 80, ecBytes: 20, blocks: 1, align: [6, 26] },
    { size: 37, dataBytes: 108, ecBytes: 26, blocks: 1, align: [6, 30] },
    { size: 41, dataBytes: 136, ecBytes: 18, blocks: 2, align: [6, 34] },
  ];

  // Format bits pré-calculados para ECC-L (01) + máscara 0..7 com BCH(15,5) e máscara XOR 0x5412
  const FORMAT_BITS_L = [
    0x77c4, 0x72f3, 0x7daa, 0x789d, 0x662f, 0x6318, 0x6c41, 0x6976,
  ];

  function encodeQr(text) {
    const bytes = Array.from(new TextEncoder().encode(String(text || "https://twitch.tv/virtooz")));
    let ver = 1;
    while (ver < VERSIONS.length - 1 && bytes.length + 2 > VERSIONS[ver].dataBytes) ver++;
    const info = VERSIONS[ver];
    const maxPayload = info.dataBytes - 2;
    const payload = bytes.slice(0, maxPayload);

    // Bitstream: Mode 0100 (Byte), 8-bit length, payload, terminator, pad
    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
    };
    pushBits(0b0100, 4);
    pushBits(payload.length, 8);
    for (const b of payload) pushBits(b, 8);
    const totalDataBits = info.dataBytes * 8;
    for (let i = 0; i < 4 && bits.length < totalDataBits; i++) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);
    const padBytes = [0xec, 0x11];
    let pIdx = 0;
    while (bits.length < totalDataBits) {
      pushBits(padBytes[pIdx % 2], 8);
      pIdx++;
    }

    const dataCw = [];
    for (let i = 0; i < bits.length; i += 8) {
      let b = 0;
      for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
      dataCw.push(b);
    }

    // Interleave blocks + RS error correction
    const blockDataLen = info.dataBytes / info.blocks;
    const dataBlocks = [];
    const ecBlocks = [];
    for (let b = 0; b < info.blocks; b++) {
      const slice = dataCw.slice(b * blockDataLen, (b + 1) * blockDataLen);
      dataBlocks.push(slice);
      ecBlocks.push(rsRemainder(slice, info.ecBytes));
    }
    const finalCw = [];
    for (let i = 0; i < blockDataLen; i++) {
      for (let b = 0; b < info.blocks; b++) finalCw.push(dataBlocks[b][i]);
    }
    for (let i = 0; i < info.ecBytes; i++) {
      for (let b = 0; b < info.blocks; b++) finalCw.push(ecBlocks[b][i]);
    }

    const size = info.size;
    const mat = Array.from({ length: size }, () => new Int8Array(size).fill(-1));
    const isFunc = Array.from({ length: size }, () => new Uint8Array(size));

    const setMod = (r, c, dark, func = true) => {
      if (r >= 0 && r < size && c >= 0 && c < size) {
        mat[r][c] = dark ? 1 : 0;
        if (func) isFunc[r][c] = 1;
      }
    };

    // Finder patterns + separators
    const drawFinder = (r0, c0) => {
      for (let r = -1; r <= 7; r++) {
        for (let c = -1; c <= 7; c++) {
          const inOuter = r >= 0 && r <= 6 && c >= 0 && c <= 6;
          const dark =
            inOuter &&
            (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
          setMod(r0 + r, c0 + c, dark, true);
        }
      }
    };
    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    // Alignment pattern
    if (info.align.length >= 2) {
      const pos = info.align[info.align.length - 1];
      for (let r = -2; r <= 2; r++) {
        for (let c = -2; c <= 2; c++) {
          const d = Math.max(Math.abs(r), Math.abs(c));
          setMod(pos + r, pos + c, d !== 1, true);
        }
      }
    }

    // Timing patterns
    for (let i = 8; i < size - 8; i++) {
      setMod(6, i, i % 2 === 0, true);
      setMod(i, 6, i % 2 === 0, true);
    }

    // Dark module + reserve format areas
    setMod(size - 8, 8, true, true);
    for (let i = 0; i < 9; i++) {
      if (i !== 6) {
        isFunc[8][i] = 1;
        isFunc[i][8] = 1;
      }
    }
    for (let i = 0; i < 8; i++) {
      isFunc[8][size - 1 - i] = 1;
      isFunc[size - 1 - i][8] = 1;
    }

    // Coloca bits de dados em zigue-zague + aplica máscara 0 ((r + c) % 2 === 0)
    const maskId = 0;
    const cwBits = [];
    for (const b of finalCw) {
      for (let i = 7; i >= 0; i--) cwBits.push((b >> i) & 1);
    }

    let bitIdx = 0;
    let upward = true;
    for (let col = size - 1; col >= 1; col -= 2) {
      if (col === 6) col = 5;
      for (let step = 0; step < size; step++) {
        const r = upward ? size - 1 - step : step;
        for (let dx = 0; dx < 2; dx++) {
          const c = col - dx;
          if (!isFunc[r][c]) {
            const rawBit = bitIdx < cwBits.length ? cwBits[bitIdx++] : 0;
            const masked = rawBit ^ ((r + c) % 2 === 0 ? 1 : 0);
            mat[r][c] = masked;
          }
        }
      }
      upward = !upward;
    }

    // Escreve format info (ECC-L + mask 0)
    const fmt = FORMAT_BITS_L[maskId];
    for (let i = 0; i <= 5; i++) setMod(8, i, (fmt >> (14 - i)) & 1, true);
    setMod(8, 7, (fmt >> 8) & 1, true);
    setMod(8, 8, (fmt >> 7) & 1, true);
    setMod(7, 8, (fmt >> 6) & 1, true);
    for (let i = 9; i < 15; i++) setMod(14 - i, 8, (fmt >> (14 - i)) & 1, true);

    for (let i = 0; i < 8; i++) setMod(8, size - 1 - i, (fmt >> i) & 1, true);
    for (let i = 0; i < 7; i++) setMod(size - 1 - i, 8, (fmt >> (14 - i)) & 1, true);

    return { size, mat };
  }

  function renderQrSvg(text, pxSize = 148, fg = "#0b0d10", bg = "#ffffff") {
    const { size, mat } = encodeQr(text);
    const quiet = 2;
    const total = size + quiet * 2;
    let rects = "";
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (mat[r][c] === 1) {
          rects += `<rect x="${c + quiet}" y="${r + quiet}" width="1" height="1"/>`;
        }
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${pxSize}" height="${pxSize}" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges"><rect width="${total}" height="${total}" fill="${bg}"/><g fill="${fg}">${rects}</g></svg>`;
  }

  global.VirtoozQR = { renderSvg: renderQrSvg };
})(window);
