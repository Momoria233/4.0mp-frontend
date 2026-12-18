const {execFileSync} = require('node:child_process');

// Reserve room for the scripts and figures in the main package. Preserve
// portrait photos as shot, so the player can crop again after rotation.
function encodeBackground(src,dest) {
  execFileSync('magick',[src,'-resize','1200x1200>','-strip','-quality','82',
    '-define','webp:target-size=28500',dest],{windowsHide:true});
}
module.exports={encodeBackground};
if(require.main===module) {
  require('./compile-story.cjs').build(require('node:path').resolve(__dirname,'..'));
}
