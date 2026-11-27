'use strict';

/* =========================================================
   6×6 数独（2×3 宫）
   ========================================================= */
const SUDOKU_STORE = 'cmg_sudoku_stats_v1';
const SUDOKU_SPEED_LIMIT = 240;
const SUDOKU_EXAM_LIMIT = 600;
let statsS = null;
let stateS = null;

function loadStatsS(){
  let raw = null;
  try { raw = JSON.parse(Store.get(SUDOKU_STORE) || '{}'); } catch(e) { raw = {}; }
  const s = Object.assign({ completed:0, bestSpeed:0, examBest:0, examAttempts:0, seen:[] }, raw || {});
  if (!Array.isArray(s.seen)) s.seen = [];
  if (typeof s.completed !== 'number' || s.completed < 0) s.completed = 0;
  if (typeof s.bestSpeed !== 'number' || s.bestSpeed < 0) s.bestSpeed = 0;
  if (typeof s.examBest !== 'number' || s.examBest < 0 || s.examBest > 100) s.examBest = 0;
  if (typeof s.examAttempts !== 'number' || s.examAttempts < 0) s.examAttempts = 0;
  return s;
}
function saveStatsS(){ try { Store.set(SUDOKU_STORE, JSON.stringify(statsS)); } catch(e) {} }

function pickSudoku(opts = {}){
  const list = SUDOKU6 || [];
  if (!list.length) return null;
  const seen = statsS.seen.filter(i => Number.isInteger(i) && i >= 0 && i < list.length);
  let candidates = [];
  for (let i = 0; i < list.length; i++) {
    if (i === opts.avoid) continue;
    if (seen.indexOf(i) === -1) candidates.push(i);
  }
  if (!candidates.length) {
    for (let i = 0; i < list.length; i++) if (i !== opts.avoid) candidates.push(i);
    statsS.seen = [];
  }
  const index = candidates[Math.floor(Math.random() * candidates.length)];
  const next = statsS.seen.slice();
  if (next.indexOf(index) === -1) next.push(index);
  statsS.seen = next.length >= list.length ? [] : next;
  saveStatsS();
  return { index, puzzle: list[index] };
}

function buildSudokuState(puzzle, exam, stages){
  const solution = puzzle.solution.split('').map(Number);
  const grid = new Int8Array(36);
  const givens = new Set();
  for (let i = 0; i < 36; i++) {
    if (puzzle.puzzle[i] !== '0') {
      grid[i] = solution[i];
      givens.add(i);
    }
  }
  return {
    puzzle, solution, grid, givens,
    selected: null,
    hints: new Set(),
    hintsUsed: 0,
    stageHints: 0,
    exam: !!exam,
    stages: stages || [puzzle],
    stageIndex: 0,
    snapshots: [],
    examFinished: false,
    remaining: exam ? SUDOKU_EXAM_LIMIT : SUDOKU_SPEED_LIMIT,
    limit: exam ? SUDOKU_EXAM_LIMIT : SUDOKU_SPEED_LIMIT,
    deadline: 0,
    timerId: null,
    paused: false,
    finished: false,
    timedOut: false,
    answered: false,
    warnedFull: false
  };
}

function startSudokuSpeed(){
  if (typeof SUDOKU6 === 'undefined' || !SUDOKU6.length) { toast('数独题库为空'); return; }
  stopTimer();
  stopTimer24();
  stopSudokuTimer();
  state = null;
  state24 = null;
  stateS = null;
  const picked = pickSudoku();
  if (!picked) { toast('数独题库为空'); return; }
  stateS = buildSudokuState(picked.puzzle, false, [picked.puzzle]);
  stateS.index = picked.index;
  currentMode = 'sudoku';
  showSudokuGame();
  startSudokuTimer();
}

function startSudokuExam(){
  if (typeof SUDOKU6 === 'undefined' || !SUDOKU6.length) { toast('数独题库为空'); return; }
  stopTimer();
  stopTimer24();
  stopSudokuTimer();
  state = null;
  state24 = null;
  stateS = null;
  const stages = [];
  for (let i = 0; i < 3; i++) {
    const picked = pickSudoku();
    if (!picked) { toast('数独题库为空'); return; }
    stages.push(picked.puzzle);
  }
  stateS = buildSudokuState(stages[0], true, stages);
  currentMode = 'sudoku';
  showSudokuGame();
  startSudokuTimer();
  setTimeout(() => toast('数独考试 · 10 分钟三题，交卷后评分'), 450);
}

