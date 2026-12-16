/**
 * 打卡二维码的编解码与校验
 *
 * 二维码内容格式：  BA4:CK:<CODE>:<SIG>
 *   CODE  6 位（去掉了 0/O/1/I 等易混字符），工作人员生成时随机
 *   SIG   6 位校验位，由内置密钥派生，防止随手编造的二维码被计入
 *
 * 注意：这是纯前端校验，密钥随小程序包分发，属于「防误扫」而非严格防伪。
 */
var crypto = require('./crypto');

var ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; // 32 个，去掉 0 O 1 I
var SECRET = 'BA-ONLY-4.0-2027-01-16';
var PREFIX = 'BA4';
var KIND = 'CK';
var CODE_LEN = 6;
var SIG_LEN = 6;

function base32(num, len) {
  var out = '';
  for (var i = 0; i < len; i++) {
    out += ALPHABET.charAt(num & 31);
    num = num >>> 5;
  }
  return out;
}

function sigOf(code) {
  return base32(crypto.fnv1a(SECRET + '|' + code), SIG_LEN);
}

function randomCode(len) {
  len = len || CODE_LEN;
  var out = '';
  for (var i = 0; i < len; i++) {
    out += ALPHABET.charAt(Math.floor(Math.random() * ALPHABET.length));
  }
  return out;
}

function buildPayload(code) {
  return PREFIX + ':' + KIND + ':' + code + ':' + sigOf(code);
}

/**
 * 解析扫码结果
 * @return {{ok:boolean, code?:string, reason?:string}}
 */
function parse(text) {
  if (!text || typeof text !== 'string') {
    return { ok: false, reason: 'empty' };
  }
  var raw = text.trim();
  var m = /^BA4:CK:([2-9A-HJ-NP-Z]{4,8}):([2-9A-HJ-NP-Z]{6})$/.exec(raw);
  if (!m) {
    // 允许工作人员只贴 CODE（开发者工具里可复制），自动补全校验位
    if (/^[2-9A-HJ-NP-Z]{6}$/.test(raw)) {
      return { ok: true, code: raw, normalized: buildPayload(raw) };
    }
    return { ok: false, reason: 'format' };
  }
  var code = m[1];
  if (m[2] !== sigOf(code)) {
    return { ok: false, reason: 'signature' };
  }
  return { ok: true, code: code, normalized: raw };
}

module.exports = {
  ALPHABET: ALPHABET,
  CODE_LEN: CODE_LEN,
  randomCode: randomCode,
  sigOf: sigOf,
  buildPayload: buildPayload,
  parse: parse
};
