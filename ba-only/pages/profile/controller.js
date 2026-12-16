const ui = require('../../utils/presentation');
const activity = require('../../utils/activity');
const labels = { qq:'QQ', bili:'哔哩哔哩', douyin:'抖音', x:'X', xhs:'小红书' };
module.exports = {
  data:{ avatar:'', name:'', signature:'', socials:[], savingPhoto:false },
  snapshot:activity.account,
  initial(state) {
    const profile = state.profile || {};
    return {
      avatar:state.avatar, name:profile.name || '', signature:profile.signature || '',
      socials:Object.keys(labels).map(id => ({ id, label:labels[id], value:profile.socials?.[id] || '' }))
    };
  },
  focusField(event) { this.setData({ focused:event.currentTarget.dataset.field }); },
  blurField(event) {
    if (this.data.focused === event.currentTarget.dataset.field) this.setData({ focused:'' });
  },
  input(event) {
    const key = event.currentTarget.dataset.field;
    this.setData({ [key]:event.detail.value });
  },
  editSocial(event) {
    const index = event.currentTarget.dataset.index;
    const socials = this.data.socials.map((item, i) => i === index ? { ...item, value:event.detail.value } : item);
    this.setData({ socials });
  },
  chooseAvatar() {
    if (this.data.savingPhoto) return;
    wx.chooseMedia({
      count:1, mediaType:['image'], sourceType:['album','camera'],
      success: response => {
        const file = response.tempFiles[0]?.tempFilePath;
        if (!file) return;
        this.setData({ savingPhoto:true });
        wx.getFileSystemManager().saveFile({
          tempFilePath:file,
          success: result => this.setData({ avatar:result.savedFilePath }),
          fail: () => wx.showToast({ title:'头像保存失败，请重试', icon:'none' }),
          complete: () => this.setData({ savingPhoto:false })
        });
      }
    });
  },
  save() {
    if (this.data.savingPhoto) return;
    const { avatar, name, signature, socials } = this.data;
    if (!name.trim()) {
      wx.showToast({ title:'请填写昵称', icon:'none' });
      return;
    }
    const socialValues = {};
    socials.forEach(item => { socialValues[item.id] = item.value.trim(); });
    const result = activity.saveProfile({ avatar, name, signature, socials:socialValues });
    if (result.status === 'ok') ui.back();
    else wx.showToast({ title:result.title, icon:'none' });
  }
};
