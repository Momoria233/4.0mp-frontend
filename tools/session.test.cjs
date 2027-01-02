const assert = require('node:assert/strict');
const test = require('node:test');
const env = require('../ba-only/utils/environment');
const activity = require('../ba-only/utils/activity');
const { buildPayload } = require('../ba-only/utils/checkin');

function createInnerAudioContext() {
  return { onError() {}, play() {}, pause() {}, stop() {}, destroy() {} };
}

function mount(route, query = {}) {
  let config;
  global.Page = page => { config = page; };
  const file = require.resolve('../ba-only/pages/' + route);
  delete require.cache[file];
  require(file);
  const instance = { ...config, data:structuredClone(config.data || {}) };
  instance.selectComponent = () => ({
    setData(patch, callback) {
      instance.tabState = { ...instance.tabState, ...patch };
      callback?.();
    }
  });
  instance.setData = (patch, callback) => {
    for (const key of Object.keys(patch)) {
      const levels = key.split('.');
      const leaf = levels.pop();
      const source = levels.reduce((value, level) => value[level], instance.data);
      source[leaf] = structuredClone(patch[key]);
    }
    if (callback) callback();
  };
  instance.onLoad?.(query);
  instance.onShow?.();
  return instance;
}

test('guests can use Home and Mine across phases, with protected tabs redirected', () => {
  const overrides = { phase:'pre' };
  const redirects = [];
  env.readOverrides = () => overrides;
  global.wx = {
    getStorageSync: () => '',
    reLaunch: options => redirects.push(options.url)
  };
  const entry = '/pages/home/home';
  for (const phase of ['pre','in','post']) {
    overrides.phase = phase;
    const landing = mount('home/home');
    assert.equal(landing.data.event.canEnter,false);
    assert.equal(landing.data.event.canArchive,false);
    assert.equal(landing.tabState.selected,'home');
    assert.equal(landing.tabState.canEnter,false);
    landing.onUnload();
    const mine = mount('mine/mine');
    assert.equal(mine.tabState.selected,'mine');
    assert.equal(mine.tabState.canEnter,false);
    mine.onUnload();
    for (const topic of ['transport','tickets','identity']) {
      const page = mount('info/index',{topic});
      assert.equal(page.data.topic,topic);
      assert.ok(page.data.event);
      page.onUnload();
    }
    for (const topic of ['schedule','records','notices','settings']) {
      const page = mount('info/index',{topic});
      assert.equal(page.data.event,undefined);
      assert.equal(redirects.pop(),entry);
      page.onUnload();
    }
    for (const route of ['story/story','games/games','scan/scan','lifecycle/index','game/index','player/index']) {
      const page = mount(route,{id:'ending-a',mode:'free'});
      assert.equal(page.data.event,undefined);
      assert.equal(redirects.pop(),entry);
      page.onUnload();
    }
    assert.equal(activity.openChapter('arrival',false),null);
    assert.equal(activity.openChapter('ending-a',false),null);
  }
  assert.deepEqual(redirects,[]);
});

function navigation(t, guest = false) {
  const store = new Map();
  const changes = [];
  env.readOverrides = () => ({phase:'in'});
  global.wx = {
    createInnerAudioContext,
    getStorageSync:key => store.get(key) || '',
    setStorageSync:(key,value) => store.set(key,structuredClone(value)),
    switchTab() { assert.fail('a bottom tab press must not replace the WebView'); }
  };
  global.getApp = () => ({ globalData:{} });
  if (!guest) activity.activate('QA');
  const page = mount('home/home');
  t.after(() => page.onUnload());
  global.getCurrentPages = () => [page];
  let component;
  global.Component = definition => { component = definition; };
  const file = require.resolve('../ba-only/custom-tab-bar/strip');
  delete require.cache[file];
  require(file);
  const bar = { ...component.methods, data:{...structuredClone(component.data),...page.tabState},
    setData(patch) { changes.push(patch); Object.assign(this.data,patch); }
  };
  page.selectComponent = () => bar;
  const slide = require('../ba-only/custom-tab-bar/slide.wxs');
  const state = {};
  const visual = {};
  const owner = {
    getState:() => state,
    callMethod:(name,arg) => bar[name](arg),
    selectComponent:() => ({
      setStyle:style => { visual.transform = style.transform; },
      addClass:name => { visual[name] = true; },
      removeClass:name => { visual[name] = false; }
    })
  };
  function send(type, id, x, timeStamp = 1, y = 20, count = 1) {
    const { items, selected, canEnter } = bar.data;
    const index = items.findIndex(item=>item.id === id);
    const rect = {left:10, width:350};
    const point = {clientX:x ?? (45 + 70*index), clientY:y};
    const dataset = { id, index, selected, items, rect, unlocked:canEnter };
    const event = {type,currentTarget:{dataset},touches:Array(count).fill(point),changedTouches:[point],timeStamp};
    if (type === 'tap') return bar.select(event);
    slide[{touchstart:'begin',touchmove:'move',touchend:'end',touchcancel:'cancel'}[type]](event,owner);
  }
  return {page,bar,send,changes,visual};
}

