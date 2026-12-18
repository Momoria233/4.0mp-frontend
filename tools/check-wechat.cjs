const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { spawnSync } = require('node:child_process');
const { makePreview } = require('./build-preview.cjs');

const root = path.resolve(__dirname, '..');
const compilerFolder = 'Tencent/微信web开发者工具/resources/app.asar.unpacked/node_modules/wcc-exec';
const folders = [
  process.argv[2],
  ...[process.env['ProgramFiles(x86)'], process.env.ProgramFiles].filter(Boolean).map(base => path.join(base, compilerFolder))
].filter(Boolean);
const bin = folders.find(folder => fs.existsSync(path.join(folder, 'wcc.exe')) && fs.existsSync(path.join(folder, 'wcsc.exe')));
assert.ok(bin, '找不到微信开发者工具编译器。可在命令后提供 wcc-exec 目录路径。');

function run(cwd, filename, args) {
  const result = spawnSync(path.join(bin, filename), args, { cwd, windowsHide:true, maxBuffer:16 * 1024 * 1024 });
  if (result.error) throw result.error;
  if (result.status !== 0 || !result.stdout.length) {
    throw Error(filename + ' · ' + (result.stderr.toString() || result.stdout.toString() || '退出码 ' + result.status));
  }
  return result.stdout;
}

function checkMarkup(compiled) {
  const runtime = { window:{}, console };
  vm.runInNewContext(compiled.toString('utf8'), runtime, { timeout:2000 });
  const render = runtime.$gwx('pages/home/home.wxml');
  assert.equal(typeof render, 'function', '找不到编译后的访客首页');
  const guest = { canEnter:false, canArchive:false, activated:false, eventDetails:{}, banner:'/assets/images/banner.jpg' };
  const topics = [];
  let poster = false;
  let previewPoster = false;
  let pass = false;
  const landing = render({ event:guest, section:'home' });
  walk(landing.children.find(node => node.attr?.class?.trim() === 'section-pane'), node => {
    if (node.tag === 'wx-button') topics.push(node.attr['data-topic']);
    if (node.tag === 'wx-image' && node.attr.src === guest.banner && node.attr.mode === 'widthFix') poster = true;
    if (node.attr?.bindtap === 'previewPoster') previewPoster = true;
    if (node.tag === 'wx-bao-pass') pass = true;
  });
  assert.deepEqual(topics, ['transport','tickets','identity'], '未激活首页的入口范围不符');
  assert.ok(poster && previewPoster && pass, '未激活首页缺少海报、预览入口或身份区');

  const markers = {home:'live',story:'page-heading',games:'games-title',scan:'explore-title',mine:'mine-heading'};
  const tabs = Object.keys(markers);
  for (const entry of tabs) {
    const renderEntry = runtime.$gwx('pages/' + entry + '/' + entry + '.wxml');
    for (const section of tabs) {
      const tree = renderEntry({ event:{...guest,canEnter:true}, section });
      const panes = tree.children.filter(node => node.attr?.class?.includes('section-pane'));
      const active = panes.filter(node => !node.attr.class.includes('pane-hidden'));
      assert.equal(panes.length,5,'切换前应挂载全部可用栏目');
      assert.equal(active.length,1,'切换时应只显示一个栏目');
      let matched = false;
      let scrolls = 0;
      walk(active[0], node => {
        if (node.attr?.class?.split(/\s+/).includes(markers[section])) matched = true;
        if (node.tag === 'wx-scroll-view' && node.attr.class === 'section-scroll') scrolls++;
      });
      assert.ok(matched,entry + ' 入口未显示正确栏目 ' + section);
      assert.equal(scrolls,1,'每个栏目需要独立的滚动区域');
    }
  }

  for (const section of [...tabs,'lifecycle']) {
    const entry = section === 'lifecycle' ? 'lifecycle/index' : section+'/'+section;
    const host = runtime.$gwx('pages/'+entry+'.wxml');
    for (const kind of ['info','game','profile','activation','player']) {
      const data = { section, event:{...guest,canEnter:true,settings:{}}, detailOpen:true, detail:{kind,query:{id:'arrival'}} };
      const layers = [], contents = [];
      walk(host(data),node => {
        if (node.tag === 'wx-page-container') layers.push(node.attr);
        if (node.tag?.startsWith('wx-detail-')) contents.push(node.tag);
      });
      assert.equal(layers.length,1,entry+' 只能挂载一个转场容器');
      assert.equal(layers[0].position,'right');
      assert.equal(layers[0].show,true);
      assert.deepEqual(contents,['wx-detail-'+kind]);
    }
  }

  const renderBar = runtime.$gwx('custom-tab-bar/strip.wxml');
  assert.equal(typeof renderBar, 'function', '找不到编译后的底栏');
  const items = tabs.map(id => ({ id, title:id, requiresPass:id !== 'home' && id !== 'mine' }));
  for (const canEnter of [false,true]) {
    const displayed = [];
    const disabled = [];
    let locks = 0;
    walk(renderBar({ items, selected:'home', highlight:'home', canEnter }), node => {
      if (node.tag === 'wx-button') {
        displayed.push(node.attr['data-id']);
        if (node.attr.disabled) disabled.push(node.attr['data-id']);
      }
      if (node.attr?.class === 'tab-lock') locks++;
    });
    assert.deepEqual(displayed, tabs, '底栏应始终保留五个入口');
    assert.deepEqual(disabled, canEnter ? [] : ['story','games','scan'], '底栏锁定状态不符');
    assert.equal(locks, disabled.length, '锁图标数量与禁用入口数量不符');
  }

  const renderHeader = runtime.$gwx('components/bao-header/index.wxml');
  assert.equal(typeof renderHeader, 'function', '找不到编译后的导航头部');
  for (const props of [{home:true, avatar:'/avatar.png', showNotices:true}, {}]) {
    const actions = [];
    walk(renderHeader(props), node => {
      assert.doesNotMatch(node.attr?.class || '', /\bbrand\b/, '页头不再显示左上角标识');
      if (node.tag === 'wx-button') actions.push(node.attr.bindtap);
    });
    assert.deepEqual(actions, props.home ? ['notices','profile'] : []);
  }
  const buttons = [];
  walk(renderHeader({ back:true, title:'数字身份', top:44 }), node => {
    if (node.tag === 'wx-button') buttons.push(node.attr);
  });
  assert.equal(buttons.length,1, '返回页头部需要一个返回按钮');
  assert.equal(buttons[0].plain,true, '返回按钮需要使用透明按钮样式');
  assert.equal(buttons[0].bindtap,'goBack', '返回按钮需要绑定返回操作');

  const renderActivation = runtime.$gwx('pages/activation/index.wxml');
  const activation = { event:{phase:'in',settings:{}}, step:-1 };
  const scanActions = [];
  walk(renderActivation(activation), node => {
    if (node.tag === 'wx-button') scanActions.push(node.attr.bindtap);
  });
  assert.deepEqual(scanActions,['scan','openNumberInput'], '缺少扫码或输入卡面数字的入口');
  const numberInputs = [];
  walk(renderActivation({ ...activation, manual:true, cardNumber:'0007' }), node => {
    if (node.tag === 'wx-input') numberInputs.push(node.attr);
  });
  assert.equal(numberInputs.length,1);
  assert.equal(numberInputs[0].type,'number');
  assert.equal(numberInputs[0].bindconfirm,'submitNumber');
}

