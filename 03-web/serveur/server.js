'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { attachWebSocketServer } = require('./ws-mini');
const { AstroBluffGame, VALID_EXTS } = require('./engine');
const { AdminManager } = require('./admin');

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const BOT_NAMES = ['Cmdt Vega', 'Cap. Lyra', 'Ing. Orion', 'Pilote Zara', 'Méc. Atlas', 'Sonde Nova'];
const ROOM_IDLE_TTL_MS = 45 * 60 * 1000; // 45 minutes

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js':   'application/javascript; charset=utf-8',
  '.css':  'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg':  'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png':  'image/png',
  '.svg':  'image/svg+xml',
  '.ico':  'image/x-icon',
  '.pdf':  'application/pdf',
  '.mp4':  'video/mp4',
  '.webp': 'image/webp',
};

function genCode(existing) {
  for (let tries = 0; tries < 200; tries++) {
    let s = '';
    for (let i = 0; i < 4; i++) s += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    if (!existing.has(s)) return s;
  }
  return crypto.randomBytes(3).toString('hex').toUpperCase();
}

function genToken() {
  return crypto.randomBytes(16).toString('hex');
}

function sanitizeName(raw, fallback = 'Pilote') {
  const clean = String(raw || '').replace(/[<>]/g, '').trim().slice(0, 20);
  return clean || fallback;
}

class Room {
  constructor(code, hostMember, opts = {}) {
    this.code = code;
    this.createdAt = Date.now();
    this.lastActivity = Date.now();
    this.status = 'lobby'; // 'lobby' | 'playing'
    this.members = hostMember ? [hostMember] : []; // { token, name, ws, connected, isHost, seatId }
    this.opts = {
      maxPlayers: Math.max(2, Math.min(6, Number(opts.maxPlayers) || 4)),
      activeExts: Array.isArray(opts.activeExts) ? opts.activeExts.filter(e => VALID_EXTS.includes(e)) : [],
      planetChoice: String(opts.planetChoice || 'random'),
      fillWithAI: opts.fillWithAI !== false,
      aiSpeed: Math.max(150, Math.min(2000, Number(opts.aiSpeed) || 700)),
    };
    this.game = null;
    this.botTimer = null;
  }

  touch() { this.lastActivity = Date.now(); }

  getHost() {
    return this.members.find(m => m.isHost) || this.members[0] || null;
  }

  ensureHost() {
    if (this.members.some(m => m.isHost && m.connected)) return;
    const online = this.members.find(m => m.connected);
    if (online) {
      for (const m of this.members) m.isHost = (m === online);
    } else if (this.members.length && !this.members.some(m => m.isHost)) {
      this.members[0].isHost = true;
    }
  }

  publicLobbyPayload(forMember) {
    return {
      code: this.code,
      status: this.status,
      opts: this.opts,
      myToken: forMember.token,
      mySeatId: forMember.seatId,
      isHost: !!forMember.isHost,
      members: this.members.map((m, idx) => ({
        idx,
        name: m.name,
        isHost: !!m.isHost,
        connected: !!m.connected,
        seatId: m.seatId,
      })),
    };
  }

  broadcastRoom() {
    this.touch();
    for (const m of this.members) {
      if (m.ws && m.ws.readyState === 1) {
        m.ws.send(JSON.stringify({ type: 'room_state', room: this.publicLobbyPayload(m) }));
      }
    }
  }

  broadcastGame(publicEvent = null, privateEvents = null) {
    this.touch();
    if (!this.game) return;
    for (const m of this.members) {
      if (!m.ws || m.ws.readyState !== 1) continue;
      if (m.seatId === null || m.seatId === undefined) continue;
      const payload = {
        type: 'game_state',
        code: this.code,
        isHost: !!m.isHost,
        state: this.game.projectStateFor(m.seatId),
      };
      if (publicEvent) payload.publicEvent = publicEvent;
      if (privateEvents && privateEvents[m.seatId]) payload.privateEvent = privateEvents[m.seatId];
      m.ws.send(JSON.stringify(payload));
    }
  }

  clearBotTimer() {
    if (this.botTimer) {
      clearTimeout(this.botTimer);
      this.botTimer = null;
    }
  }

