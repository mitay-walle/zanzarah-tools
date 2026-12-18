"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __esm = (fn, res) => function __init() {
  return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
};
var __commonJS = (cb, mod) => function __require() {
  return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// ../../zanzarah-modding-tools/compiler/fairy-ids.cjs
var require_fairy_ids = __commonJS({
  "../../zanzarah-modding-tools/compiler/fairy-ids.cjs"(exports2, module2) {
    "use strict";
    function planFairies2(base, mods, previous) {
      return planNumbers(base, mods, previous, 1, 0);
    }
    function planNumbers(base, mods, previous = { version: 1, records: [] }, db, start) {
      const kind = db === 4 ? "item" : "fairy";
      if (previous.version !== 1 || !Array.isArray(previous.records)) throw Error("Unknown " + kind + " mapping");
      const used = /* @__PURE__ */ new Set(), owners = /* @__PURE__ */ new Map(), vanilla = /* @__PURE__ */ new Set();
      const valid = (uid) => typeof uid === "string" && /^[0-9A-F]{8}$/.test(uid);
      for (const [uid, row] of Object.entries(base)) {
        vanilla.add(uid.toUpperCase());
        used.add(row.cardId >>> 16);
      }
      function reserve({ modId, uid, number }) {
        if (typeof modId !== "string" || !modId.trim() || !valid(uid) || !Number.isInteger(number) || number < 0 || number >= 65536)
          throw Error("Invalid reservation");
        if (vanilla.has(uid) || owners.has(uid) || used.has(number)) throw Error("Conflicting reservation " + uid);
        owners.set(uid, { modId, uid, number });
        used.add(number);
      }
      previous.records.forEach(reserve);
      const result = structuredClone(mods), pending = /* @__PURE__ */ new Map();
      for (const { modId, database } of result) {
        for (const row of database?.add ?? []) {
          if (row.db !== db) continue;
          const uid = row.uid;
          if (!valid(uid) || vanilla.has(uid) || pending.has(uid)) throw Error("Invalid or duplicate " + kind + " " + uid);
          if (owners.has(uid) && owners.get(uid).modId !== modId) throw Error(kind + " owner changed " + uid);
          pending.set(uid, { row, modId });
        }
      }
      let next = start;
      for (const uid of [...pending.keys()].sort()) {
        const { row, modId } = pending.get(uid);
        if (!owners.has(uid)) {
          while (used.has(next)) next++;
          reserve({ modId, uid, number: next });
        }
        row.values.cardId = owners.get(uid).number * 65536 + (db === 1 ? 512 : 0);
      }
      return { mods: result, mapping: { version: 1, records: [...owners.values()].sort((a, b) => a.number - b.number) } };
    }
    module2.exports = { planFairies: planFairies2, planNumbers };
  }
});

// ../../zanzarah-modding-tools/node_modules/pngjs/lib/chunkstream.js
var require_chunkstream = __commonJS({
  "../../zanzarah-modding-tools/node_modules/pngjs/lib/chunkstream.js"(exports2, module2) {
    "use strict";
    var util = require("util");
    var Stream = require("stream");
    var ChunkStream = module2.exports = function() {
      Stream.call(this);
      this._buffers = [];
      this._buffered = 0;
      this._reads = [];
      this._paused = false;
      this._encoding = "utf8";
      this.writable = true;
    };
    util.inherits(ChunkStream, Stream);
    ChunkStream.prototype.read = function(length, callback) {
      this._reads.push({
        length: Math.abs(length),
        // if length < 0 then at most this length
        allowLess: length < 0,
        func: callback
      });
      process.nextTick(
        function() {
          this._process();
          if (this._paused && this._reads && this._reads.length > 0) {
            this._paused = false;
            this.emit("drain");
          }
        }.bind(this)
      );
    };
    ChunkStream.prototype.write = function(data, encoding) {
      if (!this.writable) {
        this.emit("error", new Error("Stream not writable"));
        return false;
      }
      let dataBuffer;
      if (Buffer.isBuffer(data)) {
        dataBuffer = data;
      } else {
        dataBuffer = Buffer.from(data, encoding || this._encoding);
      }
      this._buffers.push(dataBuffer);
      this._buffered += dataBuffer.length;
      this._process();
      if (this._reads && this._reads.length === 0) {
        this._paused = true;
      }
      return this.writable && !this._paused;
    };
    ChunkStream.prototype.end = function(data, encoding) {
      if (data) {
        this.write(data, encoding);
      }
      this.writable = false;
      if (!this._buffers) {
        return;
      }
      if (this._buffers.length === 0) {
        this._end();
      } else {
        this._buffers.push(null);
        this._process();
      }
    };
    ChunkStream.prototype.destroySoon = ChunkStream.prototype.end;
    ChunkStream.prototype._end = function() {
      if (this._reads.length > 0) {
        this.emit("error", new Error("Unexpected end of input"));
      }
      this.destroy();
    };
    ChunkStream.prototype.destroy = function() {
      if (!this._buffers) {
        return;
      }
      this.writable = false;
      this._reads = null;
      this._buffers = null;
      this.emit("close");
    };
    ChunkStream.prototype._processReadAllowingLess = function(read2) {
      this._reads.shift();
      let smallerBuf = this._buffers[0];
      if (smallerBuf.length > read2.length) {
        this._buffered -= read2.length;
        this._buffers[0] = smallerBuf.slice(read2.length);
        read2.func.call(this, smallerBuf.slice(0, read2.length));
      } else {
        this._buffered -= smallerBuf.length;
        this._buffers.shift();
        read2.func.call(this, smallerBuf);
      }
    };
    ChunkStream.prototype._processRead = function(read2) {
      this._reads.shift();
      let pos = 0;
      let count = 0;
      let data = Buffer.alloc(read2.length);
      while (pos < read2.length) {
        let buf = this._buffers[count++];
        let len = Math.min(buf.length, read2.length - pos);
        buf.copy(data, pos, 0, len);
        pos += len;
        if (len !== buf.length) {
          this._buffers[--count] = buf.slice(len);
        }
      }
      if (count > 0) {
        this._buffers.splice(0, count);
      }
      this._buffered -= read2.length;
      read2.func.call(this, data);
    };
    ChunkStream.prototype._process = function() {
      try {
        while (this._buffered > 0 && this._reads && this._reads.length > 0) {
          let read2 = this._reads[0];
          if (read2.allowLess) {
            this._processReadAllowingLess(read2);
          } else if (this._buffered >= read2.length) {
            this._processRead(read2);
          } else {
            break;
          }
        }
        if (this._buffers && !this.writable) {
          this._end();
        }
      } catch (ex) {
        this.emit("error", ex);
      }
    };
  }
});

// ../../zanzarah-modding-tools/node_modules/pngjs/lib/interlace.js
var require_interlace = __commonJS({
  "../../zanzarah-modding-tools/node_modules/pngjs/lib/interlace.js"(exports2) {
    "use strict";
    var imagePasses = [
      {
        // pass 1 - 1px
        x: [0],
        y: [0]
      },
      {
        // pass 2 - 1px
        x: [4],
        y: [0]
      },
      {
        // pass 3 - 2px
        x: [0, 4],
        y: [4]
      },
      {
        // pass 4 - 4px
        x: [2, 6],
        y: [0, 4]
      },
      {
        // pass 5 - 8px
        x: [0, 2, 4, 6],
        y: [2, 6]
      },
      {
        // pass 6 - 16px
        x: [1, 3, 5, 7],
        y: [0, 2, 4, 6]
      },
      {
        // pass 7 - 32px
        x: [0, 1, 2, 3, 4, 5, 6, 7],
        y: [1, 3, 5, 7]
      }
    ];
    exports2.getImagePasses = function(width, height) {
      let images = [];
      let xLeftOver = width % 8;
      let yLeftOver = height % 8;
      let xRepeats = (width - xLeftOver) / 8;
      let yRepeats = (height - yLeftOver) / 8;
      for (let i = 0; i < imagePasses.length; i++) {
        let pass = imagePasses[i];
        let passWidth = xRepeats * pass.x.length;
        let passHeight = yRepeats * pass.y.length;
        for (let j = 0; j < pass.x.length; j++) {
          if (pass.x[j] < xLeftOver) {
            passWidth++;
          } else {
            break;
          }
        }
        for (let j = 0; j < pass.y.length; j++) {
          if (pass.y[j] < yLeftOver) {
            passHeight++;
          } else {
            break;
          }
        }
        if (passWidth > 0 && passHeight > 0) {
          images.push({ width: passWidth, height: passHeight, index: i });
        }
      }
      return images;
    };
    exports2.getInterlaceIterator = function(width) {
      return function(x, y, pass) {
        let outerXLeftOver = x % imagePasses[pass].x.length;
        let outerX = (x - outerXLeftOver) / imagePasses[pass].x.length * 8 + imagePasses[pass].x[outerXLeftOver];
        let outerYLeftOver = y % imagePasses[pass].y.length;
        let outerY = (y - outerYLeftOver) / imagePasses[pass].y.length * 8 + imagePasses[pass].y[outerYLeftOver];
        return outerX * 4 + outerY * width * 4;
      };
    };
  }
});

// ../../zanzarah-modding-tools/node_modules/pngjs/lib/paeth-predictor.js
var require_paeth_predictor = __commonJS({
  "../../zanzarah-modding-tools/node_modules/pngjs/lib/paeth-predictor.js"(exports2, module2) {
    "use strict";
    module2.exports = function paethPredictor(left, above, upLeft) {
      let paeth = left + above - upLeft;
      let pLeft = Math.abs(paeth - left);
      let pAbove = Math.abs(paeth - above);
      let pUpLeft = Math.abs(paeth - upLeft);
      if (pLeft <= pAbove && pLeft <= pUpLeft) {
        return left;
      }
      if (pAbove <= pUpLeft) {
        return above;
      }
      return upLeft;
    };
  }
});

// ../../zanzarah-modding-tools/node_modules/pngjs/lib/filter-parse.js
var require_filter_parse = __commonJS({
  "../../zanzarah-modding-tools/node_modules/pngjs/lib/filter-parse.js"(exports2, module2) {
    "use strict";
    var interlaceUtils = require_interlace();
    var paethPredictor = require_paeth_predictor();
    function getByteWidth(width, bpp, depth) {
      let byteWidth = width * bpp;
      if (depth !== 8) {
        byteWidth = Math.ceil(byteWidth / (8 / depth));
      }
      return byteWidth;
    }
    var Filter = module2.exports = function(bitmapInfo, dependencies) {
      let width = bitmapInfo.width;
      let height = bitmapInfo.height;
      let interlace = bitmapInfo.interlace;
      let bpp = bitmapInfo.bpp;
      let depth = bitmapInfo.depth;
      this.read = dependencies.read;
      this.write = dependencies.write;
      this.complete = dependencies.complete;
      this._imageIndex = 0;
      this._images = [];
      if (interlace) {
        let passes = interlaceUtils.getImagePasses(width, height);
        for (let i = 0; i < passes.length; i++) {
          this._images.push({
            byteWidth: getByteWidth(passes[i].width, bpp, depth),
            height: passes[i].height,
            lineIndex: 0
          });
        }
      } else {
        this._images.push({
          byteWidth: getByteWidth(width, bpp, depth),
          height,
          lineIndex: 0
        });
      }
      if (depth === 8) {
        this._xComparison = bpp;
      } else if (depth === 16) {
        this._xComparison = bpp * 2;
      } else {
        this._xComparison = 1;
      }
    };
    Filter.prototype.start = function() {
      this.read(
        this._images[this._imageIndex].byteWidth + 1,
        this._reverseFilterLine.bind(this)
      );
    };
    Filter.prototype._unFilterType1 = function(rawData, unfilteredLine, byteWidth) {
      let xComparison = this._xComparison;
      let xBiggerThan = xComparison - 1;
      for (let x = 0; x < byteWidth; x++) {
        let rawByte = rawData[1 + x];
        let f1Left = x > xBiggerThan ? unfilteredLine[x - xComparison] : 0;
        unfilteredLine[x] = rawByte + f1Left;
      }
    };
    Filter.prototype._unFilterType2 = function(rawData, unfilteredLine, byteWidth) {
      let lastLine = this._lastLine;
      for (let x = 0; x < byteWidth; x++) {
        let rawByte = rawData[1 + x];
        let f2Up = lastLine ? lastLine[x] : 0;
        unfilteredLine[x] = rawByte + f2Up;
      }
    };
    Filter.prototype._unFilterType3 = function(rawData, unfilteredLine, byteWidth) {
      let xComparison = this._xComparison;
      let xBiggerThan = xComparison - 1;
      let lastLine = this._lastLine;
      for (let x = 0; x < byteWidth; x++) {
        let rawByte = rawData[1 + x];
        let f3Up = lastLine ? lastLine[x] : 0;
        let f3Left = x > xBiggerThan ? unfilteredLine[x - xComparison] : 0;
        let f3Add = Math.floor((f3Left + f3Up) / 2);
        unfilteredLine[x] = rawByte + f3Add;
      }
    };
    Filter.prototype._unFilterType4 = function(rawData, unfilteredLine, byteWidth) {
      let xComparison = this._xComparison;
      let xBiggerThan = xComparison - 1;
      let lastLine = this._lastLine;
      for (let x = 0; x < byteWidth; x++) {
        let rawByte = rawData[1 + x];
        let f4Up = lastLine ? lastLine[x] : 0;
        let f4Left = x > xBiggerThan ? unfilteredLine[x - xComparison] : 0;
        let f4UpLeft = x > xBiggerThan && lastLine ? lastLine[x - xComparison] : 0;
        let f4Add = paethPredictor(f4Left, f4Up, f4UpLeft);
        unfilteredLine[x] = rawByte + f4Add;
      }
    };
    Filter.prototype._reverseFilterLine = function(rawData) {
      let filter = rawData[0];
      let unfilteredLine;
      let currentImage = this._images[this._imageIndex];
      let byteWidth = currentImage.byteWidth;
      if (filter === 0) {
        unfilteredLine = rawData.slice(1, byteWidth + 1);
      } else {
        unfilteredLine = Buffer.alloc(byteWidth);
        switch (filter) {
          case 1:
            this._unFilterType1(rawData, unfilteredLine, byteWidth);
            break;
          case 2:
            this._unFilterType2(rawData, unfilteredLine, byteWidth);
            break;
          case 3:
            this._unFilterType3(rawData, unfilteredLine, byteWidth);
            break;
          case 4:
            this._unFilterType4(rawData, unfilteredLine, byteWidth);
            break;
          default:
            throw new Error("Unrecognised filter type - " + filter);
        }
      }
      this.write(unfilteredLine);
      currentImage.lineIndex++;
      if (currentImage.lineIndex >= currentImage.height) {
        this._lastLine = null;
        this._imageIndex++;
        currentImage = this._images[this._imageIndex];
      } else {
        this._lastLine = unfilteredLine;
      }
      if (currentImage) {
        this.read(currentImage.byteWidth + 1, this._reverseFilterLine.bind(this));
      } else {
        this._lastLine = null;
        this.complete();
      }
    };
  }
});

// ../../zanzarah-modding-tools/node_modules/pngjs/lib/filter-parse-async.js
var require_filter_parse_async = __commonJS({
  "../../zanzarah-modding-tools/node_modules/pngjs/lib/filter-parse-async.js"(exports2, module2) {
    "use strict";
    var util = require("util");
    var ChunkStream = require_chunkstream();
    var Filter = require_filter_parse();
    var FilterAsync = module2.exports = function(bitmapInfo) {
      ChunkStream.call(this);
      let buffers = [];
      let that = this;
      this._filter = new Filter(bitmapInfo, {
        read: this.read.bind(this),
        write: function(buffer) {
          buffers.push(buffer);
        },
        complete: function() {
          that.emit("complete", Buffer.concat(buffers));
        }
      });
      this._filter.start();
    };
    util.inherits(FilterAsync, ChunkStream);
  }
});

// ../../zanzarah-modding-tools/node_modules/pngjs/lib/constants.js
var require_constants = __commonJS({
  "../../zanzarah-modding-tools/node_modules/pngjs/lib/constants.js"(exports2, module2) {
    "use strict";
    module2.exports = {
      PNG_SIGNATURE: [137, 80, 78, 71, 13, 10, 26, 10],
      TYPE_IHDR: 1229472850,
      TYPE_IEND: 1229278788,
      TYPE_IDAT: 1229209940,
      TYPE_PLTE: 1347179589,
      TYPE_tRNS: 1951551059,
      // eslint-disable-line camelcase
      TYPE_gAMA: 1732332865,
      // eslint-disable-line camelcase
      // color-type bits
      COLORTYPE_GRAYSCALE: 0,
      COLORTYPE_PALETTE: 1,
      COLORTYPE_COLOR: 2,
      COLORTYPE_ALPHA: 4,
      // e.g. grayscale and alpha
      // color-type combinations
      COLORTYPE_PALETTE_COLOR: 3,
      COLORTYPE_COLOR_ALPHA: 6,
      COLORTYPE_TO_BPP_MAP: {
        0: 1,
        2: 3,
        3: 1,
        4: 2,
        6: 4
      },
      GAMMA_DIVISION: 1e5
    };
  }
});

// ../../zanzarah-modding-tools/node_modules/pngjs/lib/crc.js
var require_crc = __commonJS({
  "../../zanzarah-modding-tools/node_modules/pngjs/lib/crc.js"(exports2, module2) {
    "use strict";
    var crcTable = [];
    (function() {
      for (let i = 0; i < 256; i++) {
        let currentCrc = i;
        for (let j = 0; j < 8; j++) {
          if (currentCrc & 1) {
            currentCrc = 3988292384 ^ currentCrc >>> 1;
          } else {
            currentCrc = currentCrc >>> 1;
          }
        }
        crcTable[i] = currentCrc;
      }
    })();
    var CrcCalculator = module2.exports = function() {
      this._crc = -1;
    };
    CrcCalculator.prototype.write = function(data) {
      for (let i = 0; i < data.length; i++) {
        this._crc = crcTable[(this._crc ^ data[i]) & 255] ^ this._crc >>> 8;
      }
      return true;
    };
    CrcCalculator.prototype.crc32 = function() {
      return this._crc ^ -1;
    };
    CrcCalculator.crc32 = function(buf) {
      let crc = -1;
      for (let i = 0; i < buf.length; i++) {
        crc = crcTable[(crc ^ buf[i]) & 255] ^ crc >>> 8;
      }
      return crc ^ -1;
    };
  }
});

// ../../zanzarah-modding-tools/node_modules/pngjs/lib/parser.js
var require_parser = __commonJS({
  "../../zanzarah-modding-tools/node_modules/pngjs/lib/parser.js"(exports2, module2) {
    "use strict";
    var constants = require_constants();
    var CrcCalculator = require_crc();
    var Parser = module2.exports = function(options, dependencies) {
      this._options = options;
      options.checkCRC = options.checkCRC !== false;
      this._hasIHDR = false;
      this._hasIEND = false;
      this._emittedHeadersFinished = false;
      this._palette = [];
      this._colorType = 0;
      this._chunks = {};
      this._chunks[constants.TYPE_IHDR] = this._handleIHDR.bind(this);
      this._chunks[constants.TYPE_IEND] = this._handleIEND.bind(this);
      this._chunks[constants.TYPE_IDAT] = this._handleIDAT.bind(this);
      this._chunks[constants.TYPE_PLTE] = this._handlePLTE.bind(this);
      this._chunks[constants.TYPE_tRNS] = this._handleTRNS.bind(this);
      this._chunks[constants.TYPE_gAMA] = this._handleGAMA.bind(this);
      this.read = dependencies.read;
      this.error = dependencies.error;
      this.metadata = dependencies.metadata;
      this.gamma = dependencies.gamma;
      this.transColor = dependencies.transColor;
      this.palette = dependencies.palette;
      this.parsed = dependencies.parsed;
      this.inflateData = dependencies.inflateData;
      this.finished = dependencies.finished;
      this.simpleTransparency = dependencies.simpleTransparency;
      this.headersFinished = dependencies.headersFinished || function() {
      };
    };
    Parser.prototype.start = function() {
      this.read(constants.PNG_SIGNATURE.length, this._parseSignature.bind(this));
    };
    Parser.prototype._parseSignature = function(data) {
      let signature = constants.PNG_SIGNATURE;
      for (let i = 0; i < signature.length; i++) {
        if (data[i] !== signature[i]) {
          this.error(new Error("Invalid file signature"));
          return;
        }
      }
      this.read(8, this._parseChunkBegin.bind(this));
    };
    Parser.prototype._parseChunkBegin = function(data) {
      let length = data.readUInt32BE(0);
      let type = data.readUInt32BE(4);
      let name = "";
      for (let i = 4; i < 8; i++) {
        name += String.fromCharCode(data[i]);
      }
      let ancillary = Boolean(data[4] & 32);
      if (!this._hasIHDR && type !== constants.TYPE_IHDR) {
        this.error(new Error("Expected IHDR on beggining"));
        return;
      }
      this._crc = new CrcCalculator();
      this._crc.write(Buffer.from(name));
      if (this._chunks[type]) {
        return this._chunks[type](length);
      }
      if (!ancillary) {
        this.error(new Error("Unsupported critical chunk type " + name));
        return;
      }
      this.read(length + 4, this._skipChunk.bind(this));
    };
    Parser.prototype._skipChunk = function() {
      this.read(8, this._parseChunkBegin.bind(this));
    };
    Parser.prototype._handleChunkEnd = function() {
      this.read(4, this._parseChunkEnd.bind(this));
    };
    Parser.prototype._parseChunkEnd = function(data) {
      let fileCrc = data.readInt32BE(0);
      let calcCrc = this._crc.crc32();
      if (this._options.checkCRC && calcCrc !== fileCrc) {
        this.error(new Error("Crc error - " + fileCrc + " - " + calcCrc));
        return;
      }
      if (!this._hasIEND) {
        this.read(8, this._parseChunkBegin.bind(this));
      }
    };
    Parser.prototype._handleIHDR = function(length) {
      this.read(length, this._parseIHDR.bind(this));
    };
    Parser.prototype._parseIHDR = function(data) {
      this._crc.write(data);
      let width = data.readUInt32BE(0);
      let height = data.readUInt32BE(4);
      let depth = data[8];
      let colorType = data[9];
      let compr = data[10];
      let filter = data[11];
      let interlace = data[12];
      if (depth !== 8 && depth !== 4 && depth !== 2 && depth !== 1 && depth !== 16) {
        this.error(new Error("Unsupported bit depth " + depth));
        return;
      }
      if (!(colorType in constants.COLORTYPE_TO_BPP_MAP)) {
        this.error(new Error("Unsupported color type"));
        return;
      }
      if (compr !== 0) {
        this.error(new Error("Unsupported compression method"));
        return;
      }
      if (filter !== 0) {
        this.error(new Error("Unsupported filter method"));
        return;
      }
      if (interlace !== 0 && interlace !== 1) {
        this.error(new Error("Unsupported interlace method"));
        return;
      }
      this._colorType = colorType;
      let bpp = constants.COLORTYPE_TO_BPP_MAP[this._colorType];
      this._hasIHDR = true;
      this.metadata({
        width,
        height,
        depth,
        interlace: Boolean(interlace),
        palette: Boolean(colorType & constants.COLORTYPE_PALETTE),
        color: Boolean(colorType & constants.COLORTYPE_COLOR),
        alpha: Boolean(colorType & constants.COLORTYPE_ALPHA),
        bpp,
        colorType
      });
      this._handleChunkEnd();
    };
    Parser.prototype._handlePLTE = function(length) {
      this.read(length, this._parsePLTE.bind(this));
    };
    Parser.prototype._parsePLTE = function(data) {
      this._crc.write(data);
      let entries = Math.floor(data.length / 3);
      for (let i = 0; i < entries; i++) {
        this._palette.push([data[i * 3], data[i * 3 + 1], data[i * 3 + 2], 255]);
      }
      this.palette(this._palette);
      this._handleChunkEnd();
    };
    Parser.prototype._handleTRNS = function(length) {
      this.simpleTransparency();
      this.read(length, this._parseTRNS.bind(this));
    };
    Parser.prototype._parseTRNS = function(data) {
      this._crc.write(data);
      if (this._colorType === constants.COLORTYPE_PALETTE_COLOR) {
        if (this._palette.length === 0) {
          this.error(new Error("Transparency chunk must be after palette"));
          return;
        }
        if (data.length > this._palette.length) {
          this.error(new Error("More transparent colors than palette size"));
          return;
        }
        for (let i = 0; i < data.length; i++) {
          this._palette[i][3] = data[i];
        }
        this.palette(this._palette);
      }
      if (this._colorType === constants.COLORTYPE_GRAYSCALE) {
        this.transColor([data.readUInt16BE(0)]);
      }
      if (this._colorType === constants.COLORTYPE_COLOR) {
        this.transColor([
          data.readUInt16BE(0),
          data.readUInt16BE(2),
          data.readUInt16BE(4)
        ]);
      }
      this._handleChunkEnd();
    };
    Parser.prototype._handleGAMA = function(length) {
      this.read(length, this._parseGAMA.bind(this));
    };
    Parser.prototype._parseGAMA = function(data) {
      this._crc.write(data);
      this.gamma(data.readUInt32BE(0) / constants.GAMMA_DIVISION);
      this._handleChunkEnd();
    };
    Parser.prototype._handleIDAT = function(length) {
      if (!this._emittedHeadersFinished) {
        this._emittedHeadersFinished = true;
        this.headersFinished();
      }
      this.read(-length, this._parseIDAT.bind(this, length));
    };
    Parser.prototype._parseIDAT = function(length, data) {
      this._crc.write(data);
      if (this._colorType === constants.COLORTYPE_PALETTE_COLOR && this._palette.length === 0) {
        throw new Error("Expected palette not found");
      }
      this.inflateData(data);
      let leftOverLength = length - data.length;
      if (leftOverLength > 0) {
        this._handleIDAT(leftOverLength);
      } else {
        this._handleChunkEnd();
      }
    };
    Parser.prototype._handleIEND = function(length) {
      this.read(length, this._parseIEND.bind(this));
    };
    Parser.prototype._parseIEND = function(data) {
      this._crc.write(data);
      this._hasIEND = true;
      this._handleChunkEnd();
      if (this.finished) {
        this.finished();
      }
    };
  }
});

// ../../zanzarah-modding-tools/node_modules/pngjs/lib/bitmapper.js
var require_bitmapper = __commonJS({
  "../../zanzarah-modding-tools/node_modules/pngjs/lib/bitmapper.js"(exports2) {
    "use strict";
    var interlaceUtils = require_interlace();
    var pixelBppMapper = [
      // 0 - dummy entry
      function() {
      },
      // 1 - L
      // 0: 0, 1: 0, 2: 0, 3: 0xff
      function(pxData, data, pxPos, rawPos) {
        if (rawPos === data.length) {
          throw new Error("Ran out of data");
        }
        let pixel = data[rawPos];
        pxData[pxPos] = pixel;
        pxData[pxPos + 1] = pixel;
        pxData[pxPos + 2] = pixel;
        pxData[pxPos + 3] = 255;
      },
      // 2 - LA
      // 0: 0, 1: 0, 2: 0, 3: 1
      function(pxData, data, pxPos, rawPos) {
        if (rawPos + 1 >= data.length) {
          throw new Error("Ran out of data");
        }
        let pixel = data[rawPos];
        pxData[pxPos] = pixel;
        pxData[pxPos + 1] = pixel;
        pxData[pxPos + 2] = pixel;
        pxData[pxPos + 3] = data[rawPos + 1];
      },
      // 3 - RGB
      // 0: 0, 1: 1, 2: 2, 3: 0xff
      function(pxData, data, pxPos, rawPos) {
        if (rawPos + 2 >= data.length) {
          throw new Error("Ran out of data");
        }
        pxData[pxPos] = data[rawPos];
        pxData[pxPos + 1] = data[rawPos + 1];
        pxData[pxPos + 2] = data[rawPos + 2];
        pxData[pxPos + 3] = 255;
      },
      // 4 - RGBA
      // 0: 0, 1: 1, 2: 2, 3: 3
      function(pxData, data, pxPos, rawPos) {
        if (rawPos + 3 >= data.length) {
          throw new Error("Ran out of data");
        }
        pxData[pxPos] = data[rawPos];
        pxData[pxPos + 1] = data[rawPos + 1];
        pxData[pxPos + 2] = data[rawPos + 2];
        pxData[pxPos + 3] = data[rawPos + 3];
      }
    ];
    var pixelBppCustomMapper = [
      // 0 - dummy entry
      function() {
      },
      // 1 - L
      // 0: 0, 1: 0, 2: 0, 3: 0xff
      function(pxData, pixelData, pxPos, maxBit) {
        let pixel = pixelData[0];
        pxData[pxPos] = pixel;
        pxData[pxPos + 1] = pixel;
        pxData[pxPos + 2] = pixel;
        pxData[pxPos + 3] = maxBit;
      },
      // 2 - LA
      // 0: 0, 1: 0, 2: 0, 3: 1
      function(pxData, pixelData, pxPos) {
        let pixel = pixelData[0];
        pxData[pxPos] = pixel;
        pxData[pxPos + 1] = pixel;
        pxData[pxPos + 2] = pixel;
        pxData[pxPos + 3] = pixelData[1];
      },
      // 3 - RGB
      // 0: 0, 1: 1, 2: 2, 3: 0xff
      function(pxData, pixelData, pxPos, maxBit) {
        pxData[pxPos] = pixelData[0];
        pxData[pxPos + 1] = pixelData[1];
        pxData[pxPos + 2] = pixelData[2];
        pxData[pxPos + 3] = maxBit;
      },
      // 4 - RGBA
      // 0: 0, 1: 1, 2: 2, 3: 3
      function(pxData, pixelData, pxPos) {
        pxData[pxPos] = pixelData[0];
        pxData[pxPos + 1] = pixelData[1];
        pxData[pxPos + 2] = pixelData[2];
        pxData[pxPos + 3] = pixelData[3];
      }
    ];
    function bitRetriever(data, depth) {
      let leftOver = [];
      let i = 0;
      function split() {
        if (i === data.length) {
          throw new Error("Ran out of data");
        }
        let byte = data[i];
        i++;
        let byte8, byte7, byte6, byte5, byte4, byte3, byte2, byte1;
        switch (depth) {
          default:
            throw new Error("unrecognised depth");
          case 16:
            byte2 = data[i];
            i++;
            leftOver.push((byte << 8) + byte2);
            break;
          case 4:
            byte2 = byte & 15;
            byte1 = byte >> 4;
            leftOver.push(byte1, byte2);
            break;
          case 2:
            byte4 = byte & 3;
            byte3 = byte >> 2 & 3;
            byte2 = byte >> 4 & 3;
            byte1 = byte >> 6 & 3;
            leftOver.push(byte1, byte2, byte3, byte4);
            break;
          case 1:
            byte8 = byte & 1;
            byte7 = byte >> 1 & 1;
            byte6 = byte >> 2 & 1;
            byte5 = byte >> 3 & 1;
            byte4 = byte >> 4 & 1;
            byte3 = byte >> 5 & 1;
            byte2 = byte >> 6 & 1;
            byte1 = byte >> 7 & 1;
            leftOver.push(byte1, byte2, byte3, byte4, byte5, byte6, byte7, byte8);
            break;
        }
      }
      return {
        get: function(count) {
          while (leftOver.length < count) {
            split();
          }
          let returner = leftOver.slice(0, count);
          leftOver = leftOver.slice(count);
          return returner;
        },
        resetAfterLine: function() {
          leftOver.length = 0;
        },
        end: function() {
          if (i !== data.length) {
            throw new Error("extra data found");
          }
        }
      };
    }
    function mapImage8Bit(image, pxData, getPxPos, bpp, data, rawPos) {
      let imageWidth = image.width;
      let imageHeight = image.height;
      let imagePass = image.index;
      for (let y = 0; y < imageHeight; y++) {
        for (let x = 0; x < imageWidth; x++) {
          let pxPos = getPxPos(x, y, imagePass);
          pixelBppMapper[bpp](pxData, data, pxPos, rawPos);
          rawPos += bpp;
        }
      }
      return rawPos;
    }
    function mapImageCustomBit(image, pxData, getPxPos, bpp, bits, maxBit) {
      let imageWidth = image.width;
      let imageHeight = image.height;
      let imagePass = image.index;
      for (let y = 0; y < imageHeight; y++) {
        for (let x = 0; x < imageWidth; x++) {
          let pixelData = bits.get(bpp);
          let pxPos = getPxPos(x, y, imagePass);
          pixelBppCustomMapper[bpp](pxData, pixelData, pxPos, maxBit);
        }
        bits.resetAfterLine();
      }
    }
    exports2.dataToBitMap = function(data, bitmapInfo) {
      let width = bitmapInfo.width;
      let height = bitmapInfo.height;
      let depth = bitmapInfo.depth;
      let bpp = bitmapInfo.bpp;
      let interlace = bitmapInfo.interlace;
      let bits;
      if (depth !== 8) {
        bits = bitRetriever(data, depth);
      }
      let pxData;
      if (depth <= 8) {
        pxData = Buffer.alloc(width * height * 4);
      } else {
        pxData = new Uint16Array(width * height * 4);
      }
      let maxBit = Math.pow(2, depth) - 1;
      let rawPos = 0;
      let images;
      let getPxPos;
      if (interlace) {
        images = interlaceUtils.getImagePasses(width, height);
        getPxPos = interlaceUtils.getInterlaceIterator(width, height);
      } else {
        let nonInterlacedPxPos = 0;
        getPxPos = function() {
          let returner = nonInterlacedPxPos;
          nonInterlacedPxPos += 4;
          return returner;
        };
        images = [{ width, height }];
      }
      for (let imageIndex = 0; imageIndex < images.length; imageIndex++) {
        if (depth === 8) {
          rawPos = mapImage8Bit(
            images[imageIndex],
            pxData,
            getPxPos,
            bpp,
            data,
            rawPos
          );
        } else {
          mapImageCustomBit(
            images[imageIndex],
            pxData,
            getPxPos,
            bpp,
            bits,
            maxBit
          );
        }
      }
      if (depth === 8) {
        if (rawPos !== data.length) {
          throw new Error("extra data found");
        }
      } else {
        bits.end();
      }
      return pxData;
    };
  }
});

// ../../zanzarah-modding-tools/node_modules/pngjs/lib/format-normaliser.js
var require_format_normaliser = __commonJS({
  "../../zanzarah-modding-tools/node_modules/pngjs/lib/format-normaliser.js"(exports2, module2) {
    "use strict";
    function dePalette(indata, outdata, width, height, palette) {
      let pxPos = 0;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          let color = palette[indata[pxPos]];
          if (!color) {
            throw new Error("index " + indata[pxPos] + " not in palette");
          }
          for (let i = 0; i < 4; i++) {
            outdata[pxPos + i] = color[i];
          }
          pxPos += 4;
        }
      }
    }
    function replaceTransparentColor(indata, outdata, width, height, transColor) {
      let pxPos = 0;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          let makeTrans = false;
          if (transColor.length === 1) {
            if (transColor[0] === indata[pxPos]) {
              makeTrans = true;
            }
          } else if (transColor[0] === indata[pxPos] && transColor[1] === indata[pxPos + 1] && transColor[2] === indata[pxPos + 2]) {
            makeTrans = true;
          }
          if (makeTrans) {
            for (let i = 0; i < 4; i++) {
              outdata[pxPos + i] = 0;
            }
          }
          pxPos += 4;
        }
      }
    }
    function scaleDepth(indata, outdata, width, height, depth) {
      let maxOutSample = 255;
      let maxInSample = Math.pow(2, depth) - 1;
      let pxPos = 0;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          for (let i = 0; i < 4; i++) {
            outdata[pxPos + i] = Math.floor(
              indata[pxPos + i] * maxOutSample / maxInSample + 0.5
            );
          }
          pxPos += 4;
        }
      }
    }
    module2.exports = function(indata, imageData, skipRescale = false) {
      let depth = imageData.depth;
      let width = imageData.width;
      let height = imageData.height;
      let colorType = imageData.colorType;
      let transColor = imageData.transColor;
      let palette = imageData.palette;
      let outdata = indata;
      if (colorType === 3) {
        dePalette(indata, outdata, width, height, palette);
      } else {
        if (transColor) {
          replaceTransparentColor(indata, outdata, width, height, transColor);
        }
        if (depth !== 8 && !skipRescale) {
          if (depth === 16) {
            outdata = Buffer.alloc(width * height * 4);
          }
          scaleDepth(indata, outdata, width, height, depth);
        }
      }
      return outdata;
    };
  }
});

