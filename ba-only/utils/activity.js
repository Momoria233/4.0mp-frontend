const storage = require('./storage');
const legacy = require('./store');
const checkin = require('./checkin');
const catalog = require('./catalog');
const environment = require('./environment');
const bundles = require('../data/chapters');
const storyRoute = require('./story-route');

const settingsDefaults = { sound: false, volume: 65, reducedMotion: false, textSpeed: 30, textSize: 17 };

function read() {
  const stored = storage.get(environment.stateKey, null);
  if (stored) return stored;
  return {
    profile: storage.get('ba_profile_v1', null) ? legacy.getProfile() : null,
    pass: null, ledger: [], records: [], games: [], progress: {}, settings: settingsDefaults
  };
}

function write(state, result) {
  return storage.set(environment.stateKey, state)
    ? result
    : { status: 'error', title: '保存失败', message: '请检查设备存储后重试。' };
}

function event(state = read()) {
  const overrides = environment.readOverrides();
  const phase = overrides.phase || environment.initialPhase;
  const activated = overrides.identity !== 'guest' && Boolean(state.pass || overrides.identity === 'active');
  const sum = state.ledger.reduce((total, item) => total + item.points, 0);
  const collective = Math.min(100, (overrides.collective ?? (phase === 'pre' ? 0 : 58)) + sum / 5);
  return {
    phase, label: { pre: '活动筹备中', in: '活动进行中', post: '活动已结束' }[phase],
    activated,
    canEnter: phase === 'in' && activated,
    canArchive: phase === 'post' && activated,
    pass: overrides.identity === 'guest' ? null : state.pass || (overrides.identity === 'active' ? { number: '0421' } : null),
    personal: (overrides.personal || 0) + sum,
    collective: Math.round(collective),
    progressText: overrides.qualitative ? (collective >= 75 ? '接近目标' : '正在汇集') : Math.round(collective) + '%',
    profile: state.profile,
    settings: { ...settingsDefaults, ...state.settings },
    fresh: overrides.fresh || '',
    openChapter: overrides.openChapter || '',
    gameResult: overrides.gameResult || 'success'
  };
}

function chapterAccess(id, state, info) {
  if (id === 'ending-a') return info.canArchive;
  if (!info.canEnter && !info.canArchive) return false;
  return id === 'arrival' || (catalog.chapters.some(item => item.id === id && !item.ending) &&
    (info.openChapter === 'signal' || hasSignal(state)));
}

function hasSignal(state) {
  return state.records.some(record => record.id === 'signal');
}

function chapterCards(state, info) {
  return catalog.chapters.map(chapter => {
    const allowed = chapterAccess(chapter.id, state, info);
    const bundle = bundles[chapter.id];
    const progress = state.progress[chapter.id];
    const current = progress?.revision === bundle.revision ? progress : null;
    const total = storyRoute(bundle.frames, current?.answers).total;
    const fresh = info.fresh === chapter.id || (chapter.id === 'signal' && hasSignal(state));
    return {
      ...chapter, allowed, complete: Boolean(current?.complete),
      percent: current?.complete ? 100 : Math.min(99, Math.round(((current?.furthest ?? -1) + 1) * 100 / total)),
      state: !allowed ? '未开放' : current?.complete ? '已读' : current ? '阅读中' : fresh ? '新解锁' : '可阅读'
    };
  });
}

// Secondary screens do not need chapter routes, game cards or the legacy log.
function account(state = read()) {
  const info = event(state);
  return { ...info, avatar:info.profile?.avatar || '/assets/icons/avatar-default.png' };
}

function dashboard() {
  const state = read();
  const info = account(state);
  const chapters = chapterCards(state, info);
  const mainline = chapters.filter(item => !item.ending);
  const main = mainline.find(chapter => chapter.allowed && chapter.state === '阅读中') ||
    mainline.find(chapter => chapter.allowed && !chapter.complete) || chapters[0];
  const modes = catalog.modes.map(mode => ({
    ...mode, available: info.canEnter && (mode.id !== 'story' || hasSignal(state) || info.openChapter === 'signal'),
    complete: state.games.some(game => game.mode === mode.id && game.success)
  }));
  const clues = catalog.clues.map(clue => ({ ...clue, found: state.records.some(record => record.id === clue.id) }));
  const schedule = catalog.schedule.map((item, i) => ({ ...item, current: info.canEnter && i === 1 }));
  const nowIndex = schedule.findIndex(item => item.current);
  return {
    ...info, labels: catalog.labels, banner: catalog.banner, eventDetails: catalog.eventDetails,
    game: catalog.game, storyTitle:catalog.storyTitle, chapters, main, modes, schedule,
    now: schedule[nowIndex], upcoming: nowIndex >= 0 ? schedule.slice(nowIndex, nowIndex + 2) : [],
    notices: catalog.notices,
    clues: clues.filter(clue => clue.kind === 'clue'),
    tasks: clues.filter(clue => clue.kind === 'task'),
    exploreCount: clues.filter(clue => clue.found).length,
    exploreTotal: clues.length,
    records: state.records, games: state.games, oldRecords: legacy.recentRecords(20),
    foundCount: clues.filter(clue => clue.kind === 'clue' && clue.found).length,
    challengeCount: state.games.filter(game => game.success && !game.duplicate && game.mode !== 'free').length
  };
}