  scheduleBotIfNeeded() {
    this.clearBotTimer();
    if (this.status !== 'playing' || !this.game) return;
    if (this.game.phase === 'round_over' || this.game.phase === 'game_over') return;
    const curP = this.game.players[this.game.cur];
    if (!curP || !curP.isBot) return;

    this.botTimer = setTimeout(() => {
      this.botTimer = null;
      if (this.status !== 'playing' || !this.game) return;
      const res = this.game.runBotTurn();
      if (!res) return;
      this.broadcastGame(res.publicEvent || null, res.privateEvents || null);
      this.scheduleBotIfNeeded();
    }, this.opts.aiSpeed);
    if (this.botTimer.unref) this.botTimer.unref();
  }

  startMatch(onTelemetry = null) {
    this.clearBotTimer();
    const activeHumans = this.members.filter(m => m.connected);
    const humans = activeHumans.length ? activeHumans : this.members;
    const seats = [];

    humans.slice(0, this.opts.maxPlayers).forEach((m, idx) => {
      m.seatId = idx;
      seats.push({ name: m.name, isBot: false, seatToken: m.token, connected: m.connected });
    });

    if (this.opts.fillWithAI) {
      let botIdx = 0;
      const usedNames = new Set(seats.map(s => s.name));
      while (seats.length < this.opts.maxPlayers) {
        let bName = BOT_NAMES[botIdx % BOT_NAMES.length];
        if (usedNames.has(bName)) bName = `IA ${seats.length + 1}`;
        usedNames.add(bName);
        seats.push({ name: `${bName} (IA)`, isBot: true, connected: true });
        botIdx++;
      }
    }

    if (seats.length < 2) {
      return { ok: false, error: 'Il faut au moins 2 joueurs (ou activer « Compléter avec des IA »).' };
    }

    const activeExts = [...this.opts.activeExts];
    if (seats.length >= 5 && !activeExts.includes('convoi')) activeExts.push('convoi');

    this.game = new AstroBluffGame(seats, {
      activeExts,
      planetChoice: this.opts.planetChoice,
      onTelemetry,
    });
    this.status = 'playing';
    this.broadcastRoom();
    this.broadcastGame();
    this.scheduleBotIfNeeded();
    return { ok: true };
  }
}

function readJsonBody(req, maxBytes = 65536) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > maxBytes) {
        reject(new Error('Body too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!raw.trim()) return resolve({});
      try { resolve(JSON.parse(raw)); } catch (_) { reject(new Error('JSON invalide')); }
    });
    req.on('error', reject);
  });
}

// IP cliente : on n'accorde JAMAIS confiance à x-forwarded-for par défaut (falsifiable). Derrière un
// reverse-proxy de confiance (Render, Fly.io…), définir TRUST_PROXY=1 : on lit alors la DERNIÈRE entrée
// (celle ajoutée par le proxy lui-même), pas la première (fournie par le client).
function clientIp(req) {
  const direct = (req.socket && req.socket.remoteAddress) || 'local';
  if (process.env.TRUST_PROXY === '1') {
    const xff = String(req.headers['x-forwarded-for'] || '').split(',').map(x => x.trim()).filter(Boolean);
    if (xff.length) return xff[xff.length - 1];
  }
  return direct;
}

function sendJson(res, status, obj) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(obj));
}

