const banner = '/assets/images/banner.jpg';
const storyCover = '/assets/images/hero-story.jpg';
const gameCover = '/assets/images/hero-games.jpg';
const bundles = require('../data/chapters');
const { event } = require('./config');
const [year, month, day] = event.date.split('.').map(Number);
const weekday = '日一二三四五六'[new Date(year, month - 1, day).getDay()];
const edition = event.name.match(/\s+(ONLY\s+[\d.]+)$/);

module.exports = {
  banner,
  eventDetails: {
    ...event,
    title: edition ? event.name.slice(0, edition.index) : event.name,
    edition: edition ? edition[1] : '',
    dateLabel: event.date.replace(/^(\d+)\.(\d+)\.(\d+)$/, '$1 年 $2 月 $3 日'),
    shortDate: weekday ? year + '年' + month + '月' + day + '日 周' + weekday : event.date
  },
  ticket: { miniProgramAppId: '', path: '' },
  labels: { collective: '全场援助进度', personal: '个人贡献', unit: '点' },
  schedule: [
    { time: '10:00', title: '入场与身份领取', description: '领取实体身份卡，开启场内体验。' },
    { time: '13:30', title: '自由探索', description: '逛展、发现线索或参加演示挑战。' },
    { time: '15:00', title: '主线更新', description: '关注章节解锁与现场提示。' },
    { time: '16:30', title: '结局公布', description: '当天结局将在活动存档中开放。' }
  ],
  notices: [
    { title: '现场互动说明', body: '请在停步后使用手机扫码。活动结束后，可在存档中重温已开放章节。' },
    { title: '原型内容说明', body: '日程、参与数据及故事片段为演示内容。' }
  ],
  storyTitle: bundles.arrival.meta.storyTitle,
  chapters: Object.values(bundles).map(({meta,frames}) => ({
    ...meta, cover: frames[0].background || storyCover, ending: meta.id.startsWith('ending-')
  })),
  game: { title: '拼图挑战', description: '体验挑战开始、结算与参与记录。', cover: gameCover },
  modes: [
    { id: 'free', title: '自由游玩', description: '随时开始，可重复体验。' },
    { id: 'contribution', title: '贡献挑战', description: '首次达标计入个人及全场进度。' },
    { id: 'story', title: '剧情挑战', description: '发现指定线索后开放。' }
  ],
  clues: [
    { id: 'entry', kind: 'task', title: '入口签到', description: '在会场入口扫码签到', points: 10 },
    { id: 'signal', kind: 'clue', title: '会场线索', description: '自由探索区 · 开放后续主线与剧情挑战', points: 20 },
    { id: 'task', kind: 'task', title: '探索任务', description: '前往现场互动点完成打卡', points: 15 }
  ]
};
