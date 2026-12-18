const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { definitions, compileScene } = require('./compile-story.cjs');
const bundles = require('../ba-only/data/chapters');
const route = require('../ba-only/utils/story-route');

const asset = (_,name) => 'assets/' + name;
const defs = definitions([
  'define v = Character("林", image="visitor", color="#a4e4ff")',
  'image bg hall = "background/atrium.jpg"',
  'image visitor = "figure/visitor.png"',
  'image visitor smile = "figure/visitor-smile.png"'
].join('\n'),asset);
function compile(body) {
  return compileScene('label demo:\n' + body + '\n    return','demo.rpy',defs,asset);
}

test('RPY dialogue, character focus, transitions, sound and stage changes survive compilation', () => {
  const input = [
    '    scene bg hall',
    '    show visitor at left with dissolve',
    '    play music "bgm/arrival.mp3"',
    '    "第一行\\n第二行" # 注释',
    '    show visitor smile',
    '    play sound "vocal/chime.mp3"',
    '    v "编号 #2，\\"你好\\""',
    '    hide visitor',
    '    stop music',
    '    v "再见"',
    '    show visitor at right',
    '    scene bg hall with fade',
    '    "闭馆"'
  ].join('\n');
  const {frames,revision} = compile(input);
  assert.equal(frames.length,4);
  assert.equal(frames[0].text,'第一行\n第二行');
  assert.equal(frames[0].transition,'dissolve');
  assert.equal(frames[1].actor,'visitor');
  assert.equal(frames[1].speaker,'林');
  assert.equal(frames[1].text,'编号 #2，"你好"');
  assert.equal(frames[1].color,'#a4e4ff');
  assert.equal(frames[1].figures[0].position,'left');
  assert.ok(frames[1].figures[0].src.endsWith('visitor-smile.png'));
  assert.ok(frames[1].effect.endsWith('chime.mp3'));
  assert.ok(frames[1].music.endsWith('arrival.mp3'));
  assert.equal(frames[2].music,'');
  assert.equal(frames[2].effect,'');
  assert.deepEqual(frames[2].figures,[]);
  assert.deepEqual(frames[3].figures,[]);
  assert.equal(frames[3].transition,'fade');
  assert.equal(revision,compile(input + '\n    # note').revision);
  assert.notEqual(revision,compile(input.replace('闭馆','散场')).revision);
});

test('RPY menu replies rejoin the linear narrative without exposing unchosen lines', () => {
  const {frames} = compile([
    '    show visitor at right',
    '    menu:',
    '        "你选哪边？"',
    '        "左":',
    '            v "左边。"',
    '        "右":',
    '            "停了一下。"',
    '            v "右边。"',
    '    "出发。"'
  ].join('\n'));
  const pending = route(frames);
  assert.equal(pending.frames.length,1);
  assert.deepEqual(pending.pending.labels,['左','右']);
  const right = route(frames,{0:1});
  assert.equal(right.pending,null);
  assert.equal(right.total,4);
  assert.equal(right.frames[2].figures[0].position,'right');
  assert.deepEqual(right.frames.map(entry=>entry.text),['你选哪边？','停了一下。','右边。','出发。']);
  assert.equal(route(frames,{0:8}).frames.length,1);
});

test('invalid or unsupported RPY fails at the source line', () => {
  for (const [line,error] of [
    ['jump elsewhere',/demo\.rpy:2.*不支持/],
    ['$ score = 1',/demo\.rpy:2.*不支持/],
    ['unknown "对白"',/demo\.rpy:2.*未定义/],
    ['"未闭合',/demo\.rpy:2.*未闭合/],
    ['"你好 [name]"',/demo\.rpy:2.*插值/],
    ['show ghost at left',/demo\.rpy:2.*未声明/],
    ['menu:',/demo\.rpy:2.*menu/]
  ]) assert.throws(()=>compile('    '+line),error);
  assert.throws(()=>definitions('image bg hall = "background/missing.jpg"',(_,name,at)=>{
    throw Error(at + ' · 缺少素材 ' + name);
  }),/script\.rpy:1.*缺少素材/);
});

test('desktop figure sizing keeps plain asset paths and rejects expressions', () => {
  const image = 'image visitor = Transform("figure/visitor.png", xysize=(530, 548))';
  assert.equal(definitions(image,asset).images.get('visitor'),defs.images.get('visitor'));
  assert.throws(()=>definitions(image.replace('530','get_width()'),asset),/script\.rpy:1/);
});

test('full-resolution RGBA figures have matching mobile exports', () => {
  const hashes = require('../story/story/assets/mobile/figure/sources.json');
  for (const [name,hash] of Object.entries(hashes)) {
    const png = fs.readFileSync(path.join(__dirname,'../story/story/game/figure',name));
    assert.equal(png[25],6,name + ' · 需要 RGBA PNG');
    assert.ok(png.readUInt32BE(16) >= 1080,name + ' · 立绘分辨率过低');
    assert.equal(createHash('sha256').update(png).digest('hex'),hash,name + ' · 请更新移动版立绘');
    const webp = path.parse(name).name + '.webp';
    assert.deepEqual(fs.readFileSync(path.join(__dirname,'../ba-only/assets/vn/figure',webp)),
      fs.readFileSync(path.join(__dirname,'../story/story/assets/mobile/figure',webp)));
  }
});

test('checked-in bundles match the RPY sources and reference packaged artwork and audio', () => {
  const read = file => fs.readFileSync(path.join(__dirname,'../story/story/game',file),'utf8');
  const defs = definitions(read('script.rpy'),asset);
  for (const {id,file,title,internal} of require('../story/story/chapters.json').chapters) {
    const compiled = compileScene(read('scene/'+file),file,defs,asset);
    if (internal) {
      assert.equal(bundles[id],undefined);
      continue;
    }
    assert.equal(bundles[id].revision,compiled.revision,id+' · 请运行 npm run story');
    assert.equal(bundles[id].meta.title,title);
    for (const frame of bundles[id].frames) {
      for (const src of [frame.background,frame.music,frame.effect,...frame.figures.map(figure=>figure.src)].filter(Boolean)) {
        assert.ok(fs.existsSync(path.join(__dirname,'../ba-only',src)),src);
      }
    }
  }
});

test('WeChat and web share chapter revisions, photo framing and published assets', () => {
  const root = path.resolve(__dirname,'..');
  const story = path.join(root,'story');
  const {output} = require('../story/tools/compile-story.cjs').build(story);
  const {framing} = require('../ba-only/pages/player/framing');
  const photos = new Set();
  assert.deepEqual(Object.keys(bundles),Object.keys(output));
  for (const [id,part] of Object.entries(output)) {
    assert.equal(bundles[id].revision,part.revision);
    for (const [i,frame] of part.frames.entries()) {
      const item = bundles[id].frames[i];
      const name = path.parse(frame.background).name;
      assert.equal(item.text,frame.text);
      assert.equal(item.background,'/assets/vn/background/'+name+'.webp');
      if (/^\d+$/.test(name)) {
        assert.ok(framing[name]);
        photos.add(name);
      }
    }
  }
  assert.ok(photos.size>0);
  for (const ext of ['css','js']) {
    const shared = fs.readFileSync(path.join(story,'web/framing.'+ext),'utf8');
    const actual = fs.readFileSync(path.join(root,'ba-only/pages/player/framing.'+(ext==='css'?'wxss':ext)),'utf8');
    assert.equal(actual.replaceAll('\r\n','\n'),shared.replaceAll('\r\n','\n'));
  }
});
