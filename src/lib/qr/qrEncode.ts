/**
 * Byte-mode QR encoder (ECC M, versions 1–15) for authenticator otpauth URIs.
 * No network calls and no extra package: enrolment must work offline in the console.
 */

const ECC_M = 0;

type BlockPlan = { eccPerBlock: number; groups: Array<{ count: number; dataCodewords: number }> };

const ECC_M_PLAN: BlockPlan[] = [
  { eccPerBlock: 0, groups: [] },
  { eccPerBlock: 10, groups: [{ count: 1, dataCodewords: 16 }] },
  { eccPerBlock: 16, groups: [{ count: 1, dataCodewords: 28 }] },
  { eccPerBlock: 26, groups: [{ count: 1, dataCodewords: 44 }] },
  { eccPerBlock: 18, groups: [{ count: 2, dataCodewords: 32 }] },
  { eccPerBlock: 24, groups: [{ count: 2, dataCodewords: 43 }] },
  { eccPerBlock: 16, groups: [{ count: 4, dataCodewords: 27 }] },
  { eccPerBlock: 18, groups: [{ count: 4, dataCodewords: 31 }] },
  { eccPerBlock: 22, groups: [{ count: 2, dataCodewords: 38 }, { count: 2, dataCodewords: 39 }] },
  { eccPerBlock: 22, groups: [{ count: 3, dataCodewords: 36 }, { count: 2, dataCodewords: 37 }] },
  { eccPerBlock: 26, groups: [{ count: 4, dataCodewords: 43 }, { count: 1, dataCodewords: 44 }] },
  { eccPerBlock: 30, groups: [{ count: 1, dataCodewords: 50 }, { count: 4, dataCodewords: 51 }] },
  { eccPerBlock: 22, groups: [{ count: 6, dataCodewords: 36 }, { count: 2, dataCodewords: 37 }] },
  { eccPerBlock: 22, groups: [{ count: 8, dataCodewords: 37 }, { count: 1, dataCodewords: 38 }] },
  { eccPerBlock: 24, groups: [{ count: 4, dataCodewords: 40 }, { count: 5, dataCodewords: 41 }] },
  { eccPerBlock: 24, groups: [{ count: 5, dataCodewords: 41 }, { count: 5, dataCodewords: 42 }] },
];

const ALIGNMENT = [
  [],
  [],
  [6, 18],
  [6, 22],
  [6, 26],
  [6, 30],
  [6, 34],
  [6, 22, 38],
  [6, 24, 42],
  [6, 26, 46],
  [6, 28, 50],
  [6, 30, 54],
  [6, 32, 58],
  [6, 34, 62],
  [6, 26, 46, 66],
  [6, 26, 48, 70],
];

const REMAINDER_BITS = [0, 0, 7, 7, 7, 7, 7, 0, 0, 0, 0, 0, 0, 0, 3, 3];

const VERSION_INFO = [
  0, 0, 0, 0, 0, 0, 0, 0x07c94, 0x085bc, 0x09a99, 0x0a4d3, 0x0bbf6, 0x0c762, 0x0d847, 0x0e60d,
  0x0f928,
];

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGenerator(degree: number): number[] {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], GF_EXP[i]);
    }
    poly = next;
  }
  return poly;
}

function rsEncode(data: number[], eccLen: number): number[] {
  const gen = rsGenerator(eccLen);
  const ecc = new Array(eccLen).fill(0);
  for (const byte of data) {
    const factor = byte ^ ecc[0];
    ecc.shift();
    ecc.push(0);
    if (factor === 0) continue;
    for (let i = 0; i < eccLen; i++) ecc[i] ^= gfMul(gen[i + 1], factor);
  }
  return ecc;
}

function dataCapacity(version: number): number {
  return ECC_M_PLAN[version].groups.reduce((sum, g) => sum + g.count * g.dataCodewords, 0);
}

function chooseVersion(byteLen: number): number {
  for (let version = 1; version <= 15; version++) {
    const countBits = version < 10 ? 8 : 16;
    const needed = 4 + countBits + byteLen * 8 + 4;
    if (needed <= dataCapacity(version) * 8) return version;
  }
  throw new Error("Authenticator setup URI is too long for a QR code");
}

function encodeData(bytes: Uint8Array, version: number): number[] {
  const bits: number[] = [];
  const push = (value: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((value >>> i) & 1);
  };
  push(0b0100, 4);
  push(bytes.length, version < 10 ? 8 : 16);
  for (const b of bytes) push(b, 8);
  const capacityBits = dataCapacity(version) * 8;
  const terminator = Math.min(4, capacityBits - bits.length);
  push(0, terminator);
  while (bits.length % 8 !== 0) bits.push(0);
  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let value = 0;
    for (let j = 0; j < 8; j++) value = (value << 1) | bits[i + j];
    data.push(value);
  }
  const pad = [0xec, 0x11];
  let padIndex = 0;
  while (data.length < dataCapacity(version)) {
    data.push(pad[padIndex % 2]);
    padIndex += 1;
  }
  return data;
}

