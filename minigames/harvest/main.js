// Page glue: wires the harvest game to its HUD and cards. Config comes from the URL,
// e.g. ?time=45&goal=20&fruits=strawberry (see README.md).
import { createHarvestGame, DEFAULTS } from './game.js?v=mg-2';
import { readConfig } from '../common/minigame.js?v=mg-2';

const $ = s => document.querySelector(s);
const app = $('#app'), stage = $('#stage');
const config = readConfig(DEFAULTS);
const game = createHarvestGame({ container: stage, config });
window.__harvest = game;
const cfg = game.config;

const setScreen = s => { app.dataset.screen = s; };
$('#intro-time').textContent = cfg.time; $('#intro-goal').textContent = cfg.goal; $('#goal-n').textContent = cfg.goal; $('#timer-text').textContent = cfg.time;

// HUD and how-to icons are rendered from the real 3D fruit models.
$('#goal-icons').innerHTML = game.fruits.map(f => `<img alt="${f.name}" src="${game.icon(f.id, true, 96)}">`).join('');
const main = game.fruits[0];
$('#howto').innerHTML = `
  <figure><img alt="" src="${game.icon(main.id, false)}"><figcaption>덜 익음</figcaption></figure>
  <span class="arrow">›</span>
  <figure class="ok"><img alt="" src="${game.icon(main.id, true)}"><figcaption>익으면 톡!</figcaption></figure>
  <span class="arrow">›</span>
  <figure><img alt="" src="${game.icon(game.fruits[1]?.id || main.id, true)}"><figcaption>바구니로 쏙</figcaption></figure>`;
requestAnimationFrame(() => $('#loading').classList.add('done'));

const timerBar = $('#timer-bar'), timerText = $('#timer-text'), timer = $('#timer'), goal = $('#goal');
let lastScore = 0;
game.on('progress', p => {
  timerText.textContent = Math.ceil(p.timeLeft);
  timerBar.style.strokeDashoffset = String(113.1 * (1 - p.timeLeft / cfg.time));
  timer.classList.toggle('urgent', p.timeLeft <= 5 && p.timeLeft > 0);
  $('#score').textContent = p.score;
  $('#goal-bar').style.width = Math.min(100, p.score / p.goal * 100) + '%';
  if (p.score !== lastScore) { goal.classList.remove('bump'); void goal.offsetWidth; goal.classList.add('bump'); lastScore = p.score; }
});

function float(text, x, y, cls) {
  const el = document.createElement('div'); el.className = 'mg-float ' + cls; el.textContent = text;
  el.style.left = x + 'px'; el.style.top = y + 'px'; $('#floats').appendChild(el);
  el.addEventListener('animationend', () => el.remove());
}
game.on('pick', e => float('+1', e.x, e.y - 10, 'plus'));
game.on('combo', e => float(`${e.n} 콤보!`, e.x, e.y - 34, e.n >= 5 ? 'combo big' : 'combo'));
game.on('notyet', e => float('아직 덜 익었어요', e.x, e.y - 20, 'notyet'));

const countdown = $('#countdown');
game.on('countdown', n => {
  countdown.hidden = false; countdown.textContent = n > 0 ? n : '시작!';
  countdown.className = 'mg-countdown' + (n > 0 ? '' : ' go'); void countdown.offsetWidth; countdown.classList.add('pop');
  if (n === 0) setTimeout(() => { countdown.hidden = true; }, 900);
});

game.on('end', r => {
  setScreen(r.success ? 'success' : 'fail');
  $('#result-kicker').textContent = r.success ? '미션 성공' : '시간 종료';
  $('#result-title').textContent = r.success ? '바구니 가득 수확 완료!' : '조금만 더 힘내 볼까요?';
  const fruitStats = game.fruits.map(f => `<li><img alt="" src="${game.icon(f.id, true, 96)}"><span>${f.name}<b>${r.details.counts[f.id] || 0}개</b></span></li>`).join('');
  const extra = [
    `<li><span class="num">${r.score}</span><span>총 수확<b>${r.score} / ${r.goal}</b></span></li>`,
    `<li><span class="num">x${r.details.maxCombo}</span><span>최고 콤보<b>${r.details.maxCombo}연속</b></span></li>`,
    r.success ? `<li><span class="num">${Math.ceil(r.timeLeft)}</span><span>남은 시간<b>${r.timeLeft.toFixed(1)}초</b></span></li>` : ''
  ].join('');
  $('#result-stats').innerHTML = fruitStats + extra;
  $('#result').hidden = false;
  $('#again').focus({ preventScroll: true });
});

function begin() { $('#intro').hidden = true; $('#result').hidden = true; setScreen('play'); game.start(); }
$('#start').addEventListener('click', begin);
$('#again').addEventListener('click', begin);
$('#sound').addEventListener('click', e => {
  const muted = !game.sounds.muted; game.sounds.muted = muted;
  e.currentTarget.setAttribute('aria-pressed', String(muted)); e.currentTarget.setAttribute('aria-label', muted ? '소리 켜기' : '소리 끄기');
});