// ../../zanzarah-modding-tools/node_modules/pngjs/lib/parser-async.js
var require_parser_async = __commonJS({
  "../../zanzarah-modding-tools/node_modules/pngjs/lib/parser-async.js"(exports2, module2) {
    "use strict";
    var util = require("util");
    var zlib = require("zlib");
    var ChunkStream = require_chunkstream();
    var FilterAsync = require_filter_parse_async();
    var Parser = require_parser();
    var bitmapper = require_bitmapper();
    var formatNormaliser = require_format_normaliser();
    var ParserAsync = module2.exports = function(options) {
      ChunkStream.call(this);
      this._parser = new Parser(options, {
        read: this.read.bind(this),
        error: this._handleError.bind(this),
        metadata: this._handleMetaData.bind(this),
        gamma: this.emit.bind(this, "gamma"),
        palette: this._handlePalette.bind(this),
        transColor: this._handleTransColor.bind(this),
        finished: this._finished.bind(this),
        inflateData: this._inflateData.bind(this),
        simpleTransparency: this._simpleTransparency.bind(this),
        headersFinished: this._headersFinished.bind(this)
      });
      this._options = options;
      this.writable = true;
      this._parser.start();
    };
    util.inherits(ParserAsync, ChunkStream);
    ParserAsync.prototype._handleError = function(err) {
      this.emit("error", err);
      this.writable = false;
      this.destroy();
      if (this._inflate && this._inflate.destroy) {
        this._inflate.destroy();
      }
      if (this._filter) {
        this._filter.destroy();
        this._filter.on("error", function() {
        });
      }
      this.errord = true;
    };
    ParserAsync.prototype._inflateData = function(data) {
      if (!this._inflate) {
        if (this._bitmapInfo.interlace) {
          this._inflate = zlib.createInflate();
          this._inflate.on("error", this.emit.bind(this, "error"));
          this._filter.on("complete", this._complete.bind(this));
          this._inflate.pipe(this._filter);
        } else {
          let rowSize = (this._bitmapInfo.width * this._bitmapInfo.bpp * this._bitmapInfo.depth + 7 >> 3) + 1;
          let imageSize = rowSize * this._bitmapInfo.height;
          let chunkSize = Math.max(imageSize, zlib.Z_MIN_CHUNK);
          this._inflate = zlib.createInflate({ chunkSize });
          let leftToInflate = imageSize;
          let emitError = this.emit.bind(this, "error");
          this._inflate.on("error", function(err) {
            if (!leftToInflate) {
              return;
            }
            emitError(err);
          });
          this._filter.on("complete", this._complete.bind(this));
          let filterWrite = this._filter.write.bind(this._filter);
          this._inflate.on("data", function(chunk) {
            if (!leftToInflate) {
              return;
            }
            if (chunk.length > leftToInflate) {
              chunk = chunk.slice(0, leftToInflate);
            }
            leftToInflate -= chunk.length;
            filterWrite(chunk);
          });
          this._inflate.on("end", this._filter.end.bind(this._filter));
        }
      }
      this._inflate.write(data);
    };
    ParserAsync.prototype._handleMetaData = function(metaData) {
      this._metaData = metaData;
      this._bitmapInfo = Object.create(metaData);
      this._filter = new FilterAsync(this._bitmapInfo);
    };
    ParserAsync.prototype._handleTransColor = function(transColor) {
      this._bitmapInfo.transColor = transColor;
    };
    ParserAsync.prototype._handlePalette = function(palette) {
      this._bitmapInfo.palette = palette;
    };
    ParserAsync.prototype._simpleTransparency = function() {
      this._metaData.alpha = true;
    };
    ParserAsync.prototype._headersFinished = function() {
      this.emit("metadata", this._metaData);
    };
    ParserAsync.prototype._finished = function() {
      if (this.errord) {
        return;
      }
      if (!this._inflate) {
        this.emit("error", "No Inflate block");
      } else {
        this._inflate.end();
      }
    };
    ParserAsync.prototype._complete = function(filteredData) {
      if (this.errord) {
        return;
      }
      let normalisedBitmapData;
      try {
        let bitmapData = bitmapper.dataToBitMap(filteredData, this._bitmapInfo);
        normalisedBitmapData = formatNormaliser(
          bitmapData,
          this._bitmapInfo,
          this._options.skipRescale
        );
        bitmapData = null;
      } catch (ex) {
        this._handleError(ex);
        return;
      }
      this.emit("parsed", normalisedBitmapData);
    };
  }
});

