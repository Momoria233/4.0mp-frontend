/**
 * 全局配置：活动信息、收藏目标、开发者口令校验等
 * 需要改活动信息 / 收藏目标时只改这里即可。
 */
module.exports = {
  event: {
    name: '北京 蔚蓝档案 ONLY 4.0',
    short: 'BA ONLY 4.0',
    date: '2027.01.16',
    city: '北京',
    venue: '新发地会议会展中心',
    address: '北京市丰台区潘家庙 468 号 · 新发地农产品博览中心 会议一层 1010 号'
  },
  // 收藏进度目标（首页进度条满格数量）
  collectTarget: 30,
  // 开发者工具口令校验（不保存明文；salt + FNV-1a）
  dev: {
    salt: 'ba-only-4.0|dev|',
    passHash: '034bb7c9a9880904'
  },
  payload: {
    prefix: 'BA4',
    kind: 'CK'
  },
  version: '1.0.0'
};
