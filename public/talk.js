/* 손님의 상담 창: 질문 보내기, 답 받기, 옆의 안내서 펼치기, 담당자에게 남기기 */
(function () {
  var UI = window.UI;
  var h = UI.h;
  var $ = function (id) {
    return document.getElementById(id);
  };
  var root = $('talk');
  var boot = JSON.parse(root.dataset.boot);
  var log = $('log');
  var input = $('q');
  var book = $('book');
  var page = $('page');
  var KEY = 'ai-chat-talk';
  var memory = '';
  var state = { token: '', msgs: [], want: false, contact: false, busy: false, open: 0, leaving: false };

  /* 이어서 볼 상담을 이 브라우저에 적어 둡니다. 막혀 있으면 창이 열려 있는 동안만 기억합니다 */
  function remember(token) {
    memory = token;
    try {
      if (token) localStorage.setItem(KEY, token);
      else localStorage.removeItem(KEY);
    } catch (e) {
      /* 저장을 막은 브라우저 */
    }
  }
  function recall() {
    try {
      return localStorage.getItem(KEY) || memory;
    } catch (e) {
      return memory;
    }
  }
  function from() {
    var m = /[?&]from=([^&]*)/.exec(location.search);
    try {
      return m ? decodeURIComponent(m[1]) : '';
    } catch (e) {
      return '';
    }
  }

  /* ── 안내서 ── */
  function narrow() {
    return boot.frame || window.matchMedia('(max-width:900px)').matches;
  }
  function slide(open) {
    book.classList.toggle('open', open);
    $('bookopen').setAttribute('aria-expanded', open);
    if (narrow()) {
      if (open) page.focus();
      else $('bookopen').focus();
    }
  }
  function entry(x, now) {
    return h('button', {
      type: 'button',
      text: x.title,
      'aria-current': x.id === now ? 'true' : null,
      onclick: function () {
        turn({ id: x.id, p: [] });
      },
    });
  }
  function contents() {
    $('toc').hidden = true;
    page.scrollTop = 0;
    if (!boot.index.length) {
      UI.fill(page, h('p', { class: 'muted', text: '답을 찾으면 근거가 된 자료를 여기에 펼쳐 보입니다.' }));
      return;
    }
    UI.fill(
      page,
      h(
        'div',
        { class: 'toc' },
        boot.index.map(function (g) {
          return [
            h('h3', { text: g.cat }),
            h(
              'div',
              {},
              g.list.map(function (x) {
                return entry(x, state.open);
              }),
            ),
          ];
        }),
      ),
    );
  }
  /** 짧은 문답 아래에는 나머지 목차를 이어서 보입니다 */
  function others(cat) {
    return boot.index
      .filter(function (g) {
        return g.cat !== cat;
      })
      .map(function (g) {
        return [
          h('h3', { text: g.cat }),
          g.list.map(function (y) {
            return entry(y);
          }),
        ];
      });
  }
  /** 자료 한 쪽을 펼치고 답에 쓴 곳에 형광펜을 긋습니다 */
  function turn(ref) {
    return UI.call('/api/book/' + ref.id).then(
      function (x) {
        state.open = x.id;
        $('toc').hidden = !boot.index.length;
        var mates = (
          boot.index.filter(function (g) {
            return g.cat === x.cat;
          })[0] || { list: [] }
        ).list.filter(function (y) {
          return y.id !== x.id;
        });
        var used = ref.p || [];
        var first;
        var leaf = h(
          'article',
          { class: 'leaf' },
          h('p', { class: 'cat', text: x.cat }),
          h('h2', {}, used.length && x.type === 'qa' ? h('span', { class: 'pen', text: x.title }) : x.title),
          x.parts.map(function (s, i) {
            var on = used.indexOf(i) >= 0;
            var body =
              x.type === 'qa' && used.length && !ref.ai
                ? null
                : h('p', {}, on ? h('span', { class: 'pen' }, UI.linked(s.text)) : UI.linked(s.text));
            if (!body) return null;
            var sec = h('section', {}, s.h ? h('h3', { text: s.h }) : null, body);
            if (on && !first) first = sec;
            return sec;
          }),
          h('p', { class: 'up', text: UI.date(x.up) + '에 고친 자료입니다.' }),
          h(
            'div',
            { class: 'more toc' },
            mates.length
              ? [
                  h('h3', { text: '함께 볼 수 있는 안내' }),
                  mates.map(function (y) {
                    return entry(y);
                  }),
                ]
              : null,
            x.type === 'qa' ? others(x.cat) : null,
          ),
        );
        UI.fill(page, leaf);
        page.scrollTop = 0;
        if (first) {
          /* 근거가 아래쪽에 가려져 있을 때만 그곳까지 내립니다 */
          var top = first.getBoundingClientRect().top - page.getBoundingClientRect().top;
          if (top + first.offsetHeight > page.clientHeight - 16) page.scrollTop = top - 60;
        }
      },
      function (e) {
        UI.fill(page, h('p', { class: 'muted', text: e.message }));
        $('toc').hidden = !boot.index.length;
      },
    );
  }

  /* ── 묻고 답한 기록 ── */
  function source(m) {
    var last = m === lastAnswer();
    return h(
      'div',
      { class: 'src' },
      h('span', { text: m.ai ? 'AI가 자료를 보고 쓴 답, 근거' : '근거' }),
      m.refs.map(function (r) {
        return h(
          'button',
          {
            type: 'button',
            onclick: function () {
              turn({ id: r.id, p: r.p, ai: m.ai }).then(function () {
                if (narrow()) slide(true);
              });
            },
          },
          h('span', { class: 'pen', text: r.title }),
        );
      }),
      last && !m.wrong && m.who === 'bot'
        ? h('button', {
            class: 'no',
            type: 'button',
            text: '원하던 답이 아닙니다',
            onclick: function () {
              act('wrong', { msg: m.id });
            },
          })
        : null,
    );
  }
  function lastAnswer() {
    for (var i = state.msgs.length - 1; i >= 0; i--)
      if (state.msgs[i].refs) return state.msgs[i].who === 'bot' && i === state.msgs.length - 1 ? state.msgs[i] : null;
    return null;
  }
  function draw(m, last) {
    if (m.who === 'guest')
      return h('li', { class: 'm-q' }, h('p', { text: m.text }), h('time', { datetime: m.at, text: UI.when(m.at) }));
    if (m.who === 'staff')
      return h(
        'li',
        { class: 'm-a m-s' },
        h('b', {}, m.by || '담당자', h('time', { datetime: m.at, text: UI.when(m.at) })),
        h('div', { class: 't' }, UI.linked(m.text)),
      );
    var pick =
      m.options && m.options.length
        ? h(
            'div',
            { class: 'opts' },
            m.options.map(function (o) {
              return h('button', {
                type: 'button',
                text: o.title,
                disabled: !last,
                onclick: function () {
                  send({ pick: o.id });
                },
              });
            }),
          )
        : null;
    var todo = null;
    if (last && m.ask && !state.want)
      todo = h(
        'div',
        { class: 'do' },
        h('button', {
          class: 'btn btn-primary',
          type: 'button',
          text: '담당자에게 남기기',
          onclick: function () {
            act('person', {});
          },
        }),
      );
    if (last && m.left && !state.contact && !state.leaving)
      todo = h(
        'div',
        { class: 'do' },
        boot.leave ? h('button', { class: 'btn', type: 'button', text: '연락처도 남기기', onclick: leave }) : null,
        h('button', { class: 'btn', type: 'button', text: '이 상담 주소 복사', onclick: address }),
      );
    return h(
      'li',
      { class: 'm-a' },
      h('div', { class: 't' }, UI.linked(m.text)),
      m.refs ? source(m) : null,
      last ? pick : null,
      todo,
    );
  }
  function address() {
    UI.copy(location.origin + '/c/' + state.token);
  }
  function paint(stay) {
    var on = state.msgs.length > 0;
    root.classList.toggle('on', on);
    root.classList.toggle('leaving', state.leaving);
    $('fresh').hidden = !on;
    input.placeholder = on ? '이어서 물어보세요' : '질문을 적어 주세요';
    UI.fill(
      log,
      state.msgs.map(function (m, i) {
        return draw(m, i === state.msgs.length - 1);
      }),
    );
    if (state.leaving) UI.put(log, h('li', {}, form()));
    if (on && !state.busy)
      UI.put(
        log,
        h(
          'li',
          { class: 'tail' },
          state.msgs[state.msgs.length - 1].left && !state.contact
            ? null
            : h('button', { type: 'button', text: '이 상담 주소 복사', onclick: address }),
          h('button', { type: 'button', text: '이 상담 지우기', onclick: erase }),
        ),
      );
    if (state.busy)
      UI.put(
        log,
        h('li', { class: 'wait', text: boot.ai ? '안내서를 찾아 답을 쓰고 있습니다.' : '안내서에서 찾고 있습니다.' }),
      );
    if (!stay) settle();
  }
  /** 새로 온 말이 보이는 곳까지 내립니다. 긴 답이면 질문부터 보이게 둡니다 */
  function settle() {
    var s = $('scroll');
    var qs = log.querySelectorAll('.m-q');
    var q = qs[qs.length - 1];
    if (!q) {
      s.scrollTop = 0;
      return;
    }
    var top = q.getBoundingClientRect().top - s.getBoundingClientRect().top + s.scrollTop - 12;
    s.scrollTop = Math.min(top, s.scrollHeight);
  }
  function complain(text) {
    var old = log.querySelector('.err');
    if (old) old.remove();
    UI.put(log, h('li', { class: 'err', role: 'alert', text: text }));
    root.classList.add('on');
    $('scroll').scrollTop = 1e9;
  }

  /** 서버가 준 것을 화면에 더합니다 */
  function take(r, whole) {
    var had = state.msgs.length;
    var lastId = whole || !had ? 0 : state.msgs[had - 1].id;
    var fresh = r.msgs.filter(function (m) {
      return m.id > lastId;
    });
    state.msgs = (whole ? [] : state.msgs).concat(fresh);
    var moved = state.want !== r.want || state.contact !== r.contact;
    state.token = r.token || state.token;
    state.want = r.want;
    state.contact = r.contact;
    return fresh.length || moved ? fresh : null;
  }
  function lastId() {
    return state.msgs.length ? state.msgs[state.msgs.length - 1].id : 0;
  }
  /** 새 답에 근거가 있으면 옆의 안내서를 그곳으로 넘깁니다 */
  function follow(fresh) {
    var m = (fresh || [])
      .filter(function (x) {
        return x.refs;
      })
      .pop();
    if (m) turn({ id: m.refs[0].id, p: m.refs[0].p, ai: m.ai });
  }

  function send(v) {
    if (state.busy) return;
    state.busy = true;
    state.leaving = false;
    $('send').disabled = true;
    var shown = v.text || '';
    if (v.pick)
      boot.index.concat([{ list: lastOptions() }]).forEach(function (g) {
        g.list.forEach(function (x) {
          if (x.id === v.pick) shown = x.title;
        });
      });
    var keep = state.msgs;
    state.msgs = keep.concat([{ id: 1e9, who: 'guest', text: shown, at: new Date().toISOString() }]);
    paint();
    var site = document.querySelector('#say [name=website]').value;
    UI.call(
      '/api/talk' + (state.token ? '/' + state.token : ''),
      Object.assign({ from: from(), after: keep.length ? keep[keep.length - 1].id : 0, website: site }, v),
    )
      .then(function (r) {
        state.msgs = keep;
        state.busy = false;
        var fresh = take(r);
        if (state.token) remember(state.token);
        paint();
        follow(fresh);
        if (state.msgs.length && state.msgs[state.msgs.length - 1].who === 'guest' && r.staff)
          log.insertBefore(
            h('li', { class: 'wait', text: '담당자가 이어받은 상담입니다. 답하면 여기에 나타납니다.' }),
            log.querySelector('.tail'),
          );
        input.value = '';
        if (!narrow()) input.focus();
      })
      .catch(function (e) {
        state.msgs = keep;
        state.busy = false;
        if (e.status === 404) {
          restart();
          complain('이전 상담은 닫혔습니다. 다시 보내면 새 상담으로 이어집니다.');
        } else {
          paint();
          complain(e.message);
        }
        if (v.text) input.value = v.text;
      })
      .then(function () {
        $('send').disabled = false;
      });
  }
  function lastOptions() {
    var m = state.msgs[state.msgs.length - 1];
    return (m && m.options) || [];
  }
  /** 담당자에게 남기기, 원하던 답이 아님 */
  function act(name, more) {
    if (state.busy) return;
    state.busy = true;
    UI.call('/api/talk/' + state.token + '/' + name, Object.assign({ after: lastId() }, more))
      .then(function (r) {
        state.busy = false;
        if (name === 'wrong')
          state.msgs.forEach(function (m) {
            if (m.id === more.msg) m.wrong = true;
          });
        take(r);
        paint();
      })
      .catch(function (e) {
        state.busy = false;
        paint(true);
        complain(e.message);
      });
  }

  /* ── 연락처 ── */
  function leave() {
    state.leaving = true;
    paint(true);
    var f = log.querySelector('.leave');
    f.scrollIntoView({ block: 'nearest' });
    var i = f.querySelector('input[name=name]');
    if (i) i.focus();
  }
  function form() {
    var f = $('leave').content.firstElementChild.cloneNode(true);
    var shut = f.querySelector('[data-act=leave-close]');
    if (!shut)
      UI.put(
        f,
        h(
          'div',
          { class: 'do' },
          h('button', {
            class: 'btn',
            type: 'button',
            text: '닫기',
            onclick: function () {
              state.leaving = false;
              paint(true);
            },
          }),
        ),
      );
    else
      shut.addEventListener('click', function () {
        state.leaving = false;
        paint(true);
      });
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var v = {};
      new FormData(f).forEach(function (x, k) {
        v[k] = x;
      });
      v.after = lastId();
      UI.call('/api/talk/' + state.token + '/contact', v).then(
        function (r) {
          state.leaving = false;
          take(r);
          paint();
        },
        function (err) {
          var old = f.querySelector('.err');
          if (old) old.remove();
          UI.put(f, h('p', { class: 'err', role: 'alert', text: err.message }));
        },
      );
    });
    return f;
  }

  /* ── 새 상담, 지우기 ── */
  function restart() {
    remember('');
    Object.assign(state, { token: '', msgs: [], want: false, contact: false, leaving: false, open: 0 });
    if (location.pathname.indexOf('/c/') === 0) history.replaceState(null, '', '/');
    paint();
    contents();
  }
  function erase() {
    if (!window.confirm('이 상담을 지울까요? 주소도 함께 닫히고 되돌릴 수 없습니다.')) return;
    UI.call('/api/talk/' + state.token + '/delete', {}).then(restart, function (e) {
      complain(e.message);
    });
  }

  /* ── 담당자의 답을 몇 초마다 확인한다 ── */
  function poll() {
    if (!state.token || state.busy || document.hidden) return;
    var token = state.token;
    UI.call('/api/talk/' + token + '?after=' + lastId())
      .then(function (r) {
        if (state.busy || token !== state.token) return;
        var fresh = take(r);
        if (!fresh) return;
        if (state.leaving) return; /* 연락처를 적는 중이면 다 적은 뒤에 보입니다 */
        paint();
        if (boot.frame && fresh.length) window.parent.postMessage({ aichat: 'new', n: fresh.length }, '*');
      })
      .catch(function (e) {
        if (e.status === 404 && token === state.token) {
          restart();
          complain('이 상담은 닫혔습니다. 새로 물어보실 수 있습니다.');
        }
      });
  }
  setInterval(poll, 4000);
  document.addEventListener('visibilitychange', poll);

  /* ── 누르고 적기 ── */
  $('say').addEventListener('submit', function (e) {
    e.preventDefault();
    var t = input.value.trim();
    if (t) send({ text: t });
  });
  input.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) {
      e.preventDefault();
      $('say').requestSubmit();
    }
  });
  boot.quick.forEach(function (q) {
    UI.put(
      $('quick'),
      h('button', {
        type: 'button',
        text: q,
        onclick: function () {
          send({ text: q });
        },
      }),
    );
  });
  $('fresh').addEventListener('click', function () {
    restart();
    input.focus();
  });
  $('toc').addEventListener('click', contents);
  $('bookopen').addEventListener('click', function () {
    slide(true);
  });
  $('bookshut').addEventListener('click', function () {
    slide(false);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (book.classList.contains('open')) slide(false);
    else if (boot.frame) window.parent.postMessage({ aichat: 'close' }, '*');
  });
  if ($('shut'))
    $('shut').addEventListener('click', function () {
      window.parent.postMessage({ aichat: 'close' }, '*');
    });

  /* 처리방침은 새 창으로 엽니다. 적던 글이 남고, 다른 사이트에 붙인 창 안에서도 볼 수 있습니다 */
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href]');
    if (a && (boot.frame || a.getAttribute('href') === '/privacy') && !/^tel:/.test(a.getAttribute('href'))) {
      a.target = '_blank';
      a.rel = 'noopener';
    }
  });

  /* 전에 하던 상담이 있으면 이어서 보입니다 */
  contents();
  var token = boot.token || recall();
  if (token) {
    UI.call('/api/talk/' + token).then(
      function (r) {
        state.token = token;
        remember(token);
        var fresh = take(r, true);
        paint();
        follow(fresh);
      },
      function () {
        remember('');
      },
    );
  }
})();
