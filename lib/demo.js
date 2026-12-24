/**
 * 관리자를 정하기 전의 예시 화면. 방문자마다 예시 데이터를 따로 떼어 주어 남긴 대화와 고친 내용이 다른 사람에게 보이지 않습니다.
 * 저장하지 않고 메모리에만 두며, 세 시간 동안 쓰지 않으면 버립니다.
 */
const crypto = require('node:crypto');
const { db } = require('./store');

const LIFE = 3 * 3600000;
const MOST = 200;
const boxes = new Map(); /* 쿠키 값마다 { d, at }를 둡니다. */

function sweep() {
  const old = Date.now() - LIFE;
  for (const [key, box] of boxes) if (box.at < old) boxes.delete(key);
  while (boxes.size >= MOST) boxes.delete(boxes.keys().next().value); /* 가장 오래된 것부터 */
}
/** 이 방문자의 예시. 아직 아무것도 하지 않았으면 처음 예시를 그대로 보입니다 */
function look(key) {
  const box = boxes.get(key);
  if (!box || box.at < Date.now() - LIFE) return db();
  box.at = Date.now();
  boxes.delete(key);
  boxes.set(key, box);
  return box.d;
}
/** 무언가를 바꾸려 할 때 이 방문자의 몫을 떼어 줍니다. 쿠키로 심을 값도 함께 돌려줍니다 */
function open(key) {
  const d = look(key);
  if (d !== db()) return { d, key };
  sweep();
  const fresh = crypto.randomBytes(16).toString('hex');
  const { settings, privacy, meta, ...rest } = db();
  boxes.set(fresh, { d: structuredClone(rest), at: Date.now() });
  return { d: boxes.get(fresh).d, key: fresh };
}
const clear = () => boxes.clear();

module.exports = { look, open, clear };
