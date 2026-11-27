'use strict';

/* =========================================================
   聪明格 · KenKen
   离线单页游戏逻辑
   ========================================================= */

window.__errors = [];
window.addEventListener('error', e => { window.__errors.push(String(e.message || e.error)); });

const LEVELS = {
  easy:   { key:'easy',   name:'简单', n:4, limit:300,  desc:'轻松上手', timeText:'5 分钟',  accent:'#2E8B72', tint:'#E2F2EA', dots:1 },
  medium: { key:'medium', name:'中等', n:5, limit:480,  desc:'少提示挑战', timeText:'8 分钟',  accent:'#3F6FAE', tint:'#E8EFF9', dots:2 },
  hard:   { key:'hard',   name:'困难', n:6, limit:720,  desc:'烧脑推理', timeText:'12 分钟', accent:'#B47A1E', tint:'#FBF0D7', dots:3 },
  expert: { key:'expert', name:'大师', n:7, limit:1080, desc:'终极试炼', timeText:'18 分钟', accent:'#A34C47', tint:'#F8E8E4', dots:4 },
  speed4: { key:'speed4', name:'极速 4×4', n:4, limit:120, desc:'2 分钟倒计时', timeText:'2 分钟', accent:'#D95C43', tint:'#FBE5DF', dots:0, source:'easy' },
  speed5: { key:'speed5', name:'极速 5×5', n:5, limit:180, desc:'3 分钟倒计时', timeText:'3 分钟', accent:'#C55338', tint:'#FBE4DA', dots:0, source:'medium' },
  speed6: { key:'speed6', name:'极速 6×6', n:6, limit:240, desc:'4 分钟倒计时', timeText:'4 分钟', accent:'#B44A32', tint:'#F7DCD2', dots:0, source:'hard' }
};
const LEVEL_ORDER = ['easy','medium','hard','expert'];
const LEVELS24 = {
  easy:   { key:'easy',   name:'简单', range:'1–6',  limit:120, desc:'轻松热身', timeText:'2 分钟', accent:'#2E8B72', tint:'#E2F2EA' },
  medium: { key:'medium', name:'中等', range:'1–9',  limit:180, desc:'数字进阶', timeText:'3 分钟', accent:'#3F6FAE', tint:'#E8EFF9' },
  hard:   { key:'hard',   name:'困难', range:'1–13', limit:300, desc:'高手挑战', timeText:'5 分钟', accent:'#B47A1E', tint:'#FBF0D7' }
};
const LEVEL24_ORDER = ['easy','medium','hard'];
const CHALLENGE = { limit:600, stages:['easy','medium','hard'] };
const EXAM_LEVELS = { 4:'easy', 5:'medium', 6:'hard' };
const SPEED_LIMITS = { 4:120, 5:180, 6:240 };
const OP = { '+':'+', '−':'−', '×':'×', '÷':'÷', '=':'' };
const STORE_KEY = 'cmg_stats_v1';
const STORE24_KEY = 'cmg_24_stats_v1';

// 极速挑战复用 4×4 题库
if (typeof PUZZLES !== 'undefined') {
  PUZZLES.speed4 = PUZZLES.easy;
  PUZZLES.speed5 = PUZZLES.medium;
  PUZZLES.speed6 = PUZZLES.hard;
}

const $ = (id) => document.getElementById(id);
const boardEl = $('board');
const padEl = $('pad');
const modalRoot = $('modalRoot');
const toastEl = $('toast');
const confettiEl = $('confetti');
const homeScreen = $('homeScreen');
const gameScreen = $('gameScreen');
const home24Screen = $('home24Screen');
const game24Screen = $('game24Screen');
const homeSudokuScreen = $('homeSudokuScreen');
const gameSudokuScreen = $('gameSudokuScreen');

let stats = null;
let stats24 = null;
let state = null;
let state24 = null;
let currentMode = 'kenken';
let tileSeq = 1;
let modalOpen = false;
let modalAction = null;
let modalOnClose = null;
let modalDismissible = true;
let toastTimer = null;
let audioCtx = null;

/* ---------- storage ---------- */
const Store = {
  get(key){
    try{
      if (window.AndroidStorage && typeof window.AndroidStorage.getItem === 'function') {
        return window.AndroidStorage.getItem(key);
      }
      return window.localStorage.getItem(key);
    }catch(e){ return null; }
  },
  set(key, value){
    try{
      if (window.AndroidStorage && typeof window.AndroidStorage.setItem === 'function') {
        window.AndroidStorage.setItem(key, value);
        return;
      }
      window.localStorage.setItem(key, value);
    }catch(e){ /* 忽略存储失败 */ }
  }
};

function loadStats(){
  let raw = null;
  try { raw = JSON.parse(Store.get(STORE_KEY) || '{}'); } catch(e) { raw = {}; }
  const s = Object.assign({
    completed: 0,
    best: {},
    seen: {},
    dailyDone: {},
    sound: true,
    lastLevel: 'easy',
    examBest4: 0,
    examBest5: 0,
    examBest6: 0,
    examAttempts: 0
  }, raw || {});
  if (!s.best || typeof s.best !== 'object') s.best = {};
  if (!s.speedBest || typeof s.speedBest !== 'object') s.speedBest = {};
  if (!s.examBest || typeof s.examBest !== 'object') s.examBest = {};
  if (typeof s.examAttempts !== 'number' || s.examAttempts < 0) s.examAttempts = 0;
  if (!s.seen || typeof s.seen !== 'object') s.seen = {};
  if (!s.dailyDone || typeof s.dailyDone !== 'object') s.dailyDone = {};
  if (!LEVELS[s.lastLevel]) s.lastLevel = 'easy';
  if (typeof s.completed !== 'number' || s.completed < 0) s.completed = 0;
  [4,5,6].forEach(n => { const k = 'examBest' + n; if (typeof s[k] !== 'number' || s[k] < 0 || s[k] > 100) s[k] = 0; });
  if (typeof s.examAttempts !== 'number' || s.examAttempts < 0) s.examAttempts = 0;
  s.sound = s.sound !== false;
  return s;
}
function saveStats(){
  try { Store.set(STORE_KEY, JSON.stringify(stats)); } catch(e) {}
}

function loadStats24(){
  let raw = null;
  try { raw = JSON.parse(Store.get(STORE24_KEY) || '{}'); } catch(e) { raw = {}; }
  const s = Object.assign({
    completed: 0,
    best: {},
    speedBest: {},
    examBest: {},
    examAttempts: 0,
    seen: {},
    sound: true,
    lastLevel: 'easy'
  }, raw || {});
  if (!s.best || typeof s.best !== 'object') s.best = {};
  if (!s.speedBest || typeof s.speedBest !== 'object') s.speedBest = {};
  if (!s.examBest || typeof s.examBest !== 'object') s.examBest = {};
  if (typeof s.examAttempts !== 'number' || s.examAttempts < 0) s.examAttempts = 0;
  if (!s.seen || typeof s.seen !== 'object') s.seen = {};
  if (!LEVELS24[s.lastLevel]) s.lastLevel = 'easy';
  if (typeof s.completed !== 'number' || s.completed < 0) s.completed = 0;
  return s;
}
function saveStats24(){
  try { Store.set(STORE24_KEY, JSON.stringify(stats24)); } catch(e) {}
}

/* ---------- helpers ---------- */
const pad2 = (n) => String(n).padStart(2, '0');
function formatClock(totalSeconds){
  const s = Math.max(0, Math.ceil(totalSeconds));
  const m = Math.floor(s / 60);
  return pad2(m) + ':' + pad2(s % 60);
}
function formatBest(totalSeconds){
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) return '--:--';
  const s = Math.max(1, Math.round(totalSeconds));
  return pad2(Math.floor(s / 60)) + ':' + pad2(s % 60);
}
function dateKey(d = new Date()){
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
}
function hashString(str){
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function getDaily(){
  const d = new Date();
  const key = dateKey(d);
  const levelKey = 'medium';
  const list = PUZZLES[levelKey] || [];
  const index = list.length ? hashString(key + ':' + levelKey) % list.length : 0;
  const week = ['周日','周一','周二','周三','周四','周五','周六'][d.getDay()];
  return { key, date:d, levelKey, index, week };
}
function calcStreak(done){
  const d = new Date();
  d.setHours(12,0,0,0);
  if (!done[dateKey(d)]) d.setDate(d.getDate() - 1);
  let count = 0;
  while (done[dateKey(d)] && count < 366) {
    count++;
    d.setDate(d.getDate() - 1);
  }
  return count;
}
function icon(id, cls = ''){
  return '<svg class="icon ' + cls + '"><use href="#i-' + id + '"/></svg>';
}
function escapeHTML(str){
  return String(str).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

/* ---------- sound / haptic ---------- */
function ensureAudio(){
  if (!stats || !stats.sound) return null;
  try{
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    return audioCtx;
  }catch(e){ return null; }
}
function tone(freq, duration = 0.06, type = 'sine', volume = 0.035, delay = 0){
  const ctx = ensureAudio();
  if (!ctx) return;
  try{
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(volume, t0 + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }catch(e){}
}
function vibrate(pattern){
  if (!stats || !stats.sound) return;
  try { if (navigator.vibrate) navigator.vibrate(pattern); } catch(e){}
}
function sfxPlace(){
  tone(560, 0.05, 'sine', 0.028);
  vibrate(8);
}
function sfxErase(){
  tone(280, 0.045, 'sine', 0.02);
  vibrate(5);
}
function sfxHint(){
  tone(660, 0.08, 'sine', 0.03);
  tone(880, 0.09, 'sine', 0.025, 0.07);
  vibrate([8, 30, 8]);
}
function sfxWin(){
  [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.16, 'triangle', 0.035, i * 0.11));
  vibrate([12, 40, 12, 40, 24]);
}
function sfxTimeUp(){
  tone(300, 0.16, 'sine', 0.03);
  tone(220, 0.25, 'sine', 0.03, 0.13);
  vibrate([20, 60, 20]);
}
function sfxReveal(){
  tone(520, 0.08, 'sine', 0.025);
  tone(392, 0.12, 'sine', 0.02, 0.08);
}

/* ---------- home ---------- */
function renderHome(){
  $('statCompleted').textContent = stats.completed || 0;
  $('statStreak').textContent = calcStreak(stats.dailyDone);
  const bests = LEVEL_ORDER
    .map(k => stats.best[k])
    .filter(v => Number.isFinite(v) && v > 0);
  $('statBest').textContent = bests.length ? formatBest(Math.min.apply(null, bests)) : '--:--';

  $('levelGrid').innerHTML = LEVEL_ORDER.map(key => {
    const level = LEVELS[key];
    const best = stats.best[key];
    const dots = [1,2,3,4].map(i => '<i class="' + (i <= level.dots ? 'on' : '') + '"></i>').join('');
    return '<button class="level-card" data-level="' + key + '" style="--accent:' + level.accent + ';--tint:' + level.tint + '">' +
      '<div class="level-top"><span class="level-size">' + level.n + '×' + level.n + '</span><span class="level-time">' + icon('clock') + level.timeText + '</span></div>' +
      '<div class="level-name">' + level.name + '</div>' +
      '<div class="level-desc">' + level.desc + '</div>' +
      '<div class="level-best">最佳 <b>' + formatBest(best) + '</b></div>' +
      '<span class="level-arrow">' + icon('chev') + '</span>' +
      '<span class="level-dots" style="position:absolute;left:13px;bottom:13px;display:none">' + dots + '</span>' +
    '</button>';
  }).join('');

  const daily = getDaily();
  const level = LEVELS[daily.levelKey];
  const done = !!stats.dailyDone[daily.key];
  $('dailyKicker').textContent = '每日挑战 · ' + (daily.date.getMonth() + 1) + '月' + daily.date.getDate() + '日 ' + daily.week;
  $('dailyTitle').textContent = level.n + '×' + level.n + ' ' + level.name + ' · ' + Math.round(level.limit / 60) + ' 分钟';
  $('dailyGo').innerHTML = (done ? '再挑战' : '去挑战') + icon('chev');
  $('dailyCard').classList.toggle('done', done);
  $('dailyCard').querySelector('.daily-icon').innerHTML = icon(done ? 'check' : 'calendar');

  updateSoundIcon();
}

function updateSoundIcon(){
  const on = !!(stats && stats.sound);
  ['soundBtn','sound24Btn','soundSudokuBtn'].forEach(id => {
    const el = $(id);
    if (!el) return;
    el.innerHTML = icon(on ? 'sound' : 'mute');
    el.setAttribute('aria-label', on ? '关闭音效' : '打开音效');
  });
}

function updateModeTabs(){
  document.querySelectorAll('.mode-tab').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.mode === currentMode);
  });
}