function showSudokuGame(){
  gameScreen.classList.add('hidden');
  game24Screen.classList.add('hidden');
  gameSudokuScreen.classList.remove('hidden');
  homeScreen.classList.add('hidden');
  home24Screen.classList.add('hidden');
  homeSudokuScreen.classList.add('hidden');
  document.body.classList.add('playing');
  closeModal(true);
  updateModeTabs();
  fitSudokuBoard();
  renderSudokuGame();
  window.scrollTo(0, 0);
}

function showSudokuHome(){
  stopTimer();
  stopTimer24();
  stopSudokuTimer();
  state = null;
  state24 = null;
  stateS = null;
  currentMode = 'sudoku';
  document.body.classList.remove('playing');
  gameScreen.classList.add('hidden');
  game24Screen.classList.add('hidden');
  gameSudokuScreen.classList.add('hidden');
  homeScreen.classList.add('hidden');
  home24Screen.classList.add('hidden');
  homeSudokuScreen.classList.remove('hidden');
  closeModal(true);
  updateModeTabs();
  renderSudokuHome();
  window.scrollTo(0, 0);
}

function renderSudokuHome(){
  if (!statsS) return;
  $('statSudokuDone').textContent = statsS.completed || 0;
  $('statSudokuBest').textContent = statsS.bestSpeed ? formatBest(statsS.bestSpeed) : '--:--';
  $('statSudokuExam').textContent = statsS.examBest > 0 ? statsS.examBest + ' 分' : '--';
  $('sudokuSpeedBest').textContent = statsS.bestSpeed ? formatBest(statsS.bestSpeed) : '--:--';
  updateSoundIcon();
}

function fitSudokuBoard(){
  const widthLimit = Math.min(window.innerWidth - 34, 400);
  const heightLimit = Math.max(250, window.innerHeight - 300);
  const size = Math.max(250, Math.min(widthLimit, heightLimit, 400));
  document.documentElement.style.setProperty('--sboard', size + 'px');
}

function renderSudokuGame(){
  if (!stateS) return;
  const exam = stateS.exam;
  const small = exam ? '第' + (stateS.stageIndex + 1) + '/3 关' : '极速';
  $('gameSudokuLevel').innerHTML = '<span class="dot" style="background:#4A3F76;box-shadow:0 0 0 3px #ECE6F8"></span><b>' + (exam ? '数独考试' : '6×6 数独') + '</b><small>' + small + '</small>';
  $('timerSCard').className = 'timer-card';
  $('pauseSBtn').disabled = false;
  stateS.paused = false;
  stateS.finished = false;
  stateS.timedOut = false;
  $('sudokuBanner').classList.add('hidden');
  $('sudokuBanner').textContent = '';
  $('gameSudokuTools').classList.remove('hidden');
  $('hintSBtn').disabled = false;
  $('answerSBtn').disabled = false;
  if (exam) {
    $('hintSBtn').classList.add('hidden');
    $('answerSBtn').classList.add('hidden');
    $('examSubmitSBtn').classList.remove('hidden');
    $('examSubmitSBtn').disabled = false;
    $('examSubmitSBtn').querySelector('span').textContent = stateS.stageIndex === 2 ? '交卷评分' : '提交本题';
  } else {
    $('hintSBtn').classList.remove('hidden');
    $('answerSBtn').classList.remove('hidden');
    $('examSubmitSBtn').classList.add('hidden');
  }
  buildSudokuBoard();
  buildSudokuPad();
  updateTimerS();
}

function buildSudokuBoard(){
  const board = $('sudokuBoard');
  board.innerHTML = '';
  const frag = document.createDocumentFragment();
  for (let i = 0; i < 36; i++) {
    const r = Math.floor(i / 6), c = i % 6;
    const cell = document.createElement('button');
    cell.type = 'button';
    cell.className = 'scell';
    cell.dataset.i = String(i);
    if (stateS.givens.has(i)) cell.classList.add('given');
    if (c === 2) cell.classList.add('sbox-r');
    if (r === 1 || r === 3) cell.classList.add('sbox-b');
    const num = document.createElement('span');
    num.className = 'snum';
    cell.appendChild(num);
    frag.appendChild(cell);
  }
  board.appendChild(frag);
  renderSudokuBoard();
}

function sudokuConflicts(grid){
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
  for (let r = 0; r < 6; r++) {
    const row = [];
    for (let c = 0; c < 6; c++) row.push(r * 6 + c);
    scan(row);
  }
  for (let c = 0; c < 6; c++) {
    const col = [];
    for (let r = 0; r < 6; r++) col.push(r * 6 + c);
    scan(col);
  }
  for (const br of [0,2,4]) for (const bc of [0,3]) {
    const box = [];
    for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) box.push((br+i)*6 + bc+j);
    scan(box);
  }
  return conflicts;
}

