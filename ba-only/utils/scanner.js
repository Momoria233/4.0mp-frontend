function scan(callback) {
  wx.scanCode({
    onlyFromCamera: false,
    scanType: ['qrCode'],
    success: result => callback({ value: (result.result || '').trim() }),
    fail: error => callback(/cancel/i.test(error.errMsg || '') ? { cancelled: true } : { failed: true })
  });
}
module.exports = { scan };