function showHome(){
  stopTimer();
  stopTimer24();
  stopSudokuTimer();
  state = null;
  state24 = null;
  stateS = null;
  currentMode = 'kenken';
  document.body.classList.remove('playing');
  gameScreen.classList.add('hidden');
  game24Screen.classList.add('hidden');
  gameSudokuScreen.classList.add('hidden');
  home24Screen.classList.add('hidden');
  homeSudokuScreen.classList.add('hidden');
  homeScreen.classList.remove('hidden');
  closeModal(true);
  updateModeTabs();
  renderHome();
  window.scrollTo(0, 0);
}

function show24Home(){
  stopTimer();
  stopTimer24();
  stopSudokuTimer();
  state = null;
  state24 = null;
  stateS = null;
  currentMode = '24';
  document.body.classList.remove('playing');
  gameScreen.classList.add('hidden');
  game24Screen.classList.add('hidden');
  gameSudokuScreen.classList.add('hidden');
  homeScreen.classList.add('hidden');
  homeSudokuScreen.classList.add('hidden');
  home24Screen.classList.remove('hidden');
  closeModal(true);
  updateModeTabs();
  render24Home();
  window.scrollTo(0, 0);
}

function setMode(mode){
  if (mode === currentMode) return;
  if (mode === '24') show24Home();
  else if (mode === 'sudoku') showSudokuHome();
  else showHome();
}

/* ---------- screen / sizing ---------- */
function fitBoard(){
  const widthLimit = Math.min(window.innerWidth - 34, 410);
  const heightLimit = Math.max(246, window.innerHeight - 300);
  const size = Math.max(246, Math.min(widthLimit, heightLimit, 410));
  document.documentElement.style.setProperty('--board', size + 'px');
}

/* ---------- start game ---------- */
function pickPuzzle(levelKey, opts = {}){
  const list = PUZZLES[levelKey] || [];
  if (!list.length) return null;
  const seen = Array.isArray(stats.seen[levelKey]) ? stats.seen[levelKey].filter(i => Number.isInteger(i) && i >= 0 && i < list.length) : [];
  let candidates = [];
  for (let i = 0; i < list.length; i++) {
    if (i === opts.avoid) continue;
    if (seen.indexOf(i) === -1) candidates.push(i);
  }
  if (!candidates.length) {
    for (let i = 0; i < list.length; i++) if (i !== opts.avoid) candidates.push(i);
    stats.seen[levelKey] = [];
  }
  const index = candidates[Math.floor(Math.random() * candidates.length)];
  const nextSeen = (stats.seen[levelKey] || []).slice();
  if (nextSeen.indexOf(index) === -1) nextSeen.push(index);
  stats.seen[levelKey] = nextSeen.length >= list.length ? [] : nextSeen;
  saveStats();
  return { index, puzzle: list[index] };
}

function startGame(levelKey, opts = {}){
  const level = LEVELS[levelKey];
  if (!level) return;
  stopTimer24();
  stopSudokuTimer();
  state24 = null;
  stateS = null;
  currentMode = 'kenken';
  game24Screen.classList.add('hidden');
  gameSudokuScreen.classList.add('hidden');
  home24Screen.classList.add('hidden');
  homeSudokuScreen.classList.add('hidden');
  let index = opts.index;
  let puzzle;
  if (Number.isInteger(index) && PUZZLES[levelKey] && PUZZLES[levelKey][index]) {
    puzzle = PUZZLES[levelKey][index];
  } else {
    const picked = pickPuzzle(levelKey, { avoid: opts.avoid });
    if (!picked) { toast('这个难度还没有题目'); return; }
    index = picked.index;
    puzzle = picked.puzzle;
  }
  const n = puzzle.n;
  const cageOf = new Int32Array(n * n).fill(-1);
  puzzle.cages.forEach((c, ci) => c.cells.forEach(cell => { cageOf[cell] = ci; }));

  const challengeStages = Array.isArray(opts.challengeStages) && opts.challengeStages.length ? opts.challengeStages : null;
  const totalLimit = challengeStages ? CHALLENGE.limit : level.limit;
  state = {
    levelKey, level, index, daily: !!opts.daily && !challengeStages, n, puzzle,
    challenge: !!challengeStages, challengeStages, stageIndex: 0,
    exam: !!opts.exam, examSize: opts.examSize || 4, examSnapshots: [], examFinished: false,
    solution: puzzle.solution.map(row => row.split('').map(Number)),
    cages: puzzle.cages, cageOf,
    grid: new Int32Array(n * n),
    givens: new Set(),
    hints: new Set(),
    selected: null,
    remaining: totalLimit,
    limit: totalLimit,
    deadline: 0,
    timerId: null,
    paused: false,
    finished: false,
    revealed: false,
    timedOut: false,
    hintsUsed: 0,
    stageHints: 0,
    warnedFull: false,
    lastLabel: '',
    cleanWin: false
  };
  puzzle.cages.forEach(c => {
    if (c.cells.length === 1) {
      state.givens.add(c.cells[0]);
      state.grid[c.cells[0]] = c.target;
    }
  });

  stats.lastLevel = levelKey;
  saveStats();

  homeScreen.classList.add('hidden');
  gameScreen.classList.remove('hidden');
  document.body.classList.add('playing');
  updateModeTabs();
  closeModal(true);
  fitBoard();
  renderGame();
  window.scrollTo(0, 0);
  startTimer();
  if (state.exam) setTimeout(() => toast('考试开始 · 10 分钟三关，交卷后评分'), 450);
  else if (state.challenge) setTimeout(() => toast('10 分钟连续计时，中途不能暂停'), 450);
}

function startChallenge(){
  if (typeof PUZZLES === 'undefined') return;
  stopTimer();
  stopTimer24();
  state = null;
  state24 = null;
  const stages = [];
  for (const key of CHALLENGE.stages) {
    const picked = pickPuzzle(key);
    if (!picked) { toast('题库暂时不完整'); return; }
    stages.push({ levelKey:key, index:picked.index, puzzle:picked.puzzle });
  }
  startGame(stages[0].levelKey, { index: stages[0].index, challengeStages: stages });
}

function startSpeed(size){
  const key = 'speed' + size;
  if (!LEVELS[key]) return;
  startGame(key);
}

function showSpeedChooser(){
  const bests = [4,5,6].map(n => n + '×' + n + ' 最佳 ' + formatBest(stats.best['speed' + n])).join('<br>');
  showModal({
    title: '极速模式 · 选择尺寸',
    icon: 'clock',
    tone: 'coral',
    dismissible: true,
    sub: '每题一局，倒计时内完成。<br>4×4 2 分钟 · 5×5 3 分钟 · 6×6 4 分钟<div style="margin-top:8px;color:#9A927F;font-size:9px;line-height:1.7">' + bests + '</div>',
    actions: [
      { label: '4×4 · 2 分钟', action: 's4', style: 'primary' },
      { label: '5×5 · 3 分钟', action: 's5', style: 'secondary' },
      { label: '6×6 · 4 分钟', action: 's6', style: 'secondary' },
      { label: '取消', action: 'cancel', style: 'ghost' }
    ],
    onAction: (action) => {
      if (action === 'cancel') { closeModal(); return; }
      const size = Number(action.slice(1));
      closeModal(true);
      ensureAudio();
      startSpeed(size);
    }
  });
}

function startExam(size){
  if (typeof PUZZLES === 'undefined') return;
  const levelKey = EXAM_LEVELS[size];
  if (!levelKey) return;
  stopTimer();
  stopTimer24();
  state = null;
  state24 = null;
  const stages = [];
  for (let i = 0; i < 3; i++) {
    const picked = pickPuzzle(levelKey);
    if (!picked) { toast('题库暂时不完整'); return; }
    stages.push({ levelKey, index:picked.index, puzzle:picked.puzzle });
  }
  startGame(levelKey, { index: stages[0].index, challengeStages: stages, exam: true, examSize: size });
}

function showExamChooser(){
  const bestText = [4,5,6].map(n => n + '×' + n + ' 最高 ' + ((stats['examBest' + n] || 0) > 0 ? stats['examBest' + n] + ' 分' : '--')).join('<br>');
  showModal({
    title: '考试模式 · 选择尺寸',
    icon: 'trophy',
    tone: 'blue',
    dismissible: true,
    sub: '10 分钟，连续完成 3 道<b>同一尺寸</b>的聪明格；不即时判错，交卷后统一评分。考试中不能暂停、不能提示、不能看答案。<div style="margin-top:8px;color:#9A927F;font-size:9px;line-height:1.7">' + bestText + '</div>',
    actions: [
      { label: '4×4 三关考试', action: 'e4', style: 'primary' },
      { label: '5×5 三关考试', action: 'e5', style: 'secondary' },
      { label: '6×6 三关考试', action: 'e6', style: 'secondary' },
      { label: '取消', action: 'cancel', style: 'ghost' }
    ],
    onAction: (action) => {
      if (action === 'cancel') { closeModal(); return; }
      const size = Number(action.slice(1));
      closeModal(true);
      ensureAudio();
      startExam(size);
    }
  });
}

function advanceChallenge(){
  if (!state || !state.challenge) return;
  const next = state.stageIndex + 1;
  if (next >= state.challengeStages.length) return;
  const remain = Math.max(0, (state.deadline - Date.now()) / 1000);
  if (remain <= 0) { timeUp(); return; }
  const stage = state.challengeStages[next];
  const level = LEVELS[stage.levelKey];
  const puzzle = stage.puzzle;
  const n = puzzle.n;
  const cageOf = new Int32Array(n * n).fill(-1);
  puzzle.cages.forEach((c, ci) => c.cells.forEach(cell => { cageOf[cell] = ci; }));
  state.levelKey = stage.levelKey;
  state.level = level;
  state.index = stage.index;
  state.puzzle = puzzle;
  state.n = n;
  state.solution = puzzle.solution.map(row => row.split('').map(Number));
  state.cages = puzzle.cages;
  state.cageOf = cageOf;
  state.grid = new Int32Array(n * n);
  state.givens = new Set();
  state.hints = new Set();
  state.selected = null;
  state.remaining = remain;
  state.stageIndex = next;
  state.stageHints = 0;
  state.finished = false;
  state.revealed = false;
  state.timedOut = false;
  state.warnedFull = false;
  state.cleanWin = false;
  state.lastLabel = '';
  puzzle.cages.forEach(c => {
    if (c.cells.length === 1) {
      state.givens.add(c.cells[0]);
      state.grid[c.cells[0]] = c.target;
    }
  });
  renderGame();
  if (state.exam) {
    toast('第 ' + next + ' 关已提交，进入第 ' + (next + 1) + ' 关');
  } else {
    tone(660, 0.09, 'sine', 0.03);
    tone(880, 0.11, 'sine', 0.025, 0.09);
    toast('第 ' + next + ' 关完成，进入第 ' + (next + 1) + ' 关');
  }
}