// ../../zanzarah-modding-tools/node_modules/pngjs/lib/bitpacker.js
var require_bitpacker = __commonJS({
  "../../zanzarah-modding-tools/node_modules/pngjs/lib/bitpacker.js"(exports2, module2) {
    "use strict";
    var constants = require_constants();
    module2.exports = function(dataIn, width, height, options) {
      let outHasAlpha = [constants.COLORTYPE_COLOR_ALPHA, constants.COLORTYPE_ALPHA].indexOf(
        options.colorType
      ) !== -1;
      if (options.colorType === options.inputColorType) {
        let bigEndian = (function() {
          let buffer = new ArrayBuffer(2);
          new DataView(buffer).setInt16(
            0,
            256,
            true
            /* littleEndian */
          );
          return new Int16Array(buffer)[0] !== 256;
        })();
        if (options.bitDepth === 8 || options.bitDepth === 16 && bigEndian) {
          return dataIn;
        }
      }
      let data = options.bitDepth !== 16 ? dataIn : new Uint16Array(dataIn.buffer);
      let maxValue = 255;
      let inBpp = constants.COLORTYPE_TO_BPP_MAP[options.inputColorType];
      if (inBpp === 4 && !options.inputHasAlpha) {
        inBpp = 3;
      }
      let outBpp = constants.COLORTYPE_TO_BPP_MAP[options.colorType];
      if (options.bitDepth === 16) {
        maxValue = 65535;
        outBpp *= 2;
      }
      let outData = Buffer.alloc(width * height * outBpp);
      let inIndex = 0;
      let outIndex = 0;
      let bgColor = options.bgColor || {};
      if (bgColor.red === void 0) {
        bgColor.red = maxValue;
      }
      if (bgColor.green === void 0) {
        bgColor.green = maxValue;
      }
      if (bgColor.blue === void 0) {
        bgColor.blue = maxValue;
      }
      function getRGBA() {
        let red;
        let green;
        let blue;
        let alpha = maxValue;
        switch (options.inputColorType) {
          case constants.COLORTYPE_COLOR_ALPHA:
            alpha = data[inIndex + 3];
            red = data[inIndex];
            green = data[inIndex + 1];
            blue = data[inIndex + 2];
            break;
          case constants.COLORTYPE_COLOR:
            red = data[inIndex];
            green = data[inIndex + 1];
            blue = data[inIndex + 2];
            break;
          case constants.COLORTYPE_ALPHA:
            alpha = data[inIndex + 1];
            red = data[inIndex];
            green = red;
            blue = red;
            break;
          case constants.COLORTYPE_GRAYSCALE:
            red = data[inIndex];
            green = red;
            blue = red;
            break;
          default:
            throw new Error(
              "input color type:" + options.inputColorType + " is not supported at present"
            );
        }
        if (options.inputHasAlpha) {
          if (!outHasAlpha) {
            alpha /= maxValue;
            red = Math.min(
              Math.max(Math.round((1 - alpha) * bgColor.red + alpha * red), 0),
              maxValue
            );
            green = Math.min(
              Math.max(Math.round((1 - alpha) * bgColor.green + alpha * green), 0),
              maxValue
            );
            blue = Math.min(
              Math.max(Math.round((1 - alpha) * bgColor.blue + alpha * blue), 0),
              maxValue
            );
          }
        }
        return { red, green, blue, alpha };
      }
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          let rgba = getRGBA(data, inIndex);
          switch (options.colorType) {
            case constants.COLORTYPE_COLOR_ALPHA:
            case constants.COLORTYPE_COLOR:
              if (options.bitDepth === 8) {
                outData[outIndex] = rgba.red;
                outData[outIndex + 1] = rgba.green;
                outData[outIndex + 2] = rgba.blue;
                if (outHasAlpha) {
                  outData[outIndex + 3] = rgba.alpha;
                }
              } else {
                outData.writeUInt16BE(rgba.red, outIndex);
                outData.writeUInt16BE(rgba.green, outIndex + 2);
                outData.writeUInt16BE(rgba.blue, outIndex + 4);
                if (outHasAlpha) {
                  outData.writeUInt16BE(rgba.alpha, outIndex + 6);
                }
              }
              break;
            case constants.COLORTYPE_ALPHA:
            case constants.COLORTYPE_GRAYSCALE: {
              let grayscale = (rgba.red + rgba.green + rgba.blue) / 3;
              if (options.bitDepth === 8) {
                outData[outIndex] = grayscale;
                if (outHasAlpha) {
                  outData[outIndex + 1] = rgba.alpha;
                }
              } else {
                outData.writeUInt16BE(grayscale, outIndex);
                if (outHasAlpha) {
                  outData.writeUInt16BE(rgba.alpha, outIndex + 2);
                }
              }
              break;
            }
            default:
              throw new Error("unrecognised color Type " + options.colorType);
          }
          inIndex += inBpp;
          outIndex += outBpp;
        }
      }
      return outData;
    };
  }
});

