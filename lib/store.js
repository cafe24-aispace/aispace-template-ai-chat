/**
 * 파일 기반 JSON 스토어.
 *
 * 왜 DB 드라이버를 쓰지 않는가 —
 *   T7(빌드 1회 성공)을 지키기 위해서다. 무료 플랜은 빌드가 하루 5회뿐이라
 *   npm install 실패가 곧 체험 소진이 된다. v1은 의존성 0으로 확실히 뜨게 하고,
 *   DB 전환은 데이터가 쌓인 뒤 변형 단계에서 한다(README 참조).
 *
 * 저장 위치 우선순위: /app/user_data (영속) → ./data (폴백)
 * 쓰기는 임시파일 → rename 으로 원자적으로 처리한다.
 */
const fs = require('node:fs');
const path = require('node:path');

/* 저장 폴더는 카트리지 id 를 따른다 — 템플릿마다 격리된다 */
let TPL_ID = 'app';
try { TPL_ID = require(path.join(__dirname, '..', 'template.json')).id || 'app'; } catch { /* 기본값 */ }
const PRIMARY = `/app/user_data/${TPL_ID}`;
const FALLBACK = path.join(__dirname, '..', 'data');

let DIR = null;
let MODE = null;
let cache = null;

function pickDir() {
  for (const [dir, mode] of [[PRIMARY, 'user_data'], [FALLBACK, 'fallback']]) {
    try {
      fs.mkdirSync(dir, { recursive: true });
      const probe = path.join(dir, '.writetest');
      fs.writeFileSync(probe, String(Date.now()));
      fs.unlinkSync(probe);
      return [dir, mode];
    } catch { /* 다음 후보로 */ }
  }
  return [null, 'memory'];
}

function file() {
  return path.join(DIR, 'data.json');
}

function load() {
  if (cache) return cache;
  if (!DIR) [DIR, MODE] = pickDir();

  if (DIR) {
    try {
      cache = JSON.parse(fs.readFileSync(file(), 'utf8'));
      cache.meta = cache.meta || {};
      cache.meta.boots = (cache.meta.boots || 0) + 1;
      cache.meta.lastBootAt = new Date().toISOString();
      save();
      return cache;
    } catch { /* 최초 기동 또는 손상 → 시드 */ }
  }

  const { buildSeed } = require('./seed');
  cache = buildSeed();
  cache.meta = { boots: 1, firstBootAt: new Date().toISOString(), lastBootAt: new Date().toISOString(), seeded: true };
  save();
  return cache;
}

function save() {
  if (!DIR || !cache) return false;
  try {
    const tmp = file() + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(cache, null, 2));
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

module.exports = { db, save, nextId, info };