test('drag follows fractional positions in the view, committing only the last slot on release', t => {
  const {page,bar,send,changes,visual} = navigation(t);
  send('touchstart','home');
  send('touchmove','home',80);
  assert.equal(visual.transform,'translateX(50%)');
  assert.equal(visual.tracking,true);
  const sent = changes.length;
  send('touchmove','home',97);
  send('touchmove','home',112);
  assert.equal(changes.length,sent,'no JS updates for movement inside a slot');
  send('touchmove','home',384);
  assert.equal(visual.transform,'translateX(400%)');
  assert.equal(bar.data.highlight,'mine');
  send('touchmove','home',189);
  assert.equal(bar.data.highlight,'games');
  assert.equal(bar.data.selected,'home');
  assert.equal(page.data.section,'home');
  send('touchend','home',245);
  send('tap','home',245);
  assert.equal(page.data.section,'scan');
  assert.equal(visual.transform,'translateX(300%)');
  assert.equal(visual.tracking,false);
  assert.deepEqual(changes.filter(p=>p.selected),[{selected:'scan'}]);
});

test('drag cancel, upward escape, multi-touch and returning to the origin restore selection', t => {
  const {page,bar,send,visual} = navigation(t);
  send('tap','story');
  for (const exit of ['cancel','up','multi','origin']) {
    send('touchstart','mine');
    send('touchmove','mine',190);
    if (exit === 'up') send('touchmove','mine',185,90,-50);
    if (exit === 'multi') send('touchmove','mine',185,90,20,2);
    if (exit === 'cancel') send('touchcancel','mine');
    else send('touchend','mine',exit === 'origin' ? 119 : 185,100);
    send('tap','mine',185,110);
    assert.equal(visual.tracking,false);
    assert.equal(bar.data.highlight,'story');
    assert.equal(page.data.section,'story');
  }
});

test('guest may slide across locked tabs to mine but cannot select a locked tab', t => {
  const {page,bar,send} = navigation(t,true);
  send('touchstart','home');
  send('touchmove','home',185);
  assert.equal(bar.data.highlight,'');
  send('touchend','home',185);
  assert.equal(page.data.section,'home');
  send('touchstart','home');
  send('touchmove','home',185);
  send('touchend','home',325);
  assert.equal(page.data.section,'mine');
});

test('settings show slider values before saving and profile focus survives a late blur', t => {
  navigation(t);
  const settings = mount('info/index',{topic:'settings'});
  assert.equal(settings.data.event.chapters,undefined);
  assert.equal(settings.data.event.oldRecords,undefined);
  const previous = activity.dashboard().settings.volume;
  const change = {currentTarget:{dataset:{key:'volume'}},detail:{value:0}};
  settings.previewValue(change);
  assert.equal(settings.data.value,0);
  assert.equal(activity.dashboard().settings.volume,previous);
  settings.setVolume(change);
  assert.equal(activity.dashboard().settings.volume,0);
  assert.equal(settings.data.adjusting,'');
  settings.setMotion({detail:{value:true}});
  const edit = mount('profile/profile');
  assert.equal(edit.data.event.settings.reducedMotion,true);
  assert.equal(edit.data.event.chapters,undefined);
  edit.input({currentTarget:{dataset:{field:'signature'}},detail:{value:'unsaved'}});
  edit.onShow();
  assert.equal(edit.data.signature,'unsaved');
  const focus = field => ({currentTarget:{dataset:{field}}});
  edit.focusField(focus('name'));
  edit.focusField(focus('signature'));
  edit.blurField(focus('name'));
  assert.equal(edit.data.focused,'signature');
  edit.blurField(focus('signature'));
  assert.equal(edit.data.focused,'');
  edit.onUnload();
  settings.onUnload();
});

