/* 서버가 그린 화면(로그인, 처음 준비, 설정)에서 함께 쓰는 작은 동작들 */
(function () {
  /* 휴대전화의 왼쪽 목록 */
  var menu = document.getElementById('menu');
  var side = document.getElementById('side');
  var shade = document.getElementById('shade');
  function slide(open) {
    side.classList.toggle('open', open);
    shade.classList.toggle('open', open);
    menu.setAttribute('aria-expanded', open);
  }
  if (menu) {
    menu.addEventListener('click', function () {
      slide(!side.classList.contains('open'));
    });
    shade.addEventListener('click', function () {
      slide(false);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') slide(false);
    });
  }

  /* 좁은 화면에서 지금 보는 설정 이름이 보이게 */
  var tab = document.querySelector('.tabs a[aria-current]');
  if (tab && tab.offsetLeft - tab.parentNode.offsetLeft + tab.offsetWidth > tab.parentNode.clientWidth) {
    tab.parentNode.scrollLeft = tab.offsetLeft - tab.parentNode.offsetLeft - 60;
  }

  /* data-ask 가 있는 양식은 보내기 전에 한 번 묻습니다. 나중에 그려진 양식에도 통하게 문서에서 듣습니다 */
  document.addEventListener(
    'submit',
    function (e) {
      var ask = e.target.getAttribute && e.target.getAttribute('data-ask');
      if (ask && !window.confirm(ask)) e.preventDefault();
    },
    true,
  );

  /* data-copy 는 누르면 그 글을 복사합니다 */
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-copy]');
    if (!b) return;
    var from = document.querySelector(b.dataset.copy);
    var text = from ? from.value || from.textContent : '';
    navigator.clipboard.writeText(text).then(
      function () {
        b.textContent = '복사했습니다';
      },
      function () {
        if (from && from.select) from.select();
        b.textContent = '글을 골라 두었습니다. 복사해 주세요';
      },
    );
  });

  /* 처음 준비에서 구성을 고르면 어울리는 색도 함께 고릅니다 */
  document.querySelectorAll('[name=kind][data-pal]').forEach(function (k) {
    k.addEventListener('change', function () {
      var p = document.querySelector('[name=palette][value=' + k.dataset.pal + ']');
      if (p) p.checked = true;
    });
  });

  /* 상담 시간에서 쉬는 날을 고르면 시각을 적지 않아도 됩니다 */
  document.querySelectorAll('[data-day]').forEach(function (box) {
    var on = box.querySelector('input[type=checkbox]');
    function paint() {
      box.classList.toggle('off', !on.checked);
      box.querySelectorAll('input[type=time]').forEach(function (t) {
        t.disabled = !on.checked;
      });
    }
    on.addEventListener('change', paint);
    paint();
  });
})();
