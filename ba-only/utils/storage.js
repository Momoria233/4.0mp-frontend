/** 本地存储封装：统一 try/catch，读失败时返回默认值 */
function get(key, def) {
  try {
    var v = wx.getStorageSync(key);
    if (v === '' || v === undefined || v === null) return def;
    return v;
  } catch (e) {
    return def;
  }
}

function set(key, val) {
  try {
    wx.setStorageSync(key, val);
    return true;
  } catch (e) {
    return false;
  }
}

function remove(key) {
  try {
    wx.removeStorageSync(key);
  } catch (e) {}
}

module.exports = {
  get: get,
  set: set,
  remove: remove
};