test('touch starts the indicator on press; release and the synthetic tap only commit once', t => {
  const {page,bar,send,changes} = navigation(t);
  send('touchstart','mine');
  assert.equal(page.data.section,'home');
  assert.equal(bar.data.selected,'home');
  assert.equal(bar.data.highlight,'mine');
  assert.equal(bar.data.animate,true);
  assert.equal(bar.data.to,400);
  send('touchend','mine');
  send('tap','mine');
  assert.equal(page.data.section,'mine');
  assert.equal(bar.data.selected,'mine');
  assert.deepEqual(changes.slice(1),[{selected:'mine'}]);
  assert.equal(Object.hasOwn(page.data,'tabEntering'),false);
});

test('rapid mouse taps retarget one bar without intermediate resets, routing or a replay', t => {
  const {page,bar,send,changes} = navigation(t);
  for (const id of ['mine','story','games','scan','home','home']) {
    send('tap',id);
    assert.equal(page.data.section,id);
    assert.equal(bar.data.selected,id);
  }
  assert.deepEqual(changes.filter(p=>p.to !== undefined).map(p=>p.to),[400,100,200,300,0]);
  assert.equal(changes.filter(p=>p.selected).length,5);
  assert.equal(page.onRouteDone,undefined);
});

test('a drag, cancellation or locked item cannot change the visible section', t => {
  const {page,bar,send,changes} = navigation(t,true);
  for (const id of ['story','games','scan','unknown','home']) send('tap',id);
  assert.equal(changes.length,0);
  send('touchstart','mine');
  send('touchcancel','mine');
  assert.equal(bar.data.highlight,'home');
  send('touchstart','mine');
  send('touchmove','mine',80);
  send('touchend','mine',80);
  send('tap','mine',80);
  assert.equal(bar.data.highlight,'home');
  assert.equal(page.data.section,'home');
  assert.equal(page.switchSection('games'),false);
});

test('return from detail refreshes the requested section and respects reduced motion', t => {
  const {page,bar,send} = navigation(t);
  const ui = require('../ba-only/utils/presentation');
  const routes = require('../ba-only/app.json').tabBar.list;
  assert.deepEqual(ui.tabs.map(tab => 'pages/'+tab.id+'/'+tab.id),routes.map(tab => tab.pagePath));
  activity.updateSettings({reducedMotion:true});
  send('tap','story');
  const reader = mount('player/index',{id:'arrival'});
  global.getCurrentPages = () => [page,reader];
  let delta;
  wx.navigateBack = options => { delta = options.delta; };
  for (let i=0; i<reader.data.total; i++) reader.advance();
  assert.equal(reader.data.explore,true);
  reader.continueStory();
  reader.onUnload();
  assert.equal(delta,1);
  global.getCurrentPages = () => [page];
  page.onShow();
  assert.equal(page.data.section,'scan');
  assert.equal(bar.data.to,300);
  assert.equal(bar.data.animate,false);
  send('touchstart','story');
  send('touchend','story');
  assert.equal(page.data.section,'story');
  assert.equal(bar.data.animate,false);
  page.onShow();
  assert.equal(page.data.section,'story');
});