function renderGame(){
  if (!state) return;
  const level = state.level;
  const challenge = !!state.challenge;
  const exam = !!state.exam;
  const speed = level.key.indexOf('speed') === 0;
  const lvName = exam ? '考试模式' : (challenge ? '三关挑战' : (speed ? '极速' : level.name));
  const lvSmall = challenge
    ? '第' + (state.stageIndex + 1) + '/' + state.challengeStages.length + '关 · ' + level.n + '×' + level.n
    : (state.daily ? '每日挑战' : (speed ? level.n + '×' + level.n + ' · ' + level.timeText : level.n + '×' + level.n));
  const dotColor = exam ? '#2D5A84' : (challenge ? '#3F6FAE' : level.accent);
  const dotTint = exam ? '#DDEBF5' : (challenge ? '#E8EFF9' : level.tint);
  $('gameLevel').innerHTML = '<span class="dot" style="background:' + dotColor + ';box-shadow:0 0 0 3px ' + dotTint + '"></span><b>' + lvName + '</b><small>' + lvSmall + '</small>';
  $('gameLevel').style.setProperty('--dot', level.accent);
  boardEl.style.setProperty('--n', state.n);
  $('timerCard').className = 'timer-card';
  $('pauseBtn').disabled = false;
  state.paused = false;
  state.finished = false;
  state.revealed = false;
  state.timedOut = false;
  state.lastLabel = '';
  $('boardBanner').classList.add('hidden');
  $('boardBanner').textContent = '';
  $('gameTools').classList.remove('hidden');
  $('hintBtn').disabled = false;
  $('answerBtn').disabled = false;
  if (exam) {
    $('hintBtn').classList.add('hidden');
    $('answerBtn').classList.add('hidden');
    $('examSubmitBtn').classList.remove('hidden');
    $('examSubmitBtn').disabled = false;
    $('examSubmitBtn').querySelector('span').textContent = state.stageIndex === state.challengeStages.length - 1 ? '交卷评分' : '提交本题';
  } else {
    $('hintBtn').classList.remove('hidden');
    $('answerBtn').classList.remove('hidden');
    $('examSubmitBtn').classList.add('hidden');
  }
  buildBoard();
  buildPad();
  updateTimer();
  updateSoundIcon();
}

/* ---------- board ---------- */
function buildBoard(){
  boardEl.innerHTML = '';
  const n = state.n;
  const frag = document.createDocumentFragment();
  for (let i = 0; i < n * n; i++) {
    const cage = state.cages[state.cageOf[i]];
    const cell = document.createElement('button');
    cell.type = 'button';
    cell.className = 'cell';
    cell.dataset.i = String(i);
    if (state.givens.has(i)) cell.classList.add('given');
    if (i % n !== n - 1 && state.cageOf[i] !== state.cageOf[i + 1]) cell.classList.add('edge-r');
    if (i + n < n * n && state.cageOf[i] !== state.cageOf[i + n]) cell.classList.add('edge-b');
    if (cage.cells.length > 1 && i === Math.min.apply(null, cage.cells)) {
      const target = document.createElement('span');
      target.className = 'target' + ((String(cage.target).length + OP[cage.op].length) >= 4 ? ' long' : '');
      target.textContent = String(cage.target);
      if (OP[cage.op]) {
        const op = document.createElement('span');
        op.className = 'op';
        op.textContent = OP[cage.op];
        target.appendChild(op);
      }
      cell.appendChild(target);
    }
    const num = document.createElement('span');
    num.className = 'num';
    cell.appendChild(num);
    frag.appendChild(cell);
  }
  boardEl.appendChild(frag);
  renderBoard();
}

function getConflicts(){
  const conflicts = new Set();
  const n = state.n;
  const scan = (indices) => {
    const map = new Map();
    for (const i of indices) {
      const v = state.grid[i];
      if (!v) continue;
      if (!map.has(v)) map.set(v, []);
      map.get(v).push(i);
    }
    map.forEach(arr => { if (arr.length > 1) arr.forEach(i => conflicts.add(i)); });
  };
  for (let r = 0; r < n; r++) {
    const row = [];
    for (let c = 0; c < n; c++) row.push(r * n + c);
    scan(row);
  }
  for (let c = 0; c < n; c++) {
    const col = [];
    for (let r = 0; r < n; r++) col.push(r * n + c);
    scan(col);
  }
  return conflicts;
}

function renderBoard(popIndex = -1){
  if (!state) return;
  const n = state.n;
  const conflicts = state.exam ? new Set() : getConflicts();
  const selected = state.selected;
  const selectedVal = selected != null ? state.grid[selected] : 0;
  const selectedRow = selected != null ? Math.floor(selected / n) : -1;
  const selectedCol = selected != null ? selected % n : -1;
  for (let i = 0; i < n * n; i++) {
    const cell = boardEl.children[i];
    if (!cell) continue;
    const v = state.grid[i];
    const num = cell.querySelector('.num');
    num.textContent = v ? String(v) : '';
    const peer = selected != null && i !== selected && (Math.floor(i / n) === selectedRow || i % n === selectedCol);
    cell.classList.toggle('selected', i === selected);
    cell.classList.toggle('peer', peer);
    cell.classList.toggle('same', !!(selectedVal && v === selectedVal && i !== selected));
    cell.classList.toggle('conflict', conflicts.has(i));
    cell.classList.toggle('hint', state.hints.has(i));
    cell.classList.toggle('revealed-answer', !!(state.revealed && v && !state.givens.has(i)));
    cell.setAttribute('aria-label', '第' + (Math.floor(i / n) + 1) + '行第' + (i % n + 1) + '列，' + (v ? '数字' + v : '空格') + (state.givens.has(i) ? '，题目给定' : ''));
    cell.setAttribute('aria-pressed', i === selected ? 'true' : 'false');
    if (i === popIndex) {
      cell.classList.remove('pop');
      void cell.offsetWidth;
      cell.classList.add('pop');
      setTimeout(() => { if (cell) cell.classList.remove('pop'); }, 220);
    }
  }
}

/* ---------- timer ---------- */
function startTimer(){
  if (!state) return;
  state.deadline = Date.now() + state.remaining * 1000;
  stopTimer();
  state.timerId = setInterval(tick, 200);
  tick();
}
function stopTimer(){
  if (state && state.timerId) {
    clearInterval(state.timerId);
    state.timerId = null;
  }
}
function tick(){
  if (!state || state.paused || state.finished) return;
  state.remaining = Math.max(0, (state.deadline - Date.now()) / 1000);
  updateTimer();
  if (state.remaining <= 0) timeUp();
}
function updateTimer(){
  if (!state) return;
  const remain = Math.max(0, state.remaining);
  const text = formatClock(remain);
  if ($('timerValue').textContent !== text) $('timerValue').textContent = text;
  const ratio = Math.max(0, Math.min(1, remain / state.limit));
  $('timerBar').style.width = (ratio * 100).toFixed(2) + '%';
  let label = state.challenge ? '第 ' + (state.stageIndex + 1) + '/' + state.challengeStages.length + ' 关 · 剩余' : '剩余时间';
  if (state.paused) label = '已暂停';
  else if (state.timedOut) label = '时间到';
  else if (state.revealed) label = '已显示答案';
  else if (state.finished) label = '已完成';
  if (state.lastLabel !== label) { $('timerLabel').textContent = label; state.lastLabel = label; }
  const card = $('timerCard');
  const warnAt = Math.min(120, Math.max(30, state.limit * 0.2));
  const dangerAt = Math.min(60, Math.max(10, state.limit * 0.1));
  card.classList.toggle('danger', remain <= dangerAt && !state.finished && !state.paused);
  card.classList.toggle('warn', remain > dangerAt && remain <= warnAt && !state.finished && !state.paused);
  const pauseIcon = state.paused ? 'play' : 'pause';
  $('pauseBtn').innerHTML = icon(pauseIcon);
  $('pauseBtn').setAttribute('aria-label', state.challenge ? '三关挑战不能暂停' : (state.paused ? '继续' : '暂停'));
  $('pauseBtn').disabled = state.finished || !!state.challenge;
}
function disablePad(){
  padEl.querySelectorAll('button').forEach(b => { b.disabled = true; });
}
function timeUp(){
  if (!state || state.finished) return;
  if (state.exam) {
    state.finished = true;
    state.timedOut = true;
    state.remaining = 0;
    stopTimer();
    updateTimer();
    snapshotExamStage();
    finishExam(true);
    return;
  }
  state.finished = true;
  state.timedOut = true;
  state.remaining = 0;
  stopTimer();
  updateTimer();
  $('boardBanner').textContent = '时间到 · 可以查看答案';
  $('boardBanner').classList.remove('hidden');
  disablePad();
  $('hintBtn').disabled = true;
  sfxTimeUp();
  setTimeout(() => {
    if (!state || !state.timedOut) return;
    showModal({
      title: '时间到',
      sub: state24.mode === 'speed' ? '2 分钟到，可以查看答案或再试一局。' : '倒计时结束啦。可以查看答案，或者换一题再试。',
      icon: 'clock',
      tone: 'amber',
      dismissible: true,
      actions: [
        { label: '再来一局', action: 'again', style: 'primary', icon: 'restart' },
        { label: '查看答案', action: 'reveal', style: 'secondary', icon: 'eye' },
        { label: '返回首页', action: 'home', style: 'ghost' }
      ],
      onAction: (action) => {
        if (action === 'again') { closeModal(true); if (state.challenge) startChallenge(); else startGame(state.levelKey, { avoid: state.index }); }
        else if (action === 'reveal') { closeModal(true); revealAnswer(); }
        else if (action === 'home') { closeModal(true); showHome(); }
      }
    });
  }, 260);
}

/* ---------- input ---------- */
function selectCell(i){
  if (!state || state.paused) return;
  if (i < 0 || i >= state.n * state.n) return;
  state.selected = i;
  renderBoard();
}
function firstEmpty(from = -1){
  if (!state) return -1;
  const total = state.n * state.n;
  for (let step = 1; step <= total; step++) {
    const i = ((from < 0 ? -1 : from) + step) % total;
    if (!state.grid[i] && !state.givens.has(i)) return i;
  }
  return -1;
}
function inputNumber(v){
  if (!state || state.paused || state.finished) return;
  if (state.selected == null) state.selected = firstEmpty(-1);
  const i = state.selected;
  if (i == null || i < 0) return;
  if (state.givens.has(i)) { toast('这个数字是题目给出的'); return; }
  if (state.hints.has(i)) { toast('提示格已经锁定'); return; }
  if (state.grid[i] === v) return;
  state.grid[i] = v;
  renderBoard(i);
  sfxPlace();
  if (!state.exam) checkWin();
}
function clearCell(){
  if (!state || state.paused || state.finished || state.selected == null) return;
  const i = state.selected;
  if (state.givens.has(i) || state.hints.has(i)) return;
  if (!state.grid[i]) return;
  state.grid[i] = 0;
  renderBoard();
  sfxErase();
}
function moveSelection(dr, dc){
  if (!state) return;
  const n = state.n;
  let r = state.selected == null ? 0 : Math.floor(state.selected / n);
  let c = state.selected == null ? 0 : state.selected % n;
  r = (r + dr + n) % n;
  c = (c + dc + n) % n;
  state.selected = r * n + c;
  renderBoard();
}

/* ---------- validate / win ---------- */
function cagesValid(){
  if (!state) return false;
  for (const cage of state.cages) {
    const vals = cage.cells.map(i => state.grid[i]);
    if (vals.some(v => !v)) return false;
    let ok = false;
    if (cage.op === '=') ok = vals[0] === cage.target;
    else if (cage.op === '+') ok = vals.reduce((a,b) => a+b, 0) === cage.target;
    else if (cage.op === '×') ok = vals.reduce((a,b) => a*b, 1) === cage.target;
    else if (cage.op === '−') ok = Math.abs(vals[0] - vals[1]) === cage.target;
    else if (cage.op === '÷') {
      const hi = Math.max(vals[0], vals[1]);
      const lo = Math.min(vals[0], vals[1]);
      ok = lo > 0 && hi % lo === 0 && hi / lo === cage.target;
    }
    if (!ok) return false;
  }
  return true;
}
function isLatinComplete(){
  if (!state) return false;
  const n = state.n;
  for (let i = 0; i < n * n; i++) if (!state.grid[i]) return false;
  for (let r = 0; r < n; r++) {
    const set = new Set();
    for (let c = 0; c < n; c++) {
      const v = state.grid[r*n+c];
      if (v < 1 || v > n || set.has(v)) return false;
      set.add(v);
    }
  }
  for (let c = 0; c < n; c++) {
    const set = new Set();
    for (let r = 0; r < n; r++) {
      const v = state.grid[r*n+c];
      if (v < 1 || v > n || set.has(v)) return false;
      set.add(v);
    }
  }
  return true;
}
function checkWin(){
  if (!state || state.finished || state.exam) return false;
  if (!isLatinComplete()) {
    if (!state.warnedFull && Array.from(state.grid).every(v => v > 0)) {
      state.warnedFull = true;
      toast('填满了，但还有格子不符合规则');
    }
    return false;
  }
  if (!cagesValid()) {
    if (!state.warnedFull) {
      state.warnedFull = true;
      toast('行列都对了，但笼子里的和还没对上');
    }
    return false;
  }
  winGame();
  return true;
}

