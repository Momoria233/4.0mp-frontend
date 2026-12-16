const assert = require('node:assert/strict');
const test = require('node:test');
const environment = require('../ba-only/utils/environment');
const activity = require('../ba-only/utils/activity');
const { buildPayload } = require('../ba-only/utils/checkin');
let values;
let overrides;
let failedWrite;

test.beforeEach(() => {
  values = new Map();
  overrides = { phase:'pre' };
  failedWrite = false;
  environment.readOverrides = () => overrides;
  global.wx = {
    getStorageSync: key => values.get(key) == null ? undefined : structuredClone(values.get(key)),
    setStorageSync: (key, value) => {
      if (failedWrite) throw Error('disk full');
      values.set(key, structuredClone(value));
    }
  };
});

const pass = '任意一段二维码内容';
const signal = buildPayload('S2GNAL');
const activate = () => { assert.equal(activity.activate(pass).status, 'ok'); overrides.phase = 'in'; };

test('arbitrary nonempty scan content activates independently from chapter access', () => {
  assert.equal(activity.saveProfile({ name:'测试游客' }).status,'ok');
  assert.equal(activity.activate('  ').status,'empty');
  assert.equal(activity.dashboard().activated,false);
  assert.equal(activity.activate(pass).status,'ok');
  const { profile, pass:issued } = activity.dashboard();
  assert.equal(profile.name,'测试游客');
  assert.match(issued.number,/^\d{4}$/);
  assert.equal(Number(issued.number),profile.code);
  assert.deepEqual(activity.activate('different-scan'),{status:'duplicate',pass:issued});
  assert.ok(!JSON.stringify(values.get(environment.stateKey)).includes(pass));
  assert.equal(activity.openChapter('arrival',false),null);
  overrides.phase = 'in';
  assert.ok(activity.openChapter('arrival',false));
  assert.equal(activity.openChapter('signal',false),null);
  assert.equal(activity.openChapter('__proto__',false),null);
});

test('manual activation accepts any supplied number and shares the digital pass with scanning', () => {
  assert.deepEqual(activity.activateByNumber(' '),{status:'empty',message:'请输入卡面数字。'});
  assert.equal(activity.dashboard().activated,false);
  const result = activity.activateByNumber(0);
  assert.equal(result.status,'ok');
  assert.equal(activity.dashboard().activated,true);
  assert.deepEqual(activity.activate(pass),{status:'duplicate',pass:result.pass});
});

test('scan records, personal and collective contributions and chapter grant commit once', () => {
  activate();
  const before = activity.dashboard();
  assert.equal(activity.submitScan('bad').status,'invalid');
  assert.equal(activity.submitScan('S2GNAL').status,'invalid');
  assert.equal(activity.submitScan(signal).status,'ok');
  assert.equal(activity.submitScan(signal).status,'duplicate');
  const after = activity.dashboard();
  assert.equal(after.personal,20);
  assert.equal(after.collective,before.collective + 4);
  assert.equal(after.records.length,1);
  assert.equal(after.chapters[1].state,'新解锁');
  assert.ok(activity.openChapter('signal',false));
  assert.equal(after.modes.find(mode => mode.id === 'story').available,true);
});

test('failed local writes leave participation and chapter grants unchanged', () => {
  activate();
  failedWrite = true;
  assert.equal(activity.submitScan(signal).status,'error');
  assert.equal(activity.dashboard().personal,0);
  assert.equal(activity.openChapter('signal',false),null);
});

test('contribution and story modes are gated with idempotent retries and free play', () => {
  activate();
  assert.equal(activity.submitGame('story',true,'locked').status,'closed');
  assert.equal(activity.submitGame('contribution',false,'miss').record.points,0);
  assert.equal(activity.submitGame('contribution',true,'run').record.points,25);
  assert.equal(activity.submitGame('contribution',true,'run').record.points,25);
  assert.equal(activity.submitGame('contribution',true,'repeat').record.points,0);
  assert.equal(activity.submitGame('free',true,'free').record.points,0);
  assert.equal(activity.dashboard().games.length,4);
  assert.equal(activity.dashboard().challengeCount,1);
  assert.equal(activity.dashboard().personal,25);
});

test('checkpoints resume, invalid revisions are refused and replay stays isolated', () => {
  activate();
  const bundle = activity.openChapter('arrival',false);
  assert.equal(activity.saveProgress('arrival','invalid',1,false,false).status,'closed');
  assert.equal(activity.saveProgress('arrival',bundle.revision,2,false,false).status,'ok');
  assert.equal(activity.openChapter('arrival',false).index,2);
  assert.equal(activity.openChapter('arrival',true).index,0);
  activity.saveProgress('arrival',bundle.revision,0,false,true);
  assert.equal(activity.openChapter('arrival',false).index,2);
  assert.equal(activity.openChapter('arrival',true).furthest,2);
  activity.saveProgress('arrival',bundle.revision,bundle.frames.length-1,true,false);
  assert.equal(activity.dashboard().chapters[0].complete,true);
});

test('post-event keeps internal ending inaccessible even with stale overrides', () => {
  activate();
  overrides = { phase:'post', ending:'b', alternative:false };
  assert.equal(activity.openChapter('ending-b',false),null);
  assert.ok(activity.openChapter('ending-a',false));
  assert.ok(activity.openChapter('arrival',false));
  assert.equal(activity.openChapter('signal',false),null);
  assert.equal(activity.submitScan(signal).status,'closed');
  overrides.alternative = true;
  assert.ok(activity.openChapter('ending-a',false));
  overrides.ending = 'a';
  overrides.alternative = false;
  assert.equal(activity.openChapter('ending-b',false),null);
});

test('legacy profile and participation are read without changing old storage', () => {
  const oldProfile = { name:'旧资料', code:123, signature:'原签名', avatar:'wxfile://avatar', socials:{qq:'123'}, joinedAt:1000 };
  const oldRecords = { records:[{code:'ENTRYS',at:1000}] };
  values.set('ba_profile_v1',oldProfile);
  values.set('ba_collect_v1',oldRecords);
  activate();
  assert.equal(activity.dashboard().avatar,'wxfile://avatar');
  assert.equal(activity.submitScan(buildPayload('ENTRYS')).status,'duplicate');
  assert.equal(activity.dashboard().personal,0);
  assert.equal(activity.dashboard().oldRecords.length,1);
  activity.saveProfile({ name:'新资料' });
  assert.deepEqual(values.get('ba_profile_v1'),oldProfile);
  assert.deepEqual(values.get('ba_collect_v1'),oldRecords);
});
