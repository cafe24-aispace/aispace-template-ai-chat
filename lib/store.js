/**
 * 데이터를 JSON 파일 하나에 저장한다. 설치할 패키지나 데이터베이스가 없어도 바로 켜진다.
 *
 * 저장 위치는 /app/user_data/<이름>/ 이다. 다시 배포해도 남는 곳이다. 이 폴더가 없으면(내 컴퓨터) ./data 를 쓴다.
 * 쓸 때는 임시 파일에 다 쓴 다음 이름을 바꾼다. 쓰는 도중에 꺼져도 데이터가 반만 남지 않는다.
 *
 * AI SPACE 는 환경변수를 바꾸거나 다시 배포할 때 앱을 다른 실행 계정으로 켤 수 있다. 그래서 만든 파일과 폴더의 주인을
 * 저장 공간(/app/user_data)의 주인과 맞춘다. 데이터 폴더에 파일을 만드는 코드를 더하면 만든 뒤에 adopt(파일)을 부른다.
 */
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

/* 저장 폴더의 이름은 template.json 의 dataId 를 쓴다 */
let TPL_ID = 'app';
try {
  const t = require(path.join(__dirname, '..', 'template.json'));
  TPL_ID = t.dataId || t.id || 'app';
} catch {
  /* 기본값 */
}
const PRIMARY = `/app/user_data/${TPL_ID}`;
const FALLBACK = path.join(__dirname, '..', 'data');

let DIR = null;
let MODE = null;
let cache = null;

/* 둘러보기 전용(DEMO_ONLY=1, lib/tour.js)이면 파일을 읽지도 쓰지도 않는다. 날이 바뀌면 예시를 그날에 맞춰 새로 만든다 */
const DEMO_ONLY = process.env.DEMO_ONLY === '1';
const demoSecret = crypto.randomBytes(32).toString('hex'); /* 예시를 새로 만들어도 로그인 서명값은 비지 않는다 */
const dayOf = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10); /* 한국 날짜 */
function sample() {
  if (!cache || cache.meta.day !== dayOf()) {
    MODE = 'demo';
    cache = require('./seed').buildSeed();
    cache.settings = { ...cache.settings, secret: demoSecret };
    cache.meta = { ...cache.meta, day: dayOf(), boots: 1, seeded: true };
  }
  return cache;
}

/* 새로 만드는 파일과 폴더를 같은 그룹도 쓸 수 있게 한다 */
process.umask(0o002);

/** 파일이나 폴더의 주인을 저장 공간의 주인과 맞춘다. 주인을 바꿀 수 있는 계정(root)으로 켜졌을 때만 한다 */
function adopt(target) {
  if (MODE !== 'user_data' || typeof process.getuid !== 'function' || process.getuid() !== 0) return;
  try {
    const { uid, gid } = fs.statSync(path.dirname(PRIMARY));
    fs.chownSync(target, uid, gid);
  } catch (e) {
    console.error(`[${TPL_ID}] ${target} 의 주인을 맞추지 못했습니다: ${e.message}`);
  }
}

/** 데이터 폴더에 이미 있는 것도 모두 맞춘다 */
function adoptAll(dir) {
  adopt(dir);
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const target = path.join(dir, e.name);
    if (e.isDirectory()) adoptAll(target);
    else if (e.isFile()) adopt(target);
  }
}

function pickDir() {
  for (const [dir, mode] of [
    [PRIMARY, 'user_data'],
    [FALLBACK, 'fallback'],
  ]) {
    try {
      fs.mkdirSync(dir, { recursive: true });
      const probe = path.join(dir, '.writetest');
      fs.writeFileSync(probe, String(Date.now()));
      fs.unlinkSync(probe);
      return [dir, mode];
    } catch (e) {
      /* 전에 저장한 데이터가 있는데 열지 못하는 것이면 멈춘다. 빈 앱으로 켜지면 데이터가 사라진 것처럼 보이고 아무나 관리자가 될 수 있다 */
      if (dir === PRIMARY && fs.existsSync(PRIMARY)) {
        console.error(`[${TPL_ID}] 저장된 데이터를 지키려고 멈춥니다. ${PRIMARY} 에 쓸 수 없습니다: ${e.message}`);
        process.exit(1);
      }
      /* 다음 후보로 */
    }
  }
  return [null, 'memory'];
}

function file() {
  return path.join(DIR, 'data.json');
}

