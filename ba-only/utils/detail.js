// The host stays mounted. Commit the pressed state and the incoming surface
// in one render, before any work normally performed by a destination page.
const routes = {
  '/pages/player/index':'player',
  '/pages/info/index':'info',
  '/pages/profile/profile':'profile',
  '/pages/game/index':'game',
  '/pages/activation/index':'activation'
};

function coverBar(page, covered) {
  const bar = page.sectionBar && page.sectionBar();
  if (bar) bar.setData({ covered });
}

const methods = {
  openDetail(url, source) {
    if (this.data.detail) return true;
    const [path, search] = url.split('?');
    const kind = routes[path];
    if (!kind) return false;
    const query = {};
    if (search) {
      for (const pair of search.split('&')) {
        const [key, value] = pair.split('=');
        if (['topic','mode','id','replay'].includes(key)) query[key] = decodeURIComponent(value);
      }
    }
    const press = source || query.topic || query.mode || kind;
    this.setData({ detail:{kind,query}, detailOpen:true, press });
    coverBar(this,true);
    if ((kind === 'activation' || kind === 'player') && wx.setNavigationBarColor) {
      wx.setNavigationBarColor({frontColor:'#ffffff',backgroundColor:'#101b34',animation:{duration:0}});
    }
    return true;
  },
  nextChapter(event) {
    if (this.data.detailOpen && this.data.detail.kind === 'player') {
      this.setData({ 'detail.query':event.detail });
    }
  },
  detailEntered() {
    if (this.data.press) this.setData({press:''});
  },
  closeDetail() {
    if (!this.data.detailOpen) return;
    this.setData({detailOpen:false,press:''});
  },
  detailLeft() {
    if (!this.data.detail) return;
    this.closeDetail();
    // Child teardown saves the last read line before the dashboard refresh.
    this.setData({detail:null}, () => {
      if (this.data.detail) return;
      this.onShow();
      coverBar(this,false);
    });
  }
};

module.exports = methods;
