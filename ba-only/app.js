const theme = require('./utils/theme');

App({
  globalData: { top: 20 },
  onLaunch() {
    const info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
    this.globalData.top = info.statusBarHeight || 20;
    theme.applyNative(theme.get());
  }
});