// ../../zanzarah-modding-tools/node_modules/pngjs/lib/filter-pack.js
var require_filter_pack = __commonJS({
  "../../zanzarah-modding-tools/node_modules/pngjs/lib/filter-pack.js"(exports2, module2) {
    "use strict";
    var paethPredictor = require_paeth_predictor();
    function filterNone(pxData, pxPos, byteWidth, rawData, rawPos) {
      for (let x = 0; x < byteWidth; x++) {
        rawData[rawPos + x] = pxData[pxPos + x];
      }
    }
    function filterSumNone(pxData, pxPos, byteWidth) {
      let sum = 0;
      let length = pxPos + byteWidth;
      for (let i = pxPos; i < length; i++) {
        sum += Math.abs(pxData[i]);
      }
      return sum;
    }
    function filterSub(pxData, pxPos, byteWidth, rawData, rawPos, bpp) {
      for (let x = 0; x < byteWidth; x++) {
        let left = x >= bpp ? pxData[pxPos + x - bpp] : 0;
        let val = pxData[pxPos + x] - left;
        rawData[rawPos + x] = val;
      }
    }
    function filterSumSub(pxData, pxPos, byteWidth, bpp) {
      let sum = 0;
      for (let x = 0; x < byteWidth; x++) {
        let left = x >= bpp ? pxData[pxPos + x - bpp] : 0;
        let val = pxData[pxPos + x] - left;
        sum += Math.abs(val);
      }
      return sum;
    }
    function filterUp(pxData, pxPos, byteWidth, rawData, rawPos) {
      for (let x = 0; x < byteWidth; x++) {
        let up = pxPos > 0 ? pxData[pxPos + x - byteWidth] : 0;
        let val = pxData[pxPos + x] - up;
        rawData[rawPos + x] = val;
      }
    }
    function filterSumUp(pxData, pxPos, byteWidth) {
      let sum = 0;
      let length = pxPos + byteWidth;
      for (let x = pxPos; x < length; x++) {
        let up = pxPos > 0 ? pxData[x - byteWidth] : 0;
        let val = pxData[x] - up;
        sum += Math.abs(val);
      }
      return sum;
    }
    function filterAvg(pxData, pxPos, byteWidth, rawData, rawPos, bpp) {
      for (let x = 0; x < byteWidth; x++) {
        let left = x >= bpp ? pxData[pxPos + x - bpp] : 0;
        let up = pxPos > 0 ? pxData[pxPos + x - byteWidth] : 0;
        let val = pxData[pxPos + x] - (left + up >> 1);
        rawData[rawPos + x] = val;
      }
    }
    function filterSumAvg(pxData, pxPos, byteWidth, bpp) {
      let sum = 0;
      for (let x = 0; x < byteWidth; x++) {
        let left = x >= bpp ? pxData[pxPos + x - bpp] : 0;
        let up = pxPos > 0 ? pxData[pxPos + x - byteWidth] : 0;
        let val = pxData[pxPos + x] - (left + up >> 1);
        sum += Math.abs(val);
      }
      return sum;
    }
    function filterPaeth(pxData, pxPos, byteWidth, rawData, rawPos, bpp) {
      for (let x = 0; x < byteWidth; x++) {
        let left = x >= bpp ? pxData[pxPos + x - bpp] : 0;
        let up = pxPos > 0 ? pxData[pxPos + x - byteWidth] : 0;
        let upleft = pxPos > 0 && x >= bpp ? pxData[pxPos + x - (byteWidth + bpp)] : 0;
        let val = pxData[pxPos + x] - paethPredictor(left, up, upleft);
        rawData[rawPos + x] = val;
      }
    }
    function filterSumPaeth(pxData, pxPos, byteWidth, bpp) {
      let sum = 0;
      for (let x = 0; x < byteWidth; x++) {
        let left = x >= bpp ? pxData[pxPos + x - bpp] : 0;
        let up = pxPos > 0 ? pxData[pxPos + x - byteWidth] : 0;
        let upleft = pxPos > 0 && x >= bpp ? pxData[pxPos + x - (byteWidth + bpp)] : 0;
        let val = pxData[pxPos + x] - paethPredictor(left, up, upleft);
        sum += Math.abs(val);
      }
      return sum;
    }
    var filters = {
      0: filterNone,
      1: filterSub,
      2: filterUp,
      3: filterAvg,
      4: filterPaeth
    };
    var filterSums = {
      0: filterSumNone,
      1: filterSumSub,
      2: filterSumUp,
      3: filterSumAvg,
      4: filterSumPaeth
    };
    module2.exports = function(pxData, width, height, options, bpp) {
      let filterTypes;
      if (!("filterType" in options) || options.filterType === -1) {
        filterTypes = [0, 1, 2, 3, 4];
      } else if (typeof options.filterType === "number") {
        filterTypes = [options.filterType];
      } else {
        throw new Error("unrecognised filter types");
      }
      if (options.bitDepth === 16) {
        bpp *= 2;
      }
      let byteWidth = width * bpp;
      let rawPos = 0;
      let pxPos = 0;
      let rawData = Buffer.alloc((byteWidth + 1) * height);
      let sel = filterTypes[0];
      for (let y = 0; y < height; y++) {
        if (filterTypes.length > 1) {
          let min = Infinity;
          for (let i = 0; i < filterTypes.length; i++) {
            let sum = filterSums[filterTypes[i]](pxData, pxPos, byteWidth, bpp);
            if (sum < min) {
              sel = filterTypes[i];
              min = sum;
            }
          }
        }
        rawData[rawPos] = sel;
        rawPos++;
        filters[sel](pxData, pxPos, byteWidth, rawData, rawPos, bpp);
        rawPos += byteWidth;
        pxPos += byteWidth;
      }
      return rawData;
    };
  }
});

// ../../zanzarah-modding-tools/node_modules/pngjs/lib/packer.js
var require_packer = __commonJS({
  "../../zanzarah-modding-tools/node_modules/pngjs/lib/packer.js"(exports2, module2) {
    "use strict";
    var constants = require_constants();
    var CrcStream = require_crc();
    var bitPacker = require_bitpacker();
    var filter = require_filter_pack();
    var zlib = require("zlib");
    var Packer = module2.exports = function(options) {
      this._options = options;
      options.deflateChunkSize = options.deflateChunkSize || 32 * 1024;
      options.deflateLevel = options.deflateLevel != null ? options.deflateLevel : 9;
      options.deflateStrategy = options.deflateStrategy != null ? options.deflateStrategy : 3;
      options.inputHasAlpha = options.inputHasAlpha != null ? options.inputHasAlpha : true;
      options.deflateFactory = options.deflateFactory || zlib.createDeflate;
      options.bitDepth = options.bitDepth || 8;
      options.colorType = typeof options.colorType === "number" ? options.colorType : constants.COLORTYPE_COLOR_ALPHA;
      options.inputColorType = typeof options.inputColorType === "number" ? options.inputColorType : constants.COLORTYPE_COLOR_ALPHA;
      if ([
        constants.COLORTYPE_GRAYSCALE,
        constants.COLORTYPE_COLOR,
        constants.COLORTYPE_COLOR_ALPHA,
        constants.COLORTYPE_ALPHA
      ].indexOf(options.colorType) === -1) {
        throw new Error(
          "option color type:" + options.colorType + " is not supported at present"
        );
      }
      if ([
        constants.COLORTYPE_GRAYSCALE,
        constants.COLORTYPE_COLOR,
        constants.COLORTYPE_COLOR_ALPHA,
        constants.COLORTYPE_ALPHA
      ].indexOf(options.inputColorType) === -1) {
        throw new Error(
          "option input color type:" + options.inputColorType + " is not supported at present"
        );
      }
      if (options.bitDepth !== 8 && options.bitDepth !== 16) {
        throw new Error(
          "option bit depth:" + options.bitDepth + " is not supported at present"
        );
      }
    };
    Packer.prototype.getDeflateOptions = function() {
      return {
        chunkSize: this._options.deflateChunkSize,
        level: this._options.deflateLevel,
        strategy: this._options.deflateStrategy
      };
    };
    Packer.prototype.createDeflate = function() {
      return this._options.deflateFactory(this.getDeflateOptions());
    };
    Packer.prototype.filterData = function(data, width, height) {
      let packedData = bitPacker(data, width, height, this._options);
      let bpp = constants.COLORTYPE_TO_BPP_MAP[this._options.colorType];
      let filteredData = filter(packedData, width, height, this._options, bpp);
      return filteredData;
    };
    Packer.prototype._packChunk = function(type, data) {
      let len = data ? data.length : 0;
      let buf = Buffer.alloc(len + 12);
      buf.writeUInt32BE(len, 0);
      buf.writeUInt32BE(type, 4);
      if (data) {
        data.copy(buf, 8);
      }
      buf.writeInt32BE(
        CrcStream.crc32(buf.slice(4, buf.length - 4)),
        buf.length - 4
      );
      return buf;
    };
    Packer.prototype.packGAMA = function(gamma) {
      let buf = Buffer.alloc(4);
      buf.writeUInt32BE(Math.floor(gamma * constants.GAMMA_DIVISION), 0);
      return this._packChunk(constants.TYPE_gAMA, buf);
    };
    Packer.prototype.packIHDR = function(width, height) {
      let buf = Buffer.alloc(13);
      buf.writeUInt32BE(width, 0);
      buf.writeUInt32BE(height, 4);
      buf[8] = this._options.bitDepth;
      buf[9] = this._options.colorType;
      buf[10] = 0;
      buf[11] = 0;
      buf[12] = 0;
      return this._packChunk(constants.TYPE_IHDR, buf);
    };
    Packer.prototype.packIDAT = function(data) {
      return this._packChunk(constants.TYPE_IDAT, data);
    };
    Packer.prototype.packIEND = function() {
      return this._packChunk(constants.TYPE_IEND, null);
    };
  }
});

// ../../zanzarah-modding-tools/node_modules/pngjs/lib/packer-async.js
var require_packer_async = __commonJS({
  "../../zanzarah-modding-tools/node_modules/pngjs/lib/packer-async.js"(exports2, module2) {
    "use strict";
    var util = require("util");
    var Stream = require("stream");
    var constants = require_constants();
    var Packer = require_packer();
    var PackerAsync = module2.exports = function(opt) {
      Stream.call(this);
      let options = opt || {};
      this._packer = new Packer(options);
      this._deflate = this._packer.createDeflate();
      this.readable = true;
    };
    util.inherits(PackerAsync, Stream);
    PackerAsync.prototype.pack = function(data, width, height, gamma) {
      this.emit("data", Buffer.from(constants.PNG_SIGNATURE));
      this.emit("data", this._packer.packIHDR(width, height));
      if (gamma) {
        this.emit("data", this._packer.packGAMA(gamma));
      }
      let filteredData = this._packer.filterData(data, width, height);
      this._deflate.on("error", this.emit.bind(this, "error"));
      this._deflate.on(
        "data",
        function(compressedData) {
          this.emit("data", this._packer.packIDAT(compressedData));
        }.bind(this)
      );
      this._deflate.on(
        "end",
        function() {
          this.emit("data", this._packer.packIEND());
          this.emit("end");
        }.bind(this)
      );
      this._deflate.end(filteredData);
    };
  }
});

// ../../zanzarah-modding-tools/node_modules/pngjs/lib/sync-inflate.js
var require_sync_inflate = __commonJS({
  "../../zanzarah-modding-tools/node_modules/pngjs/lib/sync-inflate.js"(exports2, module2) {
    "use strict";
    var assert = require("assert").ok;
    var zlib = require("zlib");
    var util = require("util");
    var kMaxLength = require("buffer").kMaxLength;
    function Inflate(opts) {
      if (!(this instanceof Inflate)) {
        return new Inflate(opts);
      }
      if (opts && opts.chunkSize < zlib.Z_MIN_CHUNK) {
        opts.chunkSize = zlib.Z_MIN_CHUNK;
      }
      zlib.Inflate.call(this, opts);
      this._offset = this._offset === void 0 ? this._outOffset : this._offset;
      this._buffer = this._buffer || this._outBuffer;
      if (opts && opts.maxLength != null) {
        this._maxLength = opts.maxLength;
      }
    }
    function createInflate(opts) {
      return new Inflate(opts);
    }
    function _close(engine, callback) {
      if (callback) {
        process.nextTick(callback);
      }
      if (!engine._handle) {
        return;
      }
      engine._handle.close();
      engine._handle = null;
    }
    Inflate.prototype._processChunk = function(chunk, flushFlag, asyncCb) {
      if (typeof asyncCb === "function") {
        return zlib.Inflate._processChunk.call(this, chunk, flushFlag, asyncCb);
      }
      let self = this;
      let availInBefore = chunk && chunk.length;
      let availOutBefore = this._chunkSize - this._offset;
      let leftToInflate = this._maxLength;
      let inOff = 0;
      let buffers = [];
      let nread = 0;
      let error;
      this.on("error", function(err) {
        error = err;
      });
      function handleChunk(availInAfter, availOutAfter) {
        if (self._hadError) {
          return;
        }
        let have = availOutBefore - availOutAfter;
        assert(have >= 0, "have should not go down");
        if (have > 0) {
          let out = self._buffer.slice(self._offset, self._offset + have);
          self._offset += have;
          if (out.length > leftToInflate) {
            out = out.slice(0, leftToInflate);
          }
          buffers.push(out);
          nread += out.length;
          leftToInflate -= out.length;
          if (leftToInflate === 0) {
            return false;
          }
        }
        if (availOutAfter === 0 || self._offset >= self._chunkSize) {
          availOutBefore = self._chunkSize;
          self._offset = 0;
          self._buffer = Buffer.allocUnsafe(self._chunkSize);
        }
        if (availOutAfter === 0) {
          inOff += availInBefore - availInAfter;
          availInBefore = availInAfter;
          return true;
        }
        return false;
      }
      assert(this._handle, "zlib binding closed");
      let res;
      do {
        res = this._handle.writeSync(
          flushFlag,
          chunk,
          // in
          inOff,
          // in_off
          availInBefore,
          // in_len
          this._buffer,
          // out
          this._offset,
          //out_off
          availOutBefore
        );
        res = res || this._writeState;
      } while (!this._hadError && handleChunk(res[0], res[1]));
      if (this._hadError) {
        throw error;
      }
      if (nread >= kMaxLength) {
        _close(this);
        throw new RangeError(
          "Cannot create final Buffer. It would be larger than 0x" + kMaxLength.toString(16) + " bytes"
        );
      }
      let buf = Buffer.concat(buffers, nread);
      _close(this);
      return buf;
    };
    util.inherits(Inflate, zlib.Inflate);
    function zlibBufferSync(engine, buffer) {
      if (typeof buffer === "string") {
        buffer = Buffer.from(buffer);
      }
      if (!(buffer instanceof Buffer)) {
        throw new TypeError("Not a string or buffer");
      }
      let flushFlag = engine._finishFlushFlag;
      if (flushFlag == null) {
        flushFlag = zlib.Z_FINISH;
      }
      return engine._processChunk(buffer, flushFlag);
    }
    function inflateSync(buffer, opts) {
      return zlibBufferSync(new Inflate(opts), buffer);
    }
    module2.exports = exports2 = inflateSync;
    exports2.Inflate = Inflate;
    exports2.createInflate = createInflate;
    exports2.inflateSync = inflateSync;
  }
});

// ../../zanzarah-modding-tools/node_modules/pngjs/lib/sync-reader.js
var require_sync_reader = __commonJS({
  "../../zanzarah-modding-tools/node_modules/pngjs/lib/sync-reader.js"(exports2, module2) {
    "use strict";
    var SyncReader = module2.exports = function(buffer) {
      this._buffer = buffer;
      this._reads = [];
    };
    SyncReader.prototype.read = function(length, callback) {
      this._reads.push({
        length: Math.abs(length),
        // if length < 0 then at most this length
        allowLess: length < 0,
        func: callback
      });
    };
    SyncReader.prototype.process = function() {
      while (this._reads.length > 0 && this._buffer.length) {
        let read2 = this._reads[0];
        if (this._buffer.length && (this._buffer.length >= read2.length || read2.allowLess)) {
          this._reads.shift();
          let buf = this._buffer;
          this._buffer = buf.slice(read2.length);
          read2.func.call(this, buf.slice(0, read2.length));
        } else {
          break;
        }
      }
      if (this._reads.length > 0) {
        throw new Error("There are some read requests waitng on finished stream");
      }
      if (this._buffer.length > 0) {
        throw new Error("unrecognised content at end of stream");
      }
    };
  }
});

// ../../zanzarah-modding-tools/node_modules/pngjs/lib/filter-parse-sync.js
var require_filter_parse_sync = __commonJS({
  "../../zanzarah-modding-tools/node_modules/pngjs/lib/filter-parse-sync.js"(exports2) {
    "use strict";
    var SyncReader = require_sync_reader();
    var Filter = require_filter_parse();
    exports2.process = function(inBuffer, bitmapInfo) {
      let outBuffers = [];
      let reader = new SyncReader(inBuffer);
      let filter = new Filter(bitmapInfo, {
        read: reader.read.bind(reader),
        write: function(bufferPart) {
          outBuffers.push(bufferPart);
        },
        complete: function() {
        }
      });
      filter.start();
      reader.process();
      return Buffer.concat(outBuffers);
    };
  }
});

// ../../zanzarah-modding-tools/node_modules/pngjs/lib/parser-sync.js
var require_parser_sync = __commonJS({
  "../../zanzarah-modding-tools/node_modules/pngjs/lib/parser-sync.js"(exports2, module2) {
    "use strict";
    var hasSyncZlib = true;
    var zlib = require("zlib");
    var inflateSync = require_sync_inflate();
    if (!zlib.deflateSync) {
      hasSyncZlib = false;
    }
    var SyncReader = require_sync_reader();
    var FilterSync = require_filter_parse_sync();
    var Parser = require_parser();
    var bitmapper = require_bitmapper();
    var formatNormaliser = require_format_normaliser();
    module2.exports = function(buffer, options) {
      if (!hasSyncZlib) {
        throw new Error(
          "To use the sync capability of this library in old node versions, please pin pngjs to v2.3.0"
        );
      }
      let err;
      function handleError(_err_) {
        err = _err_;
      }
      let metaData;
      function handleMetaData(_metaData_) {
        metaData = _metaData_;
      }
      function handleTransColor(transColor) {
        metaData.transColor = transColor;
      }
      function handlePalette(palette) {
        metaData.palette = palette;
      }
      function handleSimpleTransparency() {
        metaData.alpha = true;
      }
      let gamma;
      function handleGamma(_gamma_) {
        gamma = _gamma_;
      }
      let inflateDataList = [];
      function handleInflateData(inflatedData2) {
        inflateDataList.push(inflatedData2);
      }
      let reader = new SyncReader(buffer);
      let parser = new Parser(options, {
        read: reader.read.bind(reader),
        error: handleError,
        metadata: handleMetaData,
        gamma: handleGamma,
        palette: handlePalette,
        transColor: handleTransColor,
        inflateData: handleInflateData,
        simpleTransparency: handleSimpleTransparency
      });
      parser.start();
      reader.process();
      if (err) {
        throw err;
      }
      let inflateData = Buffer.concat(inflateDataList);
      inflateDataList.length = 0;
      let inflatedData;
      if (metaData.interlace) {
        inflatedData = zlib.inflateSync(inflateData);
      } else {
        let rowSize = (metaData.width * metaData.bpp * metaData.depth + 7 >> 3) + 1;
        let imageSize = rowSize * metaData.height;
        inflatedData = inflateSync(inflateData, {
          chunkSize: imageSize,
          maxLength: imageSize
        });
      }
      inflateData = null;
      if (!inflatedData || !inflatedData.length) {
        throw new Error("bad png - invalid inflate data response");
      }
      let unfilteredData = FilterSync.process(inflatedData, metaData);
      inflateData = null;
      let bitmapData = bitmapper.dataToBitMap(unfilteredData, metaData);
      unfilteredData = null;
      let normalisedBitmapData = formatNormaliser(
        bitmapData,
        metaData,
        options.skipRescale
      );
      metaData.data = normalisedBitmapData;
      metaData.gamma = gamma || 0;
      return metaData;
    };
  }
});