function renderSudokuBoard(popIndex = -1){
  if (!stateS) return;
  const conflicts = stateS.exam ? new Set() : sudokuConflicts(stateS.grid);
  const selected = stateS.selected;
  const selectedVal = selected != null ? stateS.grid[selected] : 0;
  const sr = selected != null ? Math.floor(selected / 6) : -1;
  const sc = selected != null ? selected % 6 : -1;
  for (let i = 0; i < 36; i++) {
    const cell = $('sudokuBoard').children[i];
    if (!cell) continue;
    const v = stateS.grid[i];
    cell.querySelector('.snum').textContent = v ? String(v) : '';
    const peer = selected != null && i !== selected && (Math.floor(i / 6) === sr || i % 6 === sc);
    cell.classList.toggle('selected', i === selected);
    cell.classList.toggle('peer', peer);
    cell.classList.toggle('same', !!(selectedVal && v === selectedVal && i !== selected));
    cell.classList.toggle('conflict', conflicts.has(i));
    cell.classList.toggle('hint', stateS.hints.has(i));
    cell.setAttribute('aria-label', '第' + (Math.floor(i/6)+1) + '行第' + (i%6+1) + '列，' + (v ? '数字' + v : '空格'));
    cell.setAttribute('aria-pressed', i === selected ? 'true' : 'false');
    if (i === popIndex) {
      cell.classList.remove('pop');
      void cell.offsetWidth;
      cell.classList.add('pop');
      setTimeout(() => cell.classList.remove('pop'), 220);
    }
  }
}

function buildSudokuPad(){
  const pad = $('padS');
  pad.style.gridTemplateColumns = 'repeat(7,1fr)';
  let html = '';
  for (let v = 1; v <= 6; v++) html += '<button type="button" class="pad-btn" data-sv="' + v + '">' + v + '</button>';
  html += '<button type="button" class="pad-btn erase" data-serase="1" aria-label="清除">' + icon('erase') + '</button>';
  pad.innerHTML = html;
}

function selectSudokuCell(i){
  if (!stateS || stateS.paused || stateS.finished) return;
  if (i < 0 || i >= 36) return;
  stateS.selected = i;
  renderSudokuBoard();
}

function moveSudokuSelection(dr, dc){
  if (!stateS) return;
  let r = stateS.selected == null ? 0 : Math.floor(stateS.selected / 6);
  let c = stateS.selected == null ? 0 : stateS.selected % 6;
  r = (r + dr + 6) % 6; c = (c + dc + 6) % 6;
  stateS.selected = r * 6 + c;
  renderSudokuBoard();
}

function inputSudoku(v){
  if (!stateS || stateS.paused || stateS.finished) return;
  if (stateS.selected == null) {
    for (let i = 0; i < 36; i++) if (!stateS.grid[i] && !stateS.givens.has(i)) { stateS.selected = i; break; }
  }
  const i = stateS.selected;
  if (i == null) return;
  if (stateS.givens.has(i)) { toast('这个数字是题目给出的'); return; }
  if (stateS.hints.has(i)) { toast('提示格已经锁定'); return; }
  if (stateS.grid[i] === v) return;
  stateS.grid[i] = v;
  renderSudokuBoard(i);
  sfxPlace();
  if (!stateS.exam) checkSudokuWin();
}

function clearSudoku(){
  if (!stateS || stateS.finished || stateS.selected == null) return;
  const i = stateS.selected;
  if (stateS.givens.has(i) || stateS.hints.has(i)) return;
  if (!stateS.grid[i]) return;
  stateS.grid[i] = 0;
  renderSudokuBoard();
  sfxErase();
}

function sudokuSolved(){
  if (!stateS) return false;
  for (let i = 0; i < 36; i++) if (!stateS.grid[i]) return false;
  if (sudokuConflicts(stateS.grid).size) return false;
  for (const br of [0,2,4]) for (const bc of [0,3]) {
    const set = new Set();
    for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) set.add(stateS.grid[(br+i)*6 + bc+j]);
    if (set.size !== 6) return false;
  }
  return true;
}

function checkSudokuWin(){
  if (!stateS || stateS.finished || stateS.exam) return false;
  if (!sudokuSolved()) return false;
  winSudoku();
  return true;
}

