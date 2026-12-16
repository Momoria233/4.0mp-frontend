const ui = require('../../utils/presentation');
const theme = require('../../utils/theme');
const activity = require('../../utils/activity');
const { ticket, eventDetails:venue } = require('../../utils/catalog');
const publicTopics = { transport:'场地信息', tickets:'购票', identity:'个人信息' };
const topics = { ...publicTopics, schedule:'活动日程', notices:'活动通知', settings:'设置', records:'参与记录', help:'帮助与反馈' };
module.exports = {
  snapshot() {
    return ['settings','help','transport','tickets'].includes(this.data.topic) ? activity.account() : activity.dashboard();
  },
  allow(state) { return state.canEnter || state.canArchive || Object.prototype.hasOwnProperty.call(publicTopics, this.data.topic); },
  load(query) {
    const topic = Object.prototype.hasOwnProperty.call(topics, query.topic) ? query.topic : 'transport';
    this.setData({ topic, title:topics[topic], venue, ticketsAvailable:Boolean(ticket.miniProgramAppId) });
  },
  edit() { ui.push('/pages/profile/profile'); },
  activate:ui.activation,
  openTickets() {
    if (!ticket.miniProgramAppId) return;
    wx.navigateToMiniProgram({
      appId:ticket.miniProgramAppId, path:ticket.path,
      fail:() => wx.showToast({ title:'购票入口暂时无法打开', icon:'none' })
    });
  },
  setTheme(event) { theme.set(event.detail.value ? 'dark' : 'light'); },
  setSound(event) { this.setting({sound:event.detail.value}); },
  setMotion(event) { this.setting({reducedMotion:event.detail.value}); },
  previewValue(event) {
    const adjusting = event.currentTarget.dataset.key;
    const value = event.detail.value;
    if (this.data.adjusting !== adjusting || this.data.value !== value) this.setData({ adjusting, value });
  },
  setVolume(event) { this.setting({volume:event.detail.value}); },
  setTextSpeed(event) { this.setting({textSpeed:event.detail.value}); },
  setting(patch) {
    const result = activity.updateSettings(patch);
    if (result.status === 'ok') {
      this.setData({ 'event.settings':result.settings, adjusting:'' });
      if (this.embedded && 'reducedMotion' in patch) ui.updateMotion(result.settings.reducedMotion);
    } else {
      this.setData({ adjusting:'' });
      wx.showToast({ title:result.title, icon:'none' });
    }
  },
  location() {
    if (typeof venue.latitude === 'number' && typeof venue.longitude === 'number') {
      wx.openLocation({ latitude:venue.latitude, longitude:venue.longitude, name:venue.venue, address:venue.address });
    } else wx.setClipboardData({ data:venue.venue + ' · ' + venue.address });
  }
};
