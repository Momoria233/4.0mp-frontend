/**
 * 个人资料 & 收藏记录的本地数据层
 * 全部离线存储，不依赖服务器。
 */
var storage = require('./storage');
var util = require('./util');

var KEYS = {
  profile: 'ba_profile_v1',
  collect: 'ba_collect_v1'
};

var SOCIAL_KEYS = ['qq', 'bili', 'douyin', 'x', 'xhs'];

function randomNumber() {
  // 3~4 位数编号，100 - 9999
  return 100 + Math.floor(Math.random() * 9900);
}

function defaultProfile() {
  var socials = {};
  SOCIAL_KEYS.forEach(function (k) {
    socials[k] = '';
  });
  return {
    name: '老师',
    code: randomNumber(),
    signature: '',
    avatar: '',
    socials: socials,
    joinedAt: Date.now()
  };
}

function normalize(p) {
  var d = defaultProfile();
  p = p || {};
  return {
    name: typeof p.name === 'string' && p.name ? p.name : d.name,
    code: typeof p.code === 'number' && p.code >= 100 && p.code <= 9999 ? p.code : d.code,
    signature: typeof p.signature === 'string' ? p.signature : '',
    avatar: typeof p.avatar === 'string' ? p.avatar : '',
    socials: Object.assign({}, d.socials, p.socials || {}),
    joinedAt: p.joinedAt || Date.now()
  };
}

function getProfile() {
  var raw = storage.get(KEYS.profile, null);
  var p = normalize(raw);
  if (!raw) storage.set(KEYS.profile, p);
  return p;
}

function saveProfile(patch) {
  var p = normalize(Object.assign({}, getProfile(), patch || {}));
  storage.set(KEYS.profile, p);
  return p;
}

function setSocial(key, value) {
  var p = getProfile();
  p.socials[key] = value || '';
  return saveProfile(p);
}

function socialCount(profile) {
  var p = profile || getProfile();
  return SOCIAL_KEYS.filter(function (k) {
    return !!(p.socials && p.socials[k]);
  }).length;
}

function resetProfile() {
  var p = defaultProfile();
  storage.set(KEYS.profile, p);
  return p;
}

// ---------------- 收藏 / 打卡 ----------------
function getCollection() {
  var c = storage.get(KEYS.collect, null);
  if (!c || !Array.isArray(c.records)) c = { records: [] };
  c.records = c.records.filter(function (r) {
    return r && typeof r.code === 'string';
  });
  return c;
}

function findRecord(code) {
  var list = getCollection().records;
  for (var i = 0; i < list.length; i++) {
    if (list[i].code === code) return list[i];
  }
  return null;
}

/**
 * 新增一条打卡
 * @return {{status:'ok'|'duplicate', record:Object}}
 */
function addCheckin(code) {
  var c = getCollection();
  var exist = null;
  for (var i = 0; i < c.records.length; i++) {
    if (c.records[i].code === code) {
      exist = c.records[i];
      break;
    }
  }
  if (exist) return { status: 'duplicate', record: exist };
  var record = { code: code, at: Date.now() };
  c.records.unshift(record);
  storage.set(KEYS.collect, c);
  return { status: 'ok', record: record };
}

function recentRecords(n) {
  var list = getCollection().records.slice(0, n || 5);
  return list.map(function (r) {
    return {
      code: r.code,
      at: r.at,
      day: util.dayLabel(r.at),
      time: util.clock(r.at)
    };
  });
}

function stats() {
  var list = getCollection().records;
  var today = util.dayKey();
  var week = util.weekStart();
  var todayCount = 0;
  var weekCount = 0;
  var days = {};
  list.forEach(function (r) {
    if (util.dayKey(r.at) === today) todayCount++;
    if (r.at >= week) weekCount++;
    days[util.dayKey(r.at)] = true;
  });
  return {
    total: list.length,
    today: todayCount,
    week: weekCount,
    days: Object.keys(days).length
  };
}

function clearCollection() {
  storage.remove(KEYS.collect);
}

module.exports = {
  SOCIAL_KEYS: SOCIAL_KEYS,
  randomNumber: randomNumber,
  defaultProfile: defaultProfile,
  getProfile: getProfile,
  saveProfile: saveProfile,
  setSocial: setSocial,
  socialCount: socialCount,
  resetProfile: resetProfile,
  getCollection: getCollection,
  findRecord: findRecord,
  addCheckin: addCheckin,
  recentRecords: recentRecords,
  stats: stats,
  clearCollection: clearCollection
};