function winSudoku(){
  if (!stateS || stateS.finished) return;
  stateS.finished = true;
  stopSudokuTimer();
  const elapsed = Math.max(1, Math.round(stateS.limit - stateS.remaining));
  statsS.completed = (statsS.completed || 0) + 1;
  if (stateS.hintsUsed === 0 && (!statsS.bestSpeed || elapsed < statsS.bestSpeed)) statsS.bestSpeed = elapsed;
  saveStatsS();
  stateS.selected = null;
  disableSudokuPad();
  $('hintSBtn').disabled = true;
  $('answerSBtn').disabled = true;
  $('timerSLabel').textContent = '本局用时';
  $('timerSValue').textContent = formatBest(elapsed);
  $('timerSBar').style.width = '100%';
  $('pauseSBtn').disabled = true;
  $('timerSCard').classList.remove('danger','warn');
  $('sudokuBanner').textContent = '全部正确 · 完成！';
  $('sudokuBanner').classList.remove('hidden');
  sfxWin();
  if (!window.matchMedia || !window.matchMedia('(prefers-reduced-motion: reduce)').matches) confetti();
  showModal({
    title: '数独完成！',
    sub: '<div class="win-stats">' +
      '<div class="win-stat"><strong>' + formatBest(elapsed) + '</strong><span>本局用时</span></div>' +
      '<div class="win-stat"><strong>6×6</strong><span>六宫数独</span></div>' +
      '<div class="win-stat"><strong>' + stateS.hintsUsed + '</strong><span>使用提示</span></div>' +
      '</div><span class="win-badge">' + icon('spark') + (stateS.hintsUsed === 0 ? '无提示通关' : '本局完成') + '</span>',
    icon: 'trophy',
    tone: 'amber',
    dismissible: true,
    onClose: () => { showSudokuHome(); },
    actions: [
      { label: '下一题', action: 'next', style: 'primary', icon: 'arrow' },
      { label: '返回首页', action: 'home', style: 'secondary' }
    ],
    onAction: (action) => {
      if (action === 'next') { closeModal(true); startSudokuSpeed(); }
      else if (action === 'home') { closeModal(true); showSudokuHome(); }
    }
  });
}

function disableSudokuPad(){
  $('padS').querySelectorAll('button').forEach(b => { b.disabled = true; });
}

/* ----- 计时 ----- */
function startSudokuTimer(){
  if (!stateS) return;
  stateS.deadline = Date.now() + stateS.remaining * 1000;
  stopSudokuTimer();
  stateS.timerId = setInterval(tickSudoku, 200);
  tickSudoku();
}
function stopSudokuTimer(){
  if (stateS && stateS.timerId) {
    clearInterval(stateS.timerId);
    stateS.timerId = null;
  }
}
function tickSudoku(){
  if (!stateS || stateS.paused || stateS.finished) return;
  stateS.remaining = Math.max(0, (stateS.deadline - Date.now()) / 1000);
  updateTimerS();
  if (stateS.remaining <= 0) timeUpS();
}
function updateTimerS(){
  if (!stateS) return;
  const remain = Math.max(0, stateS.remaining);
  const text = formatClock(remain);
  if ($('timerSValue').textContent !== text) $('timerSValue').textContent = text;
  $('timerSBar').style.width = (Math.max(0, Math.min(1, remain / stateS.limit)) * 100).toFixed(2) + '%';
  let label = stateS.exam ? '第 ' + (stateS.stageIndex + 1) + '/3 关 · 剩余' : '剩余时间';
  if (stateS.paused) label = '已暂停';
  else if (stateS.timedOut) label = '时间到';
  else if (stateS.answered) label = '已显示答案';
  else if (stateS.finished) label = '已完成';
  $('timerSLabel').textContent = label;
  const card = $('timerSCard');
  const warnAt = Math.min(120, Math.max(30, stateS.limit * 0.2));
  const dangerAt = Math.min(60, Math.max(10, stateS.limit * 0.1));
  card.classList.toggle('danger', remain <= dangerAt && !stateS.finished && !stateS.paused);
  card.classList.toggle('warn', remain > dangerAt && remain <= warnAt && !stateS.finished && !stateS.paused);
  $('pauseSBtn').innerHTML = icon(stateS.paused ? 'play' : 'pause');
  $('pauseSBtn').setAttribute('aria-label', stateS.exam ? '考试不能暂停' : (stateS.paused ? '继续' : '暂停'));
  $('pauseSBtn').disabled = stateS.finished || stateS.exam;
}

function timeUpS(){
  if (!stateS || stateS.finished) return;
  if (stateS.exam) {
    stateS.finished = true;
    stateS.timedOut = true;
    stateS.remaining = 0;
    stopSudokuTimer();
    updateTimerS();
    snapshotSudokuStage();
    finishSudokuExam(true);
    return;
  }
  stateS.finished = true;
  stateS.timedOut = true;
  stateS.remaining = 0;
  stopSudokuTimer();
  updateTimerS();
  disableSudokuPad();
  $('hintSBtn').disabled = true;
  $('sudokuBanner').textContent = '时间到 · 可以查看答案';
  $('sudokuBanner').classList.remove('hidden');
  sfxTimeUp();
  setTimeout(() => {
    if (!stateS || !stateS.timedOut) return;
    showModal({
      title: '时间到',
      sub: '倒计时结束啦，可以查看答案或再试一局。',
      icon: 'clock',
      tone: 'amber',
      dismissible: true,
      actions: [
        { label: '再来一局', action: 'again', style: 'primary', icon: 'restart' },
        { label: '查看答案', action: 'reveal', style: 'secondary', icon: 'eye' },
        { label: '返回首页', action: 'home', style: 'ghost' }
      ],
      onAction: (action) => {
        if (action === 'again') { closeModal(true); startSudokuSpeed(); }
        else if (action === 'reveal') { closeModal(true); revealSudoku(); }
        else if (action === 'home') { closeModal(true); showSudokuHome(); }
      }
    });
  }, 260);
}

