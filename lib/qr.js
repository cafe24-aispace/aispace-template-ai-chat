/**
 * QR 코드 만들기. 바깥 서비스나 패키지 없이 SVG 를 돌려준다.
 * 바이트 모드, 오류 복원 M, 판 1~10(최대 213바이트) 까지 쓴다. 주소 하나를 담기에 충분하다.
 */
const EC = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26]; /* 덩어리마다 붙는 복원 글자 수 */
const BL = [
  0,
  [[1, 16]],
  [[1, 28]],
  [[1, 44]],
  [[2, 32]],
  [[2, 43]],
  [[4, 27]],
  [[4, 31]],
  [
    [2, 38],
    [2, 39],
  ],
  [
    [3, 36],
    [2, 37],
  ],
  [
    [4, 43],
    [1, 44],
  ],
];
const AL = [0, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
const EXP = [];
const LOG = [];
for (let i = 0, x = 1; i < 255; i++) {
  EXP[i] = x;
  LOG[x] = i;
  x <<= 1;
  if (x & 256) x ^= 285;
}
const mul = (a, b) => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0);

function remainder(data, n) {
  let g = [1];
  for (let i = 0; i < n; i++) {
    const t = new Array(g.length + 1).fill(0);
    g.forEach((c, k) => {
      t[k] ^= c;
      t[k + 1] ^= mul(c, EXP[i]);
    });
    g = t;
  }
  const r = data.concat(new Array(n).fill(0));
  for (let i = 0; i < data.length; i++) {
    const c = r[i];
    if (c)
      g.forEach((v, k) => {
        r[i + k] ^= mul(v, c);
      });
  }
  return r.slice(data.length);
}
function codewords(bytes, v) {
  const cap = BL[v].reduce((a, [n, k]) => a + n * k, 0);
  const bits = [];
  const put = (val, n) => {
    for (let i = n - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };
  put(4, 4);
  put(bytes.length, v < 10 ? 8 : 16);
  bytes.forEach((b) => put(b, 8));
  put(0, Math.min(4, cap * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  const all = [];
  for (let i = 0; i < bits.length; i += 8) all.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  for (let p = 0; all.length < cap; p++) all.push(p % 2 ? 17 : 236);
  const blocks = [];
  let at = 0;
  BL[v].forEach(([n, k]) => {
    for (let i = 0; i < n; i++) {
      const d = all.slice(at, at + k);
      at += k;
      blocks.push([d, remainder(d, EC[v])]);
    }
  });
  const out = [];
  const long = Math.max(...blocks.map(([d]) => d.length));
  for (let i = 0; i < long; i++)
    blocks.forEach(([d]) => {
      if (i < d.length) out.push(d[i]);
    });
  for (let i = 0; i < EC[v]; i++) blocks.forEach(([, e]) => out.push(e[i]));
  return out;
}
const MASK = [
  (r, c) => (r + c) % 2,
  (r) => r % 2,
  (r, c) => c % 3,
  (r, c) => (r + c) % 3,
  (r, c) => ((r >> 1) + Math.floor(c / 3)) % 2,
  (r, c) => ((r * c) % 2) + ((r * c) % 3),
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2,
  (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2,
];
const bch = (val, poly, shift) => {
  let d = val << shift;
  const len = poly.toString(2).length;
  while (d.toString(2).length >= len && d) d ^= poly << (d.toString(2).length - len);
  return (val << shift) | d;
};

function draw(data, v, mask) {
  const n = v * 4 + 17;
  const m = Array.from({ length: n }, () => new Array(n).fill(null));
  const finder = (r, c) => {
    for (let i = -1; i < 8; i++)
      for (let k = -1; k < 8; k++)
        if (m[r + i] && c + k >= 0 && c + k < n)
          m[r + i][c + k] =
            (i >= 0 && i < 7 && (k === 0 || k === 6)) ||
            (k >= 0 && k < 7 && (i === 0 || i === 6)) ||
            (i > 1 && i < 5 && k > 1 && k < 5)
              ? 1
              : 0;
  };
  finder(0, 0);
  finder(0, n - 7);
  finder(n - 7, 0);
  AL[v].forEach((r) =>
    AL[v].forEach((c) => {
      if (m[r][c] !== null) return;
      for (let i = -2; i < 3; i++)
        for (let k = -2; k < 3; k++) m[r + i][c + k] = Math.max(Math.abs(i), Math.abs(k)) === 1 ? 0 : 1;
    }),
  );
  for (let i = 8; i < n - 8; i++) {
    if (m[6][i] === null) m[6][i] = i % 2 ? 0 : 1;
    if (m[i][6] === null) m[i][6] = i % 2 ? 0 : 1;
  }
  const f = bch(mask, 0x537, 10) ^ 0x5412; /* 오류 복원 M 의 값은 00 이라 마스크 번호만 남는다 */
  for (let i = 0; i < 15; i++) {
    const b = (f >> i) & 1;
    m[i < 6 ? i : i < 8 ? i + 1 : n - 15 + i][8] = b;
    m[8][i < 8 ? n - 1 - i : i < 9 ? 7 : 14 - i] = b;
  }
  m[n - 8][8] = 1;
  if (v > 6) {
    const t = bch(v, 0x1f25, 12);
    for (let i = 0; i < 18; i++) {
      const b = (t >> i) & 1;
      const a = Math.floor(i / 3);
      const c = (i % 3) + n - 11;
      m[a][c] = b;
      m[c][a] = b;
    }
  }
  let k = 0;
  let up = true;
  for (let c = n - 1; c > 0; c -= 2) {
    if (c === 6) c--;
    for (let i = 0; i < n; i++) {
      const r = up ? n - 1 - i : i;
      for (const x of [c, c - 1])
        if (m[r][x] === null) {
          m[r][x] = (((data[k >> 3] || 0) >> (7 - (k & 7))) & 1) ^ (MASK[mask](r, x) ? 0 : 1);
          k++;
        }
    }
    up = !up;
  }
  return m;
}
function penalty(m) {
  const n = m.length;
  let p = 0;
  let dark = 0;
  for (const get of [(a, b) => m[a][b], (a, b) => m[b][a]])
    for (let a = 0; a < n; a++) {
      let run = 1;
      let line = '';
      for (let b = 0; b < n; b++) {
        line += get(a, b);
        if (b && get(a, b) === get(a, b - 1)) {
          run++;
          if (run === 5) p += 3;
          else if (run > 5) p++;
        } else run = 1;
      }
      for (const pat of ['10111010000', '00001011101'])
        for (let i = line.indexOf(pat); i >= 0; i = line.indexOf(pat, i + 1)) p += 40;
    }
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++) {
      dark += m[r][c];
      if (r && c && m[r][c] === m[r - 1][c] && m[r][c] === m[r][c - 1] && m[r][c] === m[r - 1][c - 1]) p += 3;
    }
  return p + Math.floor(Math.abs((dark * 20) / (n * n) - 10)) * 10;
}
function matrix(text) {
  const bytes = [...Buffer.from(String(text), 'utf8')];
  const v = BL.findIndex((b, i) => i && b.reduce((a, [n, k]) => a + n * k, 0) >= bytes.length + (i < 10 ? 2 : 3));
  if (v < 1) return null;
  const data = codewords(bytes, v);
  return MASK.map((_, i) => draw(data, v, i)).reduce((a, b) => (penalty(b) < penalty(a) ? b : a));
}
/** 글자를 담은 QR 그림. 너무 길면 빈 글 */
function svg(text, label = 'QR 코드') {
  const m = matrix(text);
  if (!m) return '';
  const n = m.length + 8;
  let d = '';
  m.forEach((row, r) => {
    for (let c = 0; c < row.length; c++)
      if (row[c]) {
        let w = 1;
        while (row[c + w]) w++;
        d += `M${c + 4} ${r + 4}h${w}v1h-${w}z`;
        c += w;
      }
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" role="img" aria-label="${label}" shape-rendering="crispEdges"><rect width="${n}" height="${n}" fill="#fff"/><path d="${d}" fill="#111"/></svg>`;
}
module.exports = { svg, matrix };
