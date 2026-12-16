/** 时间 / 文本小工具 */
function pad2(n) {
  return n < 10 ? '0' + n : '' + n;
}

function dayKey(ts) {
  var d = new Date(ts || Date.now());
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
}

function clock(ts) {
  var d = new Date(ts);
  return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
}

/** 今天 / 昨天 / MM-DD */
function dayLabel(ts) {
  var now = Date.now();
  var k = dayKey(ts);
  if (k === dayKey(now)) return '今天';
  if (k === dayKey(now - 86400000)) return '昨天';
  var d = new Date(ts);
  return pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
}

/** 本周一 00:00 的时间戳 */
function weekStart(now) {
  var d = new Date(now || Date.now());
  d.setHours(0, 0, 0, 0);
  var day = d.getDay(); // 0=周日
  var diff = day === 0 ? 6 : day - 1;
  return d.getTime() - diff * 86400000;
}

/** 距开展天数（当天算 0） */
function daysTo(dateStr) {
  var target = new Date(dateStr.replace(/-/g, '/') + ' 00:00:00').getTime();
  var now = new Date();
  now.setHours(0, 0, 0, 0);
  return Math.round((target - now.getTime()) / 86400000);
}

function clampText(str, len) {
  str = (str || '').replace(/\s+/g, ' ').trim();
  return str.length > len ? str.slice(0, len) : str;
}

module.exports = {
  pad2: pad2,
  dayKey: dayKey,
  clock: clock,
  dayLabel: dayLabel,
  weekStart: weekStart,
  daysTo: daysTo,
  clampText: clampText
};
