const ui = require('../../utils/presentation');
const storage = require('../../utils/storage');
const activity = require('../../utils/activity');
const checkin = require('../../utils/checkin');
const environment = require('../../utils/environment');
const key = 'bao4_preview_overrides_v1';

const scanSamples = {
  entry:{ value:checkin.buildPayload('ENTRYS') },
  signal:{ value:checkin.buildPayload('S2GNAL') },
  task:{ value:checkin.buildPayload('TASK22') },
  invalid:{ value:'UNKNOWN' },
  cancelled:{ cancelled:true },
  failed:{ failed:true }
};

ui.page({
  show() { this.refresh(); },
  refresh() {
    this.setData({ options:environment.readOverrides(), event:activity.dashboard() });
  },
  apply(patch) {
    if (storage.set(key, { ...environment.readOverrides(), ...patch })) return true;
    wx.showToast({ title:'预览状态保存失败', icon:'none' });
    return false;
  },
  phase(event) {
    if (this.apply({ phase:event.currentTarget.dataset.value })) ui.root();
  },
  option(event) {
    const { key:field, value } = event.currentTarget.dataset;
    if (this.apply({ [field]:value })) this.refresh();
  },
  numeric(event) {
    if (this.apply({ [event.currentTarget.dataset.key]:event.detail.value })) this.refresh();
  },
  toggle(event) {
    if (this.apply({ [event.currentTarget.dataset.key]:event.detail.value })) this.refresh();
  },
  simulateScan(event) {
    const state = activity.dashboard();
    if (state.phase !== 'in' || !state.activated) {
      wx.showToast({ title:'请先开场并激活身份', icon:'none' });
      return;
    }
    getApp().globalData.pendingScan = scanSamples[event.currentTarget.dataset.value];
    ui.tab('/pages/scan/scan');
  },
  simulateActivation(event) {
    if (activity.dashboard().phase === 'post') {
      wx.showToast({ title:'请切换到展前或场内', icon:'none' });
      return;
    }
    if (!this.apply({ identity:'' })) return;
    getApp().globalData.pendingActivation = event.currentTarget.dataset.value === 'failed'
      ? { failed:true } : { value:'任意演示内容', animate:true };
    const pages = getCurrentPages();
    const previous = pages[pages.length - 2];
    if (previous?.route === 'pages/activation/index' || previous?.data.detail?.kind === 'activation') wx.navigateBack();
    else wx.redirectTo({ url:'/pages/activation/index' });
  },
  seedProgress(event) {
    const id = event.currentTarget.dataset.id;
    const bundle = activity.openChapter(id, false);
    if (!bundle) { wx.showToast({ title:'请先开放章节', icon:'none' }); return; }
    const index = Math.floor(bundle.frames.length / 2);
    const result = activity.saveProgress(id, bundle.revision, index, false, false);
    wx.showToast({ title:result.status === 'ok' ? '阅读进度已保存' : '保存失败', icon:'none' });
    this.refresh();
  },
  reset() {
    wx.showModal({
      title:'重置预览数据', content:'返回展前场景，清理本次预览记录。',
      success: result => {
        if (!result.confirm) return;
        storage.remove(environment.stateKey);
        storage.remove(key);
        ui.root();
      }
    });
  }
});
