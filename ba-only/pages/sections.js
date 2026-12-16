const ui = require('../utils/presentation');
const activity = require('../utils/activity');
const scanner = require('../utils/scanner');

// Native links can enter at any of the five routes. A visit keeps the same
// WebView, tab bar and scroll containers underneath the detail layer.
module.exports = function registerSections(entry) {
  ui.page({
    details:true,
    data:{
      section:entry, posterOpen:false,
      scanning:false, result:null, showReveal:false
    },
    allow(state) {
      const id = this.pendingSection || this.data.section;
      return !state.canArchive && !ui.tabLocked(id, state.canEnter);
    },
    show() {
      const id = this.pendingSection || this.data.section;
      this.pendingSection = null;
      this.switchSection(id, true);
      if (id === 'scan') {
        const app = getApp();
        if (app.globalData.pendingScan) {
          const response = app.globalData.pendingScan;
          app.globalData.pendingScan = null;
          this.applyScan(response);
        }
      }
    },
    sectionBar() { return this.selectComponent('#section-bar'); },
    onReady() {
      if (this.data.event) this.switchSection(this.data.section,true);
    },
    unload() { this.closeScan = true; },
    switchSection(id, sync = false) {
      if (!sync && this.data.detail) return false;
      const state = this.data.event;
      const index = ui.tabs.findIndex(item => item.id === id);
      if (index < 0 || ui.tabLocked(id, state.canEnter)) return false;
      const bar = this.sectionBar();
      if (bar) {
        // The press already moved the indicator. A release only commits its id.
        if (!sync && bar.data?.highlight === id) bar.setData({ selected:id });
        else bar.setData({
          selected:id, highlight:id, to:index * 100, animate:!sync && !state.settings.reducedMotion,
          reduced:state.settings.reducedMotion, canEnter:state.canEnter, isDark:this.data.isDark
        });
      }
      if (id !== this.data.section) this.setData({ section:id });
      return true;
    },

    previewPoster() {
      if (this.data.posterOpen) return this.setData({ posterOpen:false });
      const src = this.data.event.banner;
      wx.previewImage({
        current:src, urls:[src],
        // 部分客户端不能直接预览包内路径，改为在首页展开原图。
        fail:() => this.setData({ posterOpen:true })
      });
    },
    visitorInfo(event) {
      const topic = event.currentTarget.dataset.topic;
      if (topic === 'identity') return ui.tab('/pages/mine/mine');
      ui.info(topic);
    },
    story() {
      const chapter = this.data.event.main;
      if (chapter.allowed) ui.reader(chapter.id, chapter.complete);
    },
    explore() { ui.tab('/pages/scan/scan'); },
    games() { ui.tab('/pages/games/games'); },
    schedule() { ui.info('schedule'); },

    read(event) {
      const chapter = this.data.event.chapters.find(item => item.id === event.currentTarget.dataset.id);
      if (!chapter?.allowed) return;
      ui.reader(chapter.id, chapter.complete && !event.currentTarget.dataset.resume, event.currentTarget.dataset.source);
    },

    launch(event) {
      const mode = event.currentTarget.dataset.mode;
      if (this.data.event.modes.some(item => item.id === mode && item.available)) ui.push('/pages/game/index?mode=' + mode);
    },

    startScan() {
      if (this.data.scanning || !this.data.event.activated) return;
      this.setData({ scanning:true });
      scanner.scan(response => {
        if (this.closeScan) return;
        this.setData({ scanning:false });
        this.applyScan(response);
      });
    },
    applyScan(response) {
      if (response.cancelled) {
        this.setData({ result:null });
        return;
      }
      const result = response.failed
        ? { status:'error', title:'暂时无法扫码', message:'请检查摄像头权限，或稍后重试。' }
        : activity.submitScan(response.value);
      const event = activity.dashboard();
      this.setData({ result, event, showReveal:Boolean(result.important && !event.settings.reducedMotion) });
      if (result.status === 'ok' && wx.vibrateShort) wx.vibrateShort({ type:'light' });
    },
    closeReveal() { this.setData({ showReveal:false }); },
    noop() {},
    showChapters() { this.closeReveal(); ui.tab('/pages/story/story'); },

    activate:ui.activation,
    edit() { ui.push('/pages/profile/profile'); },
    info(event) { ui.info(event.currentTarget.dataset.topic); }
  });
};
