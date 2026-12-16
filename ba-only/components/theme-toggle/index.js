var theme = require('../../utils/theme');

Component({
  options: {
    styleIsolation: 'apply-shared'
  },
  data: {
    isDark: false,
    topRpx: 48
  },
  lifetimes: {
    attached: function () {
      var app = getApp();
      var layout = (app && app.globalData && app.globalData.layout) || { toggleTopRpx: 48 };
      var self = this;
      this.setData({
        isDark: theme.get() === 'dark',
        topRpx: layout.toggleTopRpx
      });
      this._off = theme.subscribe(function (t) {
        self.setData({ isDark: t === 'dark' });
      });
    },
    detached: function () {
      if (this._off) this._off();
    }
  },
  methods: {
    onToggle: function () {
      var t = theme.toggle();
      this.setData({ isDark: t === 'dark' });
      try {
        wx.vibrateShort({ type: 'light' });
      } catch (e) {}
    }
  }
});
