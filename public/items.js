/* 답 자료: 왼쪽 목록, 가운데 고치기, 오른쪽에서 바로 시험해 보기 */
(function () {
  var UI = window.UI;
  var h = UI.h;
  var root = document.getElementById('desk');
  var go = UI.panes(root);
  var state = { list: [], cats: [], id: 0, q: '', cat: '', dirty: false };

  /* ── 틀 ── */
  var search = h('input', {
    class: 'q',
    type: 'search',
    placeholder: '제목, 답, 비슷한 표현에서 찾기',
    'aria-label': '자료 찾기',
    oninput: function () {
      state.q = search.value.trim();
      paintList();
    },
  });
  var chips = h('div', { class: 'chips' });
  var list = h('div', { class: 'p-b' });
  var mid = h('section', { class: 'p2', 'aria-label': '자료 고치기' });
  var file = h('input', {
    type: 'file',
    accept: '.txt,.md,.csv',
    hidden: true,
    'aria-label': '올릴 파일',
    onchange: function () {
      if (file.files[0]) upload(file.files[0]);
      file.value = '';
    },
  });
  var tq = h('textarea', {
    rows: 2,
    'aria-label': '시험할 질문',
    placeholder: '손님처럼 물어보세요',
    onkeydown: function (e) {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        test();
      }
    },
  });
  var out = h('div', { class: 'out', 'aria-live': 'polite' });
  UI.fill(
    root,
    h(
      'section',
      { class: 'p1', 'aria-label': '자료 목록' },
      h(
        'div',
        { class: 'p-h' },
        h(
          'div',
          { class: 'p-t' },
          h('h1', { text: '답 자료' }),
          h(
            'div',
            { class: 'row' },
            h('button', {
              class: 'btn btn-sm only-s',
              type: 'button',
              text: '시험해 보기',
              onclick: function () {
                go('side');
              },
            }),
            h('button', {
              class: 'btn btn-sm btn-primary',
              type: 'button',
              text: '새 자료',
              onclick: function () {
                edit(null);
              },
            }),
          ),
        ),
        search,
        chips,
      ),
      list,
    ),
    mid,
    h(
      'section',
      { class: 'p3', 'aria-label': '시험해 보기' },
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
      ),
      h(
        'div',
        { class: 'p-b in' },
        h('h3', { text: '바로 시험해 보기' }),
        h('p', { class: 'muted', text: '저장한 자료로 어떤 답이 나가는지 봅니다. 시험은 기록에 남지 않습니다.' }),
        tq,
        h(
          'div',
          { class: 'row' },
          h('button', { class: 'btn btn-primary', type: 'button', text: '답 찾아 보기', onclick: test }),
        ),
        out,
      ),
    ),
  );

  /* ── 목록 ── */
  function match(x) {
    var q = state.q.replace(/\s/g, '').toLowerCase();
    return (
      (!state.cat || x.cat === state.cat) &&
      (!q || [x.title, x.body].concat(x.alts).join(' ').replace(/\s/g, '').toLowerCase().indexOf(q) >= 0)
    );
  }
  function chip(name, v) {
    return h('button', {
      class: 'chip',
      type: 'button',
      text: name,
      'aria-pressed': String(state.cat === v),
      onclick: function () {
        state.cat = v;
        paintList();
      },
    });
  }
  function paintList() {
    var used = state.cats.filter(function (c) {
      return state.list.some(function (x) {
        return x.cat === c;
      });
    });
    if (state.cat && used.indexOf(state.cat) < 0) state.cat = '';
    UI.fill(
      chips,
      used.length > 1
        ? [chip('전체', '')].concat(
            used.map(function (c) {
              return chip(c, c);
            }),
          )
        : [],
    );
    var hit = state.list.filter(match);
    var wait = state.list.filter(function (x) {
      return x.check;
    }).length;
    UI.fill(
      list,
      hit.map(function (x) {
        return h(
          'button',
          {
            class: 'li',
            type: 'button',
            'aria-current': x.id === state.id ? 'true' : null,
            onclick: function () {
              edit(x.id);
            },
          },
          h('span', { class: 'li-t' }, h('b', { class: 'wrap', text: x.title })),
          h(
            'span',
            { class: 'row' },
            h('small', {
              text: x.cat + (x.type === 'doc' ? ', 문서' : '') + (x.used ? ', ' + x.used + '번 쓰임' : ''),
            }),
            x.check ? h('i', { class: 'tag t-amber', text: '확인 전' }) : null,
            x.on ? null : h('i', { class: 'tag', text: '꺼 둠' }),
          ),
        );
      }),
    );
    if (!hit.length)
      UI.put(
        list,
        h(
          'div',
          { class: 'empty' },
          h('b', { text: state.list.length ? '찾는 자료가 없습니다' : '아직 자료가 없습니다' }),
          h('p', {
            text: state.list.length
              ? '다른 말로 찾아 보세요.'
              : '손님이 자주 묻는 것부터 하나씩 넣어 보세요. 가지고 있는 안내문을 그대로 올려도 됩니다.',
          }),
          h('button', {
            class: 'btn',
            type: 'button',
            text: '새 자료',
            onclick: function () {
              edit(null);
            },
          }),
        ),
      );
    if (wait)
      list.prepend(
        h(
          'div',
          { class: 'strip' },
          h('b', { text: '확인할 자료가 ' + wait + '개 있습니다.' }),
          ' 우리 내용으로 고쳐 저장하면 그때부터 손님에게 나갑니다. ',
          h('button', {
            class: 'link',
            type: 'button',
            text: '모두 이대로 쓰기',
            onclick: function () {
              if (
                confirm('예시로 넣은 답 ' + wait + '개를 고치지 않고 모두 쓸까요? 손님에게 이 내용이 그대로 나갑니다.')
              )
                act({ act: 'okall' }, '모두 쓰기로 했습니다.').then(function () {
                  edit(state.id);
                });
            },
          }),
        ),
      );
    if (state.list.length)
      UI.put(
        list,
        h(
          'div',
          { class: 'empty' },
          h('button', {
            class: 'btn btn-sm',
            type: 'button',
            text: '파일로 넣기',
            onclick: function () {
              file.click();
            },
          }),
          h('p', { class: 'hint', text: '.txt, .md 는 문서 하나로, .csv 는 질문과 답 여러 개로 넣습니다.' }),
        ),
      );
    if (!list.contains(file)) UI.put(list, file);
  }

  /* ── 고치기 ── */
  function field(label, el, hint) {
    var id = 'f-' + label.replace(/\W/g, '') + Math.random().toString(36).slice(2, 7);
    el.id = id;
    return h(
      'div',
      { class: 'field' },
      h('label', { for: id, text: label }),
      el,
      hint ? h('div', { class: 'hint', text: hint }) : null,
    );
  }
  function leaveOk() {
    return !state.dirty || confirm('저장하지 않은 내용이 있습니다. 그대로 나갈까요?');
  }
  function edit(id, stay) {
    if (!leaveOk()) return;
    state.dirty = false;
    state.id = id || 0;
    var x = state.list.filter(function (y) {
      return y.id === id;
    })[0];
    paintList();
    history.replaceState(null, '', id ? '#' + id : '#');
    draw(x || { type: 'qa', cat: state.cat || state.cats[0] || '', title: '', alts: [], body: '', on: true }, !x);
    if (!stay) go('mid');
  }
  function draw(x, fresh) {
    var type = x.type;
    var mark = function () {
      state.dirty = true;
    };
    var title = h('input', { value: x.title, maxlength: 120, required: true, oninput: mark });
    var cat = h('input', { value: x.cat, maxlength: 20, list: 'cats', oninput: mark });
    var alts = h('textarea', { value: x.alts.join('\n'), rows: 3, oninput: mark });
    var body = h('textarea', {
      value: x.body,
      class: type === 'doc' ? 'body' : '',
      rows: 6,
      maxlength: 20000,
      required: true,
      oninput: mark,
    });
    var on = h('input', { type: 'checkbox', onchange: mark });
    on.checked = x.on;
    function save(e) {
      if (e) e.preventDefault();
      return act(
        {
          act: fresh ? 'add' : 'edit',
          id: x.id,
          type: type,
          title: title.value,
          cat: cat.value,
          alts: alts.value,
          body: body.value,
          on: on.checked,
        },
        fresh ? '자료를 넣었습니다. 다음 질문부터 쓰입니다.' : '저장했습니다. 다음 질문부터 쓰입니다.',
      ).then(function (r) {
        if (!r) return;
        state.dirty = false;
        var next =
          x.check &&
          state.list.filter(function (y) {
            return y.check;
          })[0];
        edit(next ? next.id : r.item.id, true);
      });
    }
    var kinds = fresh
      ? h(
          'div',
          { class: 'tabs', role: 'group', 'aria-label': '자료 종류' },
          [
            ['qa', '문답'],
            ['doc', '문서'],
          ].map(function (t) {
            return h('button', {
              type: 'button',
              text: t[1],
              'aria-current': t[0] === type ? 'true' : null,
              onclick: function () {
                var on2 = Object.assign({}, x, {
                  type: t[0],
                  title: title.value,
                  cat: cat.value,
                  alts: alts.value.split('\n').filter(Boolean),
                  body: body.value,
                });
                draw(on2, true);
              },
            });
          }),
        )
      : null;
    var bar = x.check
      ? h(
          'div',
          { class: 'checkbar' },
          h('b', { text: '예시로 넣은 답입니다.' }),
          ' 우리 내용으로 고쳐서 저장해 주세요. 그 전에는 손님에게 나가지 않습니다.',
          h(
            'div',
            { class: 'row' },
            h('button', {
              class: 'btn btn-sm',
              type: 'button',
              text: '이대로 쓰기',
              onclick: function () {
                act({ act: 'ok', id: x.id }, '이 자료를 쓰기로 했습니다.').then(function (r) {
                  if (!r) return;
                  state.dirty = false;
                  var next = state.list.filter(function (y) {
                    return y.check;
                  })[0];
                  edit(next ? next.id : x.id, true);
                });
              },
            }),
            h('button', { class: 'btn btn-sm btn-quiet', type: 'button', text: '필요 없어서 지우기', onclick: remove }),
          ),
        )
      : null;
    function remove() {
      if (confirm('이 자료를 지울까요? 되돌릴 수 없습니다.'))
        act({ act: 'drop', id: x.id }, '자료를 지웠습니다.').then(function (r) {
          if (!r) return;
          state.dirty = false;
          var next =
            state.list.filter(function (y) {
              return y.check;
            })[0] || state.list[0];
          edit(next ? next.id : null, true);
          if (window.innerWidth <= 760 && !x.check) go('list');
        });
    }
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
            if (leaveOk()) {
              state.dirty = false;
              go('list');
            }
          },
        }),
      ),
      h(
        'div',
        { class: 'p-b' },
        h(
          'form',
          { class: 'ed', onsubmit: save },
          h('h2', { text: fresh ? '새 자료' : type === 'doc' ? '문서 고치기' : '문답 고치기' }),
          kinds,
          bar,
          h(
            'datalist',
            { id: 'cats' },
            state.cats.map(function (c) {
              return h('option', { value: c });
            }),
          ),
          field(type === 'doc' ? '제목' : '질문', title),
          type === 'qa'
            ? field('답', body, '손님에게 이 글이 그대로 보입니다. 내부에서만 아는 내용은 적지 마세요.')
            : field(
                '본문',
                body,
                '빈 줄로 단락을 나누고, 소제목은 줄 앞에 # 을 붙입니다. 질문에 맞는 단락만 답으로 나갑니다.',
              ),
          field('비슷한 표현', alts, '손님이 다르게 묻는 말을 한 줄에 하나씩 적습니다. 많이 적을수록 잘 찾습니다.'),
          field('분류', cat, '상담 창의 안내서 목차가 됩니다.'),
          h('label', { class: 'ck' }, on, '손님에게 답으로 보입니다'),
          h(
            'div',
            { class: 'foot' },
            h('button', { class: 'btn btn-primary', text: fresh ? '자료 넣기' : '저장' }),
            fresh
              ? h('button', {
                  class: 'btn',
                  type: 'button',
                  text: '파일로 넣기',
                  onclick: function () {
                    file.click();
                  },
                })
              : h('span', {
                  class: 'muted',
                  text: UI.date(x.up) + '에 고침' + (x.used ? ', ' + x.used + '번 쓰임' : ''),
                }),
            fresh || x.check
              ? null
              : h('button', { class: 'btn btn-danger end', type: 'button', text: '지우기', onclick: remove }),
          ),
        ),
      ),
    );
  }

  /* ── 파일로 넣기: 읽은 것을 먼저 보여 주고 넣는다 ── */
  function upload(f) {
    if (!leaveOk()) return;
    if (f.size > 1024 * 1024) {
      UI.toast('파일은 1MB까지 올릴 수 있습니다.', true);
      return;
    }
    state.dirty = false;
    UI.call('/api/answers/read?name=' + encodeURIComponent(f.name), f, true)
      .then(function (r) {
        go('mid');
        state.id = 0;
        paintList();
        if (r.list.length === 1 && r.list[0].type === 'doc') {
          if (r.cut) UI.toast('글이 길어서 앞의 2만 자만 읽었습니다.', true);
          draw(Object.assign({ on: true }, r.list[0], { cat: state.cats[0] || '' }), true);
          state.dirty = true;
          return;
        }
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
          ),
          h(
            'div',
            { class: 'p-b' },
            h(
              'div',
              { class: 'ed' },
              h('h2', { text: '문답 ' + r.list.length + '개를 읽었습니다' }),
              r.skipped
                ? h('p', { class: 'note note-warn', text: '질문이나 답이 비어 있는 ' + r.skipped + '줄은 뺐습니다.' })
                : null,
              h(
                'ul',
                { class: 'says' },
                r.list.slice(0, 30).map(function (x) {
                  return h(
                    'li',
                    {},
                    h('div', {}, h('b', { text: x.title }), h('p', { class: 'muted', text: x.body.slice(0, 120) })),
                  );
                }),
              ),
              r.list.length > 30
                ? h('p', { class: 'hint', text: '나머지 ' + (r.list.length - 30) + '개도 함께 넣습니다.' })
                : null,
              h(
                'div',
                { class: 'foot' },
                h('button', {
                  class: 'btn btn-primary',
                  type: 'button',
                  text: '모두 넣기',
                  onclick: function () {
                    act({ act: 'import', list: r.list }, '').then(function (x) {
                      if (!x) return;
                      UI.toast(
                        '자료 ' +
                          x.n +
                          '개를 넣었습니다.' +
                          (x.left ? ' ' + x.left + '개는 자리가 모자라 넣지 못했습니다.' : ''),
                      );
                      edit(state.list[state.list.length - 1].id, true);
                    });
                  },
                }),
                h('button', {
                  class: 'btn',
                  type: 'button',
                  text: '그만두기',
                  onclick: function () {
                    edit(state.list[0] ? state.list[0].id : null, true);
                  },
                }),
              ),
            ),
          ),
        );
      })
      .catch(UI.fail);
  }

  /* ── 시험해 보기 ── */
  function test() {
    var q = tq.value.trim();
    if (!q) {
      tq.focus();
      return;
    }
    UI.call('/api/try', { q: q })
      .then(function (r) {
        var title = r.refs
          ? r.ai
            ? 'AI가 이렇게 답합니다'
            : '이렇게 답합니다'
          : r.miss
            ? '답하지 못합니다'
            : '인사로 보고 답합니다';
        var links = (r.refs || r.options || []).map(function (x) {
          return h(
            'li',
            {},
            h(
              'button',
              {
                type: 'button',
                onclick: function () {
                  edit(x.id);
                },
              },
              r.refs ? h('span', { class: 'pen', text: x.title }) : x.title,
            ),
          );
        });
        var hidden = state.list.filter(function (x) {
          return x.check;
        }).length;
        UI.fill(
          out,
          h('p', { class: 'how' + (r.miss ? ' no' : ''), text: title }),
          h('p', { class: 'ans', text: r.text }),
          links.length ? h('ul', { 'aria-label': r.refs ? '근거' : '고르게 할 자료' }, links) : null,
          r.miss
            ? h('p', {
                class: 'hint',
                text: hidden
                  ? '확인 전인 자료 ' + hidden + '개는 답에 쓰지 않습니다.'
                  : '맞는 자료가 있으면 이 질문을 비슷한 표현에 더해 주세요.',
              })
            : null,
          r.miss
            ? h(
                'div',
                { class: 'row' },
                h('button', {
                  class: 'btn btn-sm',
                  type: 'button',
                  text: '이 질문으로 새 자료 만들기',
                  onclick: function () {
                    edit(null);
                    var i = mid.querySelector('input');
                    if (i) {
                      i.value = q;
                      state.dirty = true;
                    }
                  },
                }),
              )
            : null,
        );
      })
      .catch(UI.fail);
  }

  function act(body, say) {
    return UI.call('/api/answers', body)
      .then(function (r) {
        return load().then(function () {
          UI.counts(r.counts);
          if (say) UI.toast(say);
          return r;
        });
      })
      .catch(function (e) {
        UI.fail(e);
        return null;
      });
  }
  function load() {
    return UI.call('/api/answers').then(function (r) {
      state.list = r.list;
      state.cats = r.cats;
    });
  }
  window.addEventListener('beforeunload', function (e) {
    if (state.dirty) e.preventDefault();
  });
  window.addEventListener('hashchange', function () {
    var id = Number(location.hash.slice(1));
    if (id && id !== state.id) edit(id);
  });
  load()
    .then(function () {
      var want = Number(location.hash.slice(1));
      var first =
        state.list.filter(function (x) {
          return x.check;
        })[0] || state.list[0];
      var hit = state.list.some(function (x) {
        return x.id === want;
      });
      edit(hit ? want : first ? first.id : null, !hit);
    })
    .catch(function (e) {
      UI.fill(root, h('p', { class: 'loading', text: e.message }));
    });
})();
