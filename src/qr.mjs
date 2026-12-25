const VERSION = 4;
const SIZE = 17 + VERSION * 4;
const DATA_CODEWORDS = 80;
const ECC_CODEWORDS = 20;

function multiply(a, b) {
  let value = 0;
  for (let i = 7; i >= 0; i -= 1) {
    value = (value << 1) ^ ((value >>> 7) * 0x11d);
    value ^= ((b >>> i) & 1) * a;
  }
  return value;
}

function reedSolomon(data) {
  let generator = [1];
  let root = 1;
  for (let i = 0; i < ECC_CODEWORDS; i += 1) {
    const next = new Array(generator.length + 1).fill(0);
    for (let j = 0; j < generator.length; j += 1) {
      next[j] ^= generator[j];
      next[j + 1] ^= multiply(generator[j], root);
    }
    generator = next;
    root = multiply(root, 2);
  }
  const work = [...data, ...new Array(ECC_CODEWORDS).fill(0)];
  for (let i = 0; i < data.length; i += 1) {
    const factor = work[i];
    if (factor) for (let j = 0; j < generator.length; j += 1) work[i + j] ^= multiply(generator[j], factor);
  }
  return work.slice(data.length);
}

function codewordsFor(text) {
  const bytes = [...new TextEncoder().encode(text)];
  if (bytes.length > 78) throw new Error('The configured café address is too long for this QR code. Keep SITE_URL under 70 characters.');
  const bits = [];
  const pushBits = (value, count) => {
    for (let i = count - 1; i >= 0; i -= 1) bits.push((value >>> i) & 1);
  };
  pushBits(0b0100, 4);
  pushBits(bytes.length, 8);
  for (const byte of bytes) pushBits(byte, 8);
  for (let i = 0; i < Math.min(4, DATA_CODEWORDS * 8 - bits.length); i += 1) bits.push(0);
  while (bits.length % 8) bits.push(0);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((value, bit) => (value << 1) | bit, 0));
  for (let pad = 0; data.length < DATA_CODEWORDS; pad += 1) data.push(pad % 2 ? 0x11 : 0xec);
  return [...data, ...reedSolomon(data)];
}

function formatBits(mask) {
  const value = (0b01 << 3) | mask;
  let remainder = value << 10;
  for (let bit = 14; bit >= 10; bit -= 1) if ((remainder >>> bit) & 1) remainder ^= 0x537 << (bit - 10);
  return ((value << 10) | remainder) ^ 0x5412;
}

