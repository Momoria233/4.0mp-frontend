const ui = require('../../utils/presentation');
const activity = require('../../utils/activity');
module.exports = {
  allow:state => state.canEnter,
  data:{ stage:'intro', record:null, error:'' },
  load(query) { this.mode = query.mode; },
  show(state) {
    const mode = state.modes.find(item => item.id === this.mode);
    this.setData({ mode:mode || null, available:Boolean(mode?.available) });
  },
  start() {
    if (!this.data.available || this.data.stage !== 'intro') return;
    this.runId = Date.now() + '-' + Math.random().toString(36).slice(2, 9);
    this.setData({ stage:'run', error:'' });
  },
  finish() {
    if (!this.runId || this.data.stage !== 'run') return;
    const result = activity.submitGame(this.mode, this.data.event.gameResult === 'success', this.runId);
    if (result.status === 'ok') this.setData({ stage:'result', record:result.record, error:'' });
    else this.setData({ error:result.message || '挑战尚未开放。' });
  },
  again() { this.setData({ stage:'intro', record:null }); },
  back:ui.back
};