// ../../zanzarah-modding-tools/node_modules/pngjs/lib/packer-sync.js
var require_packer_sync = __commonJS({
  "../../zanzarah-modding-tools/node_modules/pngjs/lib/packer-sync.js"(exports2, module2) {
    "use strict";
    var hasSyncZlib = true;
    var zlib = require("zlib");
    if (!zlib.deflateSync) {
      hasSyncZlib = false;
    }
    var constants = require_constants();
    var Packer = require_packer();
    module2.exports = function(metaData, opt) {
      if (!hasSyncZlib) {
        throw new Error(
          "To use the sync capability of this library in old node versions, please pin pngjs to v2.3.0"
        );
      }
      let options = opt || {};
      let packer = new Packer(options);
      let chunks = [];
      chunks.push(Buffer.from(constants.PNG_SIGNATURE));
      chunks.push(packer.packIHDR(metaData.width, metaData.height));
      if (metaData.gamma) {
        chunks.push(packer.packGAMA(metaData.gamma));
      }
      let filteredData = packer.filterData(
        metaData.data,
        metaData.width,
        metaData.height
      );
      let compressedData = zlib.deflateSync(
        filteredData,
        packer.getDeflateOptions()
      );
      filteredData = null;
      if (!compressedData || !compressedData.length) {
        throw new Error("bad png - invalid compressed data response");
      }
      chunks.push(packer.packIDAT(compressedData));
      chunks.push(packer.packIEND());
      return Buffer.concat(chunks);
    };
  }
});

// ../../zanzarah-modding-tools/node_modules/pngjs/lib/png-sync.js
var require_png_sync = __commonJS({
  "../../zanzarah-modding-tools/node_modules/pngjs/lib/png-sync.js"(exports2) {
    "use strict";
    var parse = require_parser_sync();
    var pack = require_packer_sync();
    exports2.read = function(buffer, options) {
      return parse(buffer, options || {});
    };
    exports2.write = function(png, options) {
      return pack(png, options);
    };
  }
});

// ../../zanzarah-modding-tools/node_modules/pngjs/lib/png.js
var require_png = __commonJS({
  "../../zanzarah-modding-tools/node_modules/pngjs/lib/png.js"(exports2) {
    "use strict";
    var util = require("util");
    var Stream = require("stream");
    var Parser = require_parser_async();
    var Packer = require_packer_async();
    var PNGSync = require_png_sync();
    var PNG = exports2.PNG = function(options) {
      Stream.call(this);
      options = options || {};
      this.width = options.width | 0;
      this.height = options.height | 0;
      this.data = this.width > 0 && this.height > 0 ? Buffer.alloc(4 * this.width * this.height) : null;
      if (options.fill && this.data) {
        this.data.fill(0);
      }
      this.gamma = 0;
      this.readable = this.writable = true;
      this._parser = new Parser(options);
      this._parser.on("error", this.emit.bind(this, "error"));
      this._parser.on("close", this._handleClose.bind(this));
      this._parser.on("metadata", this._metadata.bind(this));
      this._parser.on("gamma", this._gamma.bind(this));
      this._parser.on(
        "parsed",
        function(data) {
          this.data = data;
          this.emit("parsed", data);
        }.bind(this)
      );
      this._packer = new Packer(options);
      this._packer.on("data", this.emit.bind(this, "data"));
      this._packer.on("end", this.emit.bind(this, "end"));
      this._parser.on("close", this._handleClose.bind(this));
      this._packer.on("error", this.emit.bind(this, "error"));
    };
    util.inherits(PNG, Stream);
    PNG.sync = PNGSync;
    PNG.prototype.pack = function() {
      if (!this.data || !this.data.length) {
        this.emit("error", "No data provided");
        return this;
      }
      process.nextTick(
        function() {
          this._packer.pack(this.data, this.width, this.height, this.gamma);
        }.bind(this)
      );
      return this;
    };
    PNG.prototype.parse = function(data, callback) {
      if (callback) {
        let onParsed, onError;
        onParsed = function(parsedData) {
          this.removeListener("error", onError);
          this.data = parsedData;
          callback(null, this);
        }.bind(this);
        onError = function(err) {
          this.removeListener("parsed", onParsed);
          callback(err, null);
        }.bind(this);
        this.once("parsed", onParsed);
        this.once("error", onError);
      }
      this.end(data);
      return this;
    };
    PNG.prototype.write = function(data) {
      this._parser.write(data);
      return true;
    };
    PNG.prototype.end = function(data) {
      this._parser.end(data);
    };
    PNG.prototype._metadata = function(metadata) {
      this.width = metadata.width;
      this.height = metadata.height;
      this.emit("metadata", metadata);
    };
    PNG.prototype._gamma = function(gamma) {
      this.gamma = gamma;
    };
    PNG.prototype._handleClose = function() {
      if (!this._parser.writable && !this._packer.readable) {
        this.emit("close");
      }
    };
    PNG.bitblt = function(src, dst, srcX, srcY, width, height, deltaX, deltaY) {
      srcX |= 0;
      srcY |= 0;
      width |= 0;
      height |= 0;
      deltaX |= 0;
      deltaY |= 0;
      if (srcX > src.width || srcY > src.height || srcX + width > src.width || srcY + height > src.height) {
        throw new Error("bitblt reading outside image");
      }
      if (deltaX > dst.width || deltaY > dst.height || deltaX + width > dst.width || deltaY + height > dst.height) {
        throw new Error("bitblt writing outside image");
      }
      for (let y = 0; y < height; y++) {
        src.data.copy(
          dst.data,
          (deltaY + y) * dst.width + deltaX << 2,
          (srcY + y) * src.width + srcX << 2,
          (srcY + y) * src.width + srcX + width << 2
        );
      }
    };
    PNG.prototype.bitblt = function(dst, srcX, srcY, width, height, deltaX, deltaY) {
      PNG.bitblt(this, dst, srcX, srcY, width, height, deltaX, deltaY);
      return this;
    };
    PNG.adjustGamma = function(src) {
      if (src.gamma) {
        for (let y = 0; y < src.height; y++) {
          for (let x = 0; x < src.width; x++) {
            let idx = src.width * y + x << 2;
            for (let i = 0; i < 3; i++) {
              let sample = src.data[idx + i] / 255;
              sample = Math.pow(sample, 1 / 2.2 / src.gamma);
              src.data[idx + i] = Math.round(sample * 255);
            }
          }
        }
        src.gamma = 0;
      }
    };
    PNG.prototype.adjustGamma = function() {
      PNG.adjustGamma(this);
    };
  }
});

// ../../zanzarah-modding-tools/compiler/portraits.cjs
var require_portraits = __commonJS({
  "../../zanzarah-modding-tools/compiler/portraits.cjs"(exports2, module2) {
    "use strict";
    var fs2 = require("node:fs");
    var path2 = require("node:path");
    var { PNG } = require_png();
    var sheet2 = "Resources/Bitmaps/WIZ000T.BMP";
    function check(value, msg) {
      if (!value) throw Error(msg);
    }
    function decode2(buf, square = true, mask = false) {
      check(Buffer.isBuffer(buf) && buf.length >= 54 && buf.toString("ascii", 0, 2) === "BM", "Expected BMP");
      const width = buf.readInt32LE(18), height = buf.readInt32LE(22), start = buf.readUInt32LE(10);
      const depth = buf.readUInt16LE(28) / 8;
      check(buf.readUInt32LE(14) === 40 && buf.readUInt16LE(26) === 1 && (depth === 3 || mask && depth === 1) && buf.readUInt32LE(30) === 0 && width > 0 && width <= 32768 && height >= 2 && height <= 1024 && start >= 54, "Unsupported fairy sheet");
      if (depth === 1) {
        check(start >= 1078, "Missing mask palette");
        for (let i = 0; i < 256; i++) check(buf.readUIntLE(54 + i * 4, 3) === i * 65793, "Expected grayscale mask");
      }
      const stride = width * depth + 3 & ~3;
      check(start + stride * height <= buf.length, "Truncated fairy sheet");
      const at = (x, y) => start + (height - 1 - y) * stride + x * depth;
      const frames = [];
      let left = 0;
      if (!mask) {
        for (let x = 0; x < width; x++) if (buf.readUIntLE(at(x, 0), 3)) {
          frames.push({ x: left, width: x - left + 1 });
          left = x + 1;
        }
      }
      if (!mask) check(frames.length > 0, "Missing frame markers");
      if (square) check(frames.every((f) => f.width === height - 1), "Expected square portrait frames");
      return { buf, width, height, depth, stride, start, at, frames, size: height - 1 };
    }
    function extract2(src, index) {
      const frame = src.frames[index];
      check(frame, "Missing portrait " + index);
      const size = src.size, img = new PNG({ width: size, height: size });
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const p = src.at(frame.x + x, y + 1), q = (y * size + x) * 4;
        img.data[q] = src.buf[p + 2];
        img.data[q + 1] = src.buf[p + 1];
        img.data[q + 2] = src.buf[p];
        img.data[q + 3] = 255;
      }
      return PNG.sync.write(img);
    }
    var maxBytes = 80 * 1024 * 1024;
    function samples(length, target) {
      const scale = length / target;
      return Array.from({ length: target }, (_, i) => {
        if (scale <= 1) {
          const pos = Math.max(0, Math.min(length - 1, (i + 0.5) * scale - 0.5));
          const a = Math.floor(pos), fraction = pos - a;
          return fraction ? [[a, 1 - fraction], [a + 1, fraction]] : [[a, 1]];
        }
        const start = i * scale, end = Math.min(length, (i + 1) * scale), weights = [];
        for (let j = Math.floor(start); j < end; j++)
          weights.push([j, (Math.min(end, j + 1) - Math.max(start, j)) / scale]);
        return weights;
      });
    }
    function fit(data, size, id, height = size, masked = false) {
      check(Buffer.isBuffer(data) && data.length >= 33 && data.length <= maxBytes && data.toString("ascii", 12, 16) === "IHDR", "Expected PNG for slot " + id);
      const w = data.readUInt32BE(16), h = data.readUInt32BE(20);
      check(w && h && w * h <= 16777216 && Math.max(w, h) <= 65536, "Invalid PNG dimensions for slot " + id);
      const img = PNG.sync.read(data);
      if (w === size && h === height) return img;
      const side = Math.min(w, Math.max(1, Math.round(h * size / height))), rows = Math.min(h, Math.max(1, Math.round(w * height / size)));
      const left = Math.floor((w - side) / 2), top = Math.floor((h - rows) / 2);
      const xs = samples(side, size), ys = samples(rows, height), out = Buffer.alloc(size * height * 4);
      for (let y = 0; y < height; y++) for (let x = 0; x < size; x++) {
        let r = 0, g = 0, b = 0, a = 0;
        for (const [iy, wy] of ys[y]) for (const [ix, wx] of xs[x]) {
          const p = ((iy + top) * w + ix + left) * 4, weight = wy * wx * img.data[p + 3] / 255;
          a += weight;
          r += img.data[p] * weight;
          g += img.data[p + 1] * weight;
          b += img.data[p + 2] * weight;
        }
        const q = (y * size + x) * 4;
        const divisor = masked && a ? a : 1;
        out[q] = Math.round(r / divisor);
        out[q + 1] = Math.round(g / divisor);
        out[q + 2] = Math.round(b / divisor);
        out[q + 3] = masked ? Math.round(a * 255) : 255;
      }
      return { data: out };
    }
    function build(base, icons) {
      const src = decode2(base), size = src.size;
      let count = src.frames.length;
      for (const [id] of icons) {
        check(Number.isInteger(id) && id >= 0 && (id + 1) * size <= 32768, "Invalid portrait slot " + id);
        count = Math.max(count, id + 1);
      }
      const width = Math.max(src.width, count * size), stride = width * 3 + 3 & ~3;
      const buf = width === src.width ? Buffer.from(base) : Buffer.alloc(src.start + stride * src.height);
      if (width !== src.width) {
        base.copy(buf, 0, 0, src.start);
        buf.writeUInt32LE(buf.length, 2);
        buf.writeInt32LE(width, 18);
        buf.writeUInt32LE(stride * src.height, 34);
        for (let i = 0; i < src.height; i++) base.copy(buf, src.start + i * stride, src.start + i * src.stride, src.start + i * src.stride + src.width * 3);
      }
      const at = (x, y) => src.start + (src.height - 1 - y) * stride + x * 3;
      for (let id = src.frames.length; id < count; id++) {
        for (let y = 0; y < src.height; y++) buf.fill(0, at(id * size, y), at((id + 1) * size, y));
        buf.writeUIntLE(16777215, at((id + 1) * size - 1, 0), 3);
      }
      for (const [id, data] of icons) {
        const img = fit(data, size, id);
        for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
          const p = at(id * size + x, y + 1), q = (y * size + x) * 4;
          for (let c = 0; c < 3; c++) buf[p + c] = Math.round(img.data[q + 2 - c] * img.data[q + 3] / 255);
        }
      }
      check(decode2(buf).frames.length === count, "Portrait marker mismatch");
      return buf;
    }
    function readIcon(root, file) {
      check(typeof file === "string" && /^icons\/[a-zA-Z0-9_-]+\.png$/i.test(file), "Invalid icon path");
      const dir = fs2.realpathSync(root), p = fs2.realpathSync(path2.join(dir, file));
      check(path2.dirname(p) === path2.join(dir, "icons") && fs2.statSync(p).size <= maxBytes, "Invalid icon source");
      return fs2.readFileSync(p);
    }
    function compose(base, rows, sources, ordered = false) {
      const ids = /* @__PURE__ */ new Map(), icons = /* @__PURE__ */ new Map(), report = [];
      for (const [uid, row] of Object.entries(rows)) {
        const id = row.cardId >>> 16;
        check((row.cardId >>> 8 & 255) === 2 && !ids.has(id), "Invalid or duplicate fairy number " + id);
        ids.set(id, uid);
      }
      for (const { mod, dir } of sources) {
        const seen = /* @__PURE__ */ new Set();
        for (const entry of mod.icons || []) {
          const { db, uid, file } = entry;
          check(db === 1 && Object.hasOwn(rows, uid) && !seen.has(uid), "Unknown or duplicate fairy " + uid);
          seen.add(uid);
          const id = rows[uid].cardId >>> 16;
          check(ordered || !icons.has(id), "Portrait conflict " + uid);
          icons.set(id, readIcon(dir, file));
          report.push({ uid, id, source: mod.modId, file });
        }
      }
      return { bmp: build(base, icons), report };
    }
    function growText(texture, opacity, count) {
      const source = decode2(texture, false), mask = decode2(opacity, false, true);
      check(source.width === mask.width && source.height === mask.height, "Mismatched icon mask");
      if (count <= source.frames.length) return [Buffer.from(texture), Buffer.from(opacity)];
      const last = source.frames.at(-1), start = last.x + last.width;
      const width = start + (count - source.frames.length) * source.size;
      check(width <= 32768 && count <= 1e3, "Inline atlas is full");
      return [source, mask].map((src) => {
        const stride = width * src.depth + 3 & ~3;
        const out = Buffer.alloc(src.start + stride * src.height);
        src.buf.copy(out, 0, 0, src.start);
        out.writeUInt32LE(out.length, 2);
        out.writeInt32LE(width, 18);
        out.writeUInt32LE(stride * src.height, 34);
        for (let i = 0; i < src.height; i++) src.buf.copy(out, src.start + i * stride, src.start + i * src.stride, src.start + i * src.stride + start * src.depth);
        if (src === source) for (let x = start + src.size - 1; x < width; x += src.size)
          out.writeUIntLE(16777215, src.start + (src.height - 1) * stride + x * 3, 3);
        return out;
      });
    }
    function paintText(texture, opacity, icons) {
      const tex = decode2(texture, false), mask = decode2(opacity, false, true);
      check(tex.width === mask.width && tex.height === mask.height, "Mismatched icon mask");
      for (const [id, png] of icons) {
        const frame = tex.frames[id];
        check(frame, "Missing inline frame " + id);
        const { x: left, width } = frame;
        const { data } = fit(png, width, id, tex.size, true);
        for (let y = 0; y < tex.size; y++) for (let x = 0; x < width; x++) {
          const q = 4 * (y * width + x), p = tex.at(left + x, y + 1), m = mask.at(left + x, y + 1);
          for (let c = 0; c < 3; c++) texture[p + c] = data[q + 2 - c];
          opacity.fill(data[q + 3], m, m + mask.depth);
        }
      }
    }
    module2.exports = { decode: decode2, extract: extract2, build, compose, sheet: sheet2, growText, paintText, readIcon };
  }
});

