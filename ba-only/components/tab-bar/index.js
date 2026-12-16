Component({
  options: {
    styleIsolation: 'apply-shared'
  },
  properties: {
    active: {
      type: String,
      value: 'home'
    }
  },
  methods: {
    goHome: function () {
      if (this.data.active === 'home') return;
      wx.reLaunch({ url: '/pages/home/home' });
    },
    goMine: function () {
      if (this.data.active === 'mine') return;
      wx.reLaunch({ url: '/pages/mine/mine' });
    }
  }
});
