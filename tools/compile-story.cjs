// The submodule owns the parser, revisions and chapter visibility. Only the
// package paths, compressed textures and framing adapters are WeChat-specific.
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {encodeBackground} = require('./export-backgrounds.cjs');
if (!fs.existsSync(path.resolve(__dirname,'../story/tools/compile-story.cjs'))) {
  throw Error('缺少剧情子模块，请在前端根目录执行 git submodule update --init --recursive');
}
const source = require('../story/tools/compile-story.cjs');
const sha = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
function build(root) {
  const moduleRoot = path.join(root,'story');
  const project = path.join(root,'ba-only');
  const {title,chapters,assets,output} = source.build(moduleRoot);
  const masters = path.join(moduleRoot,'story/assets');
  const figures = path.join(masters,'mobile/figure');
  const readJson = file => fs.existsSync(file) ? JSON.parse(fs.readFileSync(file,'utf8')) : {};
  const hashes = readJson(path.join(figures,'sources.json'));
  const manifest = path.join(root,'tools/vn-images.json');
  const cached = readJson(manifest);
  const exported = {};
  const replacements = new Map();
  function pack(url) {
    if (!url || url.startsWith('/assets/vn/')) return url;
    if (replacements.has(url)) return replacements.get(url);
    const name = url.slice('assets/'.length);
    const file = assets.get(name);
    if (!file) throw Error('缺少剧情资源 '+name);
    const base = path.basename(name);
    const photo = /^background\/\d+\.jpg$/.test(name);
    const background = name.startsWith('background/');
    const figure = name.startsWith('figure/') && hashes[base] === sha(file);
    const assetName = background || figure ? name.replace(/\.(jpg|png)$/,'.webp') : name;
    const target = path.join(project,'assets/vn',assetName);
    fs.mkdirSync(path.dirname(target),{recursive:true});
    if (background) {
      const original = photo ? path.join(masters,'photos',base) : file;
      const key = sha(original);
      const prior = cached[assetName];
      if (prior?.source !== key || !fs.existsSync(target) || sha(target)!==prior.result) {
        encodeBackground(original,target);
      }
      exported[assetName] = {source:key,result:sha(target)};
    } else {
      fs.copyFileSync(figure ? path.join(figures,path.basename(assetName)) : file,target);
    }
    const dest = '/assets/vn/'+assetName;
    replacements.set(url,dest);
    return dest;
  }
  for (const {frames} of Object.values(output)) for (const frame of frames) {
    frame.background = pack(frame.background);
    frame.music = pack(frame.music);
    frame.effect = pack(frame.effect);
    for (const actor of frame.figures) actor.src=pack(actor.src);
  }
  fs.writeFileSync(manifest,JSON.stringify(exported,null,2)+'\n');
  const player = path.join(project,'pages/player');
  fs.copyFileSync(path.join(moduleRoot,'web/framing.js'),path.join(player,'framing.js'));
  fs.copyFileSync(path.join(moduleRoot,'web/framing.css'),path.join(player,'framing.wxss'));
  fs.mkdirSync(path.join(project,'data'),{recursive:true});
  fs.writeFileSync(path.join(project,'data/chapters.js'),
    '// Generated from the story submodule by npm run story.\nmodule.exports = '+JSON.stringify(output)+';\n');
  return {title,chapters,assets};
}
if(require.main===module) {
  const result=build(path.resolve(__dirname,'..'));
  console.log('Compiled '+result.chapters.length+' Ren’Py chapters from the story submodule.');
}
module.exports = {build,compileScene:source.compileScene,definitions:source.definitions};
