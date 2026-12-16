// Optional art authoring step. Normal builds only need Node and the exported JPGs.
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const story = path.resolve(__dirname, '../story');
const masters = path.join(story, 'assets/artwork');
const desktop = path.join(story, 'game/background');
const mobile = path.join(story, 'assets/mobile');
fs.mkdirSync(mobile, { recursive: true });
fs.mkdirSync(desktop, { recursive: true });
const hashes = {};
for (const file of fs.readdirSync(masters).sort()) {
  if (!/^[\w-]+\.png$/.test(file)) continue;
  const name = file.replace(/\.png$/, '.jpg');
  const original = path.join(masters, file);
  const target = path.join(desktop, name);
  for (const [size, sampling, quality, output] of [
    ['1080x720', '4:4:4', '90', target],
    ['720x480', '4:2:0', '55', path.join(mobile, name)]
  ]) {
    execFileSync('magick', [original, '-strip', '-resize', size + '^', '-gravity', 'center',
      '-extent', size, '-sampling-factor', sampling, '-quality', quality, output]);
  }
  hashes[name] = createHash('sha256').update(fs.readFileSync(target)).digest('hex');
}
fs.writeFileSync(path.join(mobile, 'sources.json'), JSON.stringify(hashes, null, 2) + '\n');
console.log('Exported ' + Object.keys(hashes).length + ' desktop and mobile backgrounds.');