function winGame(){
  if (!state) return;
  if (state.challenge && state.stageIndex < state.challengeStages.length - 1) {
    const remain = Math.max(0, (state.deadline - Date.now()) / 1000);
    if (remain <= 0) { timeUp(); return; }
    advanceChallenge();
    return;
  }
  state.finished = true;
  state.cleanWin = state.hintsUsed === 0;
  stopTimer();
  state.remaining = Math.max(0, state.remaining);
  const elapsed = Math.max(1, Math.round(state.limit - state.remaining));
  stats.completed = (stats.completed || 0) + 1;
  const bestKey = state.challenge ? 'challenge' : state.levelKey;
  if (state.cleanWin && (!stats.best[bestKey] || elapsed < stats.best[bestKey])) {
    stats.best[bestKey] = elapsed;
  }
  if (state.daily) stats.dailyDone[dateKey()] = true;
  saveStats();
  state.selected = null;
  disablePad();
  $('hintBtn').disabled = true;
  $('answerBtn').disabled = true;
  updateTimer();
  $('timerLabel').textContent = '本局用时';
  $('timerValue').textContent = formatBest(elapsed);
  $('timerBar').style.width = '100%';
  $('pauseBtn').disabled = true;
  $('timerCard').classList.remove('danger','warn');
  $('boardBanner').textContent = state.challenge ? '三关完成 · 全部正确！' : (state.cleanWin ? '全部正确 · 漂亮！' : '全部正确 · 完成');
  $('boardBanner').classList.remove('hidden');
  sfxWin();
  if (!window.matchMedia || !window.matchMedia('(prefers-reduced-motion: reduce)').matches) confetti();
  const title = state.challenge ? '三关全部完成！' : (state.daily ? '每日挑战完成' : '漂亮，解开了！');
  const badge = state.cleanWin ? '<span class="win-badge">' + icon('spark') + '无提示通关</span>' : '<span class="win-badge">' + icon('check') + '本局完成</span>';
  showModal({
    title,
    sub: '<div class="win-stats">' +
      '<div class="win-stat"><strong>' + formatBest(elapsed) + '</strong><span>本局用时</span></div>' +
      '<div class="win-stat"><strong>' + (state.challenge ? '3 关' : state.level.n + '×' + state.level.n) + '</strong><span>' + (state.challenge ? '全部完成' : state.level.name) + '</span></div>' +
      '<div class="win-stat"><strong>' + state.hintsUsed + '</strong><span>使用提示</span></div>' +
      '</div>' + badge,
    icon: 'trophy',
    tone: 'amber',
    dismissible: true,
    onClose: () => { showHome(); },
    actions: [
      { label: state.challenge ? '再来一轮' : '下一题', action: 'next', style: 'primary', icon: 'arrow' },
      { label: '返回首页', action: 'home', style: 'secondary' }
    ],
    onAction: (action) => {
      if (action === 'next') {
        closeModal(true);
        if (state.challenge) startChallenge();
        else startGame(state.levelKey, { avoid: state.index });
      }
      else if (action === 'home') { closeModal(true); showHome(); }
    }
  });
}

/* ---------- 考试模式 ---------- */
function snapshotExamStage(){
  if (!state || !state.exam) return;
  const idx = state.stageIndex;
  if (state.examSnapshots[idx]) return;
  state.examSnapshots[idx] = {
    stageIndex: idx,
    levelKey: state.levelKey,
    n: state.n,
    puzzle: state.puzzle,
    solution: state.solution.map(row => row.slice()),
    grid: Array.from(state.grid)
  };
}

function emptyExamSnapshot(stage, idx){
  const puzzle = stage.puzzle;
  const n = puzzle.n;
  return {
    stageIndex: idx,
    levelKey: stage.levelKey,
    n,
    puzzle,
    solution: puzzle.solution.map(row => row.split('').map(Number)),
    grid: Array(n * n).fill(0)
  };
}

function gridConflicts(grid, n){
  const conflicts = new Set();
  const scan = (indices) => {
    const map = new Map();
    for (const i of indices) {
      const v = grid[i];
      if (!v) continue;
      if (!map.has(v)) map.set(v, []);
      map.get(v).push(i);
    }
    map.forEach(arr => { if (arr.length > 1) arr.forEach(i => conflicts.add(i)); });
  };
  for (let r = 0; r < n; r++) {
    const row = [];
    for (let c = 0; c < n; c++) row.push(r * n + c);
    scan(row);
  }
  for (let c = 0; c < n; c++) {
    const col = [];
    for (let r = 0; r < n; r++) col.push(r * n + c);
    scan(col);
  }
  return conflicts;
}

function evalExamSnapshot(snap){
  const n = snap.n;
  const grid = snap.grid;
  const sol = snap.solution;
  let empty = 0, wrong = 0;
  for (let i = 0; i < n * n; i++) {
    if (!grid[i]) empty++;
    else if (grid[i] !== sol[Math.floor(i / n)][i % n]) wrong++;
  }
  let cageErrors = 0;
  for (const cage of snap.puzzle.cages) {
    const vals = cage.cells.map(i => grid[i]);
    if (vals.some(v => !v)) { cageErrors++; continue; }
    let ok = false;
    if (cage.op === '=') ok = vals[0] === cage.target;
    else if (cage.op === '+') ok = vals.reduce((a,b) => a+b, 0) === cage.target;
    else if (cage.op === '×') ok = vals.reduce((a,b) => a*b, 1) === cage.target;
    else if (cage.op === '−') ok = Math.abs(vals[0] - vals[1]) === cage.target;
    else if (cage.op === '÷') {
      const hi = Math.max(vals[0], vals[1]);
      const lo = Math.min(vals[0], vals[1]);
      ok = lo > 0 && hi % lo === 0 && hi / lo === cage.target;
    }
    if (!ok) cageErrors++;
  }
  const total = n * n;
  const correct = total - empty - wrong;
  return {
    empty, wrong, cageErrors,
    conflicts: gridConflicts(grid, n).size,
    correct, total,
    accuracy: total ? (correct / total) * 100 : 0
  };
}

function confirmExamSubmit(){
  if (!state || !state.exam || state.finished) return;
  const last = state.stageIndex >= state.challengeStages.length - 1;
  showModal({
    title: last ? '交卷评分？' : '提交本题？',
    sub: last
      ? '三关全部提交后立即评分，不能再修改。未填的格子按错误计分。'
      : '提交后进入下一关，本题不能再修改。未填的格子会按错误计分。',
    icon: 'check',
    tone: 'blue',
    dismissible: true,
    actions: [
      { label: '再检查一下', action: 'cancel', style: 'secondary' },
      { label: last ? '交卷' : '提交本题', action: 'submit', style: 'primary', icon: 'check' }
    ],
    onAction: (action) => {
      if (action === 'submit') { closeModal(true); submitExamStage(); }
      else closeModal();
    }
  });
}

function submitExamStage(){
  if (!state || !state.exam || state.finished) return;
  snapshotExamStage();
  if (state.stageIndex < state.challengeStages.length - 1) {
    const remain = Math.max(0, (state.deadline - Date.now()) / 1000);
    if (remain <= 0) { timeUp(); return; }
    advanceChallenge();
  } else {
    finishExam(false);
  }
}

function finishExam(fromTimeout){
  if (!state || !state.exam || state.examFinished) return;
  state.examFinished = true;
  state.finished = true;
  stopTimer();
  snapshotExamStage();
  const stages = state.challengeStages;
  const rows = [];
  let empty = 0, wrong = 0, conflicts = 0, cageErrors = 0, accuracySum = 0;
  for (let i = 0; i < stages.length; i++) {
    const snap = state.examSnapshots[i] || emptyExamSnapshot(stages[i], i);
    const ev = evalExamSnapshot(snap);
    empty += ev.empty;
    wrong += ev.wrong;
    conflicts += ev.conflicts;
    cageErrors += ev.cageErrors;
    accuracySum += ev.accuracy;
    const pct = Math.round(ev.accuracy);
    rows.push(
      '<div class="exam-row">' +
        '<div class="exam-row-head"><b>第 ' + (i + 1) + ' 关 · ' + snap.n + '×' + snap.n + '</b><span>' + ev.correct + '/' + ev.total + ' · ' + pct + ' 分</span></div>' +
        '<div class="exam-row-bar"><i style="width:' + pct + '%"></i></div>' +
        '<div class="exam-row-meta">空格 ' + ev.empty + ' · 填错 ' + ev.wrong + ' · 行列冲突 ' + ev.conflicts + ' · 笼子错误 ' + ev.cageErrors + '</div>' +
      '</div>'
    );
  }
  const score = Math.round(accuracySum / stages.length);
  const examSize = state.examSize || 4;
  const bestKey = 'examBest' + examSize;
  const isBest = score > (stats[bestKey] || 0);
  stats.examAttempts = (stats.examAttempts || 0) + 1;
  if (isBest) stats[bestKey] = score;
  saveStats();

  state.selected = null;
  disablePad();
  $('hintBtn').disabled = true;
  $('answerBtn').disabled = true;
  $('examSubmitBtn').disabled = true;
  const elapsed = Math.max(1, Math.round(state.limit - state.remaining));
  $('timerLabel').textContent = '已交卷';
  $('timerValue').textContent = formatBest(elapsed);
  $('timerBar').style.width = '100%';
  $('pauseBtn').disabled = true;
  $('timerCard').classList.remove('danger','warn');
  $('boardBanner').textContent = '考试结束 · 成绩已出';
  $('boardBanner').classList.remove('hidden');
  if (fromTimeout) $('timerLabel').textContent = '时间到';

  clearTimeout(toastTimer);
  toastEl.classList.remove('show');
  const badge = isBest ? '<span class="win-badge">' + icon('spark') + '最高分刷新</span>' : '<span class="win-badge">' + icon('check') + '本次成绩已记录</span>';
  showModal({
    title: (state.examSize || 4) + '×' + (state.examSize || 4) + ' ' + (fromTimeout ? '考试 · 时间到' : '考试 · 成绩单'),
    sub:
      '<div class="exam-result-head">' +
        '<div class="exam-score" style="--pct:' + score + '"><strong>' + score + '</strong><span>分</span></div>' +
        '<div class="exam-overall"><h4>' + (state.examSize || 4) + '×' + (state.examSize || 4) + ' 三关总评</h4><p>总正确率 ' + Math.round(accuracySum / stages.length) + '% · 三关按正确率平均计分</p>' + badge + '</div>' +
      '</div>' +
      '<div class="exam-breakdown">' + rows.join('') + '</div>' +
      '<div class="exam-total">总错误：<b>空格 ' + empty + ' 格</b> · 填错 ' + wrong + ' 格 · 行列冲突 ' + conflicts + ' 格 · 笼子和错误 ' + cageErrors + ' 处</div>',
    icon: 'trophy',
    tone: fromTimeout ? 'amber' : 'blue',
    dismissible: true,
    onClose: () => { showHome(); },
    actions: [
      { label: '再考一次', action: 'again', style: 'primary', icon: 'restart' },
      { label: '返回首页', action: 'home', style: 'secondary' }
    ],
    onAction: (action) => {
      if (action === 'again') { closeModal(true); startExam(state.examSize || 4); }
      else if (action === 'home') { closeModal(true); showHome(); }
    }
  });
}

