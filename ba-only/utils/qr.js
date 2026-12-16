/**
 * 轻量二维码编码器（无依赖）
 * 支持：Byte 模式、纠错等级 M、版本 1~6（最多 86 字节）
 * 输出：{ size, modules }  modules[y][x] === 1 表示深色模块
 * 算法参照 ISO/IEC 18004，绘图时请自行留 4 模块静区。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.QRCode = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // [块数, 每块总码字, 每块数据码字]
  var RS_TABLE = {
    1: [[1, 26, 16]],
    2: [[1, 44, 28]],
    3: [[1, 70, 44]],
    4: [[2, 50, 32]],
    5: [[2, 67, 43]],
    6: [[4, 43, 27]]
  };

  // ---------------- GF(256) ----------------
  var EXP = new Array(512);
  var LOG = new Array(256);
  (function () {
    var x = 1;
    for (var i = 0; i < 255; i++) {
      EXP[i] = x;
      LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (var j = 255; j < 512; j++) EXP[j] = EXP[j - 255];
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return EXP[LOG[a] + LOG[b]];
  }

  function generatorPoly(n) {
    var g = [1];
    for (var i = 0; i < n; i++) {
      var next = new Array(g.length + 1);
      for (var k = 0; k < next.length; k++) next[k] = 0;
      for (var j = 0; j < g.length; j++) {
        next[j] ^= g[j];
        next[j + 1] ^= gfMul(g[j], EXP[i]);
      }
      g = next;
    }
    return g;
  }

  function rsRemainder(data, eccLen) {
    var gen = generatorPoly(eccLen);
    var res = new Array(eccLen);
    for (var i = 0; i < eccLen; i++) res[i] = 0;
    for (var d = 0; d < data.length; d++) {
      var factor = data[d] ^ res[0];
      res.shift();
      res.push(0);
      if (factor !== 0) {
        for (var j = 0; j < eccLen; j++) res[j] ^= gfMul(gen[j + 1], factor);
      }
    }
    return res;
  }

  // ---------------- 数据编码 ----------------
  function utf8Bytes(str) {
    var out = [];
    for (var i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      if (c < 0x80) {
        out.push(c);
      } else if (c < 0x800) {
        out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
      } else if (c >= 0xd800 && c <= 0xdbff) {
        var c2 = str.charCodeAt(++i);
        var cp = 0x10000 + ((c - 0xd800) << 10) + (c2 - 0xdc00);
        out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
      } else {
        out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
      }
    }
    return out;
  }

  function dataCapacity(ver) {
    var groups = RS_TABLE[ver];
    var total = 0;
    for (var i = 0; i < groups.length; i++) total += groups[i][0] * groups[i][2];
    return total;
  }

  function pickVersion(byteLen) {
    for (var v = 1; v <= 6; v++) {
      // 4bit 模式 + 8bit 长度 + 数据
      if (byteLen + 2 <= dataCapacity(v)) return v;
    }
    return -1;
  }

  function BitBuffer() {
    this.bits = [];
  }
  BitBuffer.prototype.put = function (value, length) {
    for (var i = length - 1; i >= 0; i--) this.bits.push((value >>> i) & 1);
  };
  BitBuffer.prototype.length = function () {
    return this.bits.length;
  };

  function buildCodewords(ver, bytes) {
    var cap = dataCapacity(ver);
    var buf = new BitBuffer();
    buf.put(4, 4); // Byte 模式
    buf.put(bytes.length, 8); // 版本 1~9 为 8bit
    for (var i = 0; i < bytes.length; i++) buf.put(bytes[i], 8);
    var totalBits = cap * 8;
    var remain = totalBits - buf.length();
    if (remain > 4) remain = 4;
    for (var t = 0; t < remain; t++) buf.bits.push(0);
    while (buf.length() % 8 !== 0) buf.bits.push(0);
    var words = [];
    for (var b = 0; b < buf.length(); b += 8) {
      var w = 0;
      for (var k = 0; k < 8; k++) w = (w << 1) | buf.bits[b + k];
      words.push(w);
    }
    var pads = [0xec, 0x11];
    var p = 0;
    while (words.length < cap) {
      words.push(pads[p % 2]);
      p++;
    }
    return words;
  }

  function interleave(ver, words) {
    var groups = RS_TABLE[ver];
    var blocks = [];
    var offset = 0;
    for (var g = 0; g < groups.length; g++) {
      var count = groups[g][0];
      var total = groups[g][1];
      var dc = groups[g][2];
      var ecc = total - dc;
      for (var n = 0; n < count; n++) {
        var data = words.slice(offset, offset + dc);
        offset += dc;
        blocks.push({ data: data, ec: rsRemainder(data, ecc), ecc: ecc });
      }
    }
    var maxData = 0;
    for (var i = 0; i < blocks.length; i++) maxData = Math.max(maxData, blocks[i].data.length);
    var out = [];
    for (var j = 0; j < maxData; j++) {
      for (var k = 0; k < blocks.length; k++) {
        if (j < blocks[k].data.length) out.push(blocks[k].data[j]);
      }
    }
    var eccLen = blocks[0].ecc;
    for (var m = 0; m < eccLen; m++) {
      for (var q = 0; q < blocks.length; q++) out.push(blocks[q].ec[m]);
    }
    return out;
  }

  // ---------------- 矩阵 ----------------
  function makeMatrix(ver) {
    var size = ver * 4 + 17;
    var m = [];
    var res = [];
    for (var y = 0; y < size; y++) {
      m.push(new Array(size));
      res.push(new Array(size));
      for (var x = 0; x < size; x++) {
        m[y][x] = 0;
        res[y][x] = false;
      }
    }
    return { size: size, m: m, res: res, ver: ver };
  }

  function setFunc(mat, x, y, dark) {
    mat.m[y][x] = dark ? 1 : 0;
    mat.res[y][x] = true;
  }

  function placeFinder(mat, ox, oy) {
    for (var dy = -1; dy <= 7; dy++) {
      for (var dx = -1; dx <= 7; dx++) {
        var x = ox + dx;
        var y = oy + dy;
        if (x < 0 || y < 0 || x >= mat.size || y >= mat.size) continue;
        var dark =
          (dx >= 0 && dx <= 6 && (dy === 0 || dy === 6)) ||
          (dy >= 0 && dy <= 6 && (dx === 0 || dx === 6)) ||
          (dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4);
        setFunc(mat, x, y, dark);
      }
    }
  }

  function placeFunctionPatterns(mat) {
    var size = mat.size;
    placeFinder(mat, 0, 0);
    placeFinder(mat, size - 7, 0);
    placeFinder(mat, 0, size - 7);
    // 定位图案（timing）
    for (var i = 8; i < size - 8; i++) {
      var dark = i % 2 === 0;
      setFunc(mat, i, 6, dark);
      setFunc(mat, 6, i, dark);
    }
    // 校正图案（版本 >= 2，单块位于右下）
    if (mat.ver >= 2) {
      var c = size - 7;
      for (var dy = -2; dy <= 2; dy++) {
        for (var dx = -2; dx <= 2; dx++) {
          var d = Math.max(Math.abs(dx), Math.abs(dy));
          setFunc(mat, c + dx, c + dy, d !== 1);
        }
      }
    }
    // 固定深色模块
    setFunc(mat, 8, size - 8, true);
    // 预留格式信息区
    for (var k = 0; k < 9; k++) {
      if (!mat.res[8][k]) setFunc(mat, k, 8, false);
      if (!mat.res[k][8]) setFunc(mat, 8, k, false);
    }
    for (var n = 0; n < 8; n++) {
      if (!mat.res[8][size - 1 - n]) setFunc(mat, size - 1 - n, 8, false);
      if (!mat.res[size - 1 - n][8]) setFunc(mat, 8, size - 1 - n, false);
    }
  }

  function placeData(mat, words) {
    var size = mat.size;
    var totalBits = words.length * 8;
    var bitIdx = 0;
    var inc = -1;
    var row = size - 1;
    for (var col = size - 1; col > 0; col -= 2) {
      if (col === 6) col--;
      while (true) {
        for (var c = 0; c < 2; c++) {
          if (!mat.res[row][col - c]) {
            var dark = 0;
            if (bitIdx < totalBits) {
              dark = (words[bitIdx >> 3] >>> (7 - (bitIdx & 7))) & 1;
            }
            mat.m[row][col - c] = dark;
            mat.res[row][col - c] = true;
            bitIdx++;
          }
        }
        row += inc;
        if (row < 0 || row >= size) {
          row -= inc;
          inc = -inc;
          break;
        }
      }
    }
  }

  var MASKS = [
    function (i, j) { return (i + j) % 2 === 0; },
    function (i, j) { return i % 2 === 0; },
    function (i, j) { return j % 3 === 0; },
    function (i, j) { return (i + j) % 3 === 0; },
    function (i, j) { return (Math.floor(i / 2) + Math.floor(j / 3)) % 2 === 0; },
    function (i, j) { return ((i * j) % 2) + ((i * j) % 3) === 0; },
    function (i, j) { return (((i * j) % 2) + ((i * j) % 3)) % 2 === 0; },
    function (i, j) { return (((i * j) % 3) + ((i + j) % 2)) % 2 === 0; }
  ];

  function applyMask(mat, maskIdx) {
    var fn = MASKS[maskIdx];
    for (var y = 0; y < mat.size; y++) {
      for (var x = 0; x < mat.size; x++) {
        if (!mat.reservedOnly[y][x] && fn(y, x)) mat.m[y][x] ^= 1;
      }
    }
  }

  function penalty(m) {
    var size = m.length;
    var score = 0;
    // N1 连续同色
    for (var y = 0; y < size; y++) {
      var run = 1;
      for (var x = 1; x < size; x++) {
        if (m[y][x] === m[y][x - 1]) {
          run++;
        } else {
          if (run >= 5) score += 3 + (run - 5);
          run = 1;
        }
      }
      if (run >= 5) score += 3 + (run - 5);
    }
    for (var x2 = 0; x2 < size; x2++) {
      var run2 = 1;
      for (var y2 = 1; y2 < size; y2++) {
        if (m[y2][x2] === m[y2 - 1][x2]) {
          run2++;
        } else {
          if (run2 >= 5) score += 3 + (run2 - 5);
          run2 = 1;
        }
      }
      if (run2 >= 5) score += 3 + (run2 - 5);
    }
    // N2 2x2 同色
    for (var a = 0; a < size - 1; a++) {
      for (var b = 0; b < size - 1; b++) {
        var v = m[a][b];
        if (v === m[a][b + 1] && v === m[a + 1][b] && v === m[a + 1][b + 1]) score += 3;
      }
    }
    // N3 类似定位图案
    var p1 = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0];
    var p2 = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1];
    function match(arr, i, pat) {
      for (var k = 0; k < pat.length; k++) {
        if (arr[i + k] !== pat[k]) return false;
      }
      return true;
    }
    for (var r = 0; r < size; r++) {
      for (var c = 0; c <= size - 11; c++) {
        var rowArr = m[r];
        if (match(rowArr, c, p1) || match(rowArr, c, p2)) score += 40;
        var colArr = [];
        for (var t = 0; t < 11; t++) colArr.push(m[c + t][r]);
        if (match(colArr, 0, p1) || match(colArr, 0, p2)) score += 40;
      }
    }
    // N4 深色比例
    var dark = 0;
    for (var yy = 0; yy < size; yy++) {
      for (var xx = 0; xx < size; xx++) dark += m[yy][xx];
    }
    var ratio = (dark * 100) / (size * size);
    score += Math.floor(Math.abs(ratio - 50) / 5) * 10;
    return score;
  }

  function bchFormat(data) {
    var d = data << 10;
    while (bitLen(d) - bitLen(0x537) >= 0) {
      d ^= 0x537 << (bitLen(d) - bitLen(0x537));
    }
    return ((data << 10) | d) ^ 0x5412;
  }

  function bitLen(v) {
    var n = 0;
    while (v !== 0) {
      n++;
      v >>>= 1;
    }
    return n;
  }

  function embedFormat(mat, maskIdx) {
    // 纠错等级 M 的编码为 0
    var bits = bchFormat((0 << 3) | maskIdx);
    var size = mat.size;
    for (var i = 0; i < 15; i++) {
      var bit = (bits >> i) & 1;
      // 左上竖向
      if (i < 6) mat.m[i][8] = bit;
      else if (i < 8) mat.m[i + 1][8] = bit;
      else mat.m[size - 15 + i][8] = bit;
      // 上横向
      if (i < 8) mat.m[8][size - 1 - i] = bit;
      else if (i === 8) mat.m[8][7] = bit;
      else mat.m[8][15 - i - 1] = bit;
    }
    mat.m[size - 8][8] = 1;
  }

  function clone(mat) {
    var size = mat.size;
    var m = [];
    var res = [];
    for (var y = 0; y < size; y++) {
      m.push(mat.m[y].slice());
      res.push(mat.res[y].slice());
    }
    return { size: size, m: m, res: res, ver: mat.ver, reservedOnly: mat.reservedOnly };
  }

  function create(text) {
    var bytes = utf8Bytes(String(text));
    var ver = pickVersion(bytes.length);
    if (ver < 0) throw new Error('内容过长，无法编码');

    var words = interleave(ver, buildCodewords(ver, bytes));

    var base = makeMatrix(ver);
    placeFunctionPatterns(base);
    // 记录功能图案位置（mask 时不处理）
    var reservedOnly = [];
    for (var y = 0; y < base.size; y++) {
      reservedOnly.push(base.res[y].slice());
    }
    base.reservedOnly = reservedOnly;
    placeData(base, words);

    var best = null;
    var bestScore = Infinity;
    for (var mask = 0; mask < 8; mask++) {
      var cand = clone(base);
      applyMask(cand, mask);
      embedFormat(cand, mask);
      var score = penalty(cand.m);
      if (score < bestScore) {
        bestScore = score;
        best = cand;
      }
    }
    return { size: best.size, modules: best.m, version: ver, mask: bestScore === Infinity ? 0 : undefined };
  }

  return {
    create: create,
    _internals: { generatorPoly: generatorPoly, rsRemainder: rsRemainder, bchFormat: bchFormat, utf8Bytes: utf8Bytes }
  };
});
