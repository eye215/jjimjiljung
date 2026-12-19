// Smoothie experience: chains the existing mini-games
// 과일 고르기 → 과일 수확 → 스무디 제조 → 스무디 꾸미기 → 캐릭터가 들고 있기.
// Each game page loads this file with data-game="…". It does nothing unless the page was opened
// with ?flow=smoothie, so every game still runs and replays on its own exactly as before.
// What carries over: the chosen fruit (?fruits= / ?recipe=), how many were harvested (?have=),
// the made smoothie (?blend=) and the
// decorated design (localStorage, read by the character page).
(function () {
  var FLOW = 'smoothie';
  var script = document.currentScript;
  var params = new URLSearchParams(location.search);
  if (params.get('flow') !== FLOW) return;

  var game = script.dataset.game;
  var root = new URL('../', script.src); // …/minigames/
  var FRUIT_NAMES = { strawberry: '딸기', banana: '바나나', blueberry: '블루베리' };
  var KEYS = {
    decoWork: 'jjimjiljung-smoothie-deco-v1',          // 스무디 꾸미기's saved work-in-progress
    made: 'jjimjiljung-smoothie-result',                // 스무디 제조's last result
    design: 'jjimjiljung-smoothie-experience-design'    // the decorated design handed to the character
  };
  var $ = function (s) { return document.querySelector(s); };
  var url = function (name, extra) {
    var q = new URLSearchParams({ flow: FLOW });
    for (var k in extra || {}) q.set(k, extra[k]);
    return new URL(name + '/?' + q, root).href;
  };
  var go = function (name, extra) { location.assign(url(name, extra)); };
  var button = function (id, className, text, onClick) {
    var b = document.createElement('button');
    b.type = 'button'; b.id = id; b.className = className; b.textContent = text;
    b.addEventListener('click', onClick);
    return b;
  };
  var store = {
    get: function (k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
    remove: function (k) { try { localStorage.removeItem(k); } catch (e) { /* private mode */ } }
  };
  var restartExperience = function () { location.assign(new URL('smoothie-experience/', root).href); };

  if (game === 'harvest') {
    var fruit = params.get('fruits');
    // No fruit chosen yet (or more than one): pick one first.
    if (!FRUIT_NAMES[fruit]) { location.replace(new URL('smoothie-experience/', root).href); return; }
    // A pass through the harvest starts a new experience: forget the last decoration.
    store.remove(KEYS.decoWork); store.remove(KEYS.design);
    $('#intro-title').textContent = FRUIT_NAMES[fruit] + ' 수확';
    var next = button('flow-next', 'mg-btn', '다음', function () {
      // The harvested fruit goes along: the smoothie is made from this basket.
      var have = window.__harvest ? window.__harvest.score : 0;
      go('smoothie-make', { recipe: fruit, have: have });
    });
    next.style.marginTop = '10px';
    $('#again').after(next);
  }

  if (game === 'smoothie-make') {
    var recipe = params.get('recipe');
    // The game opens straight on this recipe (?recipe=); after 다시 만들기 it is picked again.
    if (FRUIT_NAMES[recipe]) {
      new MutationObserver(function () {
        if ($('#app').dataset.step !== 'select') return;
        var pick = $('.recipe[data-recipe="' + recipe + '"]'); if (pick) pick.click();
      }).observe($('#app'), { attributes: true, attributeFilter: ['data-step'] });
    }
    // '다음' takes the place of the '꾸미러 가기' placeholder (it only showed a toast).
    var decorate = $('#decorate');
    decorate.after(button('flow-next', 'primary inline', '다음', function () {
      var r = store.get(KEYS.made) || {};
      var blend = { base: r.recipeId || recipe || 'strawberry', colors: r.color ? [r.color] : [], name: r.name || '' };
      go('smoothie-decorate', { blend: JSON.stringify(blend) });
    }));
    decorate.style.display = 'none';
  }

  if (game === 'smoothie-decorate') {
    var row = document.createElement('div');
    row.className = 'actions flow-actions';
    row.append(
      button('flow-restart', 'ghost-btn', '처음부터 다시 하기', restartExperience),
      button('flow-give', 'primary-btn', '캐릭터에게 주기', function () {
        if (window.SmoothieDeco) store.set(KEYS.design, window.SmoothieDeco.design);
        go('smoothie-character');
      })
    );
    $('.photo-panel .actions').after(row);
  }

  if (game === 'smoothie-character') {
    $('#restart').hidden = false; $('#finish').hidden = false;
    $('#restart').addEventListener('click', restartExperience);
    $('#finish').addEventListener('click', finish);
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
    clearTimeout(t._toastTimer); // shared with the page's own toasts
    t._toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2600);
  }
})();
