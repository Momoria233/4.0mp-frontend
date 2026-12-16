const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const src = path.resolve(__dirname,'../ba-only');

test('importing the repository root resolves the public mini program', () => {
  const rootConfig = require('../project.config.json');
  const resolved = path.resolve(__dirname, '..', rootConfig.miniprogramRoot || '.');
  assert.equal(resolved, src);
  const app = require(path.join(resolved, 'app.json'));
  assert.equal(app.pages[0], 'pages/home/home');
  assert.ok(rootConfig.packOptions.ignore.some(entry => entry.value === 'pages/dev'));
});

test('visitor package contains all pages and no developer routes or fixtures', () => {
  const app = require('../ba-only/app.json');
  const {packOptions} = require('../ba-only/project.config.json');
  assert.equal(app.tabBar.list.length,5);
  assert.equal(app.tabBar.custom,true);
  assert.ok(packOptions.ignore.some(entry => entry.value === 'pages/dev'));
  assert.ok(!fs.existsSync(path.join(src,'pages/preview')));
  assert.ok(!fs.existsSync(path.join(src,'components/preview-entry')));
  assert.ok(!app.pages.some(page => /pages\/(dev|preview)\//.test(page)));
  for (const page of app.pages) for (const ext of ['js','json','wxml','wxss']) {
    const file = path.join(src,page + '.' + ext);
    assert.ok(fs.existsSync(file),file);
    if (ext === 'wxml') assert.doesNotMatch(fs.readFileSync(file,'utf8'),/preview-entry/);
  }
});
