const activity = require('./activity');
const theme = require('./theme');

const tabs = [
  { id:'home', title:'首页' },
  { id:'story', title:'剧情' },
  { id:'games', title:'游戏' },
  { id:'scan', title:'探索' },
  { id:'mine', title:'我的' }
];

function tabLocked(tab, canEnter) {
  return !canEnter && tab !== 'home' && tab !== 'mine';
}

function definition(options = {}) {
  const { allow, load, show, unload, immersive, details, snapshot = activity.dashboard, initial, ...methods } = options;
  return {
    ...(details ? require('./detail') : {}),
    ...methods,
    data: { isDark:false, ...(details ? {detail:null, detailOpen:false, press:''} : {}), ...methods.data },
    onLoad(query) {
      theme.bindPage(this);
      if (load) load.call(this, query);
    },
    onShow() {
      const state = this.openingState || snapshot.call(this);
      this.openingState = null;
      if (allow && !allow.call(this, state)) return root(state);
      if (!immersive && !this.embedded && !this.data.detail) theme.applyNative(theme.get());
      const patch = { event:state };
      if (!this.data.event && initial) Object.assign(patch, initial.call(this,state));
      this.setData(patch);
      if (show) show.call(this, state);
    },
    onUnload() {
      theme.unbindPage(this);
      if (unload) unload.call(this);
    }
  };
}

function page(options) { Page(definition(options)); }

// Standalone links and in-place panels share templates, event handlers and
// lifecycle logic. A panel has no separate native page or entrance animation.
function panel(options) { registerPanel(definition(options)); }
function registerPanel(config) {
  const {data, onLoad, onShow, onHide, onUnload, onResize, ...methods} = config;
  Component({
    options:{ styleIsolation:'apply-shared' },
    properties:{ query:Object },
    data, methods,
    lifetimes:{
      attached() {
        this.embedded = true;
        this.openingState = current()?.data?.event;
        onLoad.call(this,this.data.query || {});
        onShow.call(this);
        this.openingState = null;
      },
      detached() { onUnload.call(this); }
    },
    pageLifetimes:{
      resize(size) { if (onResize) onResize.call(this,size); },
      hide() { if (onHide) onHide.call(this); },
      show() { onShow.call(this); }
    }
  });
}
function current() {
  const stack = getCurrentPages();
  return stack[stack.length - 1];
}
function updateMotion(reducedMotion) {
  const host = current();
  if (host?.data?.detail) host.setData({ 'event.settings.reducedMotion':reducedMotion });
}
function push(url, source) {
  const host = current();
  if (host?.openDetail && host.openDetail(url, source)) return;
  wx.navigateTo({ url });
}
function tab(url) {
  const target = tabs.find(item => url === '/pages/' + item.id + '/' + item.id);
  if (!target) return false;
  const stack = getCurrentPages();
  const current = stack[stack.length - 1];
  if (current?.switchSection) {
    if (!current.data.detail) return current.switchSection(target.id);
    current.pendingSection = target.id;
    current.closeDetail();
    return true;
  }
  // A detail page (e.g. the reader) can return to a different section.
  const host = stack.slice().reverse().find(page => page.switchSection);
  if (host) {
    host.pendingSection = target.id;
    if (host.data?.detail) host.closeDetail();
    wx.navigateBack({
      delta:stack.length - 1 - stack.indexOf(host),
      fail() { host.pendingSection = null; wx.switchTab({ url }); }
    });
  } else wx.switchTab({ url });
  return true;
}
function root(state = activity.dashboard()) {
  wx.reLaunch({ url: state.canArchive ? '/pages/lifecycle/index' : '/pages/home/home' });
}
function back() {
  const host = current();
  if (host?.data?.detail) return host.closeDetail();
  if (getCurrentPages().length > 1) wx.navigateBack();
  else root();
}
function activation() { push('/pages/activation/index'); }
function reader(id, replay = false, source = id) {
  push('/pages/player/index?id=' + encodeURIComponent(id) + (replay ? '&replay=1' : ''), source);
}
function info(topic) { push('/pages/info/index?topic=' + topic); }

module.exports = { page, panel, registerPanel, updateMotion, push, tab, root, back, activation, reader, info, tabLocked, tabs };
