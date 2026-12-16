Component({
  options: {
    styleIsolation: 'apply-shared'
  },
  properties: {
    title: {
      type: String,
      value: ''
    }
  },
  data: {
    topRpx: 88
  },
  lifetimes: {
    attached: function () {
      var app = getApp();
      var layout = (app && app.globalData && app.globalData.layout) || { sbRpx: 88 };
      this.setData({ topRpx: layout.sbRpx });
    }
  },
  methods: {
    onBack: function () {
      var pages = getCurrentPages();
      if (pages.length > 1) {
        wx.navigateBack({ delta: 1 });
      } else {
        wx.reLaunch({ url: '/pages/home/home' });
      }
    }
  }
});