function interleave(data: number[], version: number): number[] {
  const plan = ECC_M_PLAN[version];
  const blocks: number[][] = [];
  const eccBlocks: number[][] = [];
  let offset = 0;
  for (const group of plan.groups) {
    for (let i = 0; i < group.count; i++) {
      const block = data.slice(offset, offset + group.dataCodewords);
      offset += group.dataCodewords;
      blocks.push(block);
      eccBlocks.push(rsEncode(block, plan.eccPerBlock));
    }
  }
  const out: number[] = [];
  const maxData = Math.max(...blocks.map((b) => b.length));
  for (let i = 0; i < maxData; i++) {
    for (const block of blocks) if (i < block.length) out.push(block[i]);
  }
  for (let i = 0; i < plan.eccPerBlock; i++) {
    for (const block of eccBlocks) out.push(block[i]);
  }
  return out;
}

function sizeFor(version: number): number {
  return 21 + 4 * (version - 1);
}

function inFinder(row: number, col: number, size: number): boolean {
  return (
    (row < 9 && col < 9) ||
    (row < 9 && col >= size - 8) ||
    (row >= size - 8 && col < 9)
  );
}

function drawFinder(modules: boolean[][], reserved: boolean[][], row: number, col: number) {
  for (let r = -1; r <= 7; r++) {
    for (let c = -1; c <= 7; c++) {
      const rr = row + r;
      const cc = col + c;
      if (rr < 0 || cc < 0 || rr >= modules.length || cc >= modules.length) continue;
      const dark =
        r >= 0 &&
        r <= 6 &&
        c >= 0 &&
        c <= 6 &&
        (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
      modules[rr][cc] = dark;
      reserved[rr][cc] = true;
    }
  }
}

function drawAlignment(modules: boolean[][], reserved: boolean[][], version: number) {
  const positions = ALIGNMENT[version];
  const size = modules.length;
  for (const row of positions) {
    for (const col of positions) {
      if (inFinder(row, col, size)) continue;
      for (let r = -2; r <= 2; r++) {
        for (let c = -2; c <= 2; c++) {
          modules[row + r][col + c] = Math.max(Math.abs(r), Math.abs(c)) !== 1;
          reserved[row + r][col + c] = true;
        }
      }
    }
  }
}

function reserveFormat(reserved: boolean[][]) {
  const size = reserved.length;
  for (let i = 0; i < 9; i++) {
    reserved[8][i] = true;
    reserved[i][8] = true;
  }
  for (let i = 0; i < 8; i++) {
    reserved[8][size - 1 - i] = true;
    reserved[size - 1 - i][8] = true;
  }
}

function drawVersion(modules: boolean[][], reserved: boolean[][], version: number) {
  if (version < 7) return;
  const bits = VERSION_INFO[version];
  const size = modules.length;
  for (let i = 0; i < 18; i++) {
    const dark = ((bits >>> i) & 1) === 1;
    const row = Math.floor(i / 3);
    const col = i % 3;
    modules[row][size - 11 + col] = dark;
    reserved[row][size - 11 + col] = true;
    modules[size - 11 + col][row] = dark;
    reserved[size - 11 + col][row] = true;
  }
}

function drawTiming(modules: boolean[][], reserved: boolean[][]) {
  const size = modules.length;
  for (let i = 8; i < size - 8; i++) {
    const dark = i % 2 === 0;
    if (!reserved[6][i]) {
      modules[6][i] = dark;
      reserved[6][i] = true;
    }
    if (!reserved[i][6]) {
      modules[i][6] = dark;
      reserved[i][6] = true;
    }
  }
}

function maskBit(mask: number, row: number, col: number): boolean {
  switch (mask) {
    case 0:
      return (row + col) % 2 === 0;
    case 1:
      return row % 2 === 0;
    case 2:
      return col % 3 === 0;
    case 3:
      return (row + col) % 3 === 0;
    case 4:
      return (Math.floor(row / 2) + Math.floor(col / 3)) % 2 === 0;
    case 5:
      return ((row * col) % 2) + ((row * col) % 3) === 0;
    case 6:
      return (((row * col) % 2) + ((row * col) % 3)) % 2 === 0;
    default:
      return (((row + col) % 2) + ((row * col) % 3)) % 2 === 0;
  }
}

function placeData(modules: boolean[][], reserved: boolean[][], codewords: number[], version: number) {
  const size = modules.length;
  const bits: number[] = [];
  for (const byte of codewords) {
    for (let i = 7; i >= 0; i--) bits.push((byte >>> i) & 1);
  }
  for (let i = 0; i < REMAINDER_BITS[version]; i++) bits.push(0);
  let bitIndex = 0;
  let upward = true;
  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col -= 1;
    for (let i = 0; i < size; i++) {
      const row = upward ? size - 1 - i : i;
      for (const c of [col, col - 1]) {
        if (reserved[row][c]) continue;
        modules[row][c] = bitIndex < bits.length ? bits[bitIndex] === 1 : false;
        bitIndex += 1;
      }
    }
    upward = !upward;
  }
}

