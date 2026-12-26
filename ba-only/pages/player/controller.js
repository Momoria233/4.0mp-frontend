const activity = require('../../utils/activity');
const storyRoute = require('../../utils/story-route');
const ui = require('../../utils/presentation');
const {compose} = require('./framing');

function cropFor(frame, size, font, clean) {
  const id = frame?.background?.match(/\/([\w-]+)\.webp$/)?.[1];
  if (!id || !size?.windowWidth || !size.windowHeight) return null;
  const inset = Math.max(6,(size.screenHeight - size.safeArea?.bottom) || 0);
  return compose(id,size.windowWidth,size.windowHeight,font || 17,inset,clean);
}

// UI labels use Character's image tag (or its script id for offstage voices).
// Keep these out of the chapter hashes so styling never resets a checkpoint.
const affiliations = {
  kei:'勇者小队', arisu:'游戏开发部', t:'夏莱', team:'勇者小队',
  arona:'什亭之匣', plana:'什亭之匣', pair:'什亭之匣',
  rio:'研讨会', himari:'千年科学学园', momoi:'游戏开发部', midori:'游戏开发部'
};

module.exports = {
  data:{
    blocked:false, ready:false, done:false, line:'', full:false, auto:false, panel:'',
    clean:false, canSkip:false, showArt:true, choices:[], textSizes:[15,17,20],
    controlsTop:0, controlsRight:106
  },
  onLoad(query) {
    const state = this.openingState || activity.dashboard();
    if (!state.canEnter && !state.canArchive) return ui.root(state);
    this.chapterId = query.id;
    this.replay = query.replay === '1';
    this.bundle = activity.openChapter(this.chapterId, this.replay);
    if (!this.bundle) { this.setData({ blocked:true }); return; }
    this.answers = this.bundle.answers;
    this.storyPath = storyRoute(this.bundle.frames, this.answers);
    this.index = Math.min(this.bundle.index, this.storyPath.frames.length - 1);
    this.known = Math.min(this.bundle.furthest, this.storyPath.frames.length - 1);
    this.settings = this.bundle.settings;
    this.updateControls();
    const chapter = this.bundle.meta;
    const part = chapter.no === '序' ? '序章' : /^\d+$/.test(chapter.no) ? '第 ' + chapter.no + ' 幕' : '结局 ' + chapter.no;
    this.setData({ ready:true, chapter, heading:part + '　' + chapter.title, settings:this.settings });
  },
  onResize(event) { this.updateControls(event?.size || event); },
  updateControls(size) {
    const info = wx.getWindowInfo?.() || wx.getSystemInfoSync?.();
    if (!info) return;
    this.screen = {...info,...size};
    const rect = wx.getMenuButtonBoundingClientRect?.();
    const width = this.screen.windowWidth;
    const valid = rect && rect.left > width / 2 && rect.right <= width && rect.height > 0;
    this.setData({
      crop:cropFor(this.data.frame,this.screen,this.settings?.textSize,this.data.clean),
      controlsTop:valid ? Math.max(0, rect.top + rect.height / 2 - 22) : info.statusBarHeight || 0,
      controlsRight:valid ? width - rect.left + 10 : width - (info.safeArea?.right ?? width) + 106
    });
  },
  onShow() {
    if (!this.bundle) return;
    const state = this.openingState || activity.dashboard();
    if (!state.canEnter && !state.canArchive) {
      this.stopTimers();
      this.pauseAudio();
      return ui.root(state);
    }
    if (!this.openingState && !activity.openChapter(this.chapterId, this.replay)) {
      this.stopTimers();
      this.pauseAudio();
      this.setData({ blocked:true, ready:false });
      return;
    }
    if (!this.data.done) {
      this.renderFrame(this.rendered);
      this.audioFrame(false);
    }
  },
  onHide() {
    if (!this.bundle || this.data.blocked) return;
    this.save();
    this.stopTimers();
    this.pauseAudio();
    this.setData({ auto:false, clean:false, crop:cropFor(this.data.frame,this.screen,this.settings.textSize) });
  },
  onUnload() {
    if (this.bundle && !this.data.blocked) this.save();
    this.stopTimers();
    if (this.music) this.music.destroy();
    if (this.effect) this.effect.destroy();
  },
  save() {
    const result = activity.saveProgress(this.chapterId, this.bundle.revision, this.index, this.data.done, this.replay, this.answers);
    const saveError = result.status === 'ok' ? '' : (result.message || '进度未能保存，请返回后重新打开章节。');
    if (saveError !== this.data.saveError) this.setData({ saveError });
  },
  renderFrame(resume = false) {
    this.stopTimers();
    const frame = this.storyPath.frames[this.index];
    const menu = this.index === this.storyPath.frames.length - 1 && this.storyPath.pending;
    const animate = !resume && !this.settings.reducedMotion && frame.transition;
    this.rendered = true;
    this.chars = Array.from(frame.text);
    this.known = Math.max(this.index, this.known);
    this.setData({
      index:this.index, total:this.storyPath.total, frame, crop:cropFor(frame,this.screen,this.settings.textSize),
      affiliation:affiliations[frame.actor] || '', line:'', full:false,
      choices:menu ? menu.labels : [], canSkip:!menu && this.known > this.index, mediaError:false,
      transition:animate ? frame.transition : '', auto:menu ? false : this.data.auto
    });
    if (resume || menu || this.settings.reducedMotion) return this.revealLine();
    let offset = 0;
    this.typeTimer = setInterval(() => {
      offset++;
      if (offset >= this.chars.length) return this.revealLine();
      this.setData({ line:this.chars.slice(0,offset).join('') });
    }, this.settings.textSpeed);
  },
  revealLine() {
    clearInterval(this.typeTimer);
    this.setData({ line:this.storyPath.frames[this.index].text, full:true });
    this.scheduleAuto();
  },
  stageTap() {
    if (this.data.clean) this.toggleClean();
    else this.advance();
  },
  toggleClean() {
    if ((this.data.panel && this.data.panel !== 'menu') || this.data.done) return;
    this.stopTimers();
    const clean = !this.data.clean;
    this.setData({ panel:'', clean, auto:false, crop:cropFor(this.data.frame,this.screen,this.settings.textSize,clean) });
    this.revealLine();
  },
  advance() {
    if (!this.bundle || this.data.done || this.data.blocked || this.data.panel || this.data.clean || this.data.choices.length) return;
    this.armAudio();
    if (!this.data.full) return this.revealLine();
    if (this.index === this.storyPath.frames.length - 1) {
      this.stopTimers();
      this.pauseAudio();
      this.setData({ done:true, auto:false });
      this.save();
      const state = activity.dashboard();
      const index = state.chapters.findIndex(item => item.id === this.chapterId);
      const next = index >= 0 && state.chapters[index + 1];
      this.setData({
        next:next && next.allowed ? next : null,
        explore:!!(next && !next.ending && !next.allowed && state.canEnter)
      });
      return;
    }
    this.move(this.index + 1);
  },
  continueStory() {
    if (!this.data.done) return;
    const state = activity.dashboard();
    if (this.data.explore && state.canEnter) return ui.tab('/pages/scan/scan');
    const next = state.chapters.find(item => item.id === this.data.next?.id);
    if (!next?.allowed) return ui.back();
    if (this.embedded) {
      this.triggerEvent('chapter', {id:next.id, replay:next.complete ? '1' : '0'});
      return;
    }
    wx.redirectTo({ url:'/pages/player/index?id=' + encodeURIComponent(next.id) + (next.complete ? '&replay=1' : '') });
  },
  choose(event) {
    const option = Number(event.currentTarget.dataset.index);
    if (!this.data.choices[option] || this.data.panel || this.data.clean || !this.storyPath.pending) return;
    this.armAudio();
    this.answers[this.storyPath.pending.key] = option;
    this.storyPath = storyRoute(this.bundle.frames, this.answers);
    this.move(this.index + 1);
  },
  move(index) {
    this.index = index;
    this.renderFrame();
    this.save();
    this.audioFrame(true);
  },
  skipRead() {
    if (!this.data.canSkip || (this.data.panel && this.data.panel !== 'menu') || this.data.done || this.data.clean) return;
    this.setData({ panel:'' });
    this.armAudio();
    this.move(Math.min(this.known + 1, this.storyPath.frames.length - 1));
  },
  stopTimers() { clearInterval(this.typeTimer); clearTimeout(this.autoTimer); },
  scheduleAuto() {
    clearTimeout(this.autoTimer);
    if (this.data.auto && this.data.full && !this.data.panel && !this.data.done && !this.data.choices.length) {
      this.autoTimer = setTimeout(() => this.advance(), Math.max(1700, this.chars.length * 115));
    }
  },
  toggleAuto() {
    if (this.data.choices.length || (this.data.panel && this.data.panel !== 'menu') || this.data.done || this.data.clean) return;
    this.armAudio();
    this.setData({ auto:!this.data.auto, panel:'' });
    this.scheduleAuto();
  },
  openPanel(event) {
    const panel = event.currentTarget.dataset.panel;
    if (this.data.done || this.data.clean || (this.data.panel && this.data.panel !== 'menu')) return;
    if (this.data.panel === panel) return this.closePanel();
    this.revealLine();
    clearTimeout(this.autoTimer);
    const backlog = panel === 'backlog' ? this.storyPath.frames.slice(0,this.index + 1).map((item,index) => ({
      id:'line-' + index, speaker:item.speaker, color:item.color, text:item.text, answer:item.answer || ''
    })) : [];
    this.setData({ panel, backlog, lastLine:'line-' + this.index });
  },
  seek(event) {
    const index = Number(event.currentTarget.dataset.index);
    if (this.data.panel !== 'backlog' || !Number.isInteger(index) || index < 0 || index > this.index) return;
    this.setData({ panel:'', auto:false, backlog:[] });
    this.index = index;
    this.renderFrame(true);
    this.save();
    this.audioFrame(false);
  },
  closePanel() { this.setData({ panel:'', backlog:[] }); this.scheduleAuto(); },
  mediaFailed() { this.setData({ mediaError:true }); },
  retryArt() {
    this.setData({ showArt:false, mediaError:false }, () => this.setData({ showArt:true }));
  },
  noop() {},
  sound(event) {
    this.changeSettings({ sound:event.detail.value });
    if (this.settings.sound) {
      this.setData({ audioError:false });
      if (this.audioArmed) this.audioFrame(false);
      else this.armAudio();
    } else this.pauseAudio();
  },
  motion(event) { this.changeSettings({ reducedMotion:event.detail.value }); },
  volume(event) { this.changeSettings({ volume:event.detail.value }); this.audioFrame(false); },
  speed(event) { this.changeSettings({ textSpeed:event.detail.value }); },
  resizeText(event) {
    const textSize = Number(event.currentTarget.dataset.size);
    if (this.data.textSizes.includes(textSize)) this.changeSettings({ textSize });
  },
  changeSettings(patch) {
    const result = activity.updateSettings(patch);
    if (result.status === 'ok') {
      this.settings = result.settings;
      if (this.embedded && 'reducedMotion' in patch) ui.updateMotion(result.settings.reducedMotion);
      this.setData({ settings:this.settings, crop:cropFor(this.data.frame,this.screen,this.settings.textSize) });
    } else wx.showToast({ title:result.title, icon:'none' });
  },
  armAudio() {
    if (!this.settings.sound || this.audioArmed) return;
    this.audioArmed = true;
    const newAudio = () => {
      const context = wx.createInnerAudioContext();
      context.onError(() => this.setData({ audioError:true }));
      return context;
    };
    this.music = this.music || newAudio();
    this.effect = this.effect || newAudio();
    this.music.loop = true;
    this.audioFrame(true);
  },
  audioFrame(playEffect) {
    if (!this.audioArmed || !this.settings.sound) return;
    const { music, effect } = this.storyPath.frames[this.index];
    this.music.volume = this.settings.volume / 100;
    this.effect.volume = this.settings.volume / 100;
    if (music) {
      if (this.track !== music) { this.music.src = music; this.track = music; }
      if (this.music.paused) this.music.play();
    } else {
      this.music.stop();
      this.track = '';
    }
    if (playEffect && effect) {
      this.effect.stop();
      this.effect.src = effect;
      this.effect.play();
    }
  },
  pauseAudio() {
    if (this.music) this.music.pause();
    if (this.effect) this.effect.stop();
  },
  back:ui.back
};