/* ----- 提示 / 答案 ----- */
function hintSudoku(){
  if (!stateS || stateS.paused) return;
  if (stateS.exam) { toast('考试模式不能使用提示'); return; }
  if (stateS.finished) { toast('本局已经结束'); return; }
  let i = stateS.selected;
  if (i == null || stateS.grid[i] || stateS.givens.has(i) || stateS.hints.has(i)) {
    i = -1;
    for (let k = 0; k < 36; k++) {
      if (!stateS.grid[k] && !stateS.givens.has(k)) { i = k; break; }
    }
  }
  if (i < 0) { toast('棋盘已经填满了'); return; }
  stateS.grid[i] = stateS.solution[i];
  stateS.hints.add(i);
  stateS.selected = i;
  stateS.hintsUsed++;
  stateS.stageHints = (stateS.stageHints || 0) + 1;
  stateS.remaining = Math.max(0, stateS.remaining - 30);
  stateS.deadline -= 30000;
  updateTimerS();
  renderSudokuBoard(i);
  sfxHint();
  toast('已填入 1 格 · 剩余时间减少 30 秒');
  if (stateS.remaining <= 0) { timeUpS(); return; }
  checkSudokuWin();
}

function confirmAnswerSudoku(){
  if (!stateS) return;
  if (stateS.exam) { toast('考试模式不能看答案'); return; }
  if (stateS.answered) { toast('答案已经显示了'); return; }
  if (stateS.finished) { revealSudoku(); return; }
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
      if (action === 'reveal') { closeModal(true); revealSudoku(); }
      else closeModal();
    }
  });
}
function revealSudoku(){
  if (!stateS) return;
  stateS.finished = true;
  stateS.answered = true;
  stateS.selected = null;
  stopSudokuTimer();
  for (let i = 0; i < 36; i++) if (!stateS.givens.has(i)) stateS.grid[i] = stateS.solution[i];
  renderSudokuBoard();
  updateTimerS();
  $('timerSLabel').textContent = '本局用时';
  $('timerSValue').textContent = formatBest(Math.max(1, Math.round(stateS.limit - stateS.remaining)));
  $('timerSBar').style.width = '100%';
  $('pauseSBtn').disabled = true;
  $('sudokuBanner').textContent = '答案已显示 · 本局不计成绩';
  $('sudokuBanner').classList.remove('hidden');
  $('gameSudokuTools').classList.add('hidden');
  $('padS').style.gridTemplateColumns = '1fr 1fr';
  $('padS').innerHTML = '<button class="btn btn-primary" data-sreveal="again">' + icon('restart') + '再来一局</button>' +
    '<button class="btn btn-secondary" data-sreveal="home">' + icon('back') + '返回首页</button>';
  sfxReveal();
}

/* ----- 考试 ----- */
function snapshotSudokuStage(){
  if (!stateS || !stateS.exam) return;
  const idx = stateS.stageIndex;
  if (stateS.snapshots[idx]) return;
  stateS.snapshots[idx] = {
    stageIndex: idx,
    n: 6,
    grid: Array.from(stateS.grid),
    solution: stateS.solution.slice()
  };
}

function submitSudokuStage(){
  if (!stateS || !stateS.exam || stateS.finished) return;
  snapshotSudokuStage();
  if (stateS.stageIndex < 2) {
    loadSudokuNextStage();
  } else {
    finishSudokuExam(false);
  }
}

function loadSudokuNextStage(){
  const remain = Math.max(0, (stateS.deadline - Date.now()) / 1000);
  if (remain <= 0) { timeUpS(); return; }
  const next = stateS.stageIndex + 1;
  const puzzle = stateS.stages[next];
  const solution = puzzle.solution.split('').map(Number);
  const grid = new Int8Array(36);
  const givens = new Set();
  for (let i = 0; i < 36; i++) if (puzzle.puzzle[i] !== '0') { grid[i] = solution[i]; givens.add(i); }
  stateS.puzzle = puzzle;
  stateS.solution = solution;
  stateS.grid = grid;
  stateS.givens = givens;
  stateS.stageIndex = next;
  stateS.stageHints = 0;
  stateS.selected = null;
  stateS.remaining = remain;
  stateS.finished = false;
  stateS.timedOut = false;
  renderSudokuGame();
  toast('第 ' + next + ' 题已提交，进入第 ' + (next + 1) + ' 题');
}