test('activation page accepts manual card digits and starts the same animation', t => {
  const local = new Map();
  global.getApp = () => ({ globalData:{} });
  global.wx = {
    getStorageSync: key => local.has(key) ? structuredClone(local.get(key)) : '',
    setStorageSync: (key, value) => local.set(key, structuredClone(value))
  };
  env.readOverrides = () => ({phase:'in'});
  const activation = mount('activation/index');
  t.after(() => activation.onUnload());
  activation.openNumberInput();
  activation.submitNumber();
  assert.equal(activation.data.result,'请输入卡面数字。');
  assert.equal(activity.dashboard().activated,false);
  activation.setCardNumber({detail:{value:'0007'}});
  activation.backToScan();
  activation.openNumberInput();
  assert.equal(activation.data.cardNumber,'0007');
  activation.submitNumber();
  assert.equal(activation.data.step,0);
  assert.equal(activation.data.cardNumber,'');
  assert.equal(activity.dashboard().canEnter,true);
  activation.skip();
  assert.equal(activation.data.step,2);
});

test('actual page handlers connect activation, player checkpoints, scanning, game and archive', () => {
  const local = new Map();
  const app = { globalData:{} };
  const overrides = { phase:'pre' };
  env.readOverrides = () => overrides;
  global.getApp = () => app;
  global.getCurrentPages = () => [{}, {}];
  const redirects = [];
  global.wx = {
    createInnerAudioContext,
    getStorageSync: key => local.has(key) ? structuredClone(local.get(key)) : '',
    setStorageSync: (key, value) => local.set(key, structuredClone(value)),
    navigateBack: () => {},
    switchTab: () => {},
    reLaunch: options => redirects.push(options.url)
  };
  assert.equal(activity.saveProfile({ name:'验收游客' }).status,'ok');
  const activation = mount('activation/index');
  activation.applyScan({ failed:true });
  assert.equal(activation.data.step,-1);
  assert.equal(activity.dashboard().activated,false);
  app.globalData.pendingActivation = { value:'任意演示文本', animate:true };
  activation.onShow();
  assert.equal(activation.data.step,0);
  assert.equal(activity.dashboard().activated,true);
  assert.match(activity.dashboard().pass.number,/^\d{4}$/);
  activation.skip();
  assert.equal(activation.data.step,2);
  assert.equal(activity.dashboard().phase,'pre');
  activation.onUnload();

  overrides.phase = 'in';
  const landing = mount('home/home');
  assert.equal(landing.data.event.canEnter,true);
  assert.equal(landing.tabState.canEnter,true);
  assert.deepEqual(redirects,[]);
  landing.onUnload();
  const player = mount('player/index',{id:'arrival'});
  player.advance();
  player.advance();
  assert.equal(player.data.index,1);
  player.onHide();
  player.onShow();
  assert.equal(player.data.index,1);
  assert.equal(player.data.full,true);
  player.openPanel({currentTarget:{dataset:{panel:'backlog'}}});
  assert.equal(player.data.backlog.length,2);
  player.closePanel();
  player.onUnload();

  app.globalData.pendingScan = { value:buildPayload('S2GNAL') };
  const scan = mount('scan/scan');
  assert.equal(scan.data.result.status,'ok');
  assert.equal(scan.data.showReveal,true);
  scan.closeReveal();
  scan.applyScan({ value:buildPayload('S2GNAL') });
  assert.equal(scan.data.result.status,'duplicate');
  assert.equal(activity.dashboard().personal,20);
  assert.ok(activity.openChapter('signal',false));
  scan.onUnload();

  const game = mount('game/index',{mode:'contribution'});
  game.start();
  assert.equal(game.data.stage,'run');
  game.finish();
  assert.equal(game.data.stage,'result');
  assert.equal(game.data.record.points,25);
  assert.equal(activity.dashboard().personal,45);
  game.onUnload();

  overrides.phase = 'post';
  overrides.ending = 'b';
  const archive = mount('lifecycle/index');
  assert.equal(archive.data.actual.id,'ending-a');
  assert.equal(archive.data.event.chapters.some(item => item.id === 'ending-b'),false);
  assert.equal(archive.data.event.profile.name,'验收游客');
  archive.onUnload();
});

