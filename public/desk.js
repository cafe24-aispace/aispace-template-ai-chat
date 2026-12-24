/* 상담함: 왼쪽 목록, 가운데 대화와 답장, 오른쪽 손님 정보와 메모 */
(function () {
  var UI = window.UI;
  var h = UI.h;
  var root = document.getElementById('desk');
  var boot = JSON.parse(root.dataset.boot);
  var go = UI.panes(root);
  var TITLE = document.title;
  var TABS = [
    ['wait', '답 기다림'],
    ['open', '상담 중'],
    ['done', '끝남'],
  ];
  var state = { rev: -1, list: [], stats: {}, tab: '', id: 0, talk: null, ref: 0, wait: -1 };

  /* ── 틀 ── */
  var nums = h('dl', { class: 'nums' });
  var tabs = h('div', { class: 'tabs', role: 'group', 'aria-label': '상태' });
  var list = h('div', { class: 'p-b' });
  var bell = h('button', { class: 'btn btn-sm btn-quiet', type: 'button', onclick: ring });
  var mid = h('section', { class: 'p2', 'aria-label': '대화' });
  var side = h('section', { class: 'p3', 'aria-label': '손님 정보' });
  UI.fill(
    root,
    h(
      'section',
      { class: 'p1', 'aria-label': '상담 목록' },
      h('div', { class: 'p-h' }, h('div', { class: 'p-t' }, h('h1', { text: '상담함' }), bell), nums, tabs),
      list,
    ),
    mid,
    side,
  );

  /* ── 새 상담 알림. 이 화면을 열어 둔 동안에만 알린다 ── */
  function canRing() {
    return 'Notification' in window && Notification.permission === 'granted';
  }
  function ring() {
    if (!('Notification' in window)) return UI.toast('이 브라우저는 알림을 띄우지 못합니다.', true);
    Notification.requestPermission().then(function (r) {
      paintBell();
      if (r === 'granted') UI.toast('이 화면을 열어 둔 동안 새 상담을 알려 드립니다.');
      else UI.toast('브라우저 설정에서 알림을 허용해 주세요.', true);
    });
  }
  function paintBell() {
    bell.textContent = '새 상담 알림 켜기';
    bell.hidden = canRing() || !('Notification' in window) || window.matchMedia('(pointer:coarse)').matches;
  }
  function notice(n) {
    document.title = n ? '(' + n + ') ' + TITLE : TITLE;
    if (state.wait >= 0 && n > state.wait && canRing() && document.hidden) {
      var x = new Notification('답을 기다리는 상담이 있습니다', { body: '모두 ' + n + '건입니다.', tag: 'desk' });
      x.onclick = function () {
        window.focus();
      };
    }
    state.wait = n;
  }

  /* ── 왼쪽 목록 ── */
  function count(k) {
    return state.list.filter(function (x) {
      return x.state === k;
    }).length;
  }
  function num(name, v) {
    return h('div', {}, h('dt', { text: name }), h('dd', { text: v }));
  }
  function paintList() {
    var s = state.stats;
    UI.fill(
      nums,
      num('오늘 상담', s.today + '건'),
      num('자료로 답함', s.rate === null ? '아직 없음' : s.rate + '%'),
      num('답 기다림', s.wait + '건'),
    );
    nums.title = '자료로 답함은 최근 7일 동안 받은 질문 가운데 자료에서 답을 찾은 비율입니다.';
    if (!state.tab) state.tab = count('wait') ? 'wait' : count('open') ? 'open' : 'wait';
    UI.fill(
      tabs,
      TABS.map(function (t) {
        return h(
          'button',
          {
            type: 'button',
            'aria-current': t[0] === state.tab ? 'true' : null,
            onclick: function () {
              state.tab = t[0];
              paintList();
            },
          },
          t[1],
          h('em', { text: count(t[0]) || '' }),
        );
      }),
    );
    var mine = state.list.filter(function (x) {
      return x.state === state.tab;
    });
    var keep = list.scrollTop;
    UI.fill(
      list,
      mine.map(function (x) {
        return h(
          'button',
          {
            class: 'li' + (x.fresh ? ' fresh' : ''),
            type: 'button',
            'aria-current': x.id === state.id ? 'true' : null,
            onclick: function () {
              pick(x.id);
            },
          },
          h('span', { class: 'li-t' }, h('b', { text: x.name }), h('time', { datetime: x.at, text: UI.when(x.at) })),
          h('p', { text: x.text }),
          x.phone || x.last === 'staff'
            ? h(
                'span',
                { class: 'row' },
                x.phone ? h('i', { class: 'tag', text: '연락처 있음' }) : null,
                x.last === 'staff' ? h('i', { class: 'tag t-green', text: '답함' }) : null,
              )
            : null,
        );
      }),
    );
    list.scrollTop = keep;
    if (!mine.length)
      UI.put(
        list,
        h(
          'div',
          { class: 'empty' },
          h('b', {
            text: { wait: '기다리는 상담이 없습니다', open: '진행 중인 상담이 없습니다', done: '끝난 상담이 없습니다' }[
              state.tab
            ],
          }),
          h('p', {
            text: {
              wait: '손님이 담당자에게 남기면 여기에 쌓입니다.',
              open: '손님이 묻고 있는 상담이 여기에 보입니다.',
              done: '끝내거나 하루 동안 말이 없으면 여기로 옮깁니다.',
            }[state.tab],
          }),
          state.list.length
            ? null
            : h('a', { class: 'btn', href: '/', target: '_blank', rel: 'noopener', text: '상담 창에서 물어보기' }),
        ),
      );
  }

  /* ── 가운데 대화 ── */
  var head = h('div', { class: 'th' });
  var log = h('ol', {});
  var logBox = h('div', { class: 'p-b th-b' }, log);
  var found = h('div', { hidden: true });
  var text = h('textarea', {
    'aria-label': '답',
    maxlength: 2000,
    placeholder: '답을 적어 주세요. 손님의 상담 창에 바로 나타납니다',
    onkeydown: function (e) {
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) reply();
    },
  });
  var sendB = h('button', { class: 'btn btn-primary', type: 'button', text: '답 보내기', onclick: reply });
  var re = h(
    'div',
    { class: 're' },
    found,
    text,
    h(
      'div',
      { class: 'row' },
      h('button', { class: 'btn', type: 'button', text: '자료에서 답 찾기', onclick: search }),
      h('button', { class: 'btn btn-quiet', type: 'button', text: 'AI로 말투 다듬기', onclick: polish }),
      sendB,
    ),
  );

  function line(m) {
    var time = h('span', { class: 't-m', text: UI.when(m.at) });
    if (m.who === 'guest') return h('li', { class: 't-q' }, h('p', {}, m.text, time));
    if (m.who === 'staff')
      return h('li', { class: 't-a staff' }, h('b', {}, m.by || '담당자', time), h('p', {}, UI.linked(m.text)));
    var src = [];
    if (m.refs)
      src = [h('span', { text: m.ai ? 'AI가 자료를 보고 쓴 답' : '자료로 답함' })].concat(
        m.refs.map(function (r) {
          return h('a', { class: 'link', href: '/admin/answers#' + r.id }, h('span', { class: 'pen', text: r.title }));
        }),
      );
    if (m.miss) src.push(h('i', { class: 'tag t-red', text: '답하지 못함' }));
    if (m.wrong) src.push(h('i', { class: 'tag t-red', text: '원하던 답이 아니라고 함' }));
    return h(
      'li',
      { class: 't-a' },
      h('p', {}, UI.linked(m.text)),
      src.length ? h('div', { class: 'src' }, src) : null,
    );
  }
  function paintTalk(jump) {
    var c = state.talk;
    if (!c) {
      UI.fill(
        mid,
        h(
          'div',
          { class: 'empty' },
          h('b', { text: '상담을 골라 주세요' }),
          h('p', { text: '왼쪽 목록에서 고르면 대화가 열립니다.' }),
        ),
      );
      side.replaceChildren();
      return;
    }
    if (!mid.contains(re)) UI.fill(mid, head, logBox, re);
    UI.fill(
      head,
      h('button', {
        class: 'btn btn-quiet btn-sm back',
        type: 'button',
        text: '목록',
        onclick: function () {
          history.replaceState(null, '', '#');
          go('list');
        },
      }),
      h('h2', {}, c.name, h('small', { text: { wait: '답 기다림', open: '상담 중', done: '끝남' }[c.state] })),
      h('button', {
        class: 'btn btn-sm only-s',
        type: 'button',
        text: '손님 정보',
        onclick: function () {
          go('side');
        },
      }),
      c.state === 'done'
        ? h('button', {
            class: 'btn btn-sm',
            type: 'button',
            text: '다시 열기',
            onclick: function () {
              act('finish', { done: false });
            },
          })
        : h('button', {
            class: 'btn btn-sm',
            type: 'button',
            text: '상담 끝내기',
            onclick: function () {
              act('finish', { done: true }).then(function () {
                UI.toast('상담을 끝냈습니다.');
              });
            },
          }),
    );
    var low = logBox.scrollHeight - logBox.scrollTop - logBox.clientHeight < 60;
    UI.fill(log, c.msgs.map(line));
    if (jump || low) logBox.scrollTop = 1e9;
    paintSide();
  }

  /* ── 오른쪽 손님 정보 ── */
  var memo = h('textarea', {
    'aria-label': '메모',
    maxlength: 2000,
    placeholder: '손님에게는 보이지 않습니다',
    oninput: function () {
      memo.dataset.dirty = '1';
    },
  });
  var kind = 0;
  function paintSide() {
    var c = state.talk;
    if (!memo.dataset.dirty) memo.value = c.memo;
    var info = h(
      'dl',
      { class: 'kv' },
      pair('이름', c.realName || '남기지 않음'),
      pair('연락처', c.tel ? h('a', { href: 'tel:' + c.tel.replace(/[^\d+]/g, ''), text: c.tel }) : '남기지 않음'),
      pair('시작', UI.date(c.start) + ' ' + UI.clock(c.start)),
      pair('보던 화면', c.from || '상담 창 주소로 바로 옴'),
      c.agreed ? pair('동의', UI.date(c.agreed.at) + ', 문구 ' + c.agreed.v + '판') : null,
    );
    var focused = document.activeElement === memo;
    UI.fill(
      side,
      h(
        'div',
        { class: 'p-sub' },
        h('button', {
          class: 'btn btn-quiet btn-sm back',
          type: 'button',
          text: '대화로',
          onclick: function () {
            go('mid');
          },
        }),
      ),
      h(
        'div',
        { class: 'p-b in' },
        h('h3', { text: '손님 정보' }),
        info,
        sms(c),
        h('h3', { text: '메모' }),
        memo,
        h(
          'div',
          { class: 'row' },
          h('button', {
            class: 'btn btn-sm',
            type: 'button',
            text: '메모 저장',
            onclick: function () {
              act('memo', { memo: memo.value }).then(function () {
                UI.toast('메모를 저장했습니다.');
              });
            },
          }),
        ),
        h('h3', { text: '이어 보는 주소' }),
        c.token
          ? h(
              'div',
              {},
              h('p', {
                class: 'muted',
                text: '손님이 이 대화를 다시 볼 수 있는 주소입니다. 닫으면 바로 열리지 않습니다.',
              }),
              h(
                'div',
                { class: 'row' },
                h('button', {
                  class: 'btn btn-sm',
                  type: 'button',
                  text: '주소 복사',
                  onclick: function () {
                    UI.copy(location.origin + '/c/' + c.token);
                  },
                }),
                h('button', {
                  class: 'btn btn-sm',
                  type: 'button',
                  text: '주소 닫기',
                  onclick: function () {
                    if (confirm('이어 보는 주소를 닫을까요? 손님은 이 대화를 더 볼 수 없습니다.')) act('close', {});
                  },
                }),
              ),
            )
          : h('p', { class: 'muted', text: '주소를 닫았습니다. 손님은 이 대화를 볼 수 없습니다.' }),
        h('h3', { text: '기록' }),
        h(
          'div',
          { class: 'row' },
          h('button', { class: 'btn btn-sm btn-danger', type: 'button', text: '이 상담 지우기', onclick: erase }),
        ),
      ),
    );
    if (focused) memo.focus();
  }
  function pair(k, v) {
    return [h('dt', { text: k }), h('dd', {}, v)];
  }
  /** 연락처를 남긴 손님에게 보낼 문자. 앱이 보내지는 않고 문자 앱을 열거나 복사합니다 */
  function sms(c) {
    if (!c.tel || !c.drafts.length) return null;
    if (kind >= c.drafts.length) kind = 0;
    var d = c.drafts[kind];
    var body = h('textarea', { 'aria-label': '문자 내용', value: d.text, rows: 5 });
    var open = h('a', { class: 'btn btn-sm btn-primary', text: '문자 앱 열기' });
    function link() {
      open.href = 'sms:' + c.tel.replace(/[^\d+]/g, '') + '?&body=' + encodeURIComponent(body.value);
    }
    body.addEventListener('input', link);
    link();
    var last = c.told[c.told.length - 1];
    return [
      h('h3', { text: '문자 쓰기' }),
      h('p', {
        class: 'muted',
        text: '이 앱이 보내지 않습니다. 휴대전화에서 누르면 받는 분과 글이 채워진 채로 문자 앱이 열립니다.',
      }),
      c.drafts.length > 1
        ? h(
            'select',
            {
              'aria-label': '보낼 말',
              onchange: function (e) {
                kind = Number(e.target.value);
                paintSide();
              },
            },
            c.drafts.map(function (x, i) {
              return h('option', { value: i, text: x.name, selected: i === kind });
            }),
          )
        : null,
      body,
      h(
        'div',
        { class: 'row' },
        open,
        h('button', {
          class: 'btn btn-sm',
          type: 'button',
          text: '글 복사',
          onclick: function () {
            UI.copy(body.value);
          },
        }),
        h('button', {
          class: 'btn btn-sm',
          type: 'button',
          text: '연락함으로 적기',
          onclick: function () {
            act('told', { kind: d.kind });
          },
        }),
      ),
      last
        ? h('p', { class: 'muted', text: UI.date(last.at) + ' ' + UI.clock(last.at) + '에 연락했다고 적었습니다.' })
        : null,
    ];
  }

  /* ── 하는 일 ── */
  function act(name, body) {
    return UI.call('/api/desk/' + state.id + '/' + name, body)
      .then(function (r) {
        if (name === 'memo') delete memo.dataset.dirty;
        if (r.talk && r.talk.id === state.id) {
          state.talk = r.talk;
          paintTalk(name === 'reply');
        }
        UI.counts(r.counts);
        return refresh();
      })
      .catch(UI.fail);
  }
  function reply() {
    if (!text.value.trim()) {
      text.focus();
      return UI.toast('답을 적어 주세요.', true);
    }
    sendB.disabled = true;
    var id = state.id;
    UI.call('/api/desk/' + id + '/reply', { text: text.value, ref: state.ref })
      .then(function (r) {
        text.value = '';
        state.ref = 0;
        found.hidden = true;
        state.tab = 'open';
        if (id === state.id) {
          state.talk = r.talk;
          paintTalk(true);
        }
        UI.counts(r.counts);
        UI.toast('상담 창에 답을 남겼습니다.');
        return refresh();
      })
      .catch(UI.fail)
      .then(function () {
        sendB.disabled = false;
      });
  }
  function question() {
    var g = state.talk.msgs.filter(function (m) {
      return m.who === 'guest';
    });
    return g.length ? g[g.length - 1].text : '';
  }
  function search() {
    var q = question();
    var close = h('button', {
      class: 'btn btn-sm btn-quiet',
      type: 'button',
      text: '닫기',
      onclick: function () {
        found.hidden = true;
      },
    });
    UI.call('/api/desk/' + state.id + '/find', { q: q })
      .then(function (r) {
        found.className = 'fd';
        found.hidden = false;
        UI.fill(
          found,
          h('div', { class: 'fd-h' }, r.list.length ? '넣을 답을 골라 주세요' : '비슷한 자료가 없습니다', close),
        );
        r.list.forEach(function (x) {
          UI.put(
            found,
            h(
              'button',
              {
                class: 'fd-i',
                type: 'button',
                onclick: function () {
                  text.value = (text.value.trim() ? text.value.trim() + '\n' : '') + x.text;
                  state.ref = x.id;
                  found.hidden = true;
                  text.focus();
                },
              },
              x.title,
              h('span', { text: UI.bare(x.text) }),
            ),
          );
        });
      })
      .catch(UI.fail);
  }
  function polish(e) {
    var b = e.target;
    if (!text.value.trim()) {
      text.focus();
      return UI.toast('다듬을 글을 먼저 적어 주세요.', true);
    }
    b.disabled = true;
    UI.call('/api/desk/' + state.id + '/polish', { text: text.value })
      .then(function (r) {
        text.value = r.text;
        UI.toast('다듬었습니다. 보내기 전에 읽어 보세요.');
      })
      .catch(UI.fail)
      .then(function () {
        b.disabled = false;
      });
  }
  function erase() {
    if (!confirm('이 상담을 지울까요? 되돌릴 수 없습니다.')) return;
    UI.call('/api/desk/' + state.id + '/drop', {})
      .then(function (r) {
        UI.counts(r.counts);
        state.id = 0;
        state.talk = null;
        history.replaceState(null, '', '#');
        go('list');
        paintTalk();
        UI.toast('상담을 지웠습니다.');
        return refresh();
      })
      .catch(UI.fail);
  }

  function pick(id, quiet) {
    if (id !== state.id) {
      text.value = '';
      state.ref = 0;
      found.hidden = true;
      delete memo.dataset.dirty;
      kind = 0;
    }
    return UI.call('/api/desk/' + id).then(
      function (c) {
        var other = state.id !== id;
        state.id = id;
        state.talk = c;
        if (!quiet || c.state !== state.tab) state.tab = c.state;
        paintList();
        paintTalk(other);
        if (!quiet) {
          history.replaceState(null, '', '#' + id);
          go('mid');
        }
      },
      function (e) {
        if (e.status === 404) {
          state.id = 0;
          state.talk = null;
          paintTalk();
          go('list');
        } else UI.fail(e);
      },
    );
  }
  function refresh() {
    return UI.call('/api/desk?rev=' + state.rev + (document.hidden ? '' : '&eye=1')).then(function (r) {
      if (r.same) return null;
      var first = state.rev < 0;
      state.rev = r.rev;
      state.list = r.list;
      state.stats = r.stats;
      UI.counts(r.counts);
      notice(r.stats.wait);
      paintList();
      if (first) {
        var want = Number(location.hash.slice(1));
        var top = r.list.filter(function (x) {
          return x.state === state.tab;
        })[0];
        if (want) return pick(want);
        if (top && window.innerWidth > 760) return pick(top.id, true);
        paintTalk();
        return null;
      }
      if (state.id)
        return UI.call('/api/desk/' + state.id).then(
          function (c) {
            if (c.id !== state.id) return;
            state.talk = c;
            paintTalk();
          },
          function () {
            state.id = 0;
            state.talk = null;
            paintTalk();
          },
        );
      return null;
    });
  }
  window.addEventListener('hashchange', function () {
    var id = Number(location.hash.slice(1));
    if (id && id !== state.id) pick(id);
  });
  setInterval(function () {
    refresh().catch(function () {
      /* 다음 차례에 다시 부릅니다 */
    });
  }, 4000);
  paintBell();
  refresh().catch(function (e) {
    UI.fill(root, h('p', { class: 'loading', text: e.message }));
  });
})();