// ../../zanzarah-modding-tools/compiler/portrait-profile.cjs
var require_portrait_profile = __commonJS({
  "../../zanzarah-modding-tools/compiler/portrait-profile.cjs"(exports2, module2) {
    "use strict";
    var { planFairies: planFairies2, planNumbers } = require_fairy_ids();
    var { merge } = require("./merge.cjs");
    var { unpack: unpack2 } = require("./campaign.cjs");
    var { sheet: sheet2, compose, build, decode: decode2, growText, paintText, readIcon } = require_portraits();
    function compileProfile2(root, entries, readBase, previous) {
      const table = "Data/_fb0x01.fbs";
      const original = readBase(table);
      const base = unpack2(1, original);
      let { mods, mapping } = planFairies2(base, entries.map((e) => e.mod), previous);
      if (previous?.items) mapping.items = previous.items;
      const itemIcons = new Set(mods.flatMap((m) => (m.icons || []).filter((i) => i.db === 4).map((i) => i.uid)));
      const added = mods.flatMap((m) => m.database?.add || []).filter((x) => x.db === 4);
      if (added.some((x) => itemIcons.has(x.uid))) {
        const items = unpack2(4, readBase("Data/_fb0x04.fbs"));
        const count = decode2(readBase("Resources/Bitmaps/ITM000T.BMP")).frames.length;
        const selected = mods.map((m) => ({ ...m, database: { add: m.database?.add?.filter((x) => x.db === 4 && itemIcons.has(x.uid)) || [] } }));
        for (const x of added) if (!itemIcons.has(x.uid) && Number.isInteger(x.values?.cardId)) items[x.uid] = x.values;
        const plan = planNumbers(items, selected, previous?.items, 4, count);
        mapping.items = plan.mapping;
        const numbers = new Map(plan.mapping.records.map((x) => [x.uid, x.number]));
        for (const row of added) if (itemIcons.has(row.uid)) {
          const number = numbers.get(row.uid);
          if (number < count) throw Error("Item reservation overlaps base " + row.uid);
          if (row.values.cardId !== void 0 && row.values.cardId !== number * 65536) throw Error("Explicit item number conflicts with profile " + row.uid);
          row.values.cardId = number * 65536;
        }
      }
      const counts = resolveSymbols(mods, readBase, mapping.items);
      const sources = mods.map((mod, i) => ({ mod, dir: entries[i].dir }));
      const data = [];
      for (const [i, mod] of mods.entries()) {
        const { icons, ...rest } = mod;
        if (icons !== void 0 && (!Array.isArray(icons) || !icons.length)) throw Error("Invalid icons");
        if (!icons || Object.keys(rest).some((k) => !["version", "modId", "requires", "release"].includes(k))) data.push({ name: entries[i].name, mod: rest });
        else if (rest.requires || !rest.modId || rest.version !== 1) throw Error("Invalid standalone portraits");
      }
      const supplied = new Set(sources.flatMap((e) => (e.mod.icons || []).filter((icon) => icon.db === 1).map((icon) => icon.uid)));
      for (const mod of mods) for (const row of mod.database?.add || []) {
        if (row.db === 1 && !supplied.has(row.uid)) throw Error("Missing new fairy portrait " + row.uid);
      }
      const { files, report } = data.length ? merge(root, data, readBase) : { files: {}, report: [] };
      const rows = unpack2(1, files[table] || original);
      for (const { uid, number } of mapping.records) {
        if (rows[uid] && rows[uid].cardId >>> 16 !== number) throw Error("Unstable fairy number " + uid);
      }
      if (Object.keys(files).some((f) => f.toLowerCase() === sheet2.toLowerCase())) throw Error("Sheet already modified");
      const fairies = sources.map(({ mod, dir }) => ({ dir, mod: { ...mod, icons: mod.icons?.filter((icon) => icon.db === 1) } }));
      const result = fairies.some((e) => e.mod.icons?.length) ? compose(readBase(sheet2), rows, fairies, true) : { report: [] };
      const owners = /* @__PURE__ */ new Map();
      for (const item of result.report) {
        if (owners.has(item.uid)) report.push("portrait " + item.uid + " " + owners.get(item.uid) + " -> " + item.source);
        owners.set(item.uid, item.source);
      }
      if (result.bmp) files[sheet2] = result.bmp;
      composeInline(sources, files, report, readBase, counts, mapping.items);
      return { files, report, mapping, portraits: result.report };
    }
    function resolveSymbols(mods, readBase, items) {
      const slots = { INF000: [1], FSP000: [2], CLS000: [4], CLS001: [5, 7], LOG000: [6] };
      const symbols = /* @__PURE__ */ new Map(), counts = /* @__PURE__ */ new Map();
      for (const mod of mods) for (const icon of mod.icons || []) {
        if (icon.db !== void 0 || !icon.uid) continue;
        if (!Object.hasOwn(slots, icon.sheet) || !/^[A-F0-9]{8}$/.test(icon.uid) || icon.frame !== void 0) throw Error("Invalid symbol");
        const key = icon.sheet + ":" + icon.uid;
        if (!symbols.has(key)) symbols.set(key, []);
        symbols.get(key).push(icon);
      }
      for (const key of [...symbols.keys()].sort()) {
        const icons = symbols.get(key), name = icons[0].sheet;
        const number = counts.get(name) ?? decode2(readBase("Resources/Bitmaps/" + name + "T.BMP"), false).frames.length;
        counts.set(name, number + 1);
        for (const icon of icons) icon.frame = number;
      }
      function expand(text) {
        if (typeof text !== "string") return text;
        return text.replace(/\{icon:(\w+):([A-F0-9]{8}):(\d)\}/g, (_, name, uid, slot) => {
          if (name === "ITM000" && slot === "3") {
            const saved = items?.records.find((x) => x.uid === uid);
            if (saved && mods.some((m) => m.database?.add?.some((x) => x.db === 4 && x.uid === uid))) return "{3" + String(saved.number).padStart(2, "0") + "}";
            throw Error("Missing added item " + uid);
          }
          const icon = symbols.get(name + ":" + uid)?.[0];
          if (!icon || !slots[name].includes(+slot)) throw Error("Missing inline icon or invalid slot " + uid);
          return "{" + slot + String(icon.frame).padStart(2, "0") + "}";
        });
      }
      for (const { database } of mods) {
        for (const r of database?.add || []) if (r.db === 2 && typeof r.values?.text === "string") r.values.text = expand(r.values.text);
        for (const c of database?.changes || []) if (c.db === 2 && c.key === "text") c.value = expand(c.value);
      }
      return counts;
    }
    function composeInline(sources, files, report, readBase, counts, reserved) {
      const bases = /* @__PURE__ */ new Map(), groups = /* @__PURE__ */ new Map(), table = "Data/_fb0x04.fbs";
      let items;
      for (const { mod, dir } of sources) {
        const seen = /* @__PURE__ */ new Set();
        for (const icon of mod.icons || []) {
          if (icon.db === 1) continue;
          let { sheet: name, frame } = icon;
          if (icon.db === 4) {
            items ??= unpack2(4, files[table] || readBase(table));
            const row = items[icon.uid];
            if (!row || !Number.isInteger(row.cardId) || (row.cardId & 65280) !== 0) throw Error("Unknown item " + icon.uid);
            name = "ITM000";
            frame = row.cardId >>> 16;
            const saved = reserved?.records.find((x) => x.uid === icon.uid);
            if (saved && saved.number !== frame) throw Error("Unstable item number " + icon.uid);
          } else if (icon.db !== void 0 || !["ITM000", "CLS000", "CLS001", "FSP000", "INF000", "LOG000"].includes(name)) {
            throw Error("Invalid inline sheet");
          }
          if (icon.db === void 0 && !icon.uid) {
            if (!bases.has(name)) bases.set(name, decode2(readBase("Resources/Bitmaps/" + name + "T.BMP"), false).frames.length);
            if (frame >= bases.get(name)) throw Error("Use UID for a new frame " + name + "-" + frame);
          }
          const key = name + "-" + frame;
          if (!Number.isInteger(frame) || frame < 0 || frame > 65535 || seen.has(key)) throw Error("Invalid or duplicate frame " + key);
          seen.add(key);
          if (!groups.has(name)) groups.set(name, /* @__PURE__ */ new Map());
          const group = groups.get(name), prior = group.get(frame);
          if (prior) report.push(key + " " + prior.owner + " -> " + mod.modId);
          group.set(frame, { owner: mod.modId, dir, file: icon.file });
        }
      }
      for (const [name, group] of groups) {
        const texture = "Resources/Bitmaps/" + name + "T.BMP", mask = "Resources/Bitmaps/" + name + "M.BMP";
        const icons = /* @__PURE__ */ new Map();
        for (const [id, { dir, file }] of group) icons.set(id, readIcon(dir, file));
        if (name === "ITM000") files[texture] = build(readBase(texture), icons);
        else {
          const [color, alpha] = growText(readBase(texture), readBase(mask), counts.get(name) || 0);
          files[texture] = color;
          files[mask] = alpha;
          paintText(files[texture], files[mask], icons);
        }
      }
    }
    module2.exports = { compileProfile: compileProfile2 };
  }
});

// ../../zanzarah-modding-tools/compiler/commands.json
var require_commands = __commonJS({
  "../../zanzarah-modding-tools/compiler/commands.json"(exports2, module2) {
    module2.exports = {
      "!": "say",
      C: "setModel",
      '"': "choice",
      "#": "waitForUser",
      $: "label",
      "&": "setCamera",
      "%": "exit",
      "'": "wizform",
      "(": "spell",
      "8": "else",
      ")": "changeWaypoint",
      "*": "fight",
      "+": "lookAtPlayer",
      ",": "changeDatabase",
      "-": "removeNpc",
      ".": "catchWizform",
      "0": "killPlayer",
      "5": "tradingCurrency",
      "2": "tradingItem",
      "3": "tradingSpell",
      "4": "tradingWizform",
      "1": "givePlayerCards",
      B: "setupGambling",
      "6": "ifPlayerHasCards",
      "@": "ifPlayerHasSpecials",
      "=": "ifTriggerIsActive",
      "9": "removePlayerCards",
      ":": "moveSystem",
      "?": "movementSpeed",
      ";": "modifyWizform",
      "<": "lockUserInput",
      ">": "modifyTrigger",
      A: "playAnimation",
      D: "ifIsWizform",
      E: "startPrelude",
      F: "npcWizFormEscapes",
      G: "dance",
      H: "setGlobal",
      I: "beginIf_global",
      J: "talk",
      K: "goto",
      L: "gotoRandomLabel",
      M: "ask",
      N: "chafferWizForms",
      O: "setNpcType",
      P: "deployNpcAtTrigger",
      Q: "delay",
      R: "gotoLabelByRandom",
      S: "ifCloseToWaypoint",
      T: "removeWizForms",
      U: "ifNpcModifierHasValue",
      V: "setNpcModifier",
      W: "defaultWizForm",
      X: "idle",
      Y: "ifPlayerIsClose",
      Z: "ifNumberOfNpcsIs",
      "[": "startEffect",
      "\\": "setTalkLabels",
      "]": "setCollision",
      "^": "tradeWizform",
      _: "createDynamicItems",
      "`": "playVideo",
      a: "removeNpcAtTrigger",
      b: "revive",
      c: "lookAtTrigger",
      d: "ifTriggerIsEnabled",
      e: "playSound",
      f: "playInArena",
      g: "startActorEffect",
      h: "endActorEffect",
      i: "createSceneObjects",
      j: "evolveWizForm",
      k: "removeBehaviour",
      l: "unlockDoor",
      m: "endGame",
      n: "defaultDeck",
      o: "subGame",
      p: "modifyEffect",
      q: "playPlayerAnimation",
      s: "playAmyVoice",
      r: "createDynamicModel",
      t: "deploySound",
      u: "givePlayerPresent",
      "7": "endIf"
    };
  }
});