test('poster preview uses the event image and can fall back to the full inline poster', t => {
  let preview;
  global.wx = { getStorageSync:() => '', previewImage:options => { preview = options; } };
  env.readOverrides = () => ({phase:'pre'});
  const home = mount('home/home');
  t.after(() => home.onUnload());
  home.previewPoster();
  assert.equal(preview.current,home.data.event.banner);
  assert.deepEqual(preview.urls,[home.data.event.banner]);
  assert.equal(home.data.posterOpen,false);
  preview.fail();
  assert.equal(home.data.posterOpen,true);
  home.previewPoster();
  assert.equal(home.data.posterOpen,false);
});

test('the status bar follows the theme without overriding the immersive activation page', t => {
  const theme = require('../ba-only/utils/theme');
  const colors = [];
  global.getApp = () => ({globalData:{}});
  global.wx = {
    getStorageSync:() => '', setStorageSync() {}, setBackgroundColor() {},
    setNavigationBarColor:options => colors.push(options.frontColor)
  };
  env.readOverrides = () => ({phase:'pre'});
  const home = mount('home/home');
  t.after(() => { home.onUnload(); theme.set('light'); });
  theme.set('dark');
  assert.equal(home.data.isDark,true);
  assert.equal(colors.at(-1),'#ffffff');
  theme.set('light');
  assert.equal(colors.at(-1),'#000000');
  colors.length = 0;
  const activation = mount('activation/index');
  activation.onUnload();
  assert.deepEqual(colors,[]);
});

function readerSession() {
  const store = new Map();
  global.getCurrentPages = () => [];
  const phase = { phase:'in', identity:'active', openChapter:'signal' };
  env.readOverrides = () => phase;
  const navigation = [];
  global.wx = {
    createInnerAudioContext,
    getStorageSync:key=>structuredClone(store.get(key)),
    setStorageSync:(key,value)=>store.set(key,structuredClone(value)),
    switchTab:({url})=>navigation.push(url),
    redirectTo:({url})=>navigation.push(url)
  };
  activity.updateSettings({ reducedMotion:true });
  return { phase, navigation };
}
const tap = dataset => ({currentTarget:{dataset}});

test('story audio plays by default and respects mute after reopening the reader', () => {
  readerSession();
  const heard = [];
  wx.createInnerAudioContext = () => ({
    ...createInnerAudioContext(),
    play() { heard.push(this.src); }
  });
  const reader = mount('player/index',{id:'arrival'});
  assert.equal(reader.data.settings.sound,true);
  const firstCue = reader.storyPath.frames.findIndex(frame => frame.effect);
  assert.ok(firstCue > 0);
  for (let i=0; i<firstCue; i++) reader.advance();
  assert.deepEqual(heard,[reader.storyPath.frames[firstCue].effect]);
  reader.sound({detail:{value:false}});
  reader.onUnload();
  const replay = mount('player/index',{id:'arrival',replay:'1'});
  assert.equal(replay.data.settings.sound,false);
  for (let i=0; i<firstCue; i++) replay.advance();
  assert.equal(heard.length,1);
  replay.onUnload();
});

test('reader menu pauses playback, switches tools and keeps the current line', () => {
  readerSession();
  global.wx.getWindowInfo = () => ({windowWidth:390, statusBarHeight:47});
  global.wx.getMenuButtonBoundingClientRect = () => ({left:294, right:380, top:51, height:32});
  const reader = mount('player/index',{id:'arrival'});
  const open = panel => reader.openPanel(tap({panel}));
  assert.equal(reader.data.controlsRight,106);
  assert.equal(reader.data.controlsTop,45);
  reader.advance();
  reader.toggleAuto();
  open('menu');
  reader.stageTap();
  assert.equal(reader.index,1);
  assert.equal(reader.data.panel,'menu');
  open('settings');
  assert.equal(reader.data.panel,'settings');
  reader.closePanel();
  assert.equal(reader.data.auto,true);
  open('menu');
  reader.toggleClean();
  assert.equal(reader.data.auto,false);
  assert.equal(reader.data.clean,true);
  reader.stageTap();
  assert.equal(reader.index,1);
  open('menu');
  open('backlog');
  reader.seek(tap({index:0}));
  open('menu');
  reader.skipRead();
  assert.equal(reader.data.panel,'');
  assert.equal(reader.index,2);
  reader.onUnload();
});

