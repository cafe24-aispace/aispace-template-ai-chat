/* 화면 스크립트가 함께 쓰는 도구: 요소 만들기, 서버 부르기, 시각 적기, 알림 */
(function () {
  /** 요소를 만듭니다. 글은 모두 글자로만 들어가므로 바깥에서 온 값이 태그가 되지 않습니다 */
  function h(tag, props) {
    var el = document.createElement(tag);
    var p = props || {};
    Object.keys(p).forEach(function (k) {
      var v = p[k];
      if (v === null || v === undefined || v === false) return;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'value') el.value = v;
      else if (k === 'onclick' || k === 'oninput' || k === 'onsubmit' || k === 'onchange' || k === 'onkeydown')
        el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    });
    for (var i = 2; i < arguments.length; i++) add(el, arguments[i]);
    return el;
  }
  function add(el, kid) {
    if (kid === null || kid === undefined || kid === false) return;
    if (Array.isArray(kid)) {
      kid.forEach(function (k) {
        add(el, k);
      });
      return;
    }
    el.append(kid);
  }
  /** 뒤에 붙입니다. 빈 값은 건너뜁니다 */
  function put(el) {
    for (var i = 1; i < arguments.length; i++) add(el, arguments[i]);
  }
  /** 안을 비우고 새로 채웁니다. 브라우저의 replaceChildren은 빈 값을 null이라는 글자로 씁니다 */
  function fill(el) {
    el.replaceChildren();
    put.apply(null, arguments);
  }
  /** 글 안의 주소만 링크로 바꿉니다 */
  function linked(text) {
    var out = [];
    var last = 0;
    var re = /https?:\/\/[^\s<>"']+[^\s<>"'.,)]/g;
    var m;
    while ((m = re.exec(text))) {
      out.push(
        text.slice(last, m.index),
        h('a', { href: m[0], target: '_blank', rel: 'noopener nofollow', text: m[0] }),
      );
      last = m.index + m[0].length;
    }
    out.push(text.slice(last));
    return out;
  }

  /** 서버를 부릅니다. 실패하면 까닭을 담은 오류를 던집니다 */
  function call(path, body, raw) {
    var o =
      body === undefined
        ? {}
        : {
            method: 'POST',
            headers: raw ? {} : { 'Content-Type': 'application/json' },
            body: raw ? body : JSON.stringify(body),
          };
    return fetch(path, o).then(
      function (r) {
        return r
          .json()
          .catch(function () {
            return {};
          })
          .then(function (j) {
            if (r.ok) return j;
            if (j.login) location.href = '/admin/login';
            var e = new Error(j.error || '연결이 끊겼습니다. 잠시 뒤에 다시 해 주세요.');
            e.status = r.status;
            throw e;
          });
      },
      function () {
        throw new Error('인터넷 연결을 확인해 주세요.');
      },
    );
  }

  var ZONE = { timeZone: 'Asia/Seoul' };
  function day(d) {
    return new Intl.DateTimeFormat('en-CA', ZONE).format(d);
  }
  function clock(iso) {
    return new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit' }).format(
      new Date(iso),
    );
  }
  function date(iso) {
    var p = day(new Date(iso)).split('-');
    return Number(p[1]) + '월 ' + Number(p[2]) + '일';
  }
  /** 오늘이면 시각만, 아니면 날짜로 */
  function when(iso) {
    var d = day(new Date(iso));
    if (d === day(new Date())) return clock(iso);
    if (d === day(new Date(Date.now() - 86400000))) return '어제';
    return date(iso);
  }

  var toastEl;
  var timer;
  function toast(text, bad) {
    if (!toastEl) {
      toastEl = h('div', { class: 'toast', role: 'status' });
      document.body.append(toastEl);
    }
    toastEl.textContent = text;
    toastEl.classList.toggle('bad', Boolean(bad));
    toastEl.hidden = false;
    clearTimeout(timer);
    timer = setTimeout(
      function () {
        toastEl.hidden = true;
      },
      bad ? 6000 : 3000,
    );
  }
  function fail(e) {
    toast(e.message, true);
  }
  function copy(text) {
    return navigator.clipboard.writeText(text).then(
      function () {
        toast('복사했습니다.');
      },
      function () {
        window.prompt('아래 글을 복사해 주세요.', text);
      },
    );
  }
  /** 왼쪽 목록의 숫자를 고칩니다 */
  function counts(c) {
    if (!c) return;
    var to = { '/admin': c.wait, '/admin/answers': c.items, '/admin/missed': c.missed };
    Object.keys(to).forEach(function (k) {
      var el = document.querySelector('[data-n="' + k + '"]');
      if (el) el.textContent = to[k] || '';
    });
  }
  /** 자료 하나를 보이는 글로 다듬습니다: "# "로 시작하는 줄은 소제목입니다 */
  function bare(text) {
    return String(text)
      .replace(/^#{1,4}\s+/gm, '')
      .replace(/\n+/g, ' ');
  }

  /** 휴대전화에서 칸을 오갑니다. list 목록, mid 내용, side 곁에 두고 볼 것 */
  function panes(root) {
    root.dataset.view = 'list';
    return function (name) {
      root.dataset.view = name;
    };
  }

  window.UI = {
    h: h,
    put: put,
    fill: fill,
    linked: linked,
    call: call,
    clock: clock,
    date: date,
    when: when,
    toast: toast,
    fail: fail,
    copy: copy,
    counts: counts,
    bare: bare,
    panes: panes,
  };
})();