// ../../zanzarah-modding-tools/compiler/language.js
var require_language = __commonJS({
  "../../zanzarah-modding-tools/compiler/language.js"(exports2, module2) {
    var scriptEnums = {
      animation: "Idle0 Jump Run RunForwardLeft RunForwardRight Back Dance Fall Rotate Right Left Idle1 Idle2 Talk0 Talk1 Talk2 Talk3 Walk0 Walk1 Walk2 SpecialIdle0 SpecialIdle1 SpecialIdle2 FlyForward FlyBack FlyLeft FlyRight Loadup Hit Joy ThudGround UseFairyPipe UseSeaShell Smith Astonished Surprise0 Surprise1 Stop ThudGround2 PixieFlounder JumpHigh".split(" "),
      npcType: ["Biped", "Pixie", "PlantBlocker", "Flying", "Item", "Dead"],
      cardType: ["Item", "Spell", "Fairy"],
      talkMode: ["Exit", "YesNo", "Continue"],
      gameType: ["ChestPuzzle", "ElfGame"],
      objectType: ["Platforms", "Items"],
      rotationMode: ["Hard", "Smooth", "Billboard"],
      waypointMode: ["FarthestFromPlayer", "LuckyNearest", "Random"],
      metalDoor: ["NonMetal", "Metal"],
      special: ["HasFivePixies", "HasAFairy", "HasAtLeastNFairies", "HasFairyOfClass"],
      silent: ["Spoken", "Silent"],
      solid: ["PassThrough", "Solid"],
      actor: ["Self", "Player"]
    };
    function language(api, dialog, arenas) {
      const names = new Map(api.map((a) => [a.name, a])), ops = new Map(api.map((a) => [a.op, a]));
      const params = {
        say: "dialogUID.silent",
        choice: "label.dialogUID",
        talk: "dialogUID.mode",
        label: "label",
        goto: "label",
        setCamera: "cameraMode",
        changeWaypoint: "waypoint.waypoint",
        fight: "arena.multipleEnemies",
        setModel: "model",
        createSceneObjects: "objectType",
        createDynamicItems: "item.count.trigger",
        unlockDoor: "id.metalDoor",
        moveSystem: "waypointMode.category",
        lookAtPlayer: "duration.rotationMode",
        ifPlayerHasSpecials: "special.value",
        delay: "duration",
        playAnimation: "animation.duration",
        playPlayerAnimation: "animation.duration",
        setNpcType: "npcType",
        playAmyVoice: "sound",
        setTalkLabels: "label.label.talkMode",
        ifTriggerIsActive: "trigger",
        ifTriggerIsEnabled: "trigger",
        modifyTrigger: "enable.scene.trigger",
        removeNpcAtTrigger: "trigger",
        lookAtTrigger: "duration.trigger",
        deployNpcAtTrigger: "trigger.actor",
        setNpcModifier: "scene.trigger.value",
        setCollision: "solid",
        subGame: "gameType.size.label",
        givePlayerCards: "count.cardType.id",
        removePlayerCards: "count.cardType.id",
        ifPlayerHasCards: "count.cardType.id"
      };
      const slot = (a, i) => params[a.name]?.split(".")[i];
      function category(source) {
        const models = new Set(Array.from(source.matchAll(/^C\.(\w+)\r?$/gm), (m) => m[1].toLowerCase()));
        const types = new Set(Array.from(source.matchAll(/^O\.([0-5])\r?$/gm), (m) => scriptEnums.npcType[m[1]]));
        const model = models.size === 1 ? [...models][0] : "";
        const type = types.size === 1 ? [...types][0] : "";
        const badges = [
          [/^d0[01]\ds/, "Dwarf", "#ffbc65", "M1 2h10L9 9l-3 3-3-3z M4 4v3h1V4z M7 4v3h1V4z"],
          [/^(g0[01]\d|u20[01])s/, "Goblin", "#abd467", "M0 1l4 3h4l4-3-2 6-4 4-4-4z M3 5l2 2V5z M9 5H7v2z"],
          [/^u0[01]\ds/, "Dark elf", "#ce9eff", "M10 1a5.5 5.5 0 1 0 1 9Q3 10 10 1"],
          [/^(g[23]0\d|w00[01])s/, "Elf", "#5ce4c3", "M11 1Q0 1 2 9l6-5-5 6q9 1 8-9"],
          [/^x00[02]s/, "Skeleton", "#e3dcc7", "M1 6a5 5 0 1 1 10 0L9 8v3H3V8z M3 5v2h2V5z M7 5v2h2V5z"],
          [/^i00[0-3]s/, "Object", "#f0b778", "M1 3l5-3 5 3-5 3z M1 5l4 2v5L1 9z M11 5L7 7v5l4-3z"]
        ];
        const match = badges.find(([re]) => re.test(model));
        if (match) return { label: match[1], color: match[2], path: match[3], ref: model };
        const other = {
          Flying: ["#75dafa", "M0 11Q1 1 12 1l-2 3H6l3 1-2 2H4l2 1z"],
          Pixie: ["#f5a1dd", "M0 1Q6 1 6 6Q6 1 12 1L9 7Q11 12 6 9Q1 12 3 7z"],
          PlantBlocker: ["#a4d16e", "M5 12V7Q0 7 0 2q6 0 6 4Q6 0 12 0q0 7-5 7v5z"],
          Item: ["#efc477", "M6 0l5 6-5 6-5-6z"],
          Dead: ["#c4c6ce", "M4 1h4v3h3v3H8v5H4V7H1V4h3z"]
        };
        if (other[type]) return { label: type, color: other[type][0], path: other[type][1], ref: model || type };
      }
      function tokens(line) {
        const text = line.trimStart();
        if (!text || text.startsWith("//")) return [];
        const parts = [], start = line.length - text.length;
        let from = start, quoted = false;
        for (let i = start + 1; i < line.length; i++) {
          if (quoted && line[i] === "\\") {
            i++;
            continue;
          }
          if (line[i] === '"') quoted = !quoted;
          if (!quoted && line[i] === ".") {
            parts.push({ value: line.slice(from, i), from, end: i });
            from = i + 1;
          }
        }
        parts.push({ value: line.slice(from), from, end: line.length });
        return parts;
      }
      function context(line, column) {
        const parts = tokens(line), command = parts[0]?.value, entry = names.get(command) || ops.get(command);
        if (!entry) return;
        const i = parts.findIndex((p) => p.end >= column - 1) - 1;
        return { entry, parts, i, key: slot(entry, i), value: parts[i + 1]?.value };
      }
      const literals = /* @__PURE__ */ new Map(), ids = /* @__PURE__ */ new Map();
      for (const [id, text] of Object.entries(dialog)) {
        let literal = JSON.stringify(text), n = 1;
        while (ids.has(literal)) literal = JSON.stringify(text + " [" + ++n + "]");
        ids.set(literal, id);
        literals.set(id, literal);
      }
      function translate(source, toIds = false) {
        return source.split("\n").map((line) => {
          const parts = tokens(line), cmd = parts[0]?.value, entry = names.get(cmd) || ops.get(cmd);
          if (!entry) return line;
          const part = parts.find((p, index) => slot(entry, index - 1) === "dialogUID");
          if (!part) return line;
          const replacement = toIds ? ids.get(part.value) : literals.get(part.value);
          return replacement ? line.slice(0, part.from) + replacement + line.slice(part.end) : line;
        }).join("\n");
      }
      function dialogue(value) {
        return dialog[value.trim().toUpperCase().padStart(8, "0")];
      }
      function explain(line, column, source, scripts, scene) {
        const ctx = context(line, column);
        if (!ctx) return;
        const { entry, parts, i, key, value } = ctx;
        const purposes = { say: "Show dialogue with optional voice playback", choice: "Offer a reply and jump to its label", talk: "Show a dialogue line", goto: "Jump to a label", label: "Define a jump target", setCamera: "Switch camera mode", setModel: "Assign an actor model", setNpcType: "Set NPC behaviour", changeWaypoint: "Change the NPC waypoint", delay: "Pause script execution", waitForUser: "Wait for player input", exit: "End this script", playAnimation: "Play an NPC animation", playPlayerAnimation: "Play a player animation", setCollision: "Set whether the NPC blocks movement" };
        let title = i < 0 ? entry.name : key || "Argument " + (i + 1);
        let detail = i < 0 ? purposes[entry.name] || signature(entry) : value;
        if (key === "dialogUID") {
          title = "Dialogue";
          detail = ids.has(value) ? "Linked to game dialogue" : dialogue(value) || "Choose an existing dialogue line";
        }
        if (arenas && entry.name === "fight" && i <= 0) detail = arenas.describe(parts[1]?.value, parts[2]?.value);
        const values = scriptEnums[key];
        if (values) {
          const n = values.includes(value) ? values.indexOf(value) : /^\d+$/.test(value) ? Number(value) : -1;
          if (values[n]) detail = values[n] + " \xB7 " + n + (key === "silent" ? n ? " \xB7 Skip voice playback" : " \xB7 Play available voice" : "");
        }
        if (key === "label" && value) {
          const n = source().split("\n").findIndex((l) => {
            const p = parse(l);
            return p.entry?.name === "label" && p.args[0] === value;
          });
          if (n >= 0) detail = value + " \xB7 Line " + (n + 1);
        }
        if (key === "actor") {
          const npc = scripts.find((s) => s.db === 5 && s.uid === value.toUpperCase().padStart(8, "0"));
          if (npc) detail = [npc.displayName, npc.name, npc.uid].filter(Boolean).join(" \xB7 ");
        }
        if (key === "trigger" || key === "waypoint") {
          const current = scene(), target = entry.name === "modifyTrigger" ? parts[2]?.value : entry.name === "setNpcModifier" ? parts[1]?.value : null;
          if (target == null || +target < 0 || +target === Number(current.number)) {
            const t = current.triggers?.find((t2) => String(t2.id) === value && (key === "trigger" || t2.kind === 5));
            if (t) detail = t.name + " \xB7 " + current.name;
          }
        }
        if (entry.name === "delay" && value && /^\d+$/.test(value)) detail = Number(value) / 10 + " s";
        return { title, detail, entry };
      }
      function format(parsed, raw) {
        const { entry, args } = parsed;
        return (raw ? entry.op : entry.name) + args.map((value, i) => {
          const values = scriptEnums[slot(entry, i)];
          if (!values) return "." + value;
          const index = values.indexOf(value);
          if (raw) return "." + (index < 0 ? value : index);
          return "." + (/^(0|[1-9]\d*)$/.test(value) ? values[value] ?? value : value);
        }).join("");
      }
      function hints(before, source, scripts, scene, raw) {
        const text = before.trimStart();
        if (text.startsWith("//")) return [];
        const parts = tokens(text).map((p) => p.value);
        const cmd = parts[0], entry = names.get(cmd) || ops.get(cmd);
        if (parts.length < 2) return complete(text).map((a) => ({ value: raw ? a.op : a.name, title: a.name, detail: signature(a), doc: a.examples.join("\n"), kind: "Function" }));
        if (!entry) return [];
        const i = parts.length - 2, key = slot(entry, i), items = [];
        if (key === "arena" && arenas) return arenas.items.slice();
        const add = (value, title, detail, kind = "Reference") => items.push({ value: String(value), title: String(title), detail, kind });
        const values = scriptEnums[key];
        if (values) values.forEach((v, n) => add(raw ? n : v, v, key + " \xB7 " + n, "EnumMember"));
        if (key === "dialogUID") for (const [uid, t] of Object.entries(dialog)) add(uid, t.replace(/\s+/g, " "), "", "Text");
        if (key === "label" && entry.name !== "label") {
          const labels = /* @__PURE__ */ new Set();
          for (const line of source.split("\n")) {
            const p = parse(line);
            if (p.entry?.name === "label") labels.add(p.args[0]);
          }
          for (const id of labels) if (id) add(id, "Label " + id, "Current script");
        }
        if (key === "actor") {
          const seen = /* @__PURE__ */ new Set();
          for (const s of scripts) if (s.db === 5 && !seen.has(s.uid)) {
            seen.add(s.uid);
            add(s.uid, (s.displayName || s.name) + " \xB7 " + s.uid, "NPC \xB7 " + s.name);
          }
        }
        if (key === "trigger" || key === "waypoint") {
          const sceneArg = entry.name === "modifyTrigger" ? parts[2] : entry.name === "setNpcModifier" ? parts[1] : null;
          if (sceneArg != null && +sceneArg >= 0 && +sceneArg !== Number(scene.number)) return items;
          for (const t of scene.triggers || []) if (key === "trigger" || t.kind === 5) add(t.id, t.name, scene.name);
        }
        if (key === "model") {
          const models = /* @__PURE__ */ new Set();
          for (const s of scripts) for (const m of s.source.matchAll(/^C\.(\w+)/gm)) models.add(m[1]);
          for (const name of models) add(name, name, "Actor model used by game scripts");
        }
        return items;
      }
      function complete(prefix = "") {
        return api.filter((a) => a.name.toLowerCase().includes(prefix.toLowerCase()) || a.op === prefix);
      }
      function signature(a) {
        return a.name + (params[a.name] ? "." + params[a.name] : a.examples[0]?.slice(1) || "");
      }
      function parse(raw) {
        const line = raw.trim(), cmd = line.match(/^.[a-zA-Z0-9_]*/)?.[0], entry = names.get(cmd) || ops.get(cmd);
        if (!entry) return { error: "Unknown command " + cmd };
        const rest = line.slice(cmd.length), args = rest.match(/\.(?:"(?:\\.|[^"\\])*"|-?\w+)/g) || [];
        if (args.join("") !== rest) return { error: "Use dot-separated arguments or a quoted string" };
        return { entry, args: args.map((s) => s.slice(1)), rest };
      }
      function analyze(source) {
        const errors = [], labels = /* @__PURE__ */ new Set(), jumps = [], output = [], long = [];
        const warn = (line, message, severity = "error") => errors.push({ line, message, severity });
        source.split(/\r?\n/).forEach((raw, index) => {
          const line = index + 1;
          if (!raw.trim() || raw.trim().startsWith("//")) return;
          const { error, entry: a, args } = parse(raw);
          if (error) return warn(line, error);
          const parsed = { entry: a, args };
          const numeric = format(parsed, true);
          output.push(numeric);
          long.push(format(parsed, false));
          args.forEach((value, i) => {
            const key = slot(a, i), values = scriptEnums[key];
            if (values && !values.includes(value) && !(/^-?\d+$/.test(value) || key === "actor" && /^[a-f0-9]{1,8}$/i.test(value))) warn(line, "Unknown " + key + " " + value);
          });
          if (a.forms.length && !a.forms.includes(args.length)) warn(line, "Observed argument count for " + a.name + " is " + a.forms.join(" or "), "warning");
          if (["!", "J", '"'].includes(a.op)) {
            const uid = args[a.op === '"' ? 1 : 0];
            if (!/^[a-f0-9]{1,8}$/i.test(uid || "")) warn(line, "Expected one to eight hexadecimal digits for dialogue UID");
            else if (!dialog[uid.toUpperCase().padStart(8, "0")]) warn(line, "Unknown dialogue UID " + uid, "warning");
          }
          if (["$", "K", '"'].includes(a.op)) {
            if (!/^-?\d+$/.test(args[0])) warn(line, "Expected numeric label");
            if (a.op === "$") {
              if (labels.has(args[0])) warn(line, "Duplicate label " + args[0], "warning");
              labels.add(args[0]);
            } else jumps.push([line, args[0]]);
          }
          if (a.op === "!" && !(/^-?\d+$/.test(args[1]) || scriptEnums.silent.includes(args[1]))) warn(line, "Missing or invalid silent flag");
        });
        for (const [line, id] of jumps) if (!labels.has(id)) warn(line, "Missing label " + id, "warning");
        return { errors, compiled: output.join("\n") + "\n", expanded: long.join("\n") + "\n" };
      }
      return { translate, literals, ids, category, context, dialogue, tokens, explain, analyze, complete, signature, parse, hints, format, slot };
    }
    if (typeof module2 !== "undefined") module2.exports = language;
  }
});