function load() {
  if (DEMO_ONLY) return sample();
  if (cache) return cache;
  if (!DIR) {
    [DIR, MODE] = pickDir();
    if (MODE === 'user_data') adoptAll(DIR);
  }

  if (DIR) {
    try {
      cache = JSON.parse(fs.readFileSync(file(), 'utf8'));
      cache.meta = cache.meta || {};
      cache.meta.boots = (cache.meta.boots || 0) + 1;
      cache.meta.lastBootAt = new Date().toISOString();
      save();
      return cache;
    } catch (e) {
      /* 처음 켠 것이면 예시로 시작한다. 파일이 있는데 읽지 못한 것이면 덮어쓰기 전에 옆에 남겨 둔다 */
      if (e.code !== 'ENOENT') {
        const keep = path.join(DIR, `data.broken-${Date.now()}.json`);
        try {
          fs.copyFileSync(file(), keep);
          adopt(keep);
          console.error(`[${TPL_ID}] 데이터 파일을 읽지 못해 ${keep} 로 남겨 두고 새로 시작합니다: ${e.message}`);
        } catch (x) {
          console.error(`[${TPL_ID}] 데이터 파일을 읽지도 남기지도 못해 멈춥니다: ${e.message}, ${x.message}`);
          process.exit(1);
        }
      }
    }
  }

  const { buildSeed } = require('./seed');
  cache = buildSeed();
  const answered = applyAnswers(cache);
  cache.meta = {
    boots: 1,
    firstBootAt: new Date().toISOString(),
    lastBootAt: new Date().toISOString(),
    seeded: true,
    answered,
  };
  save();
  return cache;
}

/* 배포 도우미로 올리면 문답에서 받은 값이 앱 폴더의 answers.json 에 들어 있다. 처음 켤 때 한 번만 반영한다.
 *
 *   { "values": { "<onboarding key>": "값", ... },
 *     "admin": { "salt": "<hex>", "hash": "<scrypt(비밀번호, salt, 32) hex>" } }
 *
 * 값이 들어갈 자리는 template.json 의 onboarding[].path 다. 없으면 settings.<key>, null 이면 반영하지 않는다.
 * type 이 number 면 숫자로, list 면 쉼표로 나눈 목록으로 바꾼다.
 * 관리자 비밀번호는 원문이 아니라 해시만 받는다. 들어갈 자리는 template.json 의 adminAuth 로 정한다. */
function applyAnswers(seed) {
  let a;
  try {
    a = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'answers.json'), 'utf8'));
  } catch {
    return false;
  }
  let tpl = {};
  try {
    tpl = require(path.join(__dirname, '..', 'template.json'));
  } catch {
    /* template.json 이 없으면 기본 자리에 넣는다 */
  }
  const setPath = (obj, p, v) => {
    const keys = String(p).split('.');
    let o = obj;
    for (const k of keys.slice(0, -1)) {
      if (!o[k] || typeof o[k] !== 'object') o[k] = {};
      o = o[k];
    }
    o[keys[keys.length - 1]] = v;
  };
  const values = (a && typeof a.values === 'object' && a.values) || {};
  for (const q of tpl.onboarding || []) {
    if (!(q.key in values) || q.path === null) continue;
    let v = values[q.key];
    if (v === '' || v == null) continue;
    if (q.type === 'number') {
      v = Number(v);
      if (!Number.isFinite(v)) continue;
    } else if (q.type === 'list')
      v = String(v)
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean);
    else v = String(v).slice(0, 2000);
    setPath(seed, q.path || `settings.${q.key}`, v);
  }
  const ad = a && a.admin;
  if (ad && /^[0-9a-f]{16,128}$/.test(String(ad.salt)) && /^[0-9a-f]{64}$/.test(String(ad.hash))) {
    const auth = tpl.adminAuth || {};
    seed.settings = seed.settings || {};
    if (auth.mode === 'user') {
      const u = (seed.users || [])[auth.index || 0];
      if (u) {
        u.salt = ad.salt;
        u.hash = ad.hash;
      }
    } else {
      seed.settings.admin_pw_salt = ad.salt;
      seed.settings.admin_pw_hash = ad.hash;
    }
    seed.settings.admin_pw_firstshow = '';
  }
  return true;
}

function save() {
  if (!DIR || !cache) return false;
  try {
    const tmp = file() + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(cache));
    adopt(tmp);
    fs.renameSync(tmp, file());
    return true;
  } catch (e) {
    console.error(`[${TPL_ID}] 저장 실패:`, e.message);
    return false;
  }
}

const db = () => load();

function nextId(list) {
  return list.reduce((m, x) => Math.max(m, x.id || 0), 0) + 1;
}

function info() {
  load();
  return {
    dir: DIR,
    mode: MODE,
    persistent: MODE === 'user_data',
    boots: cache?.meta?.boots ?? 0,
    dbEnvDetected: Boolean(process.env.DB_HOST || process.env.DATABASE_URL),
  };
}

module.exports = { db, save, nextId, info, adopt };