/* ---------- pause / quit / restart ---------- */
function pauseGame(){
  if (!state || state.finished || state.paused) return;
  if (state.exam) { toast('考试模式不能暂停'); return; }
  if (state.challenge) { toast('三关挑战会连续计时，不能暂停'); return; }
  state.remaining = Math.max(0, (state.deadline - Date.now()) / 1000);
  if (state.remaining <= 0) { timeUp(); return; }
  state.paused = true;
  stopTimer();
  updateTimer();
  showModal({
    title: '休息一下',
    sub: '计时已经暂停，准备好再继续。',
    icon: 'pause',
    tone: 'blue',
    dismissible: true,
    onClose: () => { if (state && state.paused) resumeGame(); },
    actions: [
      { label: '继续游戏', action: 'resume', style: 'primary', icon: 'play' },
      { label: '重新开始', action: 'restart', style: 'secondary', icon: 'restart' },
      { label: '退出本局', action: 'quit', style: 'ghost' }
    ],
    onAction: (action) => {
      if (action === 'resume') { closeModal(); }
      else if (action === 'restart') { closeModal(true); restartGameNow(); }
      else if (action === 'quit') { closeModal(true); showHome(); }
    }
  });
}
function resumeGame(){
  if (!state || !state.paused || state.finished) return;
  state.paused = false;
  state.deadline = Date.now() + state.remaining * 1000;
  state.timerId = setInterval(tick, 200);
  updateTimer();
}
function confirmQuit(){
  if (!state) { showHome(); return; }
  if (state.finished) { showHome(); return; }
  showModal({
    title: '离开本局？',
    sub: '当前进度不会保存，计时也会停止。',
    icon: 'back',
    dismissible: true,
    onClose: null,
    actions: [
      { label: '继续游戏', action: 'stay', style: 'primary' },
      { label: '离开', action: 'leave', style: 'secondary' }
    ],
    onAction: (action) => {
      if (action === 'stay') closeModal();
      else if (action === 'leave') { closeModal(true); showHome(); }
    }
  });
}
function restartGameNow(){
  if (!state) return;
  if (state.exam) startExam(state.examSize || 4);
  else if (state.challenge) startChallenge();
  else startGame(state.levelKey, { index: state.index, daily: state.daily });
}
function resetCurrentSmartStage(){
  if (!state || !state.challenge) return;
  const n = state.n;
  state.grid = new Int32Array(n * n);
  state.givens = new Set();
  state.hints = new Set();
  state.hintsUsed = Math.max(0, (state.hintsUsed || 0) - (state.stageHints || 0));
  state.stageHints = 0;
  state.puzzle.cages.forEach(c => {
    if (c.cells.length === 1) {
      state.givens.add(c.cells[0]);
      state.grid[c.cells[0]] = c.target;
    }
  });
  state.selected = null;
  state.finished = false;
  state.revealed = false;
  state.timedOut = false;
  state.warnedFull = false;
  state.cleanWin = false;
  renderGame();
  updateTimer();
  toast('当前关已重置 · 之前关卡成绩保留，倒计时继续');
}

function restartGame(){
  if (!state) return;
  if (state.challenge) {
    showModal({
      title: '重置当前关？',
      sub: '只清空当前关的填写，之前关卡的成绩会保留，10 分钟倒计时继续。',
      icon: 'restart',
      dismissible: true,
      actions: [
        { label: '重置当前关', action: 'reset', style: 'primary', icon: 'restart' },
        { label: '取消', action: 'cancel', style: 'secondary' }
      ],
      onAction: (action) => {
        if (action === 'reset') { closeModal(true); resetCurrentSmartStage(); }
        else closeModal();
      }
    });
    return;
  }
  showModal({
    title: '重新开始？',
    sub: '计时会归零，题目保持不变。',
    icon: 'restart',
    dismissible: true,
    actions: [
      { label: '重新计时', action: 'restart', style: 'primary', icon: 'restart' },
      { label: '再想想', action: 'cancel', style: 'secondary' }
    ],
    onAction: (action) => {
      if (action === 'restart') { closeModal(true); restartGameNow(); }
      else closeModal();
    }
  });
}

function hint(){
  if (!state || state.paused) return;
  if (state.exam) { toast('考试模式不能使用提示'); return; }
  if (state.finished) { toast(state.revealed ? '答案已经显示了' : state.timedOut ? '时间到了，可以看答案或重开' : '本局已经结束'); return; }
  let i = state.selected;
  if (i == null || state.grid[i] || state.givens.has(i) || state.hints.has(i)) i = firstEmpty(state.selected == null ? -1 : state.selected);
  if (i < 0) { toast('棋盘已经填满了'); return; }
  state.grid[i] = state.solution[Math.floor(i / state.n)][i % state.n];
  state.hints.add(i);
  state.hintsUsed++;
  state.stageHints = (state.stageHints || 0) + 1;
  state.selected = i;
  state.remaining = Math.max(0, state.remaining - 30);
  state.deadline -= 30000;
  updateTimer();
  renderBoard(i);
  sfxHint();
  toast('已填入 1 格 · 剩余时间减少 30 秒');
  if (state.remaining <= 0) { timeUp(); return; }
  checkWin();
}
function confirmAnswer(){
  if (!state) return;
  if (state.exam) { toast('考试模式不能看答案'); return; }
  if (state.revealed) { toast('答案已经显示了'); return; }
  if (state.finished) { revealAnswer(); return; }
  showModal({
    title: '显示答案？',
    sub: '答案会填满棋盘，本局立即结束，不计入最佳成绩。',
    icon: 'eye',
    tone: 'coral',
    dismissible: true,
    actions: [
      { label: '再想想', action: 'cancel', style: 'secondary' },
      { label: '显示答案', action: 'reveal', style: 'danger', icon: 'eye' }
    ],
    onAction: (action) => {
      if (action === 'reveal') { closeModal(true); revealAnswer(); }
      else closeModal();
    }
  });
}
function revealAnswer(){
  if (!state) return;
  state.finished = true;
  state.revealed = true;
  state.paused = false;
  state.selected = null;
  stopTimer();
  for (let i = 0; i < state.n * state.n; i++) {
    if (!state.givens.has(i)) state.grid[i] = state.solution[Math.floor(i / state.n)][i % state.n];
  }
  renderBoard();
  updateTimer();
  $('timerLabel').textContent = '本局用时';
  $('timerValue').textContent = formatBest(Math.max(1, Math.round(state.limit - state.remaining)));
  $('timerBar').style.width = '100%';
  $('pauseBtn').disabled = true;
  $('timerCard').classList.remove('danger','warn');
  $('boardBanner').textContent = state.challenge ? '答案已显示 · 三关挑战结束' : '答案已显示 · 本局不计成绩';
  $('boardBanner').classList.remove('hidden');
  $('gameTools').classList.add('hidden');
  padEl.style.gridTemplateColumns = '1fr 1fr';
  padEl.innerHTML = '<button class="btn btn-primary" data-reveal-action="again">' + icon('restart') + '再来一局</button>' +
    '<button class="btn btn-secondary" data-reveal-action="home">' + icon('back') + '返回首页</button>';
  sfxReveal();
}

/* ---------- modal ---------- */
function showModal(opts){
  modalOpen = true;
  modalAction = opts.onAction || null;
  modalOnClose = opts.onClose || null;
  modalDismissible = opts.dismissible !== false;
  const actions = (opts.actions || []).map(a =>
    '<button type="button" class="btn btn-' + (a.style || 'secondary') + '" data-action="' + a.action + '">' +
      (a.icon ? icon(a.icon) : '') + escapeHTML(a.label) +
    '</button>'
  ).join('');
  modalRoot.innerHTML =
    '<div class="modal-backdrop" data-backdrop="1"></div>' +
    '<div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="modalTitle">' +
      (modalDismissible ? '<button type="button" class="modal-close" data-action="close" aria-label="关闭">' + icon('close') + '</button>' : '') +
      '<div class="modal-icon ' + (opts.tone || '') + '">' + icon(opts.icon || 'info') + '</div>' +
      '<h3 id="modalTitle">' + escapeHTML(opts.title) + '</h3>' +
      (opts.sub ? '<div class="modal-sub">' + opts.sub + '</div>' : '') +
      '<div class="modal-actions">' + actions + '</div>' +
    '</div>';
  modalRoot.hidden = false;
}
function closeModal(skipCallback){
  if (!modalOpen) return;
  modalOpen = false;
  modalRoot.hidden = true;
  modalRoot.innerHTML = '';
  const cb = modalOnClose;
  modalOnClose = null;
  modalAction = null;
  if (!skipCallback && cb) cb();
}

/* ---------- toast / confetti ---------- */
function toast(message){
  toastEl.textContent = message;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 1900);
}
function confetti(){
  const colors = ['#146B57','#EF6A4E','#E4AE45','#3F6FAE','#F7B09C','#5AB79C'];
  let html = '';
  for (let i = 0; i < 30; i++) {
    html += '<i style="--x:' + (Math.random() * 100).toFixed(1) + '%;--c:' + colors[i % colors.length] +
      ';--r:' + Math.floor(Math.random() * 180) + 'deg;--d:' + (Math.random() * 0.35).toFixed(2) + 's"></i>';
  }
  confettiEl.innerHTML = html;
  setTimeout(() => { confettiEl.innerHTML = ''; }, 2100);
}

/* ---------- build pad ---------- */
function buildPad(){
  if (!state) return;
  const n = state.n;
  padEl.style.gridTemplateColumns = 'repeat(' + (n + 1) + ',1fr)';
  let html = '';
  for (let v = 1; v <= n; v++) html += '<button type="button" class="pad-btn" data-v="' + v + '">' + v + '</button>';
  html += '<button type="button" class="pad-btn erase" data-erase="1" aria-label="清除">' + icon('erase') + '</button>';
  padEl.innerHTML = html;
}

/* =========================================================
   24 点模式
   ========================================================= */

function gcd24(a, b){
  a = Math.abs(a); b = Math.abs(b);
  while (b) { const t = a % b; a = b; b = t; }
  return a || 1;
}
function rat24(n, d){
  if (d < 0) { n = -n; d = -d; }
  const g = gcd24(n, d);
  return { n: n / g, d: d / g };
}
function ratAdd(a, b){ return rat24(a.n * b.d + b.n * a.d, a.d * b.d); }
function ratSub(a, b){ return rat24(a.n * b.d - b.n * a.d, a.d * b.d); }
function ratMul(a, b){ return rat24(a.n * b.n, a.d * b.d); }
function ratDiv(a, b){ if (!b.n) return null; return rat24(a.n * b.d, a.d * b.n); }
function formatRat(r){
  if (r.d === 1) return String(r.n);
  return r.n + '/' + r.d;
}
function prettyExpr(expr){
  let e = String(expr);
  if (e.length > 1 && e[0] === '(' && e[e.length - 1] === ')') {
    let depth = 0, wraps = true;
    for (let i = 0; i < e.length - 1; i++) {
      if (e[i] === '(') depth++;
      else if (e[i] === ')') depth--;
      if (depth === 0) { wraps = false; break; }
    }
    if (wraps) e = e.slice(1, -1);
  }
  return e;
}
function calc24(a, b, op){
  if (op === '+') return ratAdd(a, b);
  if (op === '−') return ratSub(a, b);
  if (op === '×') return ratMul(a, b);
  if (op === '÷') return ratDiv(a, b);
  return null;
}

/* ---------- 24 点首页 ---------- */
function render24Home(){
  if (!stats24) return;
  $('stat24Completed').textContent = stats24.completed || 0;
  const bests = LEVEL24_ORDER.map(k => stats24.best[k]).filter(v => Number.isFinite(v) && v > 0);
  $('stat24Best').textContent = bests.length ? formatBest(Math.min.apply(null, bests)) : '--:--';
  const total = LEVEL24_ORDER.reduce((sum, k) => sum + ((PUZZLES24[k] || []).length), 0);
  $('stat24Count').textContent = total;
  $('levelGrid24').innerHTML = LEVEL24_ORDER.map(key => {
    const level = LEVELS24[key];
    const best = stats24.best[key];
    return '<button class="level-row" data-level24="' + key + '" style="--accent:' + level.accent + ';--tint:' + level.tint + '">' +
      '<span class="level-row-icon">24</span>' +
      '<span class="level-row-main"><span class="level-row-name">' + level.name + '</span><span class="level-row-desc">' + level.range + ' 数字 · ' + level.timeText + ' · ' + level.desc + '</span></span>' +
      '<span class="level-row-best">最佳<b>' + formatBest(best) + '</b></span>' +
      '<span class="level-arrow">' + icon('chev') + '</span>' +
    '</button>';
  }).join('');
  updateSoundIcon();
}

function pickPuzzle24(levelKey, opts = {}){
  const list = PUZZLES24[levelKey] || [];
  if (!list.length) return null;
  const seen = Array.isArray(stats24.seen[levelKey]) ? stats24.seen[levelKey].filter(i => Number.isInteger(i) && i >= 0 && i < list.length) : [];
  let candidates = [];
  for (let i = 0; i < list.length; i++) {
    if (i === opts.avoid) continue;
    if (seen.indexOf(i) === -1) candidates.push(i);
  }
  if (!candidates.length) {
    for (let i = 0; i < list.length; i++) if (i !== opts.avoid) candidates.push(i);
    stats24.seen[levelKey] = [];
  }
  const index = candidates[Math.floor(Math.random() * candidates.length)];
  const nextSeen = (stats24.seen[levelKey] || []).slice();
  if (nextSeen.indexOf(index) === -1) nextSeen.push(index);
  stats24.seen[levelKey] = nextSeen.length >= list.length ? [] : nextSeen;
  saveStats24();
  return { index, puzzle: list[index] };
}