// ../../zanzarah-modding-tools/compiler/native.js
var require_native = __commonJS({
  "../../zanzarah-modding-tools/compiler/native.js"(exports2, module2) {
    function nativeScripts(commands, language) {
      const filename = (id) => "Data/_fb0x0" + id + ".fbs";
      const text = new TextDecoder("windows-1251");
      const encoder = new TextEncoder();
      function rows(bytes) {
        const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        let p = 0;
        function word() {
          const n = view.getUint32(p, true);
          p += 4;
          return n;
        }
        const out = [], seen = /* @__PURE__ */ new Set();
        for (let n = word(); n > 0; n--) {
          const uid = word().toString(16).padStart(8, "0").toUpperCase();
          if (seen.has(uid)) throw Error("Duplicate UID " + uid);
          seen.add(uid);
          const cells = [];
          for (let count = word(); count > 0; count--) {
            const type = word(), col = word(), size = word(), offset = p;
            p += size;
            if (p > bytes.length) throw Error("Truncated field " + uid);
            const value = type === 0 ? text.decode(bytes.subarray(offset, p)).replace(/\0$/, "") : "";
            cells.push({ type, col, offset, size, text: value });
          }
          out.push({ uid, cells });
        }
        if (p !== bytes.length) throw Error("Unsupported FBS layout");
        return out;
      }
      function catalog(tables, emptyItems) {
        const scripts = [], dialog = {}, api = Object.entries(commands).map(([op, name]) => ({ op, name, forms: [], examples: [] }));
        for (const { uid, cells } of rows(tables[6])) dialog[uid] = cells[0].text;
        for (const db of [5, 4]) for (const { uid, cells } of rows(tables[db])) {
          for (const i of db === 5 ? [1, 2, 3, 4, 5] : [4]) {
            const cell = cells[i];
            if (!cell?.text.trim() && !(db === 4 && cell?.text === "" && cell.size === 1 && emptyItems?.has(uid))) continue;
            if (cell.type !== 0 || !(db === 5 ? cell.col === 23 + i : [19, 32].includes(cell.col)) || tables[db][cell.offset + cell.size - 1] !== 0 || /[^\x01-\x7f]/.test(cell.text)) throw Error("Unsupported script field " + uid);
            const type = db === 4 ? "Item" : ["", "Trigger", "Init", "Update", "Defeated", "Victorious"][i];
            scripts.push({ id: db + "-" + uid + "-" + i, db, uid, type, name: db === 5 ? cells[6]?.text || uid : "Item " + uid, source: cell.text, offset: cell.offset, size: cell.size });
            for (const raw of cell.text.split(/\r?\n/)) {
              const line = raw.trim(), entry = api.find((c) => c.op === line[0]);
              if (!entry) continue;
              const count = (line.slice(1).match(/\.(?:"(?:\\.|[^"])*"|[^.]+)/g) || []).length;
              if (!entry.forms.includes(count)) entry.forms.push(count);
              if (entry.examples.length < 3 && !entry.examples.includes(line)) entry.examples.push(line);
            }
          }
        }
        return { scripts, dialog, api };
      }
      function compile(tables, project, emptyItems) {
        if (project?.version !== 1 || !Array.isArray(project.scripts) || !project.scripts.length) throw Error("Expected a version 1 script mod");
        const { scripts, dialog, api } = catalog(tables, emptyItems), lang = language(api, dialog);
        const patches = /* @__PURE__ */ new Map(), seen = /* @__PURE__ */ new Set();
        for (const { id, source, expected } of project.scripts) {
          const entry = scripts.find((s) => s.id === id);
          if (!entry || seen.has(id)) throw Error("Missing or duplicate script " + id);
          seen.add(id);
          if (typeof source !== "string" || source.length > 25e4) throw Error("Invalid source for " + id);
          const result = lang.analyze(source);
          const baseline = new Set(lang.analyze(entry.source).errors.map((e) => e.message));
          const problem = result.errors.find((e) => e.severity === "error" || !baseline.has(e.message));
          if (problem) throw Error(id + " line " + problem.line + ": " + problem.message);
          if (!result.compiled.trim() || /[^\x20-\x7e\n]/.test(result.compiled)) throw Error("Empty or non-ASCII instructions for " + id);
          const original = entry.source.replaceAll("\r", "");
          if (expected !== void 0 && original !== expected && original !== result.compiled) throw Error("Base script changed: " + id);
          if (original === result.compiled) continue;
          const lines = new Set(original.split("\n"));
          for (const line of result.compiled.trimEnd().split("\n")) {
            if (lines.has(line)) continue;
            const { entry: command, args } = lang.parse(line);
            if (!command?.forms.length) throw Error("No observed signature for " + line);
            if (!scripts.some((s) => s.type === entry.type && s.source.split("\n").some((l) => l[0] === command.op && lang.parse(l).args?.length === args.length))) throw Error("Wrong command context: " + line);
            if (command.op === ";" && !args.every((x) => /^-?\d+$/.test(x) && Number(x) >= -2147483648 && Number(x) <= 2147483647)) throw Error("Expected two integers for modifyWizform");
          }
          const data = encoder.encode(result.compiled.replaceAll("\n", entry.source.includes("\r\n") ? "\r\n" : "\n") + "\0");
          const group = patches.get(entry.db) ?? [];
          group.push({ ...entry, data });
          patches.set(entry.db, group);
        }
        const output = {};
        for (const [db, changes] of patches) {
          const base = tables[db];
          const dest = new Uint8Array(changes.reduce((n, c) => n + c.data.length - c.size, base.length));
          const view = new DataView(dest.buffer);
          let from = 0, to = 0;
          for (const c of changes.sort((a, b) => a.offset - b.offset)) {
            dest.set(base.subarray(from, c.offset), to);
            to += c.offset - from;
            view.setUint32(to - 4, c.data.length, true);
            dest.set(c.data, to);
            to += c.data.length;
            from = c.offset + c.size;
          }
          dest.set(base.subarray(from), to);
          rows(dest);
          output[filename(db)] = dest;
        }
        return output;
      }
      return { rows, filename, catalog, compile };
    }
    if (typeof module2 !== "undefined") module2.exports = nativeScripts;
  }
});

// ../../zanzarah-modding-tools/compiler/campaign.cjs
var require_campaign = __commonJS({
  "../../zanzarah-modding-tools/compiler/campaign.cjs"(exports2, module2) {
    var fs2 = require("node:fs");
    var path2 = require("node:path");
    var { createHash } = require("node:crypto");
    var commands = require_commands();
    var language = require_language();
    var native = require_native()(commands, language);
    var parser = language(Object.entries(commands).map(([op, name]) => ({ op, name, forms: [] })), {});
    var names = ["", "Fairies", "Text", "Spells", "Items", "NPCs", "Dialogue"];
    var fields = [
      [],
      "mesh name class cardId secondary level0 level1 level2 level3 level4 level5 level6 level7 level8 level9 info hp evolutionId evolutionLevel speed jump critical sphere glow unknown24 levelUp wingSound",
      "text group define",
      "name type cardId priceA priceB priceC info mana loadup unknown missileEffect impactEffect damage behavior",
      "name cardId info special use unknown",
      "name trigger init update defeated victorious internalName",
      "text npc voice"
    ].map((x) => typeof x === "string" ? x.split(" ") : x);
    var hex = (n) => n.toString(16).toUpperCase().padStart(8, "0");
    var hash = (data) => createHash("sha256").update(data).digest("hex");
    var read2 = (p) => JSON.parse(fs2.readFileSync(p, "utf8"));
    var save = (p, x) => fs2.writeFileSync(p, JSON.stringify(x, null, 2) + "\n", { flag: "wx" });
    var event = (db, j) => db === 4 ? j === 4 : db === 5 && j >= 1 && j <= 5;
    var localized = (db, j) => j === 0 && (db === 2 || db === 6);
    function check(ok, msg) {
      if (!ok) throw Error(msg);
    }
    function word(x) {
      check(Number.isInteger(x) && x >= 0 && x <= 4294967295, "Invalid unsigned integer " + x);
      const b = Buffer.alloc(4);
      b.writeUInt32LE(x);
      return b;
    }
    function expand(script) {
      return script.split("\n").map((line) => {
        if (!line) return "";
        const cmd = commands[line[0]];
        if (!cmd || line.length > 1 && ![".", "\r"].includes(line[1])) return "raw " + line;
        return cmd + line.slice(1);
      });
    }
    function compile(lines) {
      check(Array.isArray(lines), "Expected an array of instructions");
      return lines.map((line) => {
        check(typeof line === "string" && !/[^\x20-\x7e\r]/.test(line), "Invalid instruction");
        if (!line) return "";
        if (line.startsWith("raw ")) return line.slice(4);
        const parsed = parser.parse(line);
        if (parsed.entry) return parsed.entry.op + parsed.rest + (line.endsWith("\r") ? "\r" : "");
        const [name] = line.split(/[.\r]/);
        const op = Object.keys(commands).find((k) => commands[k] === name);
        check(op, "Unknown command " + line);
        return op + line.slice(name.length);
      }).join("\n");
    }
    function value(db, j, type, b) {
      if (localized(db, j)) return null;
      if (type === 0) {
        check(b.at(-1) === 0, "Missing terminator");
        const s = b.subarray(0, -1).toString("latin1");
        return event(db, j) ? expand(s) : s;
      }
      if (type === 1) return b.readInt32LE();
      if (type === 3) return { uid: hex(b.readUInt32LE()), metadata: b.readUInt32LE(4) };
      if (type === 4) return b.readUInt8();
      throw Error("Unsupported FBS type " + type);
    }
    function encode(db, j, t, x) {
      if (t === 0) {
        const s = event(db, j) ? compile(x) : x;
        check(typeof s === "string" && !/[\0\u0100-\uffff]/.test(s), "Invalid FBS string");
        return Buffer.from(s + "\0", "latin1");
      }
      if (t === 1) {
        check(Number.isInteger(x), "Expected integer");
        const b = Buffer.alloc(4);
        b.writeInt32LE(x);
        return b;
      }
      if (t === 3) {
        check(/^[A-F0-9]{8}$/.test(x.uid), "Invalid reference");
        return Buffer.concat([word(parseInt(x.uid, 16)), word(x.metadata)]);
      }
      if (t === 4) {
        check(Number.isInteger(x) && x >= 0 && x <= 255, "Invalid byte");
        return Buffer.from([x]);
      }
      throw Error("Unknown field type " + t);
    }
    function unpack2(db, data) {
      const rows = {};
      for (const { uid, cells } of native.rows(data)) {
        check(cells.length <= fields[db].length, "Unknown schema " + uid);
        const row = { layout: cells.map((c) => [c.type, c.col]) };
        cells.forEach(({ type, offset, size }, j) => {
          if (!localized(db, j)) row[fields[db][j]] = value(db, j, type, data.subarray(offset, offset + size));
        });
        rows[uid] = row;
      }
      return rows;
    }
    function diff(db, base, target) {
      const old = unpack2(db, base), next = unpack2(db, target);
      const layouts = [], records = {};
      for (const [uid, row] of Object.entries(next)) {
        const patch = {};
        for (const [k, v] of Object.entries(row)) {
          if (JSON.stringify(old[uid]?.[k]) === JSON.stringify(v)) continue;
          if (k === "layout") {
            let id = layouts.findIndex((x) => JSON.stringify(x) === JSON.stringify(v));
            if (id === -1) id = layouts.push(v) - 1;
            patch.layout = id;
          } else patch[k] = v;
        }
        if (Object.keys(patch).length) records[uid] = patch;
      }
      return { baseSHA256: hash(base), order: native.rows(target).map((r) => r.uid), layouts, records };
    }
    function rebuild(db, base, source, text) {
      check(hash(base) === source.baseSHA256, "Unexpected base for " + names[db]);
      const old = unpack2(db, base), ids = new Set(source.order);
      check(ids.size === source.order.length, "Duplicate UID");
      for (const uid of Object.keys(source.records)) check(ids.has(uid), "Unordered record " + uid);
      const out = [word(ids.size)];
      for (const uid of ids) {
        check(/^[A-F0-9]{8}$/.test(uid), "Invalid UID " + uid);
        const patch = source.records[uid] || {};
        const layout = patch.layout === void 0 ? old[uid]?.layout : source.layouts[patch.layout];
        check(layout, "Missing layout " + uid);
        for (const key of Object.keys(patch)) check(key === "layout" || fields[db].slice(0, layout.length).includes(key), "Unknown field " + uid + " " + key);
        const row = { ...old[uid], ...patch };
        out.push(word(parseInt(uid, 16)), word(layout.length));
        layout.forEach(([type, col], j) => {
          const key = fields[db][j];
          try {
            const b = localized(db, j) ? Buffer.from(text[db + "-" + uid], "base64") : encode(db, j, type, row[key]);
            out.push(word(type), word(col), word(b.length), b);
          } catch (e) {
            throw Error(names[db] + " " + uid + " " + key + ": " + e.message);
          }
        });
      }
      const bytes = Buffer.concat(out);
      native.rows(bytes);
      return bytes;
    }
    function run(action, sourceDir, baseDir, targetDir, textPath, localeDir) {
      check(["import", "build"].includes(action), "Use import or build");
      const tables = {}, text = textPath ? read2(textPath) : {};
      for (let db = 1; db <= 6; db++) {
        const source = path2.join(sourceDir, names[db] + ".json");
        const base = fs2.readFileSync(path2.join(baseDir, native.filename(db)));
        const file = path2.join(targetDir, native.filename(db));
        if (action === "import") {
          const target = fs2.readFileSync(file);
          save(source, diff(db, base, target));
        } else {
          const patch = read2(source);
          const order = localeDir && path2.join(localeDir, names[db] + ".order.json");
          if (order && fs2.existsSync(order)) patch.order = read2(order);
          tables[db] = rebuild(db, base, patch, text);
          fs2.writeFileSync(file, tables[db], { flag: "wx" });
        }
      }
      if (action === "build") console.log(native.catalog(tables).scripts.length, "compiled event slots");
    }
    if (require.main === module2) run(...process.argv.slice(2));
    module2.exports = { diff, rebuild, expand, compile, fields, names, event, unpack: unpack2, encode };
  }
});

// ../../zanzarah-tools/dev/pack.ts
var pack_exports = {};
__export(pack_exports, {
  packIndex: () => packIndex
});
function packIndex(header, total) {
  const view = new DataView(header.buffer, header.byteOffset, header.byteLength);
  let position = 0;
  function uint() {
    position += 4;
    return view.getUint32(position - 4, true);
  }
  const version = uint();
  const count = uint();
  if (version || count > 1e5) throw Error("Unsupported PAK index");
  const decoder = new TextDecoder("windows-1252");
  const entries = Array.from({ length: count }, () => {
    const length = uint();
    if (!length || length > 1024) throw Error("Invalid PAK entry");
    const path2 = decoder.decode(header.subarray(position, position + length)).replaceAll("\\", "/").replace(/^\.\.\/resources\//i, "Resources/");
    position += length;
    const offset = uint();
    const size = uint() - 8;
    if (!path2.startsWith("Resources/") || /[:\0]/.test(path2) || path2.split("/").includes("..") || size <= 0) throw Error("Invalid PAK asset");
    return { path: path2, offset, size };
  });
  for (const entry of entries) {
    entry.offset += position + 4;
    if (entry.offset + entry.size + 4 > total) throw Error("Truncated PAK payload");
  }
  return entries;
}
var init_pack = __esm({
  "../../zanzarah-tools/dev/pack.ts"() {
    "use strict";
  }
});

// fairy-engine.cjs
var fs = require("node:fs");
var path = require("node:path");
var { planFairies } = require_fairy_ids();
var { compileProfile } = require_portrait_profile();
var { sheet, decode, extract } = require_portraits();
var { unpack } = require_campaign();
var { packIndex: packIndex2 } = (init_pack(), __toCommonJS(pack_exports));
function read(root, file) {
  const full = path.join(root, file);
  if (file !== sheet || fs.existsSync(full)) return fs.readFileSync(full);
  const fd = fs.openSync(path.join(root, "Resources/DATA_0.PAK"), "r");
  try {
    const header = Buffer.alloc(4 * 1024 * 1024);
    const n = fs.readSync(fd, header, 0, header.length, 0);
    const entry = packIndex2(header.subarray(0, n), fs.fstatSync(fd).size).find((a) => a.path.toLowerCase() === sheet.toLowerCase());
    if (!entry || entry.size > 33554432) throw Error("Missing fairy portrait sheet");
    const bytes = Buffer.alloc(entry.size);
    if (fs.readSync(fd, bytes, 0, entry.size, entry.offset) !== entry.size) throw Error("Truncated portrait sheet");
    return bytes;
  } finally {
    fs.closeSync(fd);
  }
}
function portrait(root, uid) {
  const row = unpack(1, read(root, "Data/_fb0x01.fbs"))[uid];
  if (!row) throw Error("Unknown fairy");
  return extract(decode(read(root, sheet)), row.cardId >>> 16);
}
function validate(root, { lang, changes, add, portraits }) {
  const dir = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "studio-fairies-"));
  try {
    fs.mkdirSync(path.join(dir, "icons"));
    const icons = [];
    for (const record of add) {
      if (record.db === 2 || record.db === 5) continue;
      const { uid, values } = record;
      if (record.db !== 1 || !/^[A-F0-9]{8}$/.test(uid) || Object.hasOwn(values, "cardId") || !portraits?.[uid]) throw Error("Invalid fairy or missing portrait \xB7 " + uid);
      const file = "icons/" + uid + ".png";
      fs.writeFileSync(path.join(dir, file), Buffer.from(portraits[uid], "base64"), { flag: "wx" });
      icons.push({ db: 1, uid, file });
    }
    if (!icons.length && !add.some((a) => a.db === 5)) throw Error("Missing fairy or NPC");
    const mod = { version: 1, modId: "studio-preview", database: { lang, changes, add: structuredClone(add) }, ...icons.length ? { icons } : {} };
    const { mapping } = planFairies(unpack(1, read(root, "Data/_fb0x01.fbs")), [mod]);
    const guards = /* @__PURE__ */ new Map();
    const resolve = (lines) => lines.map((line) => line.replace(/^(defaultWizForm\.|wizform\.\d+\.|givePlayerCards\.\d+\.2\.|setupGambling\.\d+\.2\.)@([A-F0-9]{8})(?=\.|$)/, (_, prefix, uid) => {
      const slot = mapping.records.find((r) => r.uid === uid);
      if (!slot) throw Error("Missing fairy " + uid);
      const value = slot.number * 65536 + 512;
      guards.set(uid, { db: 1, uid, key: "cardId", expected: value, value });
      return prefix + slot.number;
    }));
    for (const a of mod.database.add) if (a.db === 5) {
      for (const k of ["init", "trigger"]) if (a.values[k]) a.values[k] = resolve(a.values[k]);
    }
    mod.database.changes = changes.map((c) => c.db === 5 && ["trigger", "init"].includes(c.key) ? { ...c, value: resolve(c.value) } : c);
    mod.database.changes.push(...guards.values());
    const { files } = compileProfile(root, [{ name: mod.modId, mod, dir }], (file) => read(root, file));
    return { resolvedAdd: mod.database.add, resolvedChanges: mod.database.changes, files: Object.fromEntries(Object.entries(files).filter(([file]) => file !== sheet).map(([file, data]) => [file, data.toString("base64")])) };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
module.exports = { portrait, validate };
