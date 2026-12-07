'use strict';

const crypto = require('crypto');
const EventEmitter = require('events');

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const MAX_FRAME_SIZE = 256 * 1024; // 256 KB max payload per message

/**
 * Minimal, zero-dependency RFC 6455 WebSocket connection wrapper.
 * Supports fragmentation, 7/16/64-bit lengths, masking, ping/pong, and clean close.
 */
class MiniWebSocket extends EventEmitter {
  constructor(socket, req) {
    super();
    this.socket = socket;
    this.req = req;
    this.readyState = 1; // 1 = OPEN, 2 = CLOSING, 3 = CLOSED
    this.isAlive = true;
    this._buf = Buffer.alloc(0);
    this._fragOpcode = null;
    this._fragChunks = [];

    socket.setNoDelay(true);
    socket.on('data', (chunk) => this._onData(chunk));
    socket.on('error', (err) => this._handleClose(1006, err.message));
    socket.on('close', () => this._handleClose(1006, 'closed'));
  }

  _onData(chunk) {
    if (this.readyState === 3) return;
    this._buf = this._buf.length ? Buffer.concat([this._buf, chunk]) : chunk;

    while (this._buf.length >= 2) {
      const b0 = this._buf[0];
      const b1 = this._buf[1];
      const fin = (b0 & 0x80) !== 0;
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let payloadLen = b1 & 0x7f;
      let offset = 2;

      if (payloadLen === 126) {
        if (this._buf.length < 4) return;
        payloadLen = this._buf.readUInt16BE(2);
        offset = 4;
      } else if (payloadLen === 127) {
        if (this._buf.length < 10) return;
        const hi = this._buf.readUInt32BE(2);
        const lo = this._buf.readUInt32BE(6);
        if (hi > 0) {
          this.close(1009, 'Message too big');
          return;
        }
        payloadLen = lo;
        offset = 10;
      }

      if (payloadLen > MAX_FRAME_SIZE) {
        this.close(1009, 'Message too big');
        return;
      }

      const maskLen = masked ? 4 : 0;
      const frameLen = offset + maskLen + payloadLen;
      if (this._buf.length < frameLen) return;

      let payload = this._buf.subarray(offset + maskLen, frameLen);
      if (masked) {
        const mask = this._buf.subarray(offset, offset + 4);
        const unmasked = Buffer.allocUnsafe(payloadLen);
        for (let i = 0; i < payloadLen; i++) {
          unmasked[i] = payload[i] ^ mask[i & 3];
        }
        payload = unmasked;
      } else {
        // RFC 6455: client frames MUST be masked; copy anyway for safety
        payload = Buffer.from(payload);
      }

      this._buf = this._buf.subarray(frameLen);
      this._handleFrame(fin, opcode, payload);
    }
  }

  _handleFrame(fin, opcode, payload) {
    // Control frames
    if (opcode === 0x8) {
      let code = 1000;
      if (payload.length >= 2) code = payload.readUInt16BE(0);
      this.close(code);
      return;
    }
    if (opcode === 0x9) {
      // Ping -> Pong
      this.isAlive = true;
      this._sendFrame(0xA, payload);
      return;
    }
    if (opcode === 0xA) {
      // Pong
      this.isAlive = true;
      this.emit('pong');
      return;
    }

    // Data frames (text 0x1, binary 0x2, continuation 0x0)
    if (opcode === 0x1 || opcode === 0x2) {
      if (fin) {
        this.isAlive = true;
        this.emit('message', opcode === 0x1 ? payload.toString('utf8') : payload);
      } else {
        this._fragOpcode = opcode;
        this._fragChunks = [payload];
      }
    } else if (opcode === 0x0 && this._fragOpcode !== null) {
      this._fragChunks.push(payload);
      const totalLen = this._fragChunks.reduce((s, b) => s + b.length, 0);
      if (totalLen > MAX_FRAME_SIZE) {
        this.close(1009, 'Message too big');
        return;
      }
      if (fin) {
        const full = Buffer.concat(this._fragChunks);
        const op = this._fragOpcode;
        this._fragOpcode = null;
        this._fragChunks = [];
        this.isAlive = true;
        this.emit('message', op === 0x1 ? full.toString('utf8') : full);
      }
    }
  }