function evalSudokuSnapshot(snap){
  let empty = 0, wrong = 0;
  for (let i = 0; i < 36; i++) {
    if (!snap.grid[i]) empty++;
    else if (snap.grid[i] !== snap.solution[i]) wrong++;
  }
  const conflicts = sudokuConflicts(snap.grid).size;
  let boxErrors = 0;
  for (const br of [0,2,4]) for (const bc of [0,3]) {
    const set = new Set();
    for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) set.add(snap.grid[(br+i)*6 + bc+j]);
    if (set.size !== 6 || [...set].some(v => v < 1 || v > 6)) boxErrors++;
  }
  const correct = 36 - empty - wrong;
  return { empty, wrong, conflicts, boxErrors, correct, total:36, accuracy: correct / 36 * 100 };
}

function finishSudokuExam(fromTimeout){
  if (!stateS || !stateS.exam || stateS.examFinished) return;
  stateS.examFinished = true;
  stateS.finished = true;
  stopSudokuTimer();
  snapshotSudokuStage();
  const rows = [];
  let empty = 0, wrong = 0, conflicts = 0, boxErrors = 0, sum = 0;
  for (let i = 0; i < 3; i++) {
    const snap = stateS.snapshots[i];
    if (!snap) {
      rows.push('<div class="exam-row"><div class="exam-row-head"><b>第 ' + (i+1) + ' 题 · 6×6</b><span>0/36 · 0 分</span></div><div class="exam-row-meta">未作答</div></div>');
      continue;
    }
    const ev = evalSudokuSnapshot(snap);
    empty += ev.empty; wrong += ev.wrong; conflicts += ev.conflicts; boxErrors += ev.boxErrors; sum += ev.accuracy;
    const pct = Math.round(ev.accuracy);
    rows.push('<div class="exam-row"><div class="exam-row-head"><b>第 ' + (i+1) + ' 题 · 6×6</b><span>' + ev.correct + '/36 · ' + pct + ' 分</span></div>' +
      '<div class="exam-row-bar"><i style="width:' + pct + '%"></i></div>' +
      '<div class="exam-row-meta">空格 ' + ev.empty + ' · 填错 ' + ev.wrong + ' · 行列宫冲突 ' + ev.conflicts + ' · 宫错误 ' + ev.boxErrors + '</div></div>');
  }
  const score = Math.round(sum / 3);
  const isBest = score > (statsS.examBest || 0);
  statsS.examAttempts = (statsS.examAttempts || 0) + 1;
  if (isBest) statsS.examBest = score;
  saveStatsS();
  stateS.selected = null;
  disableSudokuPad();
  $('hintSBtn').disabled = true;
  $('answerSBtn').disabled = true;
  $('examSubmitSBtn').disabled = true;
  $('timerSLabel').textContent = fromTimeout ? '时间到' : '已交卷';
  $('timerSValue').textContent = formatBest(Math.max(1, Math.round(stateS.limit - stateS.remaining)));
  $('timerSBar').style.width = '100%';
  $('pauseSBtn').disabled = true;
  $('sudokuBanner').textContent = '数独考试结束 · 成绩已出';
  $('sudokuBanner').classList.remove('hidden');
  clearTimeout(toastTimer);
  toastEl.classList.remove('show');
  const badge = isBest ? '<span class="win-badge">' + icon('spark') + '最高分刷新</span>' : '<span class="win-badge">' + icon('check') + '本次成绩已记录</span>';
  showModal({
    title: '6×6 数独考试 · ' + (fromTimeout ? '时间到' : '成绩单'),
    sub: '<div class="exam-result-head">' +
      '<div class="exam-score" style="--pct:' + score + '"><strong>' + score + '</strong><span>分</span></div>' +
      '<div class="exam-overall"><h4>数独三题总评</h4><p>总正确率 ' + Math.round(sum / 3) + '% · 三题按正确率平均计分</p>' + badge + '</div>' +
      '</div><div class="exam-breakdown">' + rows.join('') + '</div>' +
      '<div class="exam-total">总错误：<b>空格 ' + empty + ' 格</b> · 填错 ' + wrong + ' 格 · 行列宫冲突 ' + conflicts + ' 格 · 宫错误 ' + boxErrors + ' 处</div>',
    icon: 'trophy',
    tone: fromTimeout ? 'amber' : 'blue',
    dismissible: true,
    onClose: () => { showSudokuHome(); },
    actions: [
      { label: '再考一次', action: 'again', style: 'primary', icon: 'restart' },
      { label: '返回首页', action: 'home', style: 'secondary' }
    ],
    onAction: (action) => {
      if (action === 'again') { closeModal(true); startSudokuExam(); }
      else if (action === 'home') { closeModal(true); showSudokuHome(); }
    }
  });
}