function walk(node, visit) {
  if (!node || typeof node !== 'object') return;
  visit(node);
  for (const child of node.children || []) walk(child, visit);
}

function compile(projectFolder, label) {
  const config = JSON.parse(fs.readFileSync(path.join(projectFolder, 'project.config.json'), 'utf8'));
  const project = path.resolve(projectFolder, config.miniprogramRoot || '.');
  const appFile = path.join(project, 'app.json');
  assert.ok(fs.existsSync(appFile), '找不到小程序入口 ' + appFile);
  const app = JSON.parse(fs.readFileSync(appFile, 'utf8'));
  const components = [
    ...Object.values(app.usingComponents).map(value => value.slice(1)),
    ...(app.tabBar.custom ? ['custom-tab-bar/index'] : [])
  ];
  const screens = [...app.pages, ...components];
  const panels = app.tabBar.list.map(item => path.posix.dirname(item.pagePath) + '/content');
  screens.push('pages/sections', ...panels);
  const layers = Object.values(JSON.parse(fs.readFileSync(path.join(project, 'pages/home/home.json'), 'utf8')).usingComponents);
  screens.push(...layers.map(name => name.slice(1)));
  const templates = [...screens.map(name => name + '.wxml'), 'pages/detail-layer.wxml'];
  const styles = ['app.wxss', 'pages/player/framing.wxss', ...screens.map(name => name + '.wxss')];
  const compiled = run(project, 'wcc.exe', ['-d', ...templates, 'custom-tab-bar/slide.wxs']);
  run(project, 'wcsc.exe', ['-lc', ...styles]);
  checkMarkup(compiled);
  console.log(label + ' · ' + templates.length + ' 个 WXML 和 ' + styles.length + ' 个 WXSS 编译通过');
}

makePreview();
compile(root, '根目录游客工程');
compile(path.join(root, 'build/preview'), 'preview');
