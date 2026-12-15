// Pure JS ISO/IEC 18004 QR Code Generator (Byte Mode, EC Level M, Versions 1-10)
const VERSION_INFO_BITS = {
  7: 0x07c94,
  8: 0x085bc,
  9: 0x09a99,
  10: 0x0a4d3
};

const FORMAT_INFO_M = [
  0x5412, 0x5125, 0x5e7c, 0x5b4b,
  0x45f9, 0x40ce, 0x4f97, 0x4aa0
];

const ALIGN_POS = {
  1: [],
  2: [6, 18],
  3: [6, 22],
  4: [6, 26],
  5: [6, 30],
  6: [6, 34],
  7: [6, 22, 38],
  8: [6, 24, 42],
  9: [6, 26, 46],
  10: [6, 28, 50]
};

const EC_BLOCKS_M = [
  { ver: 1, specs: [[1, 26, 16]] },
  { ver: 2, specs: [[1, 44, 28]] },
  { ver: 3, specs: [[1, 70, 44]] },
  { ver: 4, specs: [[2, 50, 32]] },
  { ver: 5, specs: [[2, 67, 43]] },
  { ver: 6, specs: [[4, 43, 27]] },
  { ver: 7, specs: [[4, 49, 31]] },
  { ver: 8, specs: [[2, 60, 38], [2, 61, 39]] },
  { ver: 9, specs: [[3, 58, 36], [2, 59, 37]] },
  { ver: 10, specs: [[4, 69, 43], [1, 70, 44]] }
];

function gfMul(x, y) {
  let r = 0;
  while (y > 0) {
    if (y & 1) r ^= x;
    y >>= 1;
    x = (x << 1) ^ (x & 0x80 ? 0x11d : 0);
  }
  return r;
}

function rsEncode(data, nsym) {
  let g = [1];
  let alpha = 1;
  for (let s = 0; s < nsym; s++) {
    const ng = new Array(g.length + 1).fill(0);
    for (let i = 0; i < g.length; i++) {
      ng[i] ^= g[i];
      ng[i + 1] ^= gfMul(g[i], alpha);
    }
    g = ng;
    alpha = gfMul(alpha, 2);
  }
  const res = data.concat(new Array(nsym).fill(0));
  for (let i = 0; i < data.length; i++) {
    const coef = res[i];
    if (coef !== 0) {
      for (let j = 1; j < g.length; j++) {
        res[i + j] ^= gfMul(g[j], coef);
      }
    }
  }
  return res.slice(data.length);
}