function start24(levelKey, opts = {}){
  const level = LEVELS24[levelKey];
  if (!level) return;
  stopTimer();
  stopSudokuTimer();
  state = null;
  stateS = null;
  let index = opts.index;
  let puzzle;
  if (Number.isInteger(index) && PUZZLES24[levelKey] && PUZZLES24[levelKey][index]) {
    puzzle = PUZZLES24[levelKey][index];
  } else {
    const picked = pickPuzzle24(levelKey, { avoid: opts.avoid });
    if (!picked) { toast('这个难度还没有题目'); return; }
    index = picked.index;
    puzzle = picked.puzzle;
  }
  const mode = opts.mode || 'standard';
  const totalLimit = mode === 'exam' ? 600 : (mode === 'speed' ? 120 : level.limit);
  state24 = {
    levelKey, level, index, puzzle, mode,
    examSolved: 0, examIndex: 0, examResults: [], examFinished: false,
    tiles: puzzle.nums.map(v => ({ id: tileSeq++, n: v, d: 1, expr: String(v), isResult: false })),
    selected: null,
    op: null,
    history: [],
    trail: '',
    popId: null,
    wrong: false,
    finished: false,
    paused: false,
    timedOut: false,
    answered: false,
    won: false,
    remaining: totalLimit,
    limit: totalLimit,
    deadline: 0,
    timerId: null
  };
  currentMode = '24';
  if (mode === 'standard') { stats24.lastLevel = levelKey; saveStats24(); }

  homeScreen.classList.add('hidden');
  home24Screen.classList.add('hidden');
  homeSudokuScreen.classList.add('hidden');
  gameScreen.classList.add('hidden');
  gameSudokuScreen.classList.add('hidden');
  game24Screen.classList.remove('hidden');
  document.body.classList.add('playing');
  closeModal(true);
  updateModeTabs();
  render24Game();
  startTimer24();
  window.scrollTo(0, 0);
  if (mode === 'speed') setTimeout(() => toast('24 点极速 · 2 分钟'), 400);
  else if (mode === 'exam') setTimeout(() => toast('24 点考试 · 10 分钟三题，交卷后评分'), 400);
}

function render24Game(){
  if (!state24) return;
  const level = state24.level;
  const exam = state24.mode === 'exam';
  const speed = state24.mode === 'speed';
  $('game24Level').innerHTML = '<span class="dot" style="background:' + (exam ? '#2D5A84' : level.accent) + ';box-shadow:0 0 0 3px ' + (exam ? '#DDEBF5' : level.tint) + '"></span><b>' + (exam ? '24点考试' : (speed ? '24点极速' : '24 点')) + '</b><small>' + (exam ? '第' + (state24.examIndex + 1) + '/3题' : (speed ? '2 分钟' : level.name)) + '</small>';
  $('timer24Card').className = 'timer-card';
  $('pause24Btn').disabled = false;
  $('answer24Btn').disabled = false;
  $('undo24Btn').disabled = true;
  $('game24Tools').classList.remove('hidden');
  if (exam) $('answer24Btn').classList.add('hidden'); else $('answer24Btn').classList.remove('hidden');
  const stage = document.querySelector('.calc-stage');
  if (stage) stage.classList.remove('solved');
  updateTimer24();
  render24();
}

function render24(){
  if (!state24) return;
  const tiles = state24.tiles;
  const wrap = $('tiles24');
  wrap.innerHTML = '';
  for (const t of tiles) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'num24-tile';
    btn.dataset.id = String(t.id);
    if (t.d !== 1) btn.classList.add('fraction');
    if (formatRat(t).length > 6) btn.classList.add('longfrac');
    if (t.isResult) btn.classList.add('result');
    if (t.id === state24.selected) btn.classList.add('selected');
    if (state24.wrong && tiles.length === 1) btn.classList.add('wrong');
    if (t.id === state24.popId) btn.classList.add('merge-pop');
    const text = document.createElement('span');
    text.textContent = formatRat(t);
    btn.appendChild(text);
    if (t.isResult) {
      const tag = document.createElement('span');
      tag.className = 'tile-tag';
      tag.textContent = '结果';
      btn.appendChild(tag);
    }
    btn.setAttribute('aria-label', '数字 ' + formatRat(t) + (t.id === state24.selected ? '，已选中' : ''));
    wrap.appendChild(btn);
  }

  const count = tiles.length;
  $('calcCount').textContent = count === 1 ? '最后一步' : count + ' 个数字';
  document.querySelectorAll('#ops24 .op24-btn').forEach(btn => {
    btn.classList.toggle('selected', btn.dataset.op === state24.op);
  });
  $('undo24Btn').disabled = !state24.history.length || state24.finished;
  $('answer24Btn').disabled = state24.finished && !state24.timedOut;
  if (state24.finished && state24.won) {
    $('calcTip').textContent = '完成，24 点！';
  } else if (state24.finished && state24.answered) {
    $('calcTip').textContent = '本局已结束';
  } else if (state24.finished && state24.timedOut) {
    $('calcTip').textContent = '时间到，可以看答案或再来一题';
  } else if (state24.wrong) {
    $('calcTip').textContent = '差一点，可以撤销一步再试';
  } else if (state24.selected && state24.op) {
    $('calcTip').textContent = '再点一个数字，合并成新数字';
  } else if (state24.selected) {
    $('calcTip').textContent = '选择一个运算符';
  } else {
    $('calcTip').textContent = '点数字 → 运算符 → 另一个数字';
  }
  if (state24.trail) {
    $('calcTrail').innerHTML = state24.trail;
  } else if (state24.selected) {
    const t = tiles.find(x => x.id === state24.selected);
    $('calcTrail').innerHTML = '已选 <span class="expr">' + (t ? formatRat(t) : '') + '</span>' + (state24.op ? ' <span class="muted">' + state24.op + '</span>' : '');
  } else {
    $('calcTrail').innerHTML = '<span class="muted">点一个数字开始</span>';
  }
  const stage = document.querySelector('.calc-stage');
  if (stage) stage.classList.toggle('solved', !!state24.won);
}

function tap24Tile(id){
  if (!state24 || state24.paused || state24.finished) return;
  if (!state24.selected) {
    state24.selected = id;
    state24.op = null;
    state24.trail = '';
    if (stats.sound) tone(540, 0.04, 'sine', 0.02);
    render24();
    return;
  }
  if (state24.selected === id) {
    state24.selected = null;
    state24.op = null;
    render24();
    return;
  }
  if (!state24.op) {
    state24.selected = id;
    state24.trail = '';
    if (stats.sound) tone(540, 0.04, 'sine', 0.02);
    render24();
    return;
  }
  merge24(state24.selected, id, state24.op);
}

function tap24Op(op){
  if (!state24 || state24.paused || state24.finished) return;
  if (!state24.selected) { toast('先点一个数字'); return; }
  state24.op = state24.op === op ? null : op;
  if (stats.sound) tone(460, 0.04, 'sine', 0.02);
  render24();
}

function merge24(aId, bId, op){
  const a = state24.tiles.find(t => t.id === aId);
  const b = state24.tiles.find(t => t.id === bId);
  if (!a || !b) return;
  const value = calc24(a, b, op);
  if (!value) { toast('不能除以 0'); return; }
  state24.history.push({
    tiles: state24.tiles.map(t => ({ id:t.id, n:t.n, d:t.d, expr:t.expr, isResult:t.isResult })),
    selected: state24.selected,
    op: state24.op,
    trail: state24.trail
  });
  if (state24.history.length > 40) state24.history.shift();
  const result = {
    id: tileSeq++,
    n: value.n,
    d: value.d,
    expr: '(' + a.expr + ' ' + op + ' ' + b.expr + ')',
    isResult: true
  };
  const ia = state24.tiles.findIndex(t => t.id === aId);
  const ib = state24.tiles.findIndex(t => t.id === bId);
  const insertAt = Math.min(ia, ib);
  const rest = state24.tiles.filter(t => t.id !== aId && t.id !== bId);
  rest.splice(insertAt, 0, result);
  state24.tiles = rest;
  state24.trail = '<span class="expr">' + prettyExpr(result.expr) + '</span> = <span class="expr">' + formatRat(result) + '</span>';
  state24.selected = null;
  state24.op = null;
  state24.popId = result.id;
  state24.wrong = false;
  render24();
  sfxPlace();
  setTimeout(() => {
    const el = $('tiles24').querySelector('[data-id="' + result.id + '"]');
    if (el) el.classList.remove('merge-pop');
  }, 280);
  if (state24.tiles.length === 1) {
    if (result.n === 24 * result.d) {
      win24();
    } else {
      state24.wrong = true;
      render24();
      toast('得到 ' + formatRat(result) + '，还差一点');
      tone(300, 0.12, 'sine', 0.03);
    }
  }
}

function undo24(){
  if (!state24 || state24.finished || !state24.history.length) return;
  const snap = state24.history.pop();
  state24.tiles = snap.tiles;
  state24.selected = snap.selected;
  state24.op = snap.op;
  state24.trail = snap.trail;
  state24.wrong = false;
  state24.popId = null;
  render24();
  sfxErase();
}

function startTimer24(){
  if (!state24) return;
  state24.deadline = Date.now() + state24.remaining * 1000;
  stopTimer24();
  state24.timerId = setInterval(tick24, 200);
  tick24();
}
function stopTimer24(){
  if (state24 && state24.timerId) {
    clearInterval(state24.timerId);
    state24.timerId = null;
  }
}
function tick24(){
  if (!state24 || state24.paused || state24.finished) return;
  state24.remaining = Math.max(0, (state24.deadline - Date.now()) / 1000);
  updateTimer24();
  if (state24.remaining <= 0) timeUp24();
}
function updateTimer24(){
  if (!state24) return;
  const remain = Math.max(0, state24.remaining);
  const text = formatClock(remain);
  if ($('timer24Value').textContent !== text) $('timer24Value').textContent = text;
  $('timer24Bar').style.width = (Math.max(0, Math.min(1, remain / state24.limit)) * 100).toFixed(2) + '%';
  let label = state24.mode === 'exam' ? '第 ' + (state24.examIndex + 1) + '/3 题 · 剩余' : '剩余时间';
  if (state24.paused) label = '已暂停';
  else if (state24.timedOut) label = '时间到';
  else if (state24.answered) label = '已显示答案';
  else if (state24.won) label = '本局用时';
  if ($('timer24Label').textContent !== label) $('timer24Label').textContent = label;
  const card = $('timer24Card');
  const warnAt = Math.min(90, Math.max(30, state24.limit * 0.2));
  const dangerAt = Math.min(60, Math.max(10, state24.limit * 0.1));
  card.classList.toggle('danger', remain <= dangerAt && !state24.finished && !state24.paused);
  card.classList.toggle('warn', remain > dangerAt && remain <= warnAt && !state24.finished && !state24.paused);
  $('pause24Btn').innerHTML = icon(state24.paused ? 'play' : 'pause');
  $('pause24Btn').setAttribute('aria-label', state24.paused ? '继续' : '暂停');
  $('pause24Btn').disabled = state24.finished || state24.mode === 'exam';
}

