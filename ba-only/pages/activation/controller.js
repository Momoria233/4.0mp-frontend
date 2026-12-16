const ui = require('../../utils/presentation');
const activity = require('../../utils/activity');
const scanner = require('../../utils/scanner');

const sequence = [
  { title:'正在读取入场信息', detail:'已接收实体身份卡信息。' },
  { title:'正在生成数字身份', detail:'将身份编号与游客资料关联。' },
  { title:'身份激活完成', detail:'你的数字身份卡已准备好。' }
];

module.exports = {
  immersive:true,
  data:{ step:-1, result:'', scanning:false, manual:false, cardNumber:'', sequence },
  show(state) {
    const pending = getApp().globalData.pendingActivation;
    if (pending) {
      getApp().globalData.pendingActivation = null;
      this.applyScan(pending, Boolean(pending.animate));
    } else if (this.data.step >= 0 && this.data.step < 2) this.schedule();
    else if (state.activated && this.data.step < 0) this.setData({ step:2 });
  },
  onHide() { clearTimeout(this.timer); },
  unload() { this.closed = true; clearTimeout(this.timer); },
  scan() {
    if (this.data.scanning || this.data.manual || this.data.step >= 0 || this.data.event.phase === 'post') return;
    this.setData({ scanning:true, result:'' });
    scanner.scan(response => {
      if (this.closed) return;
      this.setData({ scanning:false });
      this.applyScan(response);
    });
  },
  applyScan(response, animate) {
    if (response.cancelled) return;
    if (response.failed) { this.setData({ result:'扫码失败，请检查摄像头权限后再试。' }); return; }
    this.finishActivation(activity.activate(response.value), animate);
  },
  openNumberInput() {
    if (!this.data.scanning) this.setData({ manual:true, result:'' });
  },
  backToScan() {
    this.setData({ manual:false, result:'' });
  },
  setCardNumber(event) {
    this.setData({ cardNumber:event.detail.value, result:'' });
  },
  submitNumber() {
    if (!this.data.manual || this.data.scanning || this.data.step >= 0) return;
    this.finishActivation(activity.activateByNumber(this.data.cardNumber));
  },
  finishActivation(result, animate) {
    if (result.status !== 'ok' && result.status !== 'duplicate') {
      this.setData({ result:result.message });
      return;
    }
    const event = activity.dashboard();
    this.setData({ step:event.settings.reducedMotion || (result.status === 'duplicate' && !animate) ? 2 : 0, event, result:'', manual:false, cardNumber:'' });
    this.schedule();
  },
  schedule() {
    clearTimeout(this.timer);
    if (this.data.step < 2) this.timer = setTimeout(() => {
      this.setData({ step:this.data.step + 1 });
      this.schedule();
    }, 1120);
  },
  skip() { clearTimeout(this.timer); this.setData({ step:2 }); },
  enter() {
    if (this.data.event.phase === 'in') ui.tab('/pages/home/home');
    else ui.back();
  }
};