function createAstroBluffServer(options = {}) {
  const staticRoot = options.staticRoot || path.resolve(__dirname, '..', '..');
  const rooms = new Map();
  const admin = new AdminManager(options);

  function roomSummaryForAdmin(r) {
    return {
      code: r.code,
      status: r.status,
      createdAt: r.createdAt,
      lastActivity: r.lastActivity,
      idleSec: Math.floor((Date.now() - r.lastActivity) / 1000),
      opts: r.opts,
      round: r.game ? r.game.round : 0,
      planetId: r.game && r.game.planet ? r.game.planet.id : null,
      phase: r.game ? r.game.phase : 'lobby',
      members: r.members.map((m, idx) => ({
        idx,
        name: m.name,
        isHost: !!m.isHost,
        connected: !!m.connected,
        seatId: m.seatId,
      })),
      players: r.game ? r.game.players.map(p => ({
        id: p.id, name: p.name, isBot: p.isBot, connected: p.connected, cumul: p.cumul,
      })) : [],
    };
  }

  function sendErr(ws, message, code = 'ERROR') {
    if (ws && ws.readyState === 1) {
      ws.send(JSON.stringify({ type: 'error', code, message }));
    }
  }

  function detachSocket(ws) {
    const ctx = ws._ctx;
    if (!ctx) return;
    ws._ctx = null;
    const room = rooms.get(ctx.code);
    if (!room) return;
    const member = room.members.find(m => m.token === ctx.token);
    if (!member) return;
    if (member.ws !== ws) return; // Already reconnected on another socket

    member.ws = null;
    member.connected = false;
    if (room.game && member.seatId !== null && room.game.players[member.seatId]) {
      room.game.players[member.seatId].connected = false;
    }

    if (room.status === 'lobby') {
      // Keep member for 60s in case of refresh, or transfer host immediately
      room.ensureHost();
      room.broadcastRoom();
    } else {
      room.ensureHost();
      room.broadcastRoom();
      room.broadcastGame();
    }
  }

  function handleMessage(ws, raw) {
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch (_) {
      return sendErr(ws, 'JSON invalide.', 'BAD_JSON');
    }
    if (!msg || typeof msg.type !== 'string') return;

    if (msg.type === 'ping') {
      ws.send(JSON.stringify({ type: 'pong', t: Date.now() }));
      return;
    }

    // ---- CRÉER UN SALON ----
    if (msg.type === 'create_room') {
      const acc = admin.checkPlayerAccess({
        name: msg.name,
        inviteCode: msg.inviteCode,
        isCreate: true,
        currentRoomsCount: rooms.size,
      });
      if (!acc.ok) return sendErr(ws, acc.error, 'ACCESS_DENIED');

      detachSocket(ws);
      const code = genCode(rooms);
      const token = genToken();
      const member = {
        token,
        name: sanitizeName(msg.name, 'Hôte'),
        ws,
        connected: true,
        isHost: true,
        seatId: 0,
      };
      const rawOpts = { ...(msg.opts || msg) };
      rawOpts.activeExts = admin.filterRoomExtensions(rawOpts.activeExts || [], rawOpts.licenseKeys || msg.licenseKeys);
      delete rawOpts.licenseKeys; // jamais conservées dans l'état du salon
      const room = new Room(code, member, rawOpts);
      rooms.set(code, room);
      ws._ctx = { code, token };
      ws.send(JSON.stringify({ type: 'joined', code, token, room: room.publicLobbyPayload(member) }));
      return;
    }

    // ---- REJOINDRE / RECONNECTER UN SALON ----
    if (msg.type === 'join_room') {
      const code = String(msg.code || '').trim().toUpperCase().replace(/^ASTRO-/, '');
      const room = rooms.get(code);
      if (!room) return sendErr(ws, `Salon « ${code || '?'} » introuvable.`, 'ROOM_NOT_FOUND');

      // Reconnexion par token existant (même en pleine partie !)
      if (msg.token) {
        const existing = room.members.find(m => m.token === msg.token);
        if (existing) {
          detachSocket(ws);
          if (existing.ws && existing.ws !== ws) {
            try { existing.ws.close(4000, 'Replaced by new connection'); } catch (_) {}
          }
          existing.ws = ws;
          existing.connected = true;
          if (msg.name) existing.name = sanitizeName(msg.name, existing.name);
          if (room.game && existing.seatId !== null && room.game.players[existing.seatId]) {
            room.game.players[existing.seatId].connected = true;
            room.game.players[existing.seatId].isBot = false;
          }
          ws._ctx = { code, token: existing.token };
          ws.send(JSON.stringify({ type: 'joined', code, token: existing.token, room: room.publicLobbyPayload(existing) }));
          room.broadcastRoom();
          if (room.status === 'playing') room.broadcastGame();
          return;
        }
      }

      const acc = admin.checkPlayerAccess({
        name: msg.name,
        inviteCode: msg.inviteCode,
        isCreate: false,
        currentRoomsCount: rooms.size,
      });
      if (!acc.ok) return sendErr(ws, acc.error, 'ACCESS_DENIED');

      if (room.status !== 'lobby') {
        return sendErr(ws, 'Cette partie a déjà commencé.', 'ALREADY_STARTED');
      }
      if (room.members.length >= room.opts.maxPlayers) {
        return sendErr(ws, `Le salon est complet (${room.opts.maxPlayers}/${room.opts.maxPlayers}).`, 'ROOM_FULL');
      }

      detachSocket(ws);
      const token = genToken();
      let name = sanitizeName(msg.name, `Pilote ${room.members.length + 1}`);
      if (room.members.some(m => m.name.toLowerCase() === name.toLowerCase())) {
        name = `${name} ${room.members.length + 1}`;
      }
      const member = {
        token,
        name,
        ws,
        connected: true,
        isHost: room.members.length === 0,
        seatId: room.members.length,
      };
      room.members.push(member);
      ws._ctx = { code, token };
      ws.send(JSON.stringify({ type: 'joined', code, token, room: room.publicLobbyPayload(member) }));
      room.broadcastRoom();
      return;
    }

    // Toutes les commandes suivantes nécessitent d'être dans un salon
    const ctx = ws._ctx;
    if (!ctx) return sendErr(ws, 'Vous n\'êtes dans aucun salon.', 'NO_ROOM');
    const room = rooms.get(ctx.code);
    if (!room) return sendErr(ws, 'Ce salon n\'existe plus.', 'ROOM_NOT_FOUND');
    const member = room.members.find(m => m.token === ctx.token);
    if (!member) return sendErr(ws, 'Session invalide.', 'INVALID_SESSION');

    // ---- QUITTER LE SALON ----
    if (msg.type === 'leave_room') {
      ws._ctx = null;
      if (room.status === 'lobby') {
        room.members = room.members.filter(m => m.token !== member.token);
        room.members.forEach((m, i) => { m.seatId = i; });
        if (!room.members.length) {
          room.clearBotTimer();
          rooms.delete(room.code);
        } else {
          room.ensureHost();
          room.broadcastRoom();
        }
      } else {
        member.ws = null;
        member.connected = false;
        if (room.game && member.seatId !== null && room.game.players[member.seatId]) {
          room.game.players[member.seatId].connected = false;
        }
        room.ensureHost();
        room.broadcastRoom();
        room.broadcastGame();
      }
      ws.send(JSON.stringify({ type: 'left_room' }));
      return;
    }

    // ---- MODIFIER LES OPTIONS DU SALON (HÔTE) ----
    if (msg.type === 'update_room_opts') {
      if (!member.isHost) return sendErr(ws, 'Seul l\'hôte peut modifier les réglages.');
      if (room.status !== 'lobby') return sendErr(ws, 'Impossible pendant une partie.');
      const o = msg.opts || {};
      if (o.maxPlayers !== undefined) {
        room.opts.maxPlayers = Math.max(Math.max(2, room.members.length), Math.min(6, Number(o.maxPlayers) || 4));
      }
      if (Array.isArray(o.activeExts)) {
        room.opts.activeExts = admin.filterRoomExtensions(o.activeExts, o.licenseKeys || msg.licenseKeys);
      }
      if (o.planetChoice !== undefined) room.opts.planetChoice = String(o.planetChoice);
      if (o.fillWithAI !== undefined) room.opts.fillWithAI = !!o.fillWithAI;
      if (o.aiSpeed !== undefined) room.opts.aiSpeed = Math.max(150, Math.min(2000, Number(o.aiSpeed) || 700));
      room.broadcastRoom();
      return;
    }

    // ---- EXCLURE UN JOUEUR EN LOBBY (HÔTE) ----
    if (msg.type === 'kick_member') {
      if (!member.isHost || room.status !== 'lobby') return sendErr(ws, 'Action réservée à l\'hôte en salle d\'attente.');
      const idx = Number(msg.idx);
      const target = room.members[idx];
      if (!target || target.token === member.token) return;
      if (target.ws && target.ws.readyState === 1) {
        target.ws._ctx = null;
        target.ws.send(JSON.stringify({ type: 'kicked', message: 'Vous avez été retiré du salon par l\'hôte.' }));
      }
      room.members.splice(idx, 1);
      room.members.forEach((m, i) => { m.seatId = i; });
      room.broadcastRoom();
      return;
    }

    // ---- LANCER LA PARTIE (HÔTE) ----
    if (msg.type === 'start_match') {
      if (!member.isHost) return sendErr(ws, 'Seul l\'hôte peut lancer la partie.');
      const res = room.startMatch((kind, data) => admin.recordTelemetry(kind, data));
      if (!res.ok) return sendErr(ws, res.error);
      return;
    }

    // ---- RETOUR AU LOBBY DU SALON (HÔTE) ----
    if (msg.type === 'back_to_lobby') {
      if (!member.isHost) return sendErr(ws, 'Seul l\'hôte peut ramener le salon en salle d\'attente.');
      room.clearBotTimer();
      room.status = 'lobby';
      room.game = null;
      room.members = room.members.filter(m => m.connected);
      room.members.forEach((m, i) => { m.seatId = i; });
      room.ensureHost();
      room.broadcastRoom();
      return;
    }

    // ---- REMPLACER UN JOUEUR DÉCONNECTÉ PAR UNE IA (HÔTE) ----
    if (msg.type === 'replace_with_bot') {
      if (!member.isHost || room.status !== 'playing' || !room.game) return;
      const seatId = Number(msg.seatId);
      const p = room.game.players[seatId];
      if (!p || p.isBot || p.connected) return;
      p.isBot = true;
      p.connected = true;
      if (!p.name.includes('(IA)')) p.name = `${p.name} (IA)`;
      room.game.addLog(`${p.name} est désormais piloté par l'IA.`, `${p.name} is now piloted by AI.`, 'bluff');
      room.broadcastGame();
      room.scheduleBotIfNeeded();
      return;
    }

    // ---- REJOUER UNE PARTIE (HÔTE) ----
    if (msg.type === 'rematch') {
      if (!member.isHost) return sendErr(ws, 'Seul l\'hôte peut relancer une partie.');
      const res = room.startMatch((kind, data) => admin.recordTelemetry(kind, data));
      if (!res.ok) return sendErr(ws, res.error);
      return;
    }

    // ---- ACTION DE JEU ----
    if (msg.type === 'action') {
      if (room.status !== 'playing' || !room.game) return sendErr(ws, 'Aucune partie en cours.');
      if (msg.action && msg.action.type === 'next_round' && !member.isHost) {
        return sendErr(ws, 'Seul l\'hôte peut lancer la manche suivante.');
      }
      const res = room.game.applyAction(member.seatId, msg.action);
      if (!res.ok) return sendErr(ws, res.error || 'Action refusée.');
      room.broadcastGame(res.publicEvent || null, res.privateEvents || null);
      room.scheduleBotIfNeeded();
      return;
    }
  }

  // ---- SERVEUR HTTP (API PUBLIQUE + API ADMIN + FICHIERS STATIQUES) ----
  const httpServer = http.createServer(async (req, res) => {
    const urlObj = new URL(req.url, 'http://localhost');
    const pathname = decodeURIComponent(urlObj.pathname);
    const method = (req.method || 'GET').toUpperCase();

    if (method === 'OPTIONS') {
      return sendJson(res, 204, {});
    }

    if (pathname === '/health') {
      let onlinePlayers = 0;
      for (const r of rooms.values()) onlinePlayers += r.members.filter(m => m.connected).length;
      return sendJson(res, 200, {
        ok: true,
        version: '0.8',
        rooms: rooms.size,
        players: onlinePlayers,
        accessMode: admin.store.access.mode,
      });
    }

    // ---- API PUBLIQUE ----
    if (pathname === '/api/config' && method === 'GET') {
      return sendJson(res, 200, admin.getPublicConfig());
    }

    if (pathname === '/api/licenses/verify' && method === 'POST') {
      if (!admin.rateLimit('lic-verify', clientIp(req), 30, 60 * 1000)) {
        return sendJson(res, 429, { valid: false, error: 'Trop de requêtes. Réessayez dans une minute.' });
      }
      try {
        const body = await readJsonBody(req);
        const r = admin.verifyLicense(body.key, { recordActivation: body.recordActivation !== false });
        return sendJson(res, 200, r);
      } catch (e) {
        return sendJson(res, 400, { valid: false, error: e.message });
      }
    }

    if (pathname === '/api/access/verify' && method === 'POST') {
      if (!admin.rateLimit('invite-verify', clientIp(req), 20, 60 * 1000)) {
        return sendJson(res, 429, { valid: false, error: 'Trop de requêtes. Réessayez dans une minute.' });
      }
      try {
        const body = await readJsonBody(req);
        const r = admin.verifyInviteCode(body.code, { consume: true });
        return sendJson(res, 200, r);
      } catch (e) {
        return sendJson(res, 400, { valid: false, error: e.message });
      }
    }

    if (pathname === '/api/waitlist' && method === 'POST') {
      if (!admin.rateLimit('waitlist', clientIp(req), 10, 60 * 1000)) {
        return sendJson(res, 429, { ok: false, error: 'Trop de requêtes. Réessayez dans une minute.' });
      }
      try {
        const body = await readJsonBody(req);
        const r = admin.addWaitlistEntry(body || {});
        return sendJson(res, r.ok ? 200 : 400, r);
      } catch (e) {
        return sendJson(res, 400, { ok: false, error: e.message });
      }
    }

    // ---- API ADMIN ----
    if (pathname === '/api/admin/login' && method === 'POST') {
      try {
        const body = await readJsonBody(req);
        const ip = clientIp(req);
        const r = admin.verifyPassword(body.password, ip);
        return sendJson(res, r.ok ? 200 : 401, r);
      } catch (e) {
        return sendJson(res, 400, { ok: false, error: e.message });
      }
    }

    if (pathname.startsWith('/api/admin/')) {
      if (!admin.verifyToken(req.headers.authorization)) {
        return sendJson(res, 401, { ok: false, error: 'Non authentifié (jeton admin manquant ou expiré).' });
      }

      try {
        // Vue d'ensemble complète
        if (pathname === '/api/admin/overview' && method === 'GET') {
          let onlinePlayers = 0;
          let playingRooms = 0;
          const roomList = [];
          for (const r of rooms.values()) {
            onlinePlayers += r.members.filter(m => m.connected).length;
            if (r.status === 'playing') playingRooms++;
            roomList.push(roomSummaryForAdmin(r));
          }
          roomList.sort((a, b) => b.lastActivity - a.lastActivity);
          const licensesActive = admin.store.licenses.filter(l => l.status === 'active').length;
          const licensesRevoked = admin.store.licenses.filter(l => l.status === 'revoked').length;
          return sendJson(res, 200, {
            ok: true,
            usingDefaultPassword: admin.usingDefaultPassword,
            stats: {
              roomsCount: rooms.size,
              playingRooms,
              onlinePlayers,
              licensesActive,
              licensesRevoked,
              waitlistCount: admin.store.waitlist.length,
              uptimeSec: Math.floor((Date.now() - admin.startedAt) / 1000),
            },
            access: admin.store.access,
            extensions: admin.store.extensions,
            licenses: admin.store.licenses,
            waitlist: admin.store.waitlist,
            telemetry: admin.store.telemetry,
            rooms: roomList,
            audit: admin.store.audit.slice(0, 40),
          });
        }

        // Accès & Sécurité
        if (pathname === '/api/admin/access' && method === 'PUT') {
          const body = await readJsonBody(req);
          const updated = admin.updateAccess(body);
          return sendJson(res, 200, { ok: true, access: updated });
        }

        if (pathname === '/api/admin/invite-codes' && method === 'POST') {
          const body = await readJsonBody(req);
          const rec = admin.createInviteCode(body);
          return sendJson(res, 200, { ok: true, invite: rec });
        }

        const invDel = pathname.match(/^\/api\/admin\/invite-codes\/([^/]+)$/);
        if (invDel && method === 'DELETE') {
          const deleted = admin.deleteInviteCode(invDel[1]);
          return sendJson(res, deleted ? 200 : 404, { ok: deleted });
        }

        // Extensions
        if (pathname === '/api/admin/extensions' && method === 'PUT') {
          const body = await readJsonBody(req);
          const updated = admin.updateExtensions(body);
          return sendJson(res, 200, { ok: true, extensions: updated });
        }

        // Licences
        if (pathname === '/api/admin/licenses' && method === 'POST') {
          const body = await readJsonBody(req);
          const created = admin.createLicenses(body);
          return sendJson(res, 200, { ok: true, created });
        }

        const licMatch = pathname.match(/^\/api\/admin\/licenses\/([^/]+)$/);
        if (licMatch && method === 'PATCH') {
          const body = await readJsonBody(req);
          const rec = admin.updateLicense(licMatch[1], body);
          return sendJson(res, rec ? 200 : 404, rec ? { ok: true, license: rec } : { ok: false, error: 'Clé introuvable.' });
        }
        if (licMatch && method === 'DELETE') {
          const deleted = admin.deleteLicense(licMatch[1]);
          return sendJson(res, deleted ? 200 : 404, { ok: deleted });
        }

        // Salons en direct
        if (pathname === '/api/admin/rooms' && method === 'POST') {
          const body = await readJsonBody(req);
          const code = genCode(rooms);
          const rawOpts = {
            maxPlayers: body.maxPlayers || 4,
            activeExts: admin.filterByPolicy(body.activeExts || []),
            planetChoice: body.planetChoice || 'random',
            fillWithAI: body.fillWithAI !== false,
            aiSpeed: body.aiSpeed || 650,
          };
          const room = new Room(code, null, rawOpts);
          rooms.set(code, room);
          admin.logAudit('ROOM_CREATE', `Salon ${code} (${rawOpts.maxPlayers}j, ext: ${rawOpts.activeExts.join(',') || 'base'})`);
          return sendJson(res, 200, { ok: true, room: roomSummaryForAdmin(room) });
        }

        const annMatch = pathname.match(/^\/api\/admin\/rooms\/([^/]+)\/announce$/);
        if (annMatch && method === 'POST') {
          const code = annMatch[1].toUpperCase();
          const body = await readJsonBody(req);
          const text = String(body.message || '').trim().slice(0, 220);
          if (!text) return sendJson(res, 400, { ok: false, error: 'Message vide.' });
          const targets = code === 'ALL' ? [...rooms.values()] : (rooms.has(code) ? [rooms.get(code)] : []);
          if (!targets.length) return sendJson(res, 404, { ok: false, error: 'Salon introuvable.' });
          for (const r of targets) {
            if (r.game) {
              r.game.addLog(`📢 [Admin] ${text}`, `📢 [Admin] ${text}`, 'alert');
              r.broadcastGame();
            }
            for (const m of r.members) {
              if (m.ws && m.ws.readyState === 1) {
                m.ws.send(JSON.stringify({ type: 'system_notice', message: text }));
              }
            }
          }
          admin.logAudit('ANNOUNCE', `${code}: ${text}`);
          return sendJson(res, 200, { ok: true, deliveredRooms: targets.length });
        }

        const kickMatch = pathname.match(/^\/api\/admin\/rooms\/([^/]+)\/kick$/);
        if (kickMatch && method === 'POST') {
          const code = kickMatch[1].toUpperCase();
          const r = rooms.get(code);
          if (!r) return sendJson(res, 404, { ok: false, error: 'Salon introuvable.' });
          const body = await readJsonBody(req);
          const idx = Number(body.idx);
          const target = r.members[idx];
          if (!target) return sendJson(res, 404, { ok: false, error: 'Joueur introuvable.' });
          if (target.ws && target.ws.readyState === 1) {
            target.ws._ctx = null;
            target.ws.send(JSON.stringify({ type: 'kicked', message: 'Vous avez été retiré du salon par l\'administrateur.' }));
          }
          if (r.status === 'lobby') {
            r.members.splice(idx, 1);
            r.members.forEach((m, i) => { m.seatId = i; });
            r.ensureHost();
            r.broadcastRoom();
          } else {
            target.ws = null;
            target.connected = false;
            if (r.game && target.seatId !== null && r.game.players[target.seatId]) {
              r.game.players[target.seatId].connected = false;
            }
            r.broadcastRoom();
            r.broadcastGame();
          }
          admin.logAudit('ROOM_KICK', `${code} : ${target.name}`);
          return sendJson(res, 200, { ok: true });
        }

        const roomDelMatch = pathname.match(/^\/api\/admin\/rooms\/([^/]+)$/);
        if (roomDelMatch && method === 'DELETE') {
          const code = roomDelMatch[1].toUpperCase();
          const r = rooms.get(code);
          if (!r) return sendJson(res, 404, { ok: false, error: 'Salon introuvable.' });
          r.clearBotTimer();
          for (const m of r.members) {
            if (m.ws && m.ws.readyState === 1) {
              m.ws._ctx = null;
              m.ws.send(JSON.stringify({ type: 'kicked', message: 'Ce salon a été fermé par l\'administrateur.' }));
            }
          }
          rooms.delete(code);
          admin.logAudit('ROOM_CLOSE', code);
          return sendJson(res, 200, { ok: true });
        }

        const wlDelMatch = pathname.match(/^\/api\/admin\/waitlist\/([^/]+)$/);
        if (wlDelMatch && method === 'DELETE') {
          const deleted = admin.deleteWaitlistEntry(wlDelMatch[1]);
          return sendJson(res, deleted ? 200 : 404, { ok: deleted });
        }

        if (pathname === '/api/admin/telemetry/reset' && method === 'POST') {
          const telemetry = admin.resetTelemetry();
          return sendJson(res, 200, { ok: true, telemetry });
        }

        return sendJson(res, 404, { ok: false, error: 'Route admin inconnue.' });
      } catch (e) {
        return sendJson(res, 400, { ok: false, error: e.message });
      }
    }

    if (pathname === '/') {
      const target = (urlObj.searchParams.has('room') || urlObj.searchParams.has('unlock'))
        ? '/03-web/fr/jouer.html'
        : '/03-web/index.html';
      res.writeHead(302, { Location: target + (urlObj.search || '') });
      res.end();
      return;
    }
    if (pathname === '/fr' || pathname === '/fr/') {
      res.writeHead(302, { Location: '/03-web/fr/jouer.html' + (urlObj.search || '') });
      res.end();
      return;
    }
    if (pathname === '/en' || pathname === '/en/') {
      res.writeHead(302, { Location: '/03-web/en/play.html' + (urlObj.search || '') });
      res.end();
      return;
    }
    if (pathname === '/admin' || pathname === '/admin/') {
      res.writeHead(302, { Location: '/03-web/admin.html' + (urlObj.search || '') });
      res.end();
      return;
    }

    // Sécurité anti path-traversal : n'autorise que 03-web/ et assets/web/
    const safeRel = path.normalize(pathname).replace(/^(\.\.(\/|\\|$))+/, '').replace(/^\/+/, '');
    if (!safeRel.startsWith('03-web/') && !safeRel.startsWith('assets/web/')) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }

    const fullPath = path.join(staticRoot, safeRel);
    if (!fullPath.startsWith(staticRoot)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }

    fs.stat(fullPath, (err, st) => {
      if (err || !st.isFile()) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not found');
        return;
      }
      const ext = path.extname(fullPath).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME[ext] || 'application/octet-stream',
        'Cache-Control': ext === '.html' || ext === '.js' ? 'no-cache' : 'public, max-age=86400',
      });
      fs.createReadStream(fullPath).pipe(res);
    });
  });

  const wss = attachWebSocketServer(httpServer, {
    path: '/ws',
    onConnection(ws) {
      ws.on('message', (data) => handleMessage(ws, data));
      ws.on('close', () => detachSocket(ws));
    },
  });

  // Nettoyage périodique des salons inactifs
  const gcTimer = setInterval(() => {
    const now = Date.now();
    for (const [code, room] of rooms.entries()) {
      const anyOnline = room.members.some(m => m.connected);
      if ((!anyOnline && now - room.lastActivity > 5 * 60 * 1000) || (now - room.lastActivity > ROOM_IDLE_TTL_MS)) {
        room.clearBotTimer();
        rooms.delete(code);
      }
    }
  }, 60 * 1000);
  gcTimer.unref();

  return {
    httpServer,
    wss,
    rooms,
    admin,
    close(cb) {
      clearInterval(gcTimer);
      for (const r of rooms.values()) r.clearBotTimer();
      wss.close();
      httpServer.close(cb);
    },
  };
}

if (require.main === module) {
  const PORT = Number(process.env.PORT) || 3000;
  const HOST = process.env.HOST || '0.0.0.0';
  const srv = createAstroBluffServer();
  srv.httpServer.listen(PORT, HOST, () => {
    console.log(`🚀 AstroBluff Serveur Multijoueur & Admin v0.8 actif sur http://localhost:${PORT}`);
    console.log(`   • Vitrine : http://localhost:${PORT}/`);
    console.log(`   • Jeu FR  : http://localhost:${PORT}/03-web/fr/jouer.html`);
    console.log(`   • Game EN : http://localhost:${PORT}/03-web/en/play.html`);
    console.log(`   • Admin   : http://localhost:${PORT}/admin`);
    console.log(`   • WS API  : ws://localhost:${PORT}/ws`);
    if (srv.admin.usingDefaultPassword) {
      console.log(`   ⚠️  Mot de passe admin par défaut actif (« astrobluff-admin ») — définis ADMIN_PASSWORD en production !`);
    }
  });
}

module.exports = { createAstroBluffServer };