  _sendFrame(opcode, payloadBuf) {
    if (this.readyState === 3 || !this.socket.writable) return;
    const payload = Buffer.isBuffer(payloadBuf) ? payloadBuf : Buffer.from(String(payloadBuf || ''), 'utf8');
    const len = payload.length;
    let header;
    if (len < 126) {
      header = Buffer.allocUnsafe(2);
      header[0] = 0x80 | (opcode & 0x0f);
      header[1] = len;
    } else if (len < 65536) {
      header = Buffer.allocUnsafe(4);
      header[0] = 0x80 | (opcode & 0x0f);
      header[1] = 126;
      header.writeUInt16BE(len, 2);
    } else {
      header = Buffer.allocUnsafe(10);
      header[0] = 0x80 | (opcode & 0x0f);
      header[1] = 127;
      header.writeUInt32BE(0, 2);
      header.writeUInt32BE(len, 6);
    }
    try {
      this.socket.write(Buffer.concat([header, payload]));
    } catch (_) {
      this._handleClose(1006, 'write error');
    }
  }

  send(data) {
    if (this.readyState !== 1) return;
    const str = typeof data === 'string' ? data : JSON.stringify(data);
    this._sendFrame(0x1, Buffer.from(str, 'utf8'));
  }

  ping() {
    if (this.readyState !== 1) return;
    this._sendFrame(0x9, Buffer.alloc(0));
  }

  close(code = 1000, reason = '') {
    if (this.readyState === 3) return;
    this.readyState = 2;
    const reasonBuf = Buffer.from(reason, 'utf8').subarray(0, 120);
    const payload = Buffer.allocUnsafe(2 + reasonBuf.length);
    payload.writeUInt16BE(code, 0);
    reasonBuf.copy(payload, 2);
    this._sendFrame(0x8, payload);
    try { this.socket.end(); } catch (_) {}
    this._handleClose(code, reason);
  }

  terminate() {
    try { this.socket.destroy(); } catch (_) {}
    this._handleClose(1006, 'terminated');
  }

  _handleClose(code, reason) {
    if (this.readyState === 3) return;
    this.readyState = 3;
    this.emit('close', code, reason);
  }
}

/**
 * Attaches a WebSocket upgrade listener on an existing Node http.Server.
 */
function attachWebSocketServer(httpServer, { path = '/ws', onConnection }) {
  const clients = new Set();

  httpServer.on('upgrade', (req, socket, head) => {
    try {
      const urlObj = new URL(req.url, 'http://localhost');
      if (path && urlObj.pathname !== path) {
        socket.write('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n');
        socket.destroy();
        return;
      }
      const upgrade = (req.headers.upgrade || '').toLowerCase();
      const key = req.headers['sec-websocket-key'];
      if (upgrade !== 'websocket' || !key) {
        socket.write('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
        socket.destroy();
        return;
      }

      const accept = crypto
        .createHash('sha1')
        .update(key.trim() + WS_GUID)
        .digest('base64');

      socket.write(
        'HTTP/1.1 101 Switching Protocols\r\n' +
        'Upgrade: websocket\r\n' +
        'Connection: Upgrade\r\n' +
        `Sec-WebSocket-Accept: ${accept}\r\n` +
        '\r\n'
      );

      const ws = new MiniWebSocket(socket, req);
      clients.add(ws);
      ws.on('close', () => clients.delete(ws));
      if (head && head.length) ws._onData(head);
      onConnection(ws, req);
    } catch (_) {
      try { socket.destroy(); } catch (__) {}
    }
  });

  // Heartbeat keepalive every 25s
  const heartbeat = setInterval(() => {
    for (const ws of clients) {
      if (!ws.isAlive) {
        ws.terminate();
        continue;
      }
      ws.isAlive = false;
      ws.ping();
    }
  }, 25000);
  heartbeat.unref();

  return {
    clients,
    close() {
      clearInterval(heartbeat);
      for (const ws of clients) ws.close(1001, 'Server shutting down');
    },
  };
}

module.exports = { attachWebSocketServer, MiniWebSocket };
