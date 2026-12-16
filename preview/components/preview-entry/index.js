Component({
  properties: { home:Boolean },
  methods:{ open() { wx.navigateTo({ url:'/pages/preview/index' }); } }
});