function confirmSubmitSudoku(){
  if (!stateS || !stateS.exam || stateS.finished) return;
  const last = stateS.stageIndex === 2;
  showModal({
    title: last ? '交卷评分？' : '提交本题？',
    sub: last ? '三题全部提交后立即评分，不能再修改；未填的格子按错误计分。' : '提交后进入下一题，本题不能再修改；未填的格子按错误计分。',
    icon: 'check',
    tone: 'blue',
    dismissible: true,
    actions: [
      { label: '再检查一下', action: 'cancel', style: 'secondary' },
      { label: last ? '交卷' : '提交本题', action: 'submit', style: 'primary', icon: 'check' }
    ],
    onAction: (action) => {
      if (action === 'submit') { closeModal(true); submitSudokuStage(); }
      else closeModal();
    }
  });
}

/* ----- 暂停 / 重开 / 退出 ----- */
function pauseSudoku(){
  if (!stateS || stateS.finished || stateS.paused) return;
  if (stateS.exam) { toast('数独考试不能暂停'); return; }
  stateS.remaining = Math.max(0, (stateS.deadline - Date.now()) / 1000);
  if (stateS.remaining <= 0) { timeUpS(); return; }
  stateS.paused = true;
  stopSudokuTimer();
  updateTimerS();
  showModal({
    title: '休息一下',
    sub: '计时已经暂停，准备好再继续。',
    icon: 'pause', tone: 'blue', dismissible: true,
    onClose: () => { if (stateS && stateS.paused) resumeSudoku(); },
    actions: [
      { label: '继续游戏', action: 'resume', style: 'primary', icon: 'play' },
      { label: '重新开始', action: 'restart', style: 'secondary', icon: 'restart' },
      { label: '退出本局', action: 'quit', style: 'ghost' }
    ],
    onAction: (action) => {
      if (action === 'resume') closeModal();
      else if (action === 'restart') { closeModal(true); startSudokuSpeed(); }
      else if (action === 'quit') { closeModal(true); showSudokuHome(); }
    }
  });
}
function resumeSudoku(){
  if (!stateS || !stateS.paused || stateS.finished) return;
  stateS.paused = false;
  stateS.deadline = Date.now() + stateS.remaining * 1000;
  stateS.timerId = setInterval(tickSudoku, 200);
  updateTimerS();
}

function resetSudokuExamCurrent(){
  if (!stateS || !stateS.exam || stateS.finished) return;
  const puzzle = stateS.stages[stateS.stageIndex];
  const solution = puzzle.solution.split('').map(Number);
  const grid = new Int8Array(36);
  const givens = new Set();
  for (let i = 0; i < 36; i++) if (puzzle.puzzle[i] !== '0') { grid[i] = solution[i]; givens.add(i); }
  stateS.puzzle = puzzle;
  stateS.solution = solution;
  stateS.grid = grid;
  stateS.givens = givens;
  stateS.hints = new Set();
  stateS.hintsUsed = Math.max(0, (stateS.hintsUsed || 0) - (stateS.stageHints || 0));
  stateS.stageHints = 0;
  stateS.selected = null;
  stateS.finished = false;
  stateS.timedOut = false;
  stateS.answered = false;
  renderSudokuGame();
  updateTimerS();
  toast('当前题已重置 · 之前题目成绩保留，倒计时继续');
}

function restartSudoku(){
  if (!stateS) return;
  if (stateS.exam) {
    showModal({
      title: '重置当前题？',
      sub: '只清空当前这道数独，之前题目的成绩保留，10 分钟倒计时继续。',
      icon: 'restart', dismissible: true,
      actions: [
        { label: '重置当前题', action: 'reset', style: 'primary', icon: 'restart' },
        { label: '取消', action: 'cancel', style: 'secondary' }
      ],
      onAction: (action) => {
        if (action === 'reset') { closeModal(true); resetSudokuExamCurrent(); }
        else closeModal();
      }
    });
    return;
  }
  showModal({
    title: '重新开始？',
    sub: '计时会归零，题目不变。',
    icon: 'restart', dismissible: true,
    actions: [
      { label: '重新开始', action: 'restart', style: 'primary', icon: 'restart' },
      { label: '再想想', action: 'cancel', style: 'secondary' }
    ],
    onAction: (action) => {
      if (action === 'restart') { closeModal(true); startSudokuSpeed(); }
      else closeModal();
    }
  });
}

