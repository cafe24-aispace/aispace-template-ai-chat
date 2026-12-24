/* 다른 사이트에 붙는 상담 버튼과 창. 붙인 사이트의 모양과 섞이지 않게 버튼은 그림자 영역에, 창은 iframe 에 둡니다 */
(function () {
  var conf = /*CONFIG*/ {};
  var me = document.currentScript;
  if (!me || window.__aichat) return;
  window.__aichat = true;
  var base = new URL(me.src).origin;
  if (location.origin !== base && conf.sites.indexOf(location.origin) < 0) {
    console.warn(
      '[상담 창] ' +
        location.origin +
        ' 은 상담 창을 붙일 수 있는 주소가 아닙니다. 관리 화면의 설정, 사이트에 붙이기에서 이 주소를 더해 주세요.',
    );
    return;
  }

  var css =
    ':host{all:initial;position:fixed;z-index:2147483000;bottom:20px;' +
    conf.side +
    ':20px;font-family:"Pretendard Variable",Pretendard,-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Malgun Gothic",sans-serif}' +
    'button{all:unset;box-sizing:border-box;display:flex;align-items:center;justify-content:center;min-height:52px;padding:0 22px;border-radius:10px;background:' +
    conf.color +
    ';color:#fff;font-family:inherit;font-size:16px;font-weight:650;cursor:pointer;box-shadow:0 6px 20px rgba(15,25,25,.24)}' +
    'button:hover{filter:brightness(.9)}button:focus-visible{outline:3px solid #fff;box-shadow:0 0 0 6px ' +
    conf.color +
    '}' +
    'button i{display:none;min-width:20px;height:20px;margin-left:9px;border-radius:10px;background:#fff;color:' +
    conf.color +
    ';font-size:13px;font-weight:700;line-height:20px;text-align:center;font-style:normal}button.new i{display:block}' +
    'iframe{display:none;position:fixed;bottom:84px;' +
    conf.side +
    ':20px;width:400px;height:min(660px,calc(100vh - 110px));border:0;border-radius:12px;background:#fff;box-shadow:0 14px 50px rgba(15,25,25,.28)}' +
    '.open iframe{display:block}' +
    '@media(max-width:520px){iframe{inset:0;width:100%;height:100%;border-radius:0}.open button{display:none}}';

  function start() {
    var host = document.createElement('div');
    var root = host.attachShadow({ mode: 'closed' });
    try {
      var sheet = new CSSStyleSheet();
      sheet.replaceSync(css);
      root.adoptedStyleSheets = [sheet];
    } catch (e) {
      var style = document.createElement('style');
      style.textContent = css;
      root.append(style);
    }
    var box = document.createElement('div');
    var button = document.createElement('button');
    var label = document.createElement('span');
    var badge = document.createElement('i');
    var frame = null;
    label.textContent = conf.label;
    button.type = 'button';
    button.setAttribute('aria-expanded', 'false');
    button.setAttribute('aria-label', conf.label);
    button.append(label, badge);
    box.append(button);
    root.append(box);
    document.body.append(host);

    function toggle(open) {
      if (open && !frame) {
        /* 처음 눌렀을 때 창을 부릅니다. 그 전에는 붙인 사이트를 느리게 하지 않습니다 */
        frame = document.createElement('iframe');
        frame.title = conf.title;
        frame.src = base + '/embed?from=' + encodeURIComponent(location.origin + location.pathname);
        box.prepend(frame);
      }
      box.classList.toggle('open', open);
      button.setAttribute('aria-expanded', String(open));
      label.textContent = open ? '닫기' : conf.label;
      if (open) {
        button.classList.remove('new');
        badge.textContent = '';
        frame.focus();
      } else button.focus();
    }
    button.addEventListener('click', function () {
      toggle(!box.classList.contains('open'));
    });
    window.addEventListener('message', function (e) {
      if (!frame || e.source !== frame.contentWindow || e.origin !== base || !e.data) return;
      if (e.data.aichat === 'close') toggle(false);
      if (e.data.aichat === 'new' && !box.classList.contains('open')) {
        badge.textContent = String((Number(badge.textContent) || 0) + (Number(e.data.n) || 1));
        button.classList.add('new');
        button.setAttribute('aria-label', conf.label + ', 새 답이 있습니다');
      }
    });
  }
  if (document.body) start();
  else document.addEventListener('DOMContentLoaded', start);
})();
