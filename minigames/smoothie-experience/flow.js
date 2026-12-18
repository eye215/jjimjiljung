// Smoothie experience: chains the three existing mini-games
// (과일 수확 → 스무디 제조 → 스무디 꾸미기) without touching their code.
// Each game page loads this file with data-game="…". It does nothing unless the page was opened
// with ?flow=smoothie, so every game still runs and replays on its own exactly as before.
(function () {
  var FLOW = 'smoothie';
  var script = document.currentScript;
  if (new URLSearchParams(location.search).get('flow') !== FLOW) return;

  var game = script.dataset.game;
  var root = new URL('../', script.src); // …/minigames/
  var DECO_WORK_KEY = 'jjimjiljung-smoothie-deco-v1'; // 스무디 꾸미기's saved work-in-progress
  var $ = function (s) { return document.querySelector(s); };
  var go = function (name) { location.assign(new URL(name + '/?flow=' + FLOW, root).href); };
  var button = function (id, className, text, onClick) {
    var b = document.createElement('button');
    b.type = 'button'; b.id = id; b.className = className; b.textContent = text;
    b.addEventListener('click', onClick);
    return b;
  };

  if (game === 'harvest') {
    // A pass through the harvest starts a new experience: forget the last decoration.
    try { localStorage.removeItem(DECO_WORK_KEY); } catch (e) { /* private mode */ }
    var next = button('flow-next', 'mg-btn', '다음', function () { go('smoothie-make'); });
    next.style.marginTop = '10px';
    $('#again').after(next);
  }

  if (game === 'smoothie-make') {
    // '다음' takes the place of the '꾸미러 가기' placeholder (it only showed a toast).
    var decorate = $('#decorate');
    decorate.after(button('flow-next', 'primary inline', '다음', function () { go('smoothie-decorate'); }));
    decorate.style.display = 'none';
  }

  if (game === 'smoothie-decorate') {
    var row = document.createElement('div');
    row.className = 'actions flow-actions';
    row.append(
      button('flow-restart', 'ghost-btn', '처음부터 다시 하기', function () { go('harvest'); }),
      button('flow-finish', 'primary-btn', '체험 완료', finish)
    );
    $('.photo-panel .actions').after(row);
  }

  function finish() {
    var message = { type: 'smoothie-experience:complete' };
    try {
      if (window.parent !== window) window.parent.postMessage(message, '*');
      if (window.opener) window.opener.postMessage(message, '*');
    } catch (e) { /* cross-origin host gone */ }
    window.dispatchEvent(new CustomEvent('smoothie-experience:complete'));
    var t = $('#toast');
    t.textContent = '스무디 체험을 모두 마쳤어요! 함께해 줘서 고마워요 💗';
    t.classList.add('show');
    clearTimeout(finish.t);
    finish.t = setTimeout(function () { t.classList.remove('show'); }, 2600);
  }
})();
