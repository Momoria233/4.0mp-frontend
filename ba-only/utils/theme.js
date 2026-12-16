/**
 * 日夜主题：全局单例 + 订阅
 * 页面在 onLoad 里 bindPage(this)，主题变化时自动 setData({ theme, isDark })
 */
var storage = require('./storage');

var KEY = 'ba_theme_v1';
var listeners = [];
var current = null;

function normalize(t) {
  return t === 'dark' ? 'dark' : 'light';
}

function get() {
  if (!current) current = normalize(storage.get(KEY, 'light'));
  return current;
}

function applyNative(t) {
  try {
    var paper = t === 'dark' ? '#101A2E' : '#F4F8FF';
    var sky = t === 'dark' ? '#192F52' : '#E1EFFF';
    if (wx.setNavigationBarColor) {
      wx.setNavigationBarColor({
        frontColor: t === 'dark' ? '#ffffff' : '#000000',
        backgroundColor: sky,
        animation: { duration: 0 }
      });
    }
    wx.setBackgroundColor({
      backgroundColor: paper,
      backgroundColorTop: sky,
      backgroundColorBottom: paper
    });
  } catch (e) {}
}

function notify() {
  var t = get();
  for (var i = 0; i < listeners.length; i++) {
    try {
      listeners[i](t);
    } catch (e) {}
  }
}

function set(t, silent) {
  current = normalize(t);
  storage.set(KEY, current);
  applyNative(current);
  if (!silent) notify();
  return current;
}

function toggle() {
  return set(get() === 'dark' ? 'light' : 'dark');
}

function subscribe(fn) {
  if (typeof fn !== 'function') return function () {};
  listeners.push(fn);
  return function () {
    var i = listeners.indexOf(fn);
    if (i >= 0) listeners.splice(i, 1);
  };
}

/** 页面混入：自动维护 theme / isDark，页面 onUnload 时请调用 unbindPage(this) */
function bindPage(page) {
  if (!page || page.__themeBound) return;
  page.__themeBound = true;
  page.setData({
    theme: get(),
    isDark: get() === 'dark'
  });
  page.__themeOff = subscribe(function (t) {
    if (typeof page.setData === 'function') {
      page.setData({ theme: t, isDark: t === 'dark' });
    }
  });
}

function unbindPage(page) {
  if (page && page.__themeOff) {
    page.__themeOff();
    page.__themeOff = null;
  }
}

module.exports = {
  get: get,
  set: set,
  toggle: toggle,
  subscribe: subscribe,
  bindPage: bindPage,
  unbindPage: unbindPage,
  applyNative: applyNative
};
