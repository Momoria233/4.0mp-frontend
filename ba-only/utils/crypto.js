/**
 * 极简哈希工具（无需 crypto 原生模块）
 * 用于：打卡校验位、开发者口令校验。属于混淆级别，不用于安全加密。
 */
function fnv1a(str) {
  var h = 0x811c9dc5;
  for (var i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    // h *= 16777619（拆成移位，避免浮点精度丢失）
    h = (h + (h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24)) >>> 0;
  }
  return h >>> 0;
}

function hex(n, pad) {
  var s = (n >>> 0).toString(16);
  while (s.length < (pad || 8)) s = '0' + s;
  return s;
}

function digest(str) {
  var a = fnv1a(str);
  var b = fnv1a(str + '#2');
  return hex(a) + hex(b);
}

module.exports = {
  fnv1a: fnv1a,
  digest: digest
};
