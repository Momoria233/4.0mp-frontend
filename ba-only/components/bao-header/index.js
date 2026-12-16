const ui = require('../../utils/presentation');
Component({
  properties: { title:String, back:Boolean, home:Boolean, avatar:String, showNotices:Boolean, noticeHeld:Boolean },
  data: { top:20, leftInset:18, rightInset:105 },
  lifetimes: { attached() { this.updateInsets(); } },
  pageLifetimes: { resize() { this.updateInsets(); } },
  methods: {
    updateInsets() {
      const info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
      const capsule = wx.getMenuButtonBoundingClientRect?.();
      const width = info.windowWidth || 375;
      const centered = Math.max(0, (width - 660) / 2);
      const status = info.statusBarHeight ?? getApp().globalData.top;
      const capsuleAvailable = capsule && capsule.width > 0 && capsule.left > width / 2 && capsule.bottom > capsule.top;
      this.setData({
        top: capsuleAvailable ? Math.max(status, (capsule.top + capsule.bottom) / 2 - 24) : status,
        leftInset: Math.max(18, (info.safeArea?.left || 0) - centered + 12),
        rightInset: capsuleAvailable
          ? Math.max(18, width - centered - capsule.left + 7)
          : Math.max(18, width - (info.safeArea?.right ?? width) - centered + 105)
      });
    },
    goBack: ui.back,
    notices() { ui.info('notices'); },
    profile() { ui.tab('/pages/mine/mine'); }
  }
});
