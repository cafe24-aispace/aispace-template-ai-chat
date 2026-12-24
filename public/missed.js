/* 답하지 못한 질문: 왼쪽 묶음, 가운데 답 적기, 오른쪽 이 질문을 남긴 때와 상담 */
(function () {
  var UI = window.UI;
  var h = UI.h;
  var root = document.getElementById('desk');
  var go = UI.panes(root);
  var state = { list: [], cats: [], titles: [], at: 0 };
  var count = h('p', { class: 'muted' });
  var list = h('div', { class: 'p-b' });
  var mid = h('section', { class: 'p2', 'aria-label': '답 적기' });
  var side = h('section', { class: 'p3', 'aria-label': '물어본 기록' });
  UI.fill(
    root,
    h(
      'section',
      { class: 'p1', 'aria-label': '질문 목록' },
      h('div', { class: 'p-h', style: 'padding-bottom:14px' }, h('h1', { text: '답하지 못한 질문' }), count),
      list,
    ),
    mid,
    side,
  );

  function paint() {
    var total = state.list.reduce(function (n, g) {
      return n + g.n;
    }, 0);
    count.textContent = state.list.length
      ? '비슷한 질문끼리 묶었습니다. 모두 ' + total + '번 물었습니다.'
      : '자료에서 답을 찾지 못한 질문이 여기에 모입니다.';
    UI.fill(
      list,
      state.list.map(function (g, i) {
        return h(
          'button',
          {
            class: 'li miss',
            type: 'button',
            'aria-current': i === state.at ? 'true' : null,
            onclick: function () {
              state.at = i;
              paint();
              go('mid');
            },
          },
          h('span', { class: 'n-big', text: g.n + '번' }),
          h(
            'span',
            {},
            h('b', { text: g.q }),
            h('small', {
              style: 'display:block',
              text:
                UI.when(g.last) +
                '에 마지막으로 물음' +
                (g.convs.length ? ', 기다리는 상담 ' + g.convs.length + '건' : ''),
            }),
          ),
        );
      }),
    );
    var g = state.list[state.at];
    if (!g) {
      UI.fill(
        mid,
        h(
          'div',
          { class: 'empty' },
          h('b', { text: '모두 정리했습니다' }),
          h('p', { text: '새 질문이 생기면 왼쪽에 나타납니다.' }),
          h('a', { class: 'btn', href: '/admin/answers', text: '답 자료 보기' }),
        ),
      );
      side.replaceChildren();
      return;
    }
    draw(g);
  }
  function draw(g) {
    var title = h('input', { id: 'mt', value: g.q, maxlength: 120, required: true });
    var alts = h('textarea', {
      id: 'ma',
      rows: 3,
      value: g.texts
        .filter(function (t) {
          return t !== g.q;
        })
        .join('\n'),
    });
    var body = h('textarea', {
      id: 'mb',
      rows: 6,
      maxlength: 20000,
      required: true,
      placeholder: '손님에게 보일 답을 적어 주세요',
    });
    var cat = h('input', { id: 'mc', value: state.cats[0] || '', maxlength: 20, list: 'cats' });
    var send = h('input', { type: 'checkbox' });
    send.checked = g.convs.length > 0;
    var rest = state.titles.filter(function (t) {
      return !g.near.some(function (n) {
        return n.id === t.id;
      });
    });
    var other = h(
      'select',
      {
        'aria-label': '다른 자료 고르기',
        onchange: function () {
          if (other.value) attach(Number(other.value));
        },
      },
      h('option', { value: '', text: '다른 자료에서 고르기' }),
      rest.map(function (t) {
        return h('option', { value: t.id, text: t.title });
      }),
    );
    UI.fill(
      mid,
      h(
        'div',
        { class: 'p-sub' },
        h('button', {
          class: 'btn btn-quiet btn-sm back',
          type: 'button',
          text: '목록으로',
          onclick: function () {
            go('list');
          },
        }),
        h('button', {
          class: 'btn btn-sm only-s',
          type: 'button',
          style: 'margin-left:auto',
          text: '물어본 기록',
          onclick: function () {
            go('side');
          },
        }),
      ),
      h(
        'div',
        { class: 'p-b' },
        h(
          'form',
          {
            class: 'ed',
            onsubmit: function (e) {
              e.preventDefault();
              act(
                {
                  act: 'solve',
                  ids: g.ids,
                  title: title.value,
                  alts: alts.value,
                  body: body.value,
                  cat: cat.value,
                  send: send.checked,
                },
                function (r) {
                  return r.sent
                    ? '답 자료에 넣고 상담 창 ' + r.sent + '곳에 답을 남겼습니다.'
                    : '답 자료에 넣었습니다. 다음부터 이 답이 나갑니다.';
                },
              );
            },
          },
          h('h2', { text: g.q }),
          state.titles.length
            ? h(
                'div',
                { class: 'near' },
                h('b', { text: g.picked ? '손님이 아래 첫 자료를 골랐습니다' : '이미 있는 자료로 답할 수 있나요' }),
                h('p', { class: 'muted', text: '고르면 이 질문들을 그 자료의 비슷한 표현에 더합니다.' }),
                h(
                  'div',
                  { class: 'row' },
                  g.near.map(function (n) {
                    return h('button', {
                      class: 'btn',
                      type: 'button',
                      text: n.title,
                      onclick: function () {
                        attach(n.id);
                      },
                    });
                  }),
                ),
                h('div', { class: 'row' }, other),
              )
            : null,
          h(
            'datalist',
            { id: 'cats' },
            state.cats.map(function (c) {
              return h('option', { value: c });
            }),
          ),
          h('div', { class: 'field' }, h('label', { for: 'mt', text: '질문' }), title),
          h('div', { class: 'field' }, h('label', { for: 'mb', text: '답' }), body),
          h(
            'div',
            { class: 'grid2 field' },
            h('div', {}, h('label', { for: 'ma', text: '비슷한 표현' }), alts),
            h('div', {}, h('label', { for: 'mc', text: '분류' }), cat),
          ),
          g.convs.length
            ? h('label', { class: 'ck' }, send, '기다리는 상담 ' + g.convs.length + '건의 창에도 이 답을 남깁니다')
            : null,
          h(
            'div',
            { class: 'foot' },
            h('button', { class: 'btn btn-primary', text: '답 자료에 넣기' }),
            h('button', {
              class: 'btn btn-quiet end',
              type: 'button',
              text: '답하지 않고 목록에서 빼기',
              onclick: function () {
                act({ act: 'skip', ids: g.ids }, function () {
                  return '목록에서 뺐습니다.';
                });
              },
            }),
          ),
        ),
      ),
    );
    UI.fill(
      side,
      h(
        'div',
        { class: 'p-sub' },
        h('button', {
          class: 'btn btn-quiet btn-sm back',
          type: 'button',
          text: '답 적기로',
          onclick: function () {
            go('mid');
          },
        }),
      ),
      h(
        'div',
        { class: 'p-b in' },
        h('h3', { text: '손님이 적은 말' }),
        h(
          'ul',
          {},
          g.texts.map(function (t) {
            return h('li', { text: t });
          }),
        ),
        g.convs.length
          ? [
              h('h3', { text: '답을 기다리는 상담' }),
              h(
                'ul',
                {},
                g.convs.map(function (c) {
                  return h('li', {}, h('a', { href: '/admin#' + c.id, text: c.name }));
                }),
              ),
            ]
          : null,
      ),
    );
    function attach(id) {
      act({ act: 'attach', ids: g.ids, item: id }, function () {
        return '비슷한 표현에 더했습니다. 다음부터 그 자료로 답합니다.';
      });
    }
  }
  function act(body, say) {
    UI.call('/api/missed', body)
      .then(function (r) {
        UI.toast(say(r));
        return load().then(function () {
          state.at = Math.min(state.at, Math.max(0, state.list.length - 1));
          paint();
          go('list');
        });
      })
      .catch(UI.fail);
  }
  function load() {
    return UI.call('/api/missed').then(function (r) {
      state.list = r.list;
      state.cats = r.cats;
      state.titles = r.titles;
      UI.counts(r.counts);
    });
  }
  load()
    .then(paint)
    .catch(function (e) {
      UI.fill(root, h('p', { class: 'loading', text: e.message }));
    });
})();