function bchDigit(value: number): number {
  let digit = 0;
  let n = value;
  while (n !== 0) {
    digit += 1;
    n >>>= 1;
  }
  return digit;
}

function formatBits(mask: number): number {
  const data = (ECC_M << 3) | mask;
  let d = data << 10;
  while (bchDigit(d) - bchDigit(0x537) >= 0) {
    d ^= 0x537 << (bchDigit(d) - bchDigit(0x537));
  }
  return ((data << 10) | d) ^ 0x5412;
}

function drawFormat(modules: boolean[][], mask: number) {
  const size = modules.length;
  const bits = formatBits(mask);
  const get = (i: number) => ((bits >>> i) & 1) === 1;
  for (let i = 0; i < 15; i++) {
    const dark = get(i);
    if (i < 6) modules[i][8] = dark;
    else if (i < 8) modules[i + 1][8] = dark;
    else modules[size - 15 + i][8] = dark;
  }
  for (let i = 0; i < 15; i++) {
    const dark = get(i);
    if (i < 8) modules[8][size - i - 1] = dark;
    else if (i < 9) modules[8][15 - i - 1 + 1] = dark;
    else modules[8][15 - i - 1] = dark;
  }
  modules[size - 8][8] = true;
}

function penalty(modules: boolean[][]): number {
  const size = modules.length;
  let score = 0;
  const runScore = (line: boolean[]) => {
    let run = 1;
    for (let i = 1; i < line.length; i++) {
      if (line[i] === line[i - 1]) run += 1;
      else {
        if (run >= 5) score += 3 + (run - 5);
        run = 1;
      }
    }
    if (run >= 5) score += 3 + (run - 5);
  };
  for (let r = 0; r < size; r++) runScore(modules[r]);
  for (let c = 0; c < size; c++) runScore(modules.map((row) => row[c]));
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      const v = modules[r][c];
      if (v === modules[r][c + 1] && v === modules[r + 1][c] && v === modules[r + 1][c + 1]) score += 3;
    }
  }
  const finder = [true, false, true, true, true, false, true, false, false, false, false];
  const finderRev = [...finder].reverse();
  const match = (line: boolean[], pattern: boolean[], start: number) =>
    pattern.every((bit, i) => line[start + i] === bit);
  for (let r = 0; r < size; r++) {
    for (let c = 0; c <= size - 11; c++) {
      if (match(modules[r], finder, c) || match(modules[r], finderRev, c)) score += 40;
    }
  }
  for (let c = 0; c < size; c++) {
    const col = modules.map((row) => row[c]);
    for (let r = 0; r <= size - 11; r++) {
      if (match(col, finder, r) || match(col, finderRev, r)) score += 40;
    }
  }
  let dark = 0;
  for (const row of modules) for (const cell of row) if (cell) dark += 1;
  const percent = (dark * 100) / (size * size);
  score += Math.floor(Math.abs(percent - 50) / 5) * 10;
  return score;
}

function clone(modules: boolean[][]): boolean[][] {
  return modules.map((row) => row.slice());
}

/** Returns a square matrix of dark modules (`true`) including the quiet zone-free symbol. */
export function encodeQrModules(text: string): boolean[][] {
  const bytes = new TextEncoder().encode(text);
  const version = chooseVersion(bytes.length);
  const size = sizeFor(version);
  const modules = Array.from({ length: size }, () => Array<boolean>(size).fill(false));
  const reserved = Array.from({ length: size }, () => Array<boolean>(size).fill(false));

  drawFinder(modules, reserved, 0, 0);
  drawFinder(modules, reserved, 0, size - 7);
  drawFinder(modules, reserved, size - 7, 0);
  drawAlignment(modules, reserved, version);
  drawTiming(modules, reserved);
  reserveFormat(reserved);
  reserved[size - 8][8] = true;
  modules[size - 8][8] = true;
  drawVersion(modules, reserved, version);

  const codewords = interleave(encodeData(bytes, version), version);
  placeData(modules, reserved, codewords, version);

  let best: boolean[][] | null = null;
  let bestScore = Number.POSITIVE_INFINITY;
  for (let mask = 0; mask < 8; mask++) {
    const candidate = clone(modules);
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!reserved[r][c] && maskBit(mask, r, c)) candidate[r][c] = !candidate[r][c];
      }
    }
    drawFormat(candidate, mask);
    const score = penalty(candidate);
    if (score < bestScore) {
      bestScore = score;
      best = candidate;
    }
  }
  return best ?? modules;
}

export function qrSvgPath(modules: boolean[][], quiet = 4): { size: number; path: string } {
  const dim = modules.length + quiet * 2;
  const parts: string[] = [];
  for (let r = 0; r < modules.length; r++) {
    for (let c = 0; c < modules[r].length; c++) {
      if (modules[r][c]) parts.push(`M${c + quiet} ${r + quiet}h1v1h-1z`);
    }
  }
  return { size: dim, path: parts.join("") };
}
