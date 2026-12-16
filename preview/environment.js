const storage = require('./storage');
module.exports = {
  stateKey:'bao4_preview_activity_v1',
  initialPhase:'pre',
  readOverrides:() => storage.get('bao4_preview_overrides_v1', {})
};