test('the reader pauses for decisions, restores the response, and isolates a different replay', () => {
  readerSession();
  const chapter = activity.openChapter('signal',false);
  const menu = chapter.frames.findIndex(frame=>frame.options);
  assert.ok(menu > 0);
  const first = mount('player/index',{id:'signal'});
  for (let i=0; i<menu-1; i++) first.advance();
  first.toggleAuto();
  first.advance();
  assert.equal(first.data.auto,false);
  assert.equal(first.data.choices.length,2);
  assert.equal(activity.saveProgress('signal',chapter.revision,menu+1,false,false).status,'closed');
  first.advance();
  first.skipRead();
  assert.equal(first.index,menu);
  first.choose(tap({index:0}));
  const answer = first.data.line;
  assert.equal(answer,chapter.frames[menu].options[0].replies[0].text);
  first.onUnload();
  const resumed = mount('player/index',{id:'signal'});
  assert.equal(resumed.data.line,answer);
  resumed.openPanel(tap({panel:'backlog'}));
  assert.equal(resumed.data.backlog[menu].answer,chapter.frames[menu].options[0].label);
  resumed.seek(tap({index:1}));
  assert.equal(resumed.index,1);
  assert.equal(resumed.data.canSkip,true);
  resumed.skipRead();
  assert.equal(resumed.index,menu+2);
  for(let i=0; i<resumed.data.total; i++) resumed.advance();
  assert.equal(resumed.data.done,true);
  resumed.onUnload();
  const saved = activity.openChapter('signal',false);
  assert.equal(activity.dashboard().chapters[1].percent,100);
  const replay = mount('player/index',{id:'signal',replay:'1'});
  replay.skipRead();
  assert.equal(replay.index,menu);
  replay.choose(tap({index:1}));
  assert.notEqual(replay.data.line,answer);
  assert.equal(replay.data.canSkip,false);
  replay.onUnload();
  assert.deepEqual(activity.openChapter('signal',false),saved);
});

test('clean view, reading settings and chapter handoff respect admission state', () => {
  const { phase,navigation } = readerSession();
  phase.openChapter = '';
  const player = mount('player/index',{id:'arrival'});
  player.resizeText(tap({size:20}));
  player.toggleAuto();
  player.toggleClean();
  assert.equal(player.data.auto,false);
  player.stageTap();
  assert.equal(player.data.clean,false);
  assert.equal(player.index,0);
  for (let i=0; i<player.data.total; i++) player.advance();
  assert.equal(player.data.done,true);
  assert.equal(player.data.explore,true);
  player.continueStory();
  assert.equal(navigation.pop(),'/pages/scan/scan');
  player.onUnload();
  phase.openChapter='signal';
  const replay=mount('player/index',{id:'arrival',replay:'1'});
  assert.equal(replay.data.settings.textSize,20);
  replay.skipRead();
  replay.advance();
  replay.continueStory();
  assert.equal(navigation.pop(),'/pages/player/index?id=signal');
  replay.onUnload();
  phase.phase='post';
  {
    const reader=mount('player/index',{id:'ending-a'});
    for(let i=0; i<reader.data.total; i++) reader.advance();
    assert.equal(reader.data.done,true);
    assert.equal(reader.data.explore,false);
    assert.equal(reader.data.next,null);
    reader.onUnload();
  }
});

function mountedPanel(page) {
  const {kind,query} = page.data.detail;
  let component;
  global.Component = config => { component = config; };
  const file = require.resolve('../ba-only/pages/' + kind + '/panel');
  delete require.cache[file];
  require(file);
  const panel = {
    ...component.methods,
    data:{...structuredClone(component.data),query},
    setData(patch) {
      for (const [key,value] of Object.entries(patch)) {
        const path = key.split('.');
        const leaf = path.pop();
        path.reduce((obj,k) => obj[k],this.data)[leaf] = structuredClone(value);
      }
    },
    triggerEvent(name,detail) {
      assert.equal(name,'chapter');
      page.nextChapter({detail});
    }
  };
  component.lifetimes.attached.call(panel);
  panel.unmount = () => component.lifetimes.detached.call(panel);
  return panel;
}