function confirmQuitSudoku(){
  if (!stateS) { showSudokuHome(); return; }
  if (stateS.finished) { showSudokuHome(); return; }
  showModal({
    title: '离开本局？',
    sub: '当前进度不会保存。',
    icon: 'back', dismissible: true,
    actions: [
      { label: '继续游戏', action: 'stay', style: 'primary' },
      { label: '离开', action: 'leave', style: 'secondary' }
    ],
    onAction: (action) => {
      if (action === 'stay') closeModal();
      else if (action === 'leave') { closeModal(true); showSudokuHome(); }
    }
  });
}

function showSudokuExamIntro(){
  showModal({
    title: '6×6 数独考试',
    icon: 'trophy',
    tone: 'blue',
    dismissible: true,
    actions: [
      { label: '取消', action: 'cancel', style: 'secondary' },
      { label: '开始考试', action: 'start', style: 'primary', icon: 'arrow' }
    ],
    onAction: (action) => {
      if (action === 'start') { closeModal(true); ensureAudio(); startSudokuExam(); }
      else closeModal();
    },
    sub:
      '<div class="rules">' +
        '<div class="rule"><span class="rule-num">1</span><p><b>10 分钟</b>连续完成 3 道 6×6 数独，每题 12～14 个提示。</p></div>' +
        '<div class="rule"><span class="rule-num">2</span><p>每题填完点「提交本题」，<b>不会即时判错</b>，也不会出现红色错误提示。</p></div>' +
        '<div class="rule"><span class="rule-num">3</span><p>三题交卷后统一评分：正确率、空格、填错、行列宫冲突、宫错误。</p></div>' +
        '<div class="rule"><span class="rule-num">4</span><p>考试中不能暂停、不能提示、不能看答案；时间到自动交卷。</p></div>' +
      '</div>'
  });
}

function showSudokuRules(){
  showModal({
    title: '6×6 数独怎么玩',
    icon: 'info', dismissible: true,
    actions: [{ label: '知道了', action: 'ok', style: 'primary' }],
    onAction: () => closeModal(),
    sub:
      '<div class="rules">' +
        '<div class="rule"><span class="rule-num">1</span><p>每行、每列、每个 <b>2×3 宫</b> 都填入 1～6，不能重复。</p></div>' +
        '<div class="rule"><span class="rule-num">2</span><p>粗线是宫边界，题目会给出 12～14 个数字提示。</p></div>' +
        '<div class="rule"><span class="rule-num">3</span><p>极速：4 分钟内完成一题；考试：10 分钟完成 3 题，交卷后评分。</p></div>' +
      '</div>'
  });
}

function bindSudokuEvents(){
  $('startSudokuBtn').addEventListener('click', () => { ensureAudio(); startSudokuSpeed(); });
  $('sudokuSpeedCard').addEventListener('click', () => { ensureAudio(); startSudokuSpeed(); });
  $('sudokuExamCard').addEventListener('click', showSudokuExamIntro);
  $('rulesSudokuBtn').addEventListener('click', showSudokuRules);
  $('backSudokuBtn').addEventListener('click', confirmQuitSudoku);
  $('soundSudokuBtn').addEventListener('click', toggleSound);
  $('pauseSBtn').addEventListener('click', () => {
    if (!stateS) return;
    if (stateS.paused) resumeSudoku(); else pauseSudoku();
  });
  $('hintSBtn').addEventListener('click', hintSudoku);
  $('answerSBtn').addEventListener('click', confirmAnswerSudoku);
  $('restartSBtn').addEventListener('click', restartSudoku);
  $('examSubmitSBtn').addEventListener('click', confirmSubmitSudoku);
  $('sudokuBoard').addEventListener('click', (e) => {
    const cell = e.target.closest('.scell');
    if (!cell || !stateS || stateS.finished) return;
    selectSudokuCell(Number(cell.dataset.i));
  });
  $('padS').addEventListener('click', (e) => {
    if (!stateS) return;
    const reveal = e.target.closest('[data-sreveal]');
    if (reveal) {
      if (reveal.dataset.sreveal === 'again') startSudokuSpeed();
      else showSudokuHome();
      return;
    }
    if (stateS.finished || stateS.paused) return;
    const btn = e.target.closest('[data-sv]');
    if (btn) { inputSudoku(Number(btn.dataset.sv)); return; }
    if (e.target.closest('[data-serase]')) clearSudoku();
  });
  window.addEventListener('resize', fitSudokuBoard);
}

function initSudoku(){
  statsS = loadStatsS();
  bindSudokuEvents();
  renderSudokuHome();
}
