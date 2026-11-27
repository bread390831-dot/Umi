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
  state = null;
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
  state24 = {
    levelKey, level, index, puzzle,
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
    remaining: level.limit,
    limit: level.limit,
    deadline: 0,
    timerId: null
  };
  currentMode = '24';
  stats24.lastLevel = levelKey;
  saveStats24();

  homeScreen.classList.add('hidden');
  home24Screen.classList.add('hidden');
  gameScreen.classList.add('hidden');
  game24Screen.classList.remove('hidden');
  document.body.classList.add('playing');
  closeModal(true);
  updateModeTabs();
  render24Game();
  startTimer24();
  window.scrollTo(0, 0);
}

function render24Game(){
  if (!state24) return;
  const level = state24.level;
  $('game24Level').innerHTML = '<span class="dot" style="background:' + level.accent + ';box-shadow:0 0 0 3px ' + level.tint + '"></span><b>' + level.name + '</b><small>24 点</small>';
  $('timer24Card').className = 'timer-card';
  $('pause24Btn').disabled = false;
  $('answer24Btn').disabled = false;
  $('undo24Btn').disabled = true;
  $('game24Tools').classList.remove('hidden');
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
  let label = '剩余时间';
  if (state24.paused) label = '已暂停';
  else if (state24.timedOut) label = '时间到';
  else if (state24.answered) label = '已显示答案';
  else if (state24.won) label = '本局用时';
  if ($('timer24Label').textContent !== label) $('timer24Label').textContent = label;
  const card = $('timer24Card');
  card.classList.toggle('danger', remain <= 30 && !state24.finished && !state24.paused);
  card.classList.toggle('warn', remain > 30 && remain <= 60 && !state24.finished && !state24.paused);
  $('pause24Btn').innerHTML = icon(state24.paused ? 'play' : 'pause');
  $('pause24Btn').setAttribute('aria-label', state24.paused ? '继续' : '暂停');
  $('pause24Btn').disabled = state24.finished;
}

function win24(){
  if (!state24 || state24.finished) return;
  state24.finished = true;
  state24.won = true;
  stopTimer24();
  state24.remaining = Math.max(0, state24.remaining);
  const elapsed = Math.max(1, Math.round(state24.limit - state24.remaining));
  stats24.completed = (stats24.completed || 0) + 1;
  if (!stats24.best[state24.levelKey] || elapsed < stats24.best[state24.levelKey]) stats24.best[state24.levelKey] = elapsed;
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
    title: '24 点，完成！',
    sub: '<div class="answer-expr">' + expr + ' = 24</div>' +
      '<div class="win-stats">' +
        '<div class="win-stat"><strong>' + formatBest(elapsed) + '</strong><span>本局用时</span></div>' +
        '<div class="win-stat"><strong>' + levelName24(state24.levelKey) + '</strong><span>难度</span></div>' +
        '<div class="win-stat"><strong>4</strong><span>数字用完</span></div>' +
      '</div><span class="win-badge">' + icon('spark') + '四个数字各用一次</span>',
    icon: 'trophy',
    tone: 'amber',
    dismissible: true,
    onClose: () => { show24Home(); },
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

function timeUp24(){
  if (!state24 || state24.finished) return;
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
      sub: '倒计时结束啦。可以查看答案，或者换一题再试。',
      icon: 'clock',
      tone: 'amber',
      dismissible: true,
      actions: [
        { label: '再来一题', action: 'again', style: 'primary', icon: 'restart' },
        { label: '查看答案', action: 'reveal', style: 'secondary', icon: 'eye' },
        { label: '返回首页', action: 'home', style: 'ghost' }
      ],
      onAction: (action) => {
        if (action === 'again') { closeModal(true); start24(state24.levelKey, { avoid: state24.index }); }
        else if (action === 'reveal') { closeModal(true); reveal24(); }
        else if (action === 'home') { closeModal(true); show24Home(); }
      }
    });
  }, 260);
}

function pause24(){
  if (!state24 || state24.finished || state24.paused) return;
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
      else if (action === 'restart') { closeModal(true); start24(state24.levelKey, { index: state24.index }); }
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

function restart24(){
  if (!state24) return;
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
      if (action === 'restart') { closeModal(true); start24(state24.levelKey, { index: state24.index }); }
      else closeModal();
    }
  });
}

function confirmAnswer24(){
  if (!state24) return;
  if (state24.won) { toast('这局已经完成了'); return; }
  if (state24.revealed) { toast('答案已经显示了'); return; }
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
function bind24Events(){
  const startBtn = $('start24Btn');
  if (startBtn) startBtn.addEventListener('click', () => {
    ensureAudio();
    start24(stats24.lastLevel || 'easy');
  });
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