function saveProfile(patch) {
  const state = read();
  const profile = { ...(state.profile || legacy.defaultProfile()), ...patch };
  profile.name = (profile.name || '').trim().slice(0, 16) || '游客';
  state.profile = profile;
  return write(state, { status: 'ok', profile });
}

function activate(scanText) {
  return issuePass(scanText, '未读到二维码内容，请重试。');
}

function activateByNumber(number) {
  return issuePass(typeof number === 'number' ? String(number) : number, '请输入卡面数字。');
}

function issuePass(content, emptyMessage) {
  const state = read();
  const info = event(state);
  if (info.phase === 'post') return { status: 'closed', message: '活动已结束。' };
  if (info.activated && state.pass) return { status: 'duplicate', pass: state.pass };
  if (typeof content !== 'string' || !content.trim()) {
    return { status: 'empty', message: emptyMessage };
  }
  state.profile = state.profile || legacy.defaultProfile();
  state.pass = { number: String(state.profile.code).padStart(4, '0'), at: Date.now() };
  return write(state, { status: 'ok', pass: state.pass });
}

function submitScan(raw) {
  const state = read();
  const info = event(state);
  if (!info.canEnter) return { status: 'closed', title: '探索尚未开放', message: '开场并激活身份后即可参与。' };
  const parsed = /^BA4:CK:/i.test(raw || '') ? checkin.parse(raw) : { ok: false };
  if (!parsed.ok) return { status: 'invalid', title: '未识别活动二维码', message: '请确认二维码位于场内互动点，再试一次。' };
  const known = { ENTRYS: 'entry', S2GNAL: 'signal', TASK22: 'task' }[parsed.code];
  const id = known || 'checkin-' + parsed.code;
  const clue = catalog.clues.find(item => item.id === id);
  const existing = state.records.find(record => record.id === id);
  if (existing || legacy.findRecord(parsed.code)) return { status: 'duplicate', title: '已经打过卡', message: '打卡已记录。' };
  const record = { id, title: clue?.title || '场内打卡', code: parsed.code, at: Date.now() };
  const points = clue?.points || 5;
  state.records = [record, ...state.records];
  state.ledger = [...state.ledger, { id, points }];
  return write(state, {
    status: 'ok', title: record.title, points, important: id === 'signal' || id === 'task', chapterUnlocked: id === 'signal',
    message: id === 'signal' ? '下一章与剧情挑战已开放。' : id === 'task' ? '探索任务已完成。' : '打卡已记入参与记录。'
  });
}

function submitGame(mode, success, runId) {
  const state = read();
  const info = event(state);
  if (!info.canEnter || !catalog.modes.some(item => item.id === mode) ||
      (mode === 'story' && !hasSignal(state) && info.openChapter !== 'signal')) return { status: 'closed' };
  const existing = state.games.find(game => game.runId === runId);
  if (existing) return { status: 'ok', record: existing };
  const duplicate = success && mode !== 'free' && state.games.some(game => game.mode === mode && game.success);
  const points = success && !duplicate && mode !== 'free' ? (mode === 'contribution' ? 25 : 15) : 0;
  const record = { mode, success: Boolean(success), points, duplicate, runId, at: Date.now(),
    title: catalog.modes.find(item => item.id === mode).title };
  state.games = [record, ...state.games];
  if (points) state.ledger = [...state.ledger, { id: 'game-' + mode, points }];
  return write(state, { status: 'ok', record });
}

function openChapter(id, replay) {
  const state = read();
  const info = event(state);
  const bundle = Object.prototype.hasOwnProperty.call(bundles, id) ? bundles[id] : null;
  if (!bundle || !chapterAccess(id, state, info)) return null;
  const progress = state.progress[id];
  const current = progress?.revision === bundle.revision ? progress : null;
  return {
    ...bundle, answers:replay ? {} : { ...current?.answers },
    index: replay ? 0 : current?.index ?? 0, furthest: current?.furthest ?? -1, settings: info.settings
  };
}

function saveProgress(id, revision, index, complete, replay, answers) {
  if (replay) return { status: 'ok' };
  const state = read();
  const bundle = Object.prototype.hasOwnProperty.call(bundles, id) && bundles[id];
  if (!bundle || revision !== bundle.revision || !Number.isInteger(index) || index < 0 ||
      !chapterAccess(id, state, event(state))) return { status: 'closed' };
  const last = state.progress[id]?.revision === revision ? state.progress[id] : null;
  const decisions = answers || last?.answers || {};
  const route = storyRoute(bundle.frames, decisions);
  if (index >= route.frames.length || (complete && (route.pending || index !== route.frames.length - 1))) {
    return { status:'closed' };
  }
  state.progress = { ...state.progress, [id]: {
    revision, index, answers:{ ...decisions }, furthest: Math.max(index, last?.furthest ?? -1), complete: Boolean(complete || last?.complete)
  } };
  return write(state, { status: 'ok' });
}

function updateSettings(patch) {
  const state = read();
  state.settings = { ...settingsDefaults, ...state.settings, ...patch };
  return write(state, { status: 'ok', settings: state.settings });
}

module.exports = { dashboard, account, saveProfile, activate, activateByNumber, submitScan, submitGame, openChapter, saveProgress, updateSettings };