function win24(){
  if (!state24 || state24.finished) return;
  if (state24.mode === 'exam') {
    state24.examSolved++;
    state24.examResults[state24.examIndex] = true;
    if (state24.examIndex < 2) { advance24Exam(); return; }
    finish24Exam(false);
    return;
  }
  state24.finished = true;
  state24.won = true;
  stopTimer24();
  state24.remaining = Math.max(0, state24.remaining);
  const elapsed = Math.max(1, Math.round(state24.limit - state24.remaining));
  stats24.completed = (stats24.completed || 0) + 1;
  const speed = state24.mode === 'speed';
  const bestMap = speed ? stats24.speedBest : stats24.best;
  if (!bestMap[state24.levelKey] || elapsed < bestMap[state24.levelKey]) bestMap[state24.levelKey] = elapsed;
  saveStats24();
  render24();
  $('timer24Label').textContent = '本局用时';
  $('timer24Value').textContent = formatBest(elapsed);
  $('timer24Bar').style.width = '100%';
  $('pause24Btn').disabled = true;
  $('timer24Card').classList.remove('danger','warn');
  sfxWin();
  if (!window.matchMedia || !window.matchMedia('(prefers-reduced-motion: reduce)').matches) confetti();
  const expr = prettyExpr(state24.tiles[0] ? state24.tiles[0].expr : '');
  showModal({
    title: speed ? '极速完成！' : '24 点，完成！',
    sub: '<div class="answer-expr">' + expr + ' = 24</div>' +
      '<div class="win-stats">' +
        '<div class="win-stat"><strong>' + formatBest(elapsed) + '</strong><span>本局用时</span></div>' +
        '<div class="win-stat"><strong>' + levelName24(state24.levelKey) + '</strong><span>难度</span></div>' +
        '<div class="win-stat"><strong>4</strong><span>数字用完</span></div>' +
      '</div><span class="win-badge">' + icon('spark') + '四个数字各用一次</span>',
    icon: 'trophy', tone: 'amber', dismissible: true,
    onClose: () => { show24Home(); },
    actions: [
      { label: '下一题', action: 'next', style: 'primary', icon: 'arrow' },
      { label: '返回首页', action: 'home', style: 'secondary' }
    ],
    onAction: (action) => {
      if (action === 'next') { closeModal(true); start24(state24.levelKey, { avoid:state24.index, mode:state24.mode }); }
      else if (action === 'home') { closeModal(true); show24Home(); }
    }
  });
}

function advance24Exam(){
  if (!state24 || state24.mode !== 'exam') return;
  const remain = Math.max(0, (state24.deadline - Date.now()) / 1000);
  if (remain <= 0) { state24.examResults[state24.examIndex] = false; finish24Exam(true); return; }
  const next = state24.examIndex + 1;
  const picked = pickPuzzle24(state24.levelKey, { avoid:state24.index });
  if (!picked) { finish24Exam(false); return; }
  const puzzle = picked.puzzle;
  state24.puzzle = puzzle;
  state24.index = picked.index;
  state24.tiles = puzzle.nums.map(v => ({ id:tileSeq++, n:v, d:1, expr:String(v), isResult:false }));
  state24.selected = null;
  state24.op = null;
  state24.history = [];
  state24.trail = '';
  state24.popId = null;
  state24.wrong = false;
  state24.finished = false;
  state24.timedOut = false;
  state24.won = false;
  state24.examIndex = next;
  state24.remaining = remain;
  render24Game();
  updateTimer24();
  toast('第 ' + next + ' 题完成，进入第 ' + (next + 1) + ' 题');
}

function finish24Exam(fromTimeout){
  if (!state24 || state24.mode !== 'exam' || state24.examFinished) return;
  state24.examFinished = true;
  state24.finished = true;
  stopTimer24();
  for (let i = 0; i < 3; i++) if (state24.examResults[i] !== true) state24.examResults[i] = false;
  const solved = state24.examResults.filter(x => x === true).length;
  const score = Math.round(solved / 3 * 100);
  const levelKey = state24.levelKey;
  const isBest = score > (stats24.examBest[levelKey] || 0);
  stats24.examAttempts = (stats24.examAttempts || 0) + 1;
  if (isBest) stats24.examBest[levelKey] = score;
  saveStats24();
  state24.selected = null;
  state24.remaining = Math.max(0, state24.remaining);
  const elapsed = Math.max(1, Math.round(state24.limit - state24.remaining));
  $('timer24Label').textContent = fromTimeout ? '时间到' : '已交卷';
  $('timer24Value').textContent = formatBest(elapsed);
  $('timer24Bar').style.width = '100%';
  $('pause24Btn').disabled = true;
  $('answer24Btn').disabled = true;
  $('undo24Btn').disabled = true;
  $('timer24Card').classList.remove('danger','warn');
  clearTimeout(toastTimer);
  toastEl.classList.remove('show');
  const rows = [1,2,3].map(i => '<div class="exam-row"><div class="exam-row-head"><b>第 ' + i + ' 题</b><span>' + (state24.examResults[i-1] ? '完成' : '未完成') + '</span></div></div>').join('');
  const badge = isBest ? '<span class="win-badge">' + icon('spark') + '最高分刷新</span>' : '<span class="win-badge">' + icon('check') + '本次成绩已记录</span>';
  showModal({
    title: '24 点考试 · ' + (fromTimeout ? '时间到' : '成绩单'),
    sub: '<div class="exam-result-head">' +
      '<div class="exam-score" style="--pct:' + score + '"><strong>' + score + '</strong><span>分</span></div>' +
      '<div class="exam-overall"><h4>' + levelName24(levelKey) + ' · 3 题</h4><p>完成 ' + solved + '/3 题 · 每题完成后自动进入下一题</p>' + badge + '</div>' +
      '</div><div class="exam-breakdown">' + rows + '</div>' +
      '<div class="exam-total">完成 <b>' + solved + '/3</b> 题；剩余时间 ' + formatClock(state24.remaining) + '</div>',
    icon: 'trophy', tone: fromTimeout ? 'amber' : 'blue', dismissible: true,
    onClose: () => { show24Home(); },
    actions: [
      { label: '再考一次', action: 'again', style: 'primary', icon: 'restart' },
      { label: '返回首页', action: 'home', style: 'secondary' }
    ],
    onAction: (action) => {
      if (action === 'again') { closeModal(true); start24(levelKey, { mode:'exam' }); }
      else if (action === 'home') { closeModal(true); show24Home(); }
    }
  });
}

function timeUp24(){
  if (!state24 || state24.finished) return;
  if (state24.mode === 'exam') {
    state24.finished = true;
    state24.timedOut = true;
    state24.remaining = 0;
    stopTimer24();
    updateTimer24();
    state24.examResults[state24.examIndex] = false;
    finish24Exam(true);
    return;
  }
  state24.finished = true;
  state24.timedOut = true;
  state24.remaining = 0;
  stopTimer24();
  updateTimer24();
  render24();
  sfxTimeUp();
  setTimeout(() => {
    if (!state24 || !state24.timedOut) return;
    showModal({
      title: '时间到',
      sub: state24.mode === 'speed' ? '2 分钟到，可以查看答案或再试一局。' : '倒计时结束啦。可以查看答案，或者换一题再试。',
      icon: 'clock',
      tone: 'amber',
      dismissible: true,
      actions: [
        { label: '再来一题', action: 'again', style: 'primary', icon: 'restart' },
        { label: '查看答案', action: 'reveal', style: 'secondary', icon: 'eye' },
        { label: '返回首页', action: 'home', style: 'ghost' }
      ],
      onAction: (action) => {
        if (action === 'again') { closeModal(true); start24(state24.levelKey, { avoid: state24.index, mode: state24.mode }); }
        else if (action === 'reveal') { closeModal(true); reveal24(); }
        else if (action === 'home') { closeModal(true); show24Home(); }
      }
    });
  }, 260);
}

function pause24(){
  if (!state24 || state24.finished || state24.paused) return;
  if (state24.mode === 'exam') { toast('24 点考试不能暂停'); return; }
  state24.remaining = Math.max(0, (state24.deadline - Date.now()) / 1000);
  if (state24.remaining <= 0) { timeUp24(); return; }
  state24.paused = true;
  stopTimer24();
  updateTimer24();
  showModal({
    title: '休息一下',
    sub: '计时已经暂停，准备好再继续。',
    icon: 'pause',
    tone: 'blue',
    dismissible: true,
    onClose: () => { if (state24 && state24.paused) resume24(); },
    actions: [
      { label: '继续游戏', action: 'resume', style: 'primary', icon: 'play' },
      { label: '重新开始', action: 'restart', style: 'secondary', icon: 'restart' },
      { label: '退出本局', action: 'quit', style: 'ghost' }
    ],
    onAction: (action) => {
      if (action === 'resume') closeModal();
      else if (action === 'restart') { closeModal(true); start24(state24.levelKey, { index: state24.index, mode: state24.mode }); }
      else if (action === 'quit') { closeModal(true); show24Home(); }
    }
  });
}
function resume24(){
  if (!state24 || !state24.paused || state24.finished) return;
  state24.paused = false;
  state24.deadline = Date.now() + state24.remaining * 1000;
  state24.timerId = setInterval(tick24, 200);
  updateTimer24();
}

function confirmQuit24(){
  if (!state24) { show24Home(); return; }
  if (state24.finished) { show24Home(); return; }
  showModal({
    title: '离开本局？',
    sub: '当前进度不会保存，计时也会停止。',
    icon: 'back',
    dismissible: true,
    actions: [
      { label: '继续游戏', action: 'stay', style: 'primary' },
      { label: '离开', action: 'leave', style: 'secondary' }
    ],
    onAction: (action) => {
      if (action === 'stay') closeModal();
      else if (action === 'leave') { closeModal(true); show24Home(); }
    }
  });
}

function reset24ExamCurrent(){
  if (!state24 || state24.mode !== 'exam' || state24.finished) return;
  const puzzle = state24.puzzle;
  state24.tiles = puzzle.nums.map(v => ({ id:tileSeq++, n:v, d:1, expr:String(v), isResult:false }));
  state24.selected = null;
  state24.op = null;
  state24.history = [];
  state24.trail = '';
  state24.popId = null;
  state24.wrong = false;
  state24.finished = false;
  state24.timedOut = false;
  state24.won = false;
  state24.paused = false;
  render24Game();
  updateTimer24();
  toast('当前题已重置 · 已完成题数保留，倒计时继续');
}

function restart24(){
  if (!state24) return;
  if (state24.mode === 'exam') {
    showModal({
      title: '重置当前题？',
      sub: '只清空当前这道 24 点，已完成的题数和成绩保留，10 分钟倒计时继续。',
      icon: 'restart', dismissible: true,
      actions: [
        { label: '重置当前题', action: 'reset', style: 'primary', icon: 'restart' },
        { label: '取消', action: 'cancel', style: 'secondary' }
      ],
      onAction: (action) => {
        if (action === 'reset') { closeModal(true); reset24ExamCurrent(); }
        else closeModal();
      }
    });
    return;
  }
  showModal({
    title: '重新开始？',
    sub: '计时会归零，题目保持不变。',
    icon: 'restart', dismissible: true,
    actions: [
      { label: '重新计时', action: 'restart', style: 'primary', icon: 'restart' },
      { label: '再想想', action: 'cancel', style: 'secondary' }
    ],
    onAction: (action) => {
      if (action === 'restart') { closeModal(true); start24(state24.levelKey, { index:state24.index, mode:state24.mode }); }
      else closeModal();
    }
  });
}

function confirmAnswer24(){
  if (!state24) return;
  if (state24.mode === 'exam') { toast('24 点考试不能看答案'); return; }
  if (state24.won) { toast('这局已经完成了'); return; }
  if (state24.answered) { toast('答案已经显示了'); return; }
  if (state24.finished && state24.timedOut) { reveal24(); return; }
  if (state24.finished) return;
  showModal({
    title: '显示答案？',
    sub: '参考答案会显示出来，本局立即结束，不计入最佳成绩。',
    icon: 'eye',
    tone: 'coral',
    dismissible: true,
    actions: [
      { label: '再想想', action: 'cancel', style: 'secondary' },
      { label: '显示答案', action: 'reveal', style: 'danger', icon: 'eye' }
    ],
    onAction: (action) => {
      if (action === 'reveal') { closeModal(true); reveal24(); }
      else closeModal();
    }
  });
}
function reveal24(){
  if (!state24) return;
  state24.finished = true;
  state24.answered = true;
  state24.paused = false;
  state24.selected = null;
  state24.op = null;
  stopTimer24();
  const elapsed = Math.max(1, Math.round(state24.limit - state24.remaining));
  const expr = prettyExpr(state24.puzzle.solution);
  state24.trail = '参考答案：<span class="expr">' + expr + '</span> = 24';
  render24();
  $('timer24Label').textContent = '本局用时';
  $('timer24Value').textContent = formatBest(elapsed);
  $('timer24Bar').style.width = '100%';
  $('pause24Btn').disabled = true;
  $('timer24Card').classList.remove('danger','warn');
  sfxReveal();
  showModal({
    title: '参考答案',
    sub: '<div class="answer-expr">' + expr + ' = 24</div><div class="modal-sub" style="margin-top:8px">本局已结束，不计入最佳成绩。</div>',
    icon: 'eye',
    tone: 'coral',
    dismissible: true,
    onClose: null,
    actions: [
      { label: '下一题', action: 'next', style: 'primary', icon: 'arrow' },
      { label: '返回首页', action: 'home', style: 'secondary' }
    ],
    onAction: (action) => {
      if (action === 'next') { closeModal(true); start24(state24.levelKey, { avoid: state24.index }); }
      else if (action === 'home') { closeModal(true); show24Home(); }
    }
  });
}