test('all five detail types enter with the source held and leave before showing the tab bar', t => {
  const {page,bar} = navigation(t);
  const ui = require('../ba-only/utils/presentation');
  const original = page.setData;
  const patches = [];
  page.setData = (patch,done) => { patches.push(patch); original(patch,done); };
  for (const [kind, press, open] of [
    ['info','settings',()=>page.info(tap({topic:'settings'}))],
    ['profile','profile',()=>page.edit()],
    ['game','free',()=>page.launch(tap({mode:'free'}))],
    ['activation','activation',()=>page.activate()],
    ['player','featured',()=>page.read(tap({id:'arrival',source:'featured'}))]
  ]) {
    patches.length = 0;
    open();
    assert.equal(patches.length,1);
    assert.equal(patches[0].press,press);
    assert.equal(patches[0].detail.kind,kind);
    assert.equal(patches[0].detailOpen,true);
    assert.equal(bar.data.covered,true);
    page.edit();
    assert.equal(patches.length,1,'no stacked navigation on a double tap');
    const panel = mountedPanel(page);
    assert.equal(page.data.press,press);
    page.detailEntered();
    assert.equal(page.data.press,'');
    if (kind === 'game') assert.equal(panel.data.mode.id,'free');
    if (kind === 'info') {
      panel.setMotion({detail:{value:true}});
      assert.equal(page.data.event.settings.reducedMotion,true);
    }
    ui.back();
    assert.equal(page.data.detailOpen,false);
    assert.equal(page.data.detail.kind,kind);
    assert.equal(bar.data.covered,true);
    panel.unmount();
    page.detailLeft();
    assert.equal(page.data.detail,null);
    assert.equal(bar.data.covered,false);
    assert.equal(page.data.section,'home');
  }
});

test('an embedded reader restores the last line, then hands off to exploration', t => {
  const {page} = navigation(t);
  activity.updateSettings({reducedMotion:true});
  page.onShow();
  page.story();
  const reader = mountedPanel(page);
  reader.advance();
  reader.back();
  reader.unmount();
  page.detailLeft();
  page.story();
  const resumed = mountedPanel(page);
  assert.equal(resumed.data.index,1);
  for (let i=0; i<resumed.data.total; ++i) resumed.advance();
  resumed.continueStory();
  assert.equal(page.data.detailOpen,false);
  resumed.unmount();
  page.detailLeft();
  assert.equal(page.data.section,'scan');
  assert.equal(page.data.event.chapters[0].complete,true);
});

test('next unlocked chapter replaces the embedded reader without replacing the host', t => {
  const {page} = navigation(t);
  env.readOverrides = () => ({phase:'in',openChapter:'signal'});
  activity.updateSettings({reducedMotion:true});
  page.onShow();
  page.story();
  const first = mountedPanel(page);
  for (let i=0; i<first.data.total; ++i) first.advance();
  first.continueStory();
  assert.equal(page.data.detail.query.id,'signal');
  first.unmount();
  const second = mountedPanel(page);
  assert.equal(second.chapterId,'signal');
  second.unmount();
  page.detailLeft();
});


test('the five acts share the clue and hand off in order without exposing the archive early', () => {
  const { phase } = readerSession();
  const acts = ['signal','palace','hill','lake','beacons'];
  phase.openChapter = '';
  for (const id of acts) assert.equal(activity.openChapter(id,false),null);
  phase.openChapter = 'signal';
  for (const [index,id] of acts.entries()) {
    const reader = mount('player/index',{id});
    for (let i=0; i<reader.data.total; i++) {
      if (reader.data.choices.length) reader.choose(tap({index:0}));
      else reader.advance();
    }
    assert.equal(reader.data.done,true,id);
    assert.equal(reader.data.next?.id,acts[index+1]);
    assert.equal(reader.data.explore,false);
    reader.onUnload();
  }
});