function evalPenalty(grid) {
  const n = grid.length;
  let penalty = 0;

  // Rule 1: adjacent modules in row/column
  for (let r = 0; r < n; r++) {
    let runColor = grid[r][0], runLen = 1;
    for (let c = 1; c < n; c++) {
      if (grid[r][c] === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = grid[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }
  for (let c = 0; c < n; c++) {
    let runColor = grid[0][c], runLen = 1;
    for (let r = 1; r < n; r++) {
      if (grid[r][c] === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = grid[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }

  // Rule 2: 2x2 blocks
  for (let r = 0; r < n - 1; r++) {
    for (let c = 0; c < n - 1; c++) {
      const v = grid[r][c];
      if (v === grid[r][c + 1] && v === grid[r + 1][c] && v === grid[r + 1][c + 1]) {
        penalty += 3;
      }
    }
  }

  // Rule 4: balance of dark modules
  let dark = 0;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (grid[r][c]) dark++;
    }
  }
  const pct = (dark * 100) / (n * n);
  const k = Math.floor(Math.abs(pct - 50) / 5);
  penalty += k * 10;

  return penalty;
}

function applyMaskAndFormat(baseModules, isFunc, maskIdx) {
  const size = baseModules.length;
  const m = baseModules.map((row) => row.slice());
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (isFunc[r][c]) continue;
      let inv = false;
      switch (maskIdx) {
        case 0: inv = (r + c) % 2 === 0; break;
        case 1: inv = r % 2 === 0; break;
        case 2: inv = c % 3 === 0; break;
        case 3: inv = (r + c) % 3 === 0; break;
        case 4: inv = (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0; break;
        case 5: inv = ((r * c) % 2) + ((r * c) % 3) === 0; break;
        case 6: inv = (((r * c) % 2) + ((r * c) % 3)) % 2 === 0; break;
        case 7: inv = (((r + c) % 2) + ((r * c) % 3)) % 2 === 0; break;
      }
      if (inv) m[r][c] = !m[r][c];
    }
  }

  const finfo = FORMAT_INFO_M[maskIdx];
  for (let i = 0; i < 15; i++) {
    const bit = Boolean((finfo >> i) & 1);
    if (i < 6) m[i][8] = bit;
    else if (i < 8) m[i + 1][8] = bit;
    else m[size - 15 + i][8] = bit;

    if (i < 8) m[8][size - 1 - i] = bit;
    else if (i < 9) m[8][15 - i] = bit;
    else m[8][14 - i] = bit;
  }
  return m;
}

export function generateQrMatrix(text) {
  const raw = Array.from(new TextEncoder().encode(text));
  let ver = null;
  let blocksSpec = null;
  let totalDataCw = 0;

  for (const item of EC_BLOCKS_M) {
    const ccBits = item.ver <= 9 ? 8 : 16;
    const capCw = item.specs.reduce((acc, s) => acc + s[0] * s[2], 0);
    const neededBits = 4 + ccBits + raw.length * 8;
    if (neededBits <= capCw * 8) {
      ver = item.ver;
      blocksSpec = item.specs;
      totalDataCw = capCw;
      break;
    }
  }
  if (!ver) throw new Error("URL QR terlalu panjang (maksimal 213 karakter).");

  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };

  pushBits(0b0100, 4);
  pushBits(raw.length, ver <= 9 ? 8 : 16);
  for (const b of raw) pushBits(b, 8);
  const termLen = Math.min(4, totalDataCw * 8 - bits.length);
  pushBits(0, termLen);
  while (bits.length % 8 !== 0) bits.push(0);

  const codewords = [];
  for (let i = 0; i < bits.length; i += 8) {
    let v = 0;
    for (let j = 0; j < 8; j++) v = (v << 1) | bits[i + j];
    codewords.push(v);
  }
  const padBytes = [0xec, 0x11];
  let pIdx = 0;
  while (codewords.length < totalDataCw) {
    codewords.push(padBytes[pIdx % 2]);
    pIdx++;
  }

  const dataBlocks = [];
  const ecBlocks = [];
  let offset = 0;
  for (const [cnt, totCw, dCw] of blocksSpec) {
    const ecLen = totCw - dCw;
    for (let c = 0; c < cnt; c++) {
      const blk = codewords.slice(offset, offset + dCw);
      offset += dCw;
      dataBlocks.push(blk);
      ecBlocks.push(rsEncode(blk, ecLen));
    }
  }

  const finalCw = [];
  const maxD = Math.max(...dataBlocks.map((b) => b.length));
  for (let i = 0; i < maxD; i++) {
    for (const b of dataBlocks) if (i < b.length) finalCw.push(b[i]);
  }
  const maxE = Math.max(...ecBlocks.map((b) => b.length));
  for (let i = 0; i < maxE; i++) {
    for (const b of ecBlocks) if (i < b.length) finalCw.push(b[i]);
  }

  const size = ver * 4 + 17;
  const modules = Array.from({ length: size }, () => new Array(size).fill(false));
  const isFunc = Array.from({ length: size }, () => new Array(size).fill(false));

  const setFunc = (r, c, val) => {
    if (r >= 0 && r < size && c >= 0 && c < size) {
      modules[r][c] = Boolean(val);
      isFunc[r][c] = true;
    }
  };

  const placeFinder = (r, c) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const rr = r + dr, cc = c + dc;
        if (rr >= 0 && rr < size && cc >= 0 && cc < size) {
          const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
          const onRing = dr === 0 || dr === 6 || dc === 0 || dc === 6;
          const inCore = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
          setFunc(rr, cc, inOuter && (onRing || inCore));
        }
      }
    }
  };

  placeFinder(0, 0);
  placeFinder(0, size - 7);
  placeFinder(size - 7, 0);

  const apos = ALIGN_POS[ver];
  for (const r of apos) {
    for (const c of apos) {
      if (isFunc[r][c]) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          setFunc(r + dr, c + dc, Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0));
        }
      }
    }
  }

  for (let i = 8; i < size - 8; i++) {
    setFunc(6, i, i % 2 === 0);
    setFunc(i, 6, i % 2 === 0);
  }

  setFunc(size - 8, 8, true);
  for (let i = 0; i < 9; i++) {
    if (!isFunc[8][i]) setFunc(8, i, false);
    if (!isFunc[i][8]) setFunc(i, 8, false);
  }
  for (let i = 0; i < 8; i++) {
    setFunc(8, size - 1 - i, false);
    setFunc(size - 1 - i, 8, false);
  }

  if (ver >= 7) {
    const vbits = VERSION_INFO_BITS[ver];
    for (let i = 0; i < 18; i++) {
      const bit = Boolean((vbits >> i) & 1);
      const r = Math.floor(i / 3);
      const c = size - 11 + (i % 3);
      setFunc(r, c, bit);
      setFunc(c, r, bit);
    }
  }

  const allBits = [];
  for (const cw of finalCw) {
    for (let i = 7; i >= 0; i--) allBits.push((cw >> i) & 1);
  }

  let bitIdx = 0;
  let upward = true;
  let col = size - 1;
  while (col > 0) {
    if (col === 6) col--;
    for (let step = 0; step < size; step++) {
      const r = upward ? size - 1 - step : step;
      for (const dc of [0, -1]) {
        const c = col + dc;
        if (!isFunc[r][c]) {
          const bit = bitIdx < allBits.length ? allBits[bitIdx] : 0;
          bitIdx++;
          modules[r][c] = Boolean(bit);
        }
      }
    }
    upward = !upward;
    col -= 2;
  }

  let bestMask = 0;
  let bestScore = Infinity;
  let bestMatrix = null;
  for (let mask = 0; mask < 8; mask++) {
    const candidate = applyMaskAndFormat(modules, isFunc, mask);
    const score = evalPenalty(candidate);
    if (score < bestScore) {
      bestScore = score;
      bestMask = mask;
      bestMatrix = candidate;
    }
  }
  return bestMatrix;
}

export function drawQrToCanvas(canvas, text, options = {}) {
  const matrix = generateQrMatrix(text);
  const n = matrix.length;
  const quiet = options.quietZone ?? 4;
  const sizePx = options.size ?? 320;
  const darkColor = options.darkColor ?? "#0f172a";
  const lightColor = options.lightColor ?? "#ffffff";

  canvas.width = sizePx;
  canvas.height = sizePx;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = lightColor;
  ctx.fillRect(0, 0, sizePx, sizePx);

  const totalModules = n + quiet * 2;
  const cell = sizePx / totalModules;

  ctx.fillStyle = darkColor;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (matrix[r][c]) {
        const x = Math.floor((c + quiet) * cell);
        const y = Math.floor((r + quiet) * cell);
        const w = Math.ceil((c + quiet + 1) * cell) - x;
        const h = Math.ceil((r + quiet + 1) * cell) - y;
        ctx.fillRect(x, y, w, h);
      }
    }
  }
}
