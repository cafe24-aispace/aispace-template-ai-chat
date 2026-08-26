/**
 * 이미지 업로드 — 의존성 0. blog·portfolio 가 쓴다.
 *
 * multipart 파서를 만들지 않는다. 클라이언트가 파일 바이트를 그대로 POST 하고
 * (fetch(url, {body: file})), 여기서는 매직 바이트로 형식을 판정해 저장한다.
 * 확장자·Content-Type 은 사용자가 속일 수 있으니 믿지 않는다 — 앞 바이트만 믿는다.
 *
 * 저장 위치: <데이터 폴더>/uploads/  (store.js 가 고른 곳 — 영속이면 함께 영속)
 * 파일명: 무작위 16자 + 판정된 확장자. 원본 이름은 쓰지 않는다(경로 조작 차단).
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { info } = require('./store');

const MAX_BYTES = 5 * 1024 * 1024;   // 5MB

/* 앞 바이트로 형식 판정 — 여기 없는 형식은 거절한다 */
function sniff(buf) {
  if (buf.length > 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'png';
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf.length > 6 && buf.slice(0, 4).toString('latin1') === 'GIF8') return 'gif';
  if (buf.length > 12 && buf.slice(0, 4).toString('latin1') === 'RIFF'
    && buf.slice(8, 12).toString('latin1') === 'WEBP') return 'webp';
  return null;
}

const MIME = { png: 'image/png', jpg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' };

function dir() {
  const base = info().dir;
  if (!base) return null;
  const d = path.join(base, 'uploads');
  try { fs.mkdirSync(d, { recursive: true }); return d; } catch { return null; }
}

/** 요청 본문을 읽어 저장한다. 서버 라우트에서 await save(req) 로 쓴다. */
function save(req) {
  return new Promise((resolve) => {
    const chunks = []; let n = 0;
    req.on('data', (c) => {
      n += c.length;
      if (n > MAX_BYTES) { req.destroy(); return resolve({ ok: false, error: '파일이 너무 큽니다. 5MB 이하로 올려 주세요.' }); }
      chunks.push(c);
    });
    req.on('end', () => {
      const buf = Buffer.concat(chunks);
      if (!buf.length) return resolve({ ok: false, error: '파일이 비어 있습니다.' });
      const ext = sniff(buf);
      if (!ext) return resolve({ ok: false, error: 'PNG · JPG · GIF · WebP 이미지만 올릴 수 있습니다.' });
      const d = dir();
      if (!d) return resolve({ ok: false, error: '저장 공간을 쓸 수 없습니다.' });
      const name = crypto.randomBytes(8).toString('hex') + '.' + ext;
      try {
        fs.writeFileSync(path.join(d, name), buf);
        return resolve({ ok: true, url: '/uploads/' + name, bytes: buf.length });
      } catch { return resolve({ ok: false, error: '저장하지 못했습니다.' }); }
    });
    req.on('error', () => resolve({ ok: false, error: '업로드가 끊겼습니다.' }));
  });
}

/** GET /uploads/<이름> 서빙. 무작위 이름 + 확장자 형식만 통과시킨다 — 경로 조작이 성립하지 않는다. */
function serve(res, name) {
  if (!/^[0-9a-f]{16}\.(png|jpg|gif|webp)$/.test(String(name || ''))) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('없음');
  }
  const d = dir();
  const f = d && path.join(d, name);
  if (!f || !fs.existsSync(f)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('없음');
  }
  res.writeHead(200, {
    'Content-Type': MIME[name.split('.').pop()],
    'Cache-Control': 'public, max-age=31536000, immutable',
    'X-Content-Type-Options': 'nosniff',
  });
  fs.createReadStream(f).pipe(res);
}

module.exports = { save, serve, sniff, MAX_BYTES };
