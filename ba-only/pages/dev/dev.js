var theme = require('../../utils/theme');
var QR = require('../../utils/qr');
var checkin = require('../../utils/checkin');
var store = require('../../utils/store');
var config = require('../../utils/config');
var crypto = require('../../utils/crypto');

Page({
  data: {
    isDark: false,
    layout: { navContentTopRpx: 196 },
    unlocked: false,
    code: '',
    payload: '',
    pwd: ''
  },

  onLoad: function () {
    this.setData({ layout: getApp().globalData.layout });
    theme.bindPage(this);
    var unlocked = !!(getApp().globalData && getApp().globalData.devUnlocked);
    this.setData({ unlocked: unlocked });
    if (unlocked) this.generate(checkin.randomCode());
  },

  onReady: function () {
    if (this.data.unlocked && this.data.payload) this.draw(this.data.payload);
  },

  // ---------------- 口令 ----------------
  onPwd: function (e) {
    this.setData({ pwd: e.detail.value });
  },

  unlock: function () {
    var pwd = this.data.pwd || '';
    if (crypto.digest(config.dev.salt + pwd) !== config.dev.passHash) {
      wx.showToast({ title: '口令不正确', icon: 'none' });
      return;
    }
    getApp().globalData.devUnlocked = true;
    this.setData({ unlocked: true, pwd: '' });
    this.generate(checkin.randomCode());
  },

  // ---------------- 生成 ----------------
  onCodeInput: function (e) {
    var raw = (e.detail.value || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
    this.setData({ code: raw });
    if (raw.length >= 4) {
      var payload = checkin.buildPayload(raw);
      this.setData({ payload: payload });
      this.draw(payload);
    }
  },

  randomize: function () {
    this.generate(checkin.randomCode());
  },

  generate: function (code) {
    var payload = checkin.buildPayload(code);
    this.setData({ code: code, payload: payload });
    var self = this;
    // nextTick 保证 canvas 已经渲染出来（低版本基础库退化为 setTimeout）
    var defer = wx.nextTick
      ? function (fn) {
          wx.nextTick(fn);
        }
      : function (fn) {
          setTimeout(fn, 60);
        };
    defer(function () {
      self.draw(payload);
    });
  },

  draw: function (payload) {
    var qr;
    try {
      qr = QR.create(payload);
    } catch (e) {
      wx.showToast({ title: '生成失败：内容过长', icon: 'none' });
      return;
    }
    var self = this;
    wx.createSelectorQuery()
      .in(this)
      .select('#qrcanvas')
      .fields({ node: true, size: true })
      .exec(function (res) {
        var info = res && res[0];
        if (!info || !info.node) return;
        var canvas = info.node;
        var ctx = canvas.getContext('2d');
        var win = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
        var dpr = win.pixelRatio || 2;
        var w = Math.floor(info.width);
        if (!w) return;
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(w * dpr);
        ctx.scale(dpr, dpr);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, w);

        var quiet = 4;
        var total = qr.size + quiet * 2;
        var cell = Math.floor(w / total);
        var offset = Math.floor((w - cell * total) / 2);
        ctx.fillStyle = '#101725';
        for (var y = 0; y < qr.size; y++) {
          for (var x = 0; x < qr.size; x++) {
            if (qr.modules[y][x]) {
              ctx.fillRect(offset + x * cell, offset + y * cell, cell, cell);
            }
          }
        }
        self._canvas = canvas;
      });
  },

  copyPayload: function () {
    if (!this.data.payload) return;
    wx.setClipboardData({
      data: this.data.payload,
      success: function () {
        wx.showToast({ title: '已复制', icon: 'none' });
      }
    });
  },

  saveImage: function () {
    var self = this;
    if (!this._canvas) {
      wx.showToast({ title: '二维码还没生成', icon: 'none' });
      return;
    }
    wx.canvasToTempFilePath({
      canvas: this._canvas,
      success: function (res) {
        wx.saveImageToPhotosAlbum({
          filePath: res.tempFilePath,
          success: function () {
            wx.showToast({ title: '已保存到相册', icon: 'success' });
          },
          fail: function (err) {
            var msg = String((err && err.errMsg) || '');
            if (msg.indexOf('auth') >= 0 || msg.indexOf('authorize') >= 0) {
              wx.showModal({
                title: '需要相册权限',
                content: '请在设置中允许“保存到相册”，然后再试一次。',
                confirmText: '去设置',
                success: function (r) {
                  if (r.confirm) wx.openSetting();
                }
              });
            } else {
              wx.showToast({ title: '保存失败', icon: 'none' });
            }
          }
        });
      },
      fail: function () {
        wx.showToast({ title: '导出失败', icon: 'none' });
      }
    });
  },

  // ---------------- 数据管理 ----------------
  clearRecords: function () {
    var self = this;
    wx.showModal({
      title: '清空打卡记录',
      content: '将删除本机全部打卡记录，收藏进度归零，确定吗？',
      confirmText: '清空',
      confirmColor: '#F0554A',
      success: function (r) {
        if (!r.confirm) return;
        store.clearCollection();
        wx.showToast({ title: '已清空', icon: 'none' });
        self.setData({});
      }
    });
  },

  resetProfile: function () {
    wx.showModal({
      title: '重置个人资料',
      content: '昵称、头像、社交媒体 ID 将恢复默认，编号会重新生成。',
      confirmText: '重置',
      confirmColor: '#F0554A',
      success: function (r) {
        if (!r.confirm) return;
        store.resetProfile();
        wx.showToast({ title: '已重置', icon: 'none' });
      }
    });
  },

  onUnload: function () {
    theme.unbindPage(this);
  }
});
