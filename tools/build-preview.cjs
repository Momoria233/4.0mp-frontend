const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { build } = require('./compile-story.cjs');

const root = fs.realpathSync(path.resolve(__dirname, '..'));
const source = path.join(root, 'ba-only');
const staging = path.join(root, 'build');
const target = path.join(staging, 'preview');
const overlay = path.join(root, 'preview');
const screens = ['home/content', 'story/content', 'games/content', 'scan/content', 'mine/content', 'lifecycle/index', 'activation/index'];
const ignored = new Set(['pages/dev', 'components/tab-bar', 'components/nav-bar', 'components/edit-dialog', 'components/theme-toggle', 'utils/qr.js', 'project.private.config.json']);

function copyTree(from, to, relative = '') {
  fs.mkdirSync(to, { recursive:true });
  for (const item of fs.readdirSync(from, { withFileTypes:true })) {
    const child = path.posix.join(relative, item.name);
    if (ignored.has(child)) continue;
    const sourcePath = path.join(from, item.name);
    const targetPath = path.join(to, item.name);
    if (item.isDirectory()) copyTree(sourcePath, targetPath, child);
    else if (item.isFile()) fs.copyFileSync(sourcePath, targetPath);
  }
}

function makePreview() {
  build(root);
  fs.mkdirSync(staging, { recursive:true });
  assert.equal(fs.realpathSync(staging), staging, 'build path must stay in the workspace');
  if (fs.existsSync(target)) {
    assert.equal(fs.realpathSync(target), target, 'preview path must stay in the workspace');
    fs.rmSync(target, { recursive:true });
  }
  copyTree(source, target);
  copyTree(overlay, target);
  fs.unlinkSync(path.join(target, 'environment.js'));
  fs.copyFileSync(path.join(overlay, 'environment.js'), path.join(target, 'utils/environment.js'));
  const configFile = path.join(target, 'app.json');
  const app = JSON.parse(fs.readFileSync(configFile, 'utf8'));
  app.pages.push('pages/preview/index');
  app.usingComponents['preview-entry'] = '/components/preview-entry/index';
  fs.writeFileSync(configFile, JSON.stringify(app, null, 2) + '\n');
  const projectFile = path.join(target, 'project.config.json');
  const project = JSON.parse(fs.readFileSync(projectFile, 'utf8'));
  project.projectname = 'BAO 4.0 交互预览';
  fs.writeFileSync(projectFile, JSON.stringify(project, null, 2) + '\n');
  for (const screen of screens) {
    const file = path.join(target, 'pages', screen + '.wxml');
    const markup = fs.readFileSync(file, 'utf8');
    const entry = screen === 'home/content' ? '<preview-entry home="{{true}}"/>' : '<preview-entry/>';
    const withPreview = markup.replace(/<bao-header\b[^>]*\/>/, header => header + '\n  ' + entry);
    assert.notEqual(withPreview, markup, '找不到预览入口的位置 ' + screen);
    fs.writeFileSync(file, withPreview);
  }
  console.log('Preview project: ' + target);
}
if (require.main === module) makePreview();
module.exports = { makePreview };