const maskAt = (mask, x, y) => {
  switch (mask) {
    case 0: return (x + y) % 2 === 0;
    case 1: return y % 2 === 0;
    case 2: return x % 3 === 0;
    case 3: return (x + y) % 3 === 0;
    case 4: return (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0;
    case 5: return (x * y) % 2 + (x * y) % 3 === 0;
    case 6: return ((x * y) % 2 + (x * y) % 3) % 2 === 0;
    case 7: return ((x + y) % 2 + (x * y) % 3) % 2 === 0;
    default: return false;
  }
};

function buildMatrix(codewords, mask) {
  const matrix = Array.from({ length: SIZE }, () => new Array(SIZE).fill(false));
  const reserved = Array.from({ length: SIZE }, () => new Array(SIZE).fill(false));
  const setFunction = (x, y, dark) => {
    if (x >= 0 && x < SIZE && y >= 0 && y < SIZE) {
      matrix[y][x] = dark;
      reserved[y][x] = true;
    }
  };
  const finder = (cx, cy) => {
    for (let dy = -4; dy <= 4; dy += 1) for (let dx = -4; dx <= 4; dx += 1) {
      const distance = Math.max(Math.abs(dx), Math.abs(dy));
      setFunction(cx + dx, cy + dy, distance !== 2 && distance !== 4);
    }
  };
  finder(3, 3); finder(SIZE - 4, 3); finder(3, SIZE - 4);
  for (let i = 8; i < SIZE - 8; i += 1) {
    setFunction(i, 6, i % 2 === 0);
    setFunction(6, i, i % 2 === 0);
  }
  for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) {
    setFunction(SIZE - 7 + dx, SIZE - 7 + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }
  const format = formatBits(mask);
  for (let i = 0; i <= 5; i += 1) setFunction(8, i, ((format >>> i) & 1) !== 0);
  setFunction(8, 7, ((format >>> 6) & 1) !== 0);
  setFunction(8, 8, ((format >>> 7) & 1) !== 0);
  setFunction(7, 8, ((format >>> 8) & 1) !== 0);
  for (let i = 9; i < 15; i += 1) setFunction(14 - i, 8, ((format >>> i) & 1) !== 0);
  for (let i = 0; i < 8; i += 1) setFunction(SIZE - 1 - i, 8, ((format >>> i) & 1) !== 0);
  for (let i = 8; i < 15; i += 1) setFunction(8, SIZE - 15 + i, ((format >>> i) & 1) !== 0);
  setFunction(8, SIZE - 8, true);

  const dataBits = codewords.flatMap(byte => Array.from({ length: 8 }, (_, i) => (byte >>> (7 - i)) & 1));
  let bitIndex = 0;
  for (let right = SIZE - 1; right >= 1; right -= 2) {
    if (right === 6) right -= 1;
    const upward = ((right + 1) & 2) === 0;
    for (let vertical = 0; vertical < SIZE; vertical += 1) {
      const y = upward ? SIZE - 1 - vertical : vertical;
      for (let offset = 0; offset < 2; offset += 1) {
        const x = right - offset;
        if (reserved[y][x]) continue;
        let dark = dataBits[bitIndex] === 1;
        bitIndex += 1;
        if (maskAt(mask, x, y)) dark = !dark;
        matrix[y][x] = dark;
      }
    }
  }
  return matrix;
}

function penalty(matrix) {
  let score = 0;
  const addRuns = line => {
    let runColor = line[0]; let runLength = 1;
    for (let i = 1; i <= line.length; i += 1) {
      if (i < line.length && line[i] === runColor) runLength += 1;
      else {
        if (runLength >= 5) score += runLength - 2;
        runColor = line[i]; runLength = 1;
      }
    }
    const pattern = line.map(bit => bit ? '1' : '0').join('');
    for (let i = 0; i <= pattern.length - 11; i += 1) {
      const window = pattern.slice(i, i + 11);
      if (window === '00001011101' || window === '10111010000') score += 40;
    }
  };
  for (let y = 0; y < SIZE; y += 1) addRuns(matrix[y]);
  for (let x = 0; x < SIZE; x += 1) addRuns(matrix.map(row => row[x]));
  for (let y = 0; y < SIZE - 1; y += 1) for (let x = 0; x < SIZE - 1; x += 1) {
    const cell = matrix[y][x];
    if (matrix[y][x + 1] === cell && matrix[y + 1][x] === cell && matrix[y + 1][x + 1] === cell) score += 3;
  }
  let dark = 0;
  for (const row of matrix) for (const cell of row) if (cell) dark += 1;
  score += Math.floor(Math.abs((dark * 100 / (SIZE * SIZE)) - 50) / 5) * 10;
  return score;
}

function escapeXml(text) {
  return text.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[char]);
}

export function makeQrSvg(text, tableId) {
  const codewords = codewordsFor(text);
  let best = null;
  for (let mask = 0; mask < 8; mask += 1) {
    const candidate = buildMatrix(codewords, mask);
    const score = penalty(candidate);
    if (!best || score < best.score) best = { matrix: candidate, score };
  }
  const paths = [];
  for (let y = 0; y < SIZE; y += 1) for (let x = 0; x < SIZE; x += 1) {
    if (best.matrix[y][x]) paths.push(`M${x + 4} ${y + 4}h1v1h-1z`);
  }
  const title = `Morrow Café Table ${tableId} QR code`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="328" height="378" viewBox="0 0 41 48" role="img" aria-labelledby="title desc" shape-rendering="crispEdges"><title id="title">${escapeXml(title)}</title><desc id="desc">Scan to open ${escapeXml(text)}.</desc><rect width="41" height="48" rx="2" fill="#fffdf8"/><path fill="#2f241f" d="${paths.join('')}"/><text x="20.5" y="44" text-anchor="middle" fill="#403029" font-family="Arial,sans-serif" font-size="2.3" font-weight="700" letter-spacing=".12">TABLE 0${tableId} · MORROW CAFÉ</text></svg>`;
}
