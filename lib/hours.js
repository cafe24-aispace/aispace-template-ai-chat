/** 상담 시간. 요일마다 정한 시간과 쉬는 날을 보고 지금 상담 시간인지, 아니면 언제 다시 시작하는지 알려 줍니다. 모두 한국 시각입니다 */
const DAYS = ['일', '월', '화', '수', '목', '금', '토'];
const DAY = 86400000;

/** 한국 시각으로 나눈 날짜, 요일, 시각 */
function kst(t = Date.now()) {
  const iso = new Date(t + 9 * 3600000).toISOString();
  return { date: iso.slice(0, 10), time: iso.slice(11, 16), dow: new Date(t + 9 * 3600000).getUTCDay() };
}
const today = () => kst().date;

/** 그날의 상담 시간. 쉬는 날이면 null */
function dayOf(org, t) {
  const { date, dow } = kst(t);
  const h = (org.hours || [])[dow];
  return !h || (org.off || []).includes(date) ? null : { from: h[0], to: h[1] };
}

/** { open: 지금 상담 시간인가, text: 손님에게 보일 한 줄, next: 다음에 시작하는 때 } */
function status(org, t = Date.now()) {
  const now = kst(t);
  const day = dayOf(org, t);
  if (day && now.time >= day.from && now.time < day.to)
    return { open: true, until: day.to, next: '', text: `상담 시간 ${day.from} ~ ${day.to}` };
  for (let i = 0; i < 15; i++) {
    const d = dayOf(org, t + i * DAY);
    if (!d || (i === 0 && now.time >= d.from)) continue;
    const { date, dow } = kst(t + i * DAY);
    const when =
      i === 0
        ? '오늘'
        : i === 1
          ? '내일'
          : i < 7
            ? `${DAYS[dow]}요일`
            : `${Number(date.slice(5, 7))}월 ${Number(date.slice(8))}일`;
    return {
      open: false,
      until: '',
      next: `${when} ${d.from}`,
      text: `지금은 상담 시간이 아닙니다. ${when} ${d.from}에 시작합니다`,
    };
  }
  return { open: false, until: '', next: '', text: '' };
}

/** "월~금 10:00 ~ 17:00, 토일 쉼"처럼 한 주를 줄여 적습니다 */
function week(org) {
  const order = [1, 2, 3, 4, 5, 6, 0];
  const name = (i) => {
    const h = (org.hours || [])[i];
    return h ? `${h[0]} ~ ${h[1]}` : '쉼';
  };
  const runs = [];
  for (const i of order) {
    const last = runs[runs.length - 1];
    if (last && last.v === name(i)) last.d.push(i);
    else runs.push({ v: name(i), d: [i] });
  }
  return runs
    .map(
      (r) =>
        `${r.d.length === 7 ? '매일' : r.d.length > 2 ? `${DAYS[r.d[0]]}~${DAYS[r.d[r.d.length - 1]]}` : r.d.map((i) => DAYS[i]).join(', ')} ${r.v}`,
    )
    .join(', ');
}

module.exports = { DAYS, kst, today, status, week };