function levelName24(key){
  return LEVELS24[key] ? LEVELS24[key].name : '';
}

/* ---------- 24 点事件 ---------- */
function show24ModeChooser(mode){
  if (!stats24) return;
  const exam = mode === 'exam';
  const title = exam ? '24 点考试 · 选择数字范围' : '24 点极速 · 选择数字范围';
  const bests = [['easy','简单'],['medium','中等'],['hard','困难']].map(([k,label]) => {
    const b = exam ? (stats24.examBest[k] || 0) : (stats24.speedBest[k] || 0);
    return label + ' ' + (exam ? (b > 0 ? '最高 ' + b + ' 分' : '最高 --') : '最佳 ' + formatBest(b));
  }).join('<br>');
  showModal({
    title,
    icon: exam ? 'trophy' : 'clock',
    tone: exam ? 'blue' : 'coral',
    dismissible: true,
    sub: (exam
      ? '10 分钟连续完成 3 道同难度的 24 点题；完成后自动进入下一题，交卷按完成题数评分。考试中不能暂停、不能看答案。'
      : '2 分钟完成一题 24 点，选择数字范围。') +
      '<div style="margin-top:8px;color:#9A927F;font-size:9px;line-height:1.7">' + bests + '</div>',
    actions: [
      { label: '1–6 简单', action: 'easy', style: 'primary' },
      { label: '1–9 中等', action: 'medium', style: 'secondary' },
      { label: '1–13 困难', action: 'hard', style: 'secondary' },
      { label: '取消', action: 'cancel', style: 'ghost' }
    ],
    onAction: (action) => {
      if (action === 'cancel') { closeModal(); return; }
      if (!LEVELS24[action]) return;
      closeModal(true);
      ensureAudio();
      start24(action, { mode });
    }
  });
}

function bind24Events(){
  const startBtn = $('start24Btn');
  if (startBtn) startBtn.addEventListener('click', () => {
    ensureAudio();
    start24(stats24.lastLevel || 'easy');
  });
  $('speed24Card').addEventListener('click', () => show24ModeChooser('speed'));
  $('exam24Card').addEventListener('click', () => show24ModeChooser('exam'));
  const grid = $('levelGrid24');
  if (grid) grid.addEventListener('click', (e) => {
    const card = e.target.closest('[data-level24]');
    if (!card) return;
    ensureAudio();
    start24(card.dataset.level24);
  });
  $('rules24Btn').addEventListener('click', showRules24);
  $('back24Btn').addEventListener('click', confirmQuit24);
  $('sound24Btn').addEventListener('click', toggleSound);
  $('pause24Btn').addEventListener('click', () => {
    if (!state24) return;
    if (state24.paused) resume24(); else pause24();
  });
  $('undo24Btn').addEventListener('click', undo24);
  $('answer24Btn').addEventListener('click', confirmAnswer24);
  $('restart24Btn').addEventListener('click', restart24);
  $('tiles24').addEventListener('click', (e) => {
    const tile = e.target.closest('.num24-tile');
    if (!tile) return;
    tap24Tile(Number(tile.dataset.id));
  });
  $('ops24').addEventListener('click', (e) => {
    const btn = e.target.closest('.op24-btn');
    if (!btn) return;
    tap24Op(btn.dataset.op);
  });
}

function showRules24(){
  showModal({
    title: '24 点怎么玩',
    icon: 'info',
    dismissible: true,
    actions: [{ label: '知道了', action: 'ok', style: 'primary' }],
    onAction: () => closeModal(),
    sub:
      '<div class="rules">' +
        '<div class="rule"><span class="rule-num">1</span><p>每题给出 <b>四个数字</b>，每个数字都要用一次。</p></div>' +
        '<div class="rule"><span class="rule-num">2</span><p>用加、减、乘、除和括号，让最后的结果等于 <b>24</b>。</p></div>' +
        '<div class="rule"><span class="rule-num">3</span><p>点一个数字 → 点运算符 → 点另一个数字，两个数会<b>合并</b>成一个新数字。</p></div>' +
        '<div class="rule"><span class="rule-num">4</span><p>中间结果可以是分数或负数，但除数不能是 0。</p></div>' +
        '<div class="rule"><span class="rule-num">5</span><p>卡住了就「撤销」；「看答案」会结束本局，不计最佳成绩。</p></div>' +
      '</div>'
  });
}

/* ---------- events ---------- */
function bindEvents(){
  document.querySelectorAll('.mode-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      if (btn.dataset.mode === currentMode) return;
      closeModal(true);
      setMode(btn.dataset.mode);
    });
  });
  $('rulesBtn').addEventListener('click', showRules);
  $('quickStart').addEventListener('click', () => {
    ensureAudio();
    startGame(LEVELS[stats.lastLevel] ? stats.lastLevel : 'easy');
  });
  $('speedCard').addEventListener('click', () => {
    showSpeedChooser();
  });
  $('examCard').addEventListener('click', () => {
    showExamChooser();
  });
  $('examSubmitBtn').addEventListener('click', confirmExamSubmit);
  $('levelGrid').addEventListener('click', (e) => {
    const card = e.target.closest('[data-level]');
    if (!card) return;
    ensureAudio();
    startGame(card.dataset.level);
  });
  $('dailyCard').addEventListener('click', () => {
    ensureAudio();
    const daily = getDaily();
    startGame(daily.levelKey, { index: daily.index, daily: true });
  });
  $('backBtn').addEventListener('click', confirmQuit);
  $('soundBtn').addEventListener('click', toggleSound);
  $('pauseBtn').addEventListener('click', () => {
    if (!state) return;
    if (state.paused) resumeGame();
    else pauseGame();
  });
  $('hintBtn').addEventListener('click', hint);
  $('answerBtn').addEventListener('click', confirmAnswer);
  $('restartBtn').addEventListener('click', restartGame);

  boardEl.addEventListener('click', (e) => {
    const cell = e.target.closest('.cell');
    if (!cell || !state) return;
    if (state.finished) return;
    selectCell(Number(cell.dataset.i));
  });

  padEl.addEventListener('click', (e) => {
    if (!state) return;
    const revealBtn = e.target.closest('[data-reveal-action]');
    if (revealBtn) {
      const act = revealBtn.dataset.revealAction;
      if (act === 'again') { if (state.challenge) startChallenge(); else startGame(state.levelKey, { avoid: state.index }); }
      else if (act === 'home') showHome();
      return;
    }
    if (state.finished || state.paused) return;
    const numBtn = e.target.closest('[data-v]');
    if (numBtn) { inputNumber(Number(numBtn.dataset.v)); return; }
    if (e.target.closest('[data-erase]')) clearCell();
  });

  modalRoot.addEventListener('click', (e) => {
    if (e.target.closest('[data-backdrop]')) {
      if (modalDismissible) closeModal();
      return;
    }
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    if (action === 'close') { closeModal(); return; }
    if (modalAction) modalAction(action);
  });

  document.addEventListener('keydown', (e) => {
    if (modalOpen) {
      if (e.key === 'Escape' && modalDismissible) { e.preventDefault(); closeModal(); }
      return;
    }
    if (stateS && !gameSudokuScreen.classList.contains('hidden')) {
      if (e.key.toLowerCase() === 'p') { e.preventDefault(); if (stateS.paused) resumeSudoku(); else pauseSudoku(); }
      else if (e.key >= '1' && e.key <= '6') { e.preventDefault(); inputSudoku(Number(e.key)); }
      else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') { e.preventDefault(); clearSudoku(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); moveSudokuSelection(-1, 0); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); moveSudokuSelection(1, 0); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); moveSudokuSelection(0, -1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); moveSudokuSelection(0, 1); }
      return;
    }
    if (state24 && !game24Screen.classList.contains('hidden')) {
      if (e.key.toLowerCase() === 'p') { e.preventDefault(); if (state24.paused) resume24(); else pause24(); }
      else if (e.key === '+' || e.key === '-' || e.key === '*' || e.key === '/') {
        e.preventDefault();
        tap24Op(e.key === '-' ? '−' : e.key === '*' ? '×' : e.key === '/' ? '÷' : '+');
      }
      return;
    }
    if (!state || gameScreen.classList.contains('hidden')) return;
    if (e.key >= '1' && e.key <= String(state.n)) { e.preventDefault(); inputNumber(Number(e.key)); }
    else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') { e.preventDefault(); clearCell(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); moveSelection(-1, 0); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); moveSelection(1, 0); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); moveSelection(0, -1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); moveSelection(0, 1); }
    else if (e.key.toLowerCase() === 'p') { e.preventDefault(); pauseGame(); }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state && !state.challenge && !state.finished && !state.paused && !modalOpen) pauseGame();
    if (document.hidden && state24 && !state24.finished && !state24.paused && !modalOpen) pause24();
    if (document.hidden && stateS && !stateS.finished && !stateS.paused && !modalOpen) pauseSudoku();
  });
  window.addEventListener('resize', fitBoard);
  window.addEventListener('orientationchange', () => setTimeout(fitBoard, 120));

  window.androidBack = function(){
    if (modalOpen) { closeModal(); return true; }
    if (!gameSudokuScreen.classList.contains('hidden')) {
      if (stateS && stateS.finished) { showSudokuHome(); return true; }
      confirmQuitSudoku();
      return true;
    }
    if (!game24Screen.classList.contains('hidden')) {
      if (state24 && state24.finished) { show24Home(); return true; }
      confirmQuit24();
      return true;
    }
    if (!gameScreen.classList.contains('hidden')) {
      if (state && state.finished) { showHome(); return true; }
      confirmQuit();
      return true;
    }
    if (!homeSudokuScreen.classList.contains('hidden')) { showHome(); return true; }
    if (!home24Screen.classList.contains('hidden')) { showHome(); return true; }
    return false;
  };
  window.androidPause = function(){
    if (state && !state.challenge && !state.finished && !state.paused && !modalOpen) pauseGame();
    if (state24 && !state24.finished && !state24.paused && !modalOpen) pause24();
    if (stateS && !stateS.finished && !stateS.paused && !modalOpen) pauseSudoku();
  };
}

function toggleSound(){
  stats.sound = !stats.sound;
  saveStats();
  updateSoundIcon();
  if (stats.sound) {
    ensureAudio();
    tone(700, 0.08, 'sine', 0.03);
    toast('音效已打开');
  } else {
    toast('音效已关闭');
  }
}

function showRules(){
  showModal({
    title: '聪明格怎么玩',
    icon: 'info',
    dismissible: true,
    actions: [{ label: '知道了', action: 'ok', style: 'primary' }],
    onAction: () => closeModal(),
    sub:
      '<div class="rules">' +
        '<div class="rule"><span class="rule-num">1</span><p>每行、每列都要填入 <b>1～' + (state ? state.n : 'N') + '</b>（N 是每行格数），不能重复。</p></div>' +
        '<div class="rule"><span class="rule-num">2</span><p>粗线框是<b>笼子</b>，笼子左上角的数字是笼内所有数字<b>相加的目标</b>；每个笼子只在左上角标一次。</p></div>' +
        '<div class="rule"><span class="rule-num">3</span><p>只有一个格子的笼子，数字已经给出，不用再改。</p></div>' +
        '<div class="rule"><span class="rule-num">4</span><p>在倒计时结束前填满棋盘，并让所有行列和笼子的和都符合规则，就通关了。</p></div>' +
        '<div class="rule"><span class="rule-num">5</span><p>「提示」会填入一个正确数字，并扣 30 秒；「看答案」会结束本局，不计入最佳成绩。</p></div>' +
      '</div>'
  });
}

/* ---------- init ---------- */
function init(){
  stats = loadStats();
  stats24 = loadStats24();
  if (typeof initSudoku === 'function') initSudoku();
  bindEvents();
  bind24Events();
  fitBoard();
  renderHome();
  render24Home();
  showHome();
  updateSoundIcon();
}

init();
