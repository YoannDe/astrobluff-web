'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

// ============================================================================
// ASTROBLUFF v0.8 — MODULE D'ADMINISTRATION (AUTH, ACCÈS, LICENCES, EXTENSIONS)
// ============================================================================

const KEY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const LICENSE_SALT = 'AB-LIC-2026-V1#ASTROBLUFF';
const PACK_TO_EXTS = {
  SEC1: ['secteurs'],
  CONT: ['contrebande'],
  CMDT: ['commandants'],
  CONV: ['convoi'],
  FULL: ['secteurs', 'contrebande', 'commandants', 'convoi'],
};
const VALID_EXT_POLICIES = ['licensed', 'free', 'disabled'];
const VALID_ACCESS_MODES = ['open', 'invite_only', 'maintenance'];
const KEY_RE = new RegExp(`^ASTRO-(SEC1|CONT|CMDT|CONV|FULL)-([${KEY_ALPHABET}]{4})-([${KEY_ALPHABET}]{4})$`);

function fnv1a32(str, seed = 0x811c9dc5) {
  let h = seed >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

function computeKeySig(pack, id) {
  const msg = `${LICENSE_SALT}|${pack}|${id}`;
  const h1 = fnv1a32(msg, 0x811c9dc5);
  const h2 = fnv1a32(`${id}|${pack}|${LICENSE_SALT}`, (h1 ^ 0x9e3779b9) >>> 0);
  const combined = (((h1 ^ (h2 >>> 7)) >>> 0) ^ ((h2 << 11) >>> 0)) >>> 0;
  let sig = '';
  let v = combined >>> 0;
  for (let i = 0; i < 4; i++) {
    sig += KEY_ALPHABET[v & 31];
    v = ((v >>> 5) ^ ((h2 >>> (i * 4)) & 31)) >>> 0;
  }
  return sig;
}

function randomAlpha(len = 4) {
  const bytes = crypto.randomBytes(len);
  let out = '';
  for (let i = 0; i < len; i++) out += KEY_ALPHABET[bytes[i] % KEY_ALPHABET.length];
  return out;
}

function generateLicenseKey(pack, customId = null) {
  const p = String(pack || '').toUpperCase();
  if (!PACK_TO_EXTS[p]) throw new Error(`Pack inconnu : ${p}`);
  const id = (customId ? String(customId).toUpperCase().replace(/[^A-Z2-9]/g, '') : randomAlpha(4));
  if (id.length !== 4 || [...id].some(ch => !KEY_ALPHABET.includes(ch))) {
    throw new Error('Identifiant invalide : 4 caractères autorisés requis (sans 0/1/I/O).');
  }
  const sig = computeKeySig(p, id);
  return `ASTRO-${p}-${id}-${sig}`;
}

function validateLicenseSignature(rawKey) {
  const clean = String(rawKey || '').trim().toUpperCase().replace(/\s+/g, '');
  const m = clean.match(KEY_RE);
  if (!m) return { valid: false, error: 'Format de clé invalide (attendu : ASTRO-PACK-XXXX-XXXX).' };
  const [, pack, id, sig] = m;
  if (sig !== computeKeySig(pack, id)) {
    return { valid: false, error: 'Clé de licence invalide (signature incorrecte).' };
  }
  return { valid: true, key: clean, pack, id, packs: PACK_TO_EXTS[pack] };
}

// Compteurs d'actions : la racine ne compte que les joueurs HUMAINS (bots exclus),
// les actions des bots sont rangées à part dans `bots` pour ne pas fausser le taux de mensonge.
function defaultActionCounters() {
  return {
    sealedPlaced: 0, liesPlaced: 0, truthsPlaced: 0, avarieSealed: 0,
    contests: 0, contestsFalse: 0, contestsTrue: 0, contestsDecoy: 0,
    blindBets: 0, traps: 0,
    duos: { Propulseur: 0, Sonde: 0, Grappin: 0, Abordage: 0, Contrebandier: 0 },
  };
}

function defaultTelemetry() {
  return {
    schema: 2,
    startedAt: new Date().toISOString(),
    rounds: 0,
    sealedPlaced: 0,
    liesPlaced: 0,
    truthsPlaced: 0,
    avarieSealed: 0,
    contests: 0,
    contestsFalse: 0,
    contestsTrue: 0,
    contestsDecoy: 0,
    blindBets: 0,
    traps: 0,
    poseEnds: 0,
    orbitEnds: 0,
    orbitWins: 0,
    deckEnds: 0,
    duos: { Propulseur: 0, Sonde: 0, Grappin: 0, Abordage: 0, Contrebandier: 0 },
    byPlanet: {},
    roundsAllBots: 0,
    bots: defaultActionCounters(),
    // Parties terminées par nombre de joueurs : victoires par siège (J1 = 1er joueur de la manche 1).
    games: {},
  };
}

function defaultStore() {
  return {
    access: {
      mode: 'open', // 'open' | 'invite_only' | 'maintenance'
      maintenanceMessage: 'Maintenance en cours — AstroBluff revient très vite !',
      bannerMessage: '',
      allowSolo: true,
      allowMultiplayer: true,
      maxRooms: 50,
      // En production, seules les clés émises par la console admin sont acceptées (les clés
      // « signature seule » sont falsifiables car le sel est lisible dans le client web).
      strictLicenseRegistry: process.env.NODE_ENV === 'production',
      inviteCodes: [],
      bannedNames: [],
    },
    extensions: {
      secteurs: 'licensed',
      contrebande: 'licensed',
      commandants: 'licensed',
      convoi: 'licensed',
    },
    licenses: [],
    waitlist: [],
    telemetry: defaultTelemetry(),
    audit: [],
  };
}

class AdminManager {
  constructor(options = {}) {
    this.startedAt = Date.now();
    this.dataFile = options.dataFile || process.env.ADMIN_DATA_FILE || path.join(__dirname, 'data', 'admin-store.json');
    const configuredPassword = options.adminPassword || process.env.ADMIN_PASSWORD;
    if (process.env.NODE_ENV === 'production') {
      if (!configuredPassword) {
        throw new Error('ADMIN_PASSWORD est obligatoire en production (NODE_ENV=production) : aucun mot de passe par défaut n\'est accepté.');
      }
      if (String(configuredPassword).length < 10) {
        throw new Error('ADMIN_PASSWORD doit contenir au moins 10 caractères en production.');
      }
    }
    this.password = configuredPassword || 'astrobluff-admin';
    this.usingDefaultPassword = !configuredPassword;
    this.sessionSecret = crypto.createHash('sha256').update(`ab-admin-secret|${this.password}|${crypto.randomBytes(16).toString('hex')}`).digest();
    this.loginAttempts = new Map(); // ip -> { count, resetAt }
    this.globalLoginFails = { count: 0, resetAt: 0 }; // plafond global (anti-contournement par IP multiples)
    this.rateBuckets = new Map(); // `${bucket}|${ip}` -> { count, resetAt }
    this.store = this._loadStore();
  }

  _loadStore() {
    const def = defaultStore();
    try {
      if (fs.existsSync(this.dataFile)) {
        const raw = JSON.parse(fs.readFileSync(this.dataFile, 'utf8'));
        return {
          access: { ...def.access, ...(raw.access || {}) },
          extensions: { ...def.extensions, ...(raw.extensions || {}) },
          licenses: Array.isArray(raw.licenses) ? raw.licenses : [],
          waitlist: Array.isArray(raw.waitlist) ? raw.waitlist : [],
          telemetry: {
            ...defaultTelemetry(),
            ...(raw.telemetry || {}),
            duos: { ...defaultTelemetry().duos, ...((raw.telemetry && raw.telemetry.duos) || {}) },
            byPlanet: (raw.telemetry && raw.telemetry.byPlanet && typeof raw.telemetry.byPlanet === 'object') ? raw.telemetry.byPlanet : {},
            bots: { ...defaultActionCounters(), ...((raw.telemetry && raw.telemetry.bots) || {}) },
            games: (raw.telemetry && raw.telemetry.games && typeof raw.telemetry.games === 'object') ? raw.telemetry.games : {},
          },
          audit: Array.isArray(raw.audit) ? raw.audit : [],
        };
      }
    } catch (_) {}
    return def;
  }

  _saveStore() {
    if (!this.dataFile) return;
    try {
      fs.mkdirSync(path.dirname(this.dataFile), { recursive: true });
      fs.writeFileSync(this.dataFile, JSON.stringify(this.store, null, 2), 'utf8');
    } catch (_) {}
  }

  logAudit(action, detail = '') {
    this.store.audit.unshift({ ts: new Date().toISOString(), action, detail });
    if (this.store.audit.length > 100) this.store.audit.length = 100;
    this._saveStore();
  }

  // ---- AUTHENTIFICATION ADMIN (HMAC-SHA256 + PROTECTION BRUTE-FORCE) ----
  // Limiteur générique (fenêtre fixe) pour les endpoints publics sensibles. Retourne true si autorisé.
  rateLimit(bucket, ip, max, windowMs) {
    const now = Date.now();
    if (this.rateBuckets.size > 5000) {
      for (const [k, v] of this.rateBuckets) if (v.resetAt <= now) this.rateBuckets.delete(k);
    }
    const key = `${bucket}|${ip}`;
    const rec = this.rateBuckets.get(key);
    if (!rec || rec.resetAt <= now) {
      this.rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      return true;
    }
    rec.count += 1;
    return rec.count <= max;
  }

  verifyPassword(candidate, ip = 'local') {
    const now = Date.now();
    if (this.loginAttempts.size > 5000) {
      for (const [k, v] of this.loginAttempts) if (v.resetAt <= now) this.loginAttempts.delete(k);
    }
    const rec = this.loginAttempts.get(ip);
    if (rec && rec.resetAt > now && rec.count >= 10) {
      return { ok: false, error: 'Trop de tentatives. Réessayez dans quelques minutes.' };
    }
    if (this.globalLoginFails.resetAt > now && this.globalLoginFails.count >= 60) {
      return { ok: false, error: 'Trop de tentatives de connexion. Réessayez dans quelques minutes.' };
    }
    const hA = crypto.createHash('sha256').update(String(candidate || '')).digest();
    const hB = crypto.createHash('sha256').update(String(this.password)).digest();
    const match = crypto.timingSafeEqual(hA, hB);
    if (!match) {
      if (this.globalLoginFails.resetAt <= now) this.globalLoginFails = { count: 1, resetAt: now + 5 * 60 * 1000 };
      else this.globalLoginFails.count += 1;
      const next = (!rec || rec.resetAt <= now) ? { count: 1, resetAt: now + 5 * 60 * 1000 } : { count: rec.count + 1, resetAt: rec.resetAt };
      this.loginAttempts.set(ip, next);
      return { ok: false, error: 'Mot de passe administrateur incorrect.' };
    }
    this.loginAttempts.delete(ip);
    const token = this.issueToken();
    this.logAudit('LOGIN', `Connexion admin (${ip})`);
    return { ok: true, token, usingDefaultPassword: this.usingDefaultPassword };
  }

  issueToken() {
    const payload = Buffer.from(JSON.stringify({
      role: 'admin',
      exp: Date.now() + 12 * 60 * 60 * 1000, // 12 heures
    })).toString('base64url');
    const sig = crypto.createHmac('sha256', this.sessionSecret).update(payload).digest('base64url');
    return `${payload}.${sig}`;
  }

  verifyToken(authHeaderOrToken) {
    if (!authHeaderOrToken) return false;
    const raw = String(authHeaderOrToken).replace(/^Bearer\s+/i, '').trim();
    const parts = raw.split('.');
    if (parts.length !== 2) return false;
    const [payload, sig] = parts;
    const expected = crypto.createHmac('sha256', this.sessionSecret).update(payload).digest('base64url');
    const b1 = Buffer.from(sig);
    const b2 = Buffer.from(expected);
    if (b1.length !== b2.length || !crypto.timingSafeEqual(b1, b2)) return false;
    try {
      const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
      return data.role === 'admin' && typeof data.exp === 'number' && data.exp > Date.now();
    } catch (_) {
      return false;
    }
  }

  // ---- CONFIG PUBLIQUE (POUR JOUER.HTML & PLAY.HTML) ----
  getPublicConfig() {
    const a = this.store.access;
    return {
      access: {
        mode: a.mode,
        maintenanceMessage: a.maintenanceMessage,
        bannerMessage: a.bannerMessage,
        allowSolo: !!a.allowSolo,
        allowMultiplayer: !!a.allowMultiplayer,
      },
      extensions: { ...this.store.extensions },
    };
  }

  // ---- CONTRÔLE D'ACCÈS (INVITATION, BANS, MAINTENANCE) ----
  verifyInviteCode(rawCode, { consume = false } = {}) {
    const clean = String(rawCode || '').trim().toUpperCase();
    if (!clean) return { valid: false, error: 'Code d\'invitation requis.' };
    const found = this.store.access.inviteCodes.find(c => c.code === clean && c.active);
    if (!found) return { valid: false, error: 'Code d\'invitation invalide ou désactivé.' };
    if (found.maxUses > 0 && found.uses >= found.maxUses) {
      return { valid: false, error: 'Ce code d\'invitation a atteint sa limite d\'utilisation.' };
    }
    if (consume) {
      found.uses = (found.uses || 0) + 1;
      found.lastUsedAt = new Date().toISOString();
      this._saveStore();
    }
    return { valid: true, code: found.code, label: found.label };
  }

  checkPlayerAccess({ name, inviteCode, isCreate = false, currentRoomsCount = 0 }) {
    const a = this.store.access;
    if (a.mode === 'maintenance') {
      return { ok: false, error: a.maintenanceMessage || 'Serveur en maintenance.' };
    }
    if (!a.allowMultiplayer) {
      return { ok: false, error: 'Le multijoueur en ligne est temporairement désactivé par l\'administrateur.' };
    }
    if (isCreate && a.maxRooms > 0 && currentRoomsCount >= a.maxRooms) {
      return { ok: false, error: `Limite de salons actifs atteinte (${a.maxRooms}). Réessayez plus tard.` };
    }
    const lowName = String(name || '').trim().toLowerCase();
    if (lowName && a.bannedNames.some(b => lowName.includes(b.toLowerCase()))) {
      return { ok: false, error: 'Ce pseudo n\'est pas autorisé sur ce serveur.' };
    }
    if (a.mode === 'invite_only') {
      const check = this.verifyInviteCode(inviteCode, { consume: false });
      if (!check.valid) return { ok: false, error: 'Accès sur invitation uniquement : saisissez un code d\'accès valide.' };
    }
    return { ok: true };
  }

  // Filtre « politique seule » (désactivées retirées) — réservé aux actions de l'administrateur.
  filterByPolicy(requestedExts = []) {
    const pol = this.store.extensions;
    const out = [];
    for (const id of Object.keys(pol)) {
      if (pol[id] === 'disabled') continue;
      if (requestedExts.includes(id)) out.push(id);
    }
    return out;
  }

  // Filtre pour un joueur : politique + licence réellement vérifiée côté serveur pour les extensions
  // en mode « licensed ». Le client ne peut plus s'auto-déclarer propriétaire d'une extension.
  filterRoomExtensions(requestedExts = [], licenseKeys = null) {
    const pol = this.store.extensions;
    const requested = Array.isArray(requestedExts) ? requestedExts : [];
    const keys = this._normalizeKeyList(licenseKeys);
    const out = [];
    for (const id of Object.keys(pol)) {
      if (!requested.includes(id)) continue;
      if (pol[id] === 'disabled') continue;
      if (pol[id] === 'free' || this._hasValidKeyFor(id, keys)) out.push(id);
    }
    return out;
  }

  _normalizeKeyList(licenseKeys) {
    let list = [];
    if (Array.isArray(licenseKeys)) list = licenseKeys;
    else if (licenseKeys && typeof licenseKeys === 'object') list = Object.values(licenseKeys);
    return [...new Set(list.filter(k => typeof k === 'string').map(k => k.slice(0, 40)))].slice(0, 8);
  }

  _hasValidKeyFor(extId, keys) {
    for (const k of keys) {
      const r = this.verifyLicense(k, { recordActivation: false, enforceActivationLimit: false });
      if (!r.valid || !r.packs.includes(extId)) continue;
      if (this.store.access.strictLicenseRegistry && !r.registered) continue;
      return true;
    }
    return false;
  }

  // ---- GESTION DES LICENCES ----
  verifyLicense(rawKey, { recordActivation = true, enforceActivationLimit = true } = {}) {
    const sigRes = validateLicenseSignature(rawKey);
    if (!sigRes.valid) return sigRes;

    const existing = this.store.licenses.find(l => l.key === sigRes.key);
    if (existing) {
      if (existing.status === 'revoked') {
        return { valid: false, error: 'Cette clé de licence a été révoquée par l\'administrateur.' };
      }
      if (enforceActivationLimit && existing.maxActivations > 0 && existing.activations >= existing.maxActivations) {
        return { valid: false, error: `Cette clé a atteint sa limite d'activations (${existing.maxActivations}).` };
      }
      if (recordActivation) {
        existing.activations = (existing.activations || 0) + 1;
        existing.lastUsedAt = new Date().toISOString();
        this._saveStore();
      }
      return { valid: true, key: sigRes.key, pack: sigRes.pack, packs: sigRes.packs, registered: true };
    }

    if (this.store.access.strictLicenseRegistry) {
      return { valid: false, error: 'Clé non enregistrée dans le registre serveur.' };
    }
    return { valid: true, key: sigRes.key, pack: sigRes.pack, packs: sigRes.packs, registered: false };
  }

  createLicenses({ pack, count = 1, customId = null, label = '', maxActivations = 0 }) {
    const n = Math.max(1, Math.min(50, Number(count) || 1));
    if (customId && n > 1) throw new Error('Un ID personnalisé ne peut être utilisé que pour 1 clé à la fois.');
    const created = [];
    const now = new Date().toISOString();
    for (let i = 0; i < n; i++) {
      let key;
      for (let tries = 0; tries < 50; tries++) {
        key = generateLicenseKey(pack, customId);
        if (!this.store.licenses.some(l => l.key === key)) break;
        if (customId) throw new Error(`La clé ${key} existe déjà.`);
      }
      const rec = {
        key,
        pack: String(pack).toUpperCase(),
        label: String(label || '').trim().slice(0, 60),
        status: 'active',
        maxActivations: Math.max(0, Number(maxActivations) || 0),
        activations: 0,
        createdAt: now,
        lastUsedAt: null,
      };
      this.store.licenses.unshift(rec);
      created.push(rec);
    }
    this.logAudit('LICENSE_CREATE', `${created.length} clé(s) ${String(pack).toUpperCase()}${label ? ` (${label})` : ''}`);
    return created;
  }

  updateLicense(key, patch = {}) {
    const clean = String(key || '').trim().toUpperCase();
    const rec = this.store.licenses.find(l => l.key === clean);
    if (!rec) return null;
    if (patch.status === 'active' || patch.status === 'revoked') rec.status = patch.status;
    if (patch.label !== undefined) rec.label = String(patch.label || '').trim().slice(0, 60);
    if (patch.maxActivations !== undefined) rec.maxActivations = Math.max(0, Number(patch.maxActivations) || 0);
    this.logAudit('LICENSE_UPDATE', `${clean} → ${rec.status}${rec.label ? ` (${rec.label})` : ''}`);
    return rec;
  }

  deleteLicense(key) {
    const clean = String(key || '').trim().toUpperCase();
    const before = this.store.licenses.length;
    this.store.licenses = this.store.licenses.filter(l => l.key !== clean);
    if (this.store.licenses.length === before) return false;
    this.logAudit('LICENSE_DELETE', clean);
    return true;
  }

  // ---- MISE À JOUR ACCÈS & EXTENSIONS ----
  updateAccess(patch = {}) {
    const a = this.store.access;
    if (VALID_ACCESS_MODES.includes(patch.mode)) a.mode = patch.mode;
    if (patch.maintenanceMessage !== undefined) a.maintenanceMessage = String(patch.maintenanceMessage).slice(0, 220);
    if (patch.bannerMessage !== undefined) a.bannerMessage = String(patch.bannerMessage).slice(0, 220);
    if (patch.allowSolo !== undefined) a.allowSolo = !!patch.allowSolo;
    if (patch.allowMultiplayer !== undefined) a.allowMultiplayer = !!patch.allowMultiplayer;
    if (patch.maxRooms !== undefined) a.maxRooms = Math.max(1, Math.min(500, Number(patch.maxRooms) || 50));
    if (patch.strictLicenseRegistry !== undefined) a.strictLicenseRegistry = !!patch.strictLicenseRegistry;
    if (Array.isArray(patch.bannedNames)) {
      a.bannedNames = patch.bannedNames.map(s => String(s || '').trim()).filter(Boolean).slice(0, 100);
    }
    this.logAudit('ACCESS_UPDATE', `mode=${a.mode}, multi=${a.allowMultiplayer}, solo=${a.allowSolo}`);
    return a;
  }

  createInviteCode({ code = '', label = '', maxUses = 0 }) {
    const clean = (String(code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 16)) || `AB-${randomAlpha(4)}`;
    if (this.store.access.inviteCodes.some(c => c.code === clean)) {
      throw new Error(`Le code ${clean} existe déjà.`);
    }
    const rec = {
      code: clean,
      label: String(label || '').trim().slice(0, 50),
      active: true,
      maxUses: Math.max(0, Number(maxUses) || 0),
      uses: 0,
      createdAt: new Date().toISOString(),
      lastUsedAt: null,
    };
    this.store.access.inviteCodes.unshift(rec);
    this.logAudit('INVITE_CREATE', `${clean}${rec.label ? ` (${rec.label})` : ''}`);
    return rec;
  }

  deleteInviteCode(code) {
    const clean = String(code || '').trim().toUpperCase();
    const before = this.store.access.inviteCodes.length;
    this.store.access.inviteCodes = this.store.access.inviteCodes.filter(c => c.code !== clean);
    if (this.store.access.inviteCodes.length === before) return false;
    this.logAudit('INVITE_DELETE', clean);
    return true;
  }

  updateExtensions(patch = {}) {
    for (const id of ['secteurs', 'contrebande', 'commandants', 'convoi']) {
      if (VALID_EXT_POLICIES.includes(patch[id])) {
        this.store.extensions[id] = patch[id];
      }
    }
    this.logAudit('EXTENSIONS_UPDATE', Object.entries(this.store.extensions).map(([k, v]) => `${k}:${v}`).join(', '));
    return this.store.extensions;
  }

  // ---- LISTE DE PRÉCOMMANDE / WAITLIST VIP ----
  addWaitlistEntry({ email, name = '', quantity = 1, edition = 'integrale', note = '', lang = 'fr' } = {}) {
    const cleanEmail = String(email || '').trim().toLowerCase().slice(0, 120);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      return { ok: false, error: 'Adresse e-mail invalide.' };
    }
    const validEditions = ['integrale', 'base', 'pack4', 'ext_unit', 'pro'];
    const cleanEdition = validEditions.includes(edition) ? edition : 'integrale';
    const cleanQty = Math.max(1, Math.min(500, Math.round(Number(quantity) || 1)));
    const cleanName = String(name || '').trim().slice(0, 60);
    const cleanNote = String(note || '').trim().slice(0, 300);
    const cleanLang = lang === 'en' ? 'en' : 'fr';
    const now = new Date().toISOString();

    const existing = this.store.waitlist.find(w => w.email === cleanEmail);
    if (existing) {
      if (cleanName) existing.name = cleanName;
      existing.quantity = cleanQty;
      existing.edition = cleanEdition;
      if (cleanNote) existing.note = cleanNote;
      existing.lang = cleanLang;
      existing.updatedAt = now;
      this.logAudit('WAITLIST_UPDATE', `${cleanEmail} (${cleanEdition} ×${cleanQty})`);
      return { ok: true, entry: existing, updated: true };
    }

    if (this.store.waitlist.length >= 5000) {
      return { ok: false, error: 'Liste temporairement complète — écrivez à contact@astrobluff.ch.' };
    }
    const entry = {
      id: `WL-${randomAlpha(6)}`,
      email: cleanEmail,
      name: cleanName,
      quantity: cleanQty,
      edition: cleanEdition,
      note: cleanNote,
      lang: cleanLang,
      createdAt: now,
      updatedAt: now,
    };
    this.store.waitlist.unshift(entry);
    this.logAudit('WAITLIST_ADD', `${cleanEmail} (${cleanEdition} ×${cleanQty})`);
    return { ok: true, entry, updated: false };
  }

  deleteWaitlistEntry(id) {
    const clean = String(id || '').trim().toUpperCase();
    const before = this.store.waitlist.length;
    this.store.waitlist = this.store.waitlist.filter(w => w.id !== clean);
    if (this.store.waitlist.length === before) return false;
    this.logAudit('WAITLIST_DELETE', clean);
    return true;
  }

  // ---- TÉLÉMÉTRIE PLAYTEST ANONYMISÉE ----
  recordTelemetry(kind, data = {}) {
    const t = this.store.telemetry || (this.store.telemetry = defaultTelemetry());
    if (!t.bots) t.bots = defaultActionCounters();
    if (!t.games) t.games = {};
    // Les actions d'un bot vont dans t.bots : la racine reste 100 % humaine.
    if (data.isBot && kind !== 'round_end' && kind !== 'game_end') {
      const b = t.bots;
      if (kind === 'sealed_placed') { b.sealedPlaced++; if (data.isLie) b.liesPlaced++; else b.truthsPlaced++; if (data.isAvarie) b.avarieSealed++; }
      else if (kind === 'contest') { b.contests++; if (data.outcome === 'false') b.contestsFalse++; else if (data.outcome === 'true') b.contestsTrue++; else if (data.outcome === 'decoy') b.contestsDecoy++; }
      else if (kind === 'blind_bet') { b.blindBets++; if (data.isTrap) b.traps++; }
      else if (kind === 'duo_played' && data.fam) b.duos[data.fam] = (b.duos[data.fam] || 0) + 1;
      return;
    }
    if (kind === 'game_end') {
      const key = String(data.np || 0);
      const g = t.games[key] || (t.games[key] = { games: 0, seatWins: [], gamesAllHuman: 0, seatWinsAllHuman: [], botWins: 0 });
      const seat = Math.max(0, Math.min(5, Number(data.winnerSeat) || 0));
      g.games++;
      g.seatWins[seat] = (g.seatWins[seat] || 0) + 1;
      if (data.winnerIsBot) g.botWins++;
      if (Number(data.humans) === Number(data.np)) {
        g.gamesAllHuman++;
        g.seatWinsAllHuman[seat] = (g.seatWinsAllHuman[seat] || 0) + 1;
      }
      this._saveStore();
      return;
    }
    if (kind === 'round_end' && Number(data.humans) === 0) { t.roundsAllBots = (t.roundsAllBots || 0) + 1; return; }
    if (kind === 'sealed_placed') {
      t.sealedPlaced++;
      if (data.isLie) t.liesPlaced++;
      else t.truthsPlaced++;
      if (data.isAvarie) t.avarieSealed++;
    } else if (kind === 'contest') {
      t.contests++;
      if (data.outcome === 'false') t.contestsFalse++;
      else if (data.outcome === 'true') t.contestsTrue++;
      else if (data.outcome === 'decoy') t.contestsDecoy++;
    } else if (kind === 'blind_bet') {
      t.blindBets++;
      if (data.isTrap) t.traps++;
    } else if (kind === 'duo_played' && data.fam) {
      t.duos[data.fam] = (t.duos[data.fam] || 0) + 1;
    } else if (kind === 'round_end') {
      t.rounds++;
      if (data.reason === 'pose') t.poseEnds++;
      else if (data.reason === 'orbite') {
        t.orbitEnds++;
        if (data.orbitWon) t.orbitWins++;
      } else t.deckEnds++;
      const pid = String(data.planetId || 'aurore');
      if (!t.byPlanet[pid]) t.byPlanet[pid] = { rounds: 0, orbitEnds: 0, orbitWins: 0, deckEnds: 0 };
      const bp = t.byPlanet[pid];
      bp.rounds++;
      if (data.reason === 'orbite') {
        bp.orbitEnds++;
        if (data.orbitWon) bp.orbitWins++;
      } else if (data.reason === 'deck') {
        bp.deckEnds++;
      }
      this._saveStore();
    }
  }

  resetTelemetry() {
    this.store.telemetry = defaultTelemetry();
    this.logAudit('TELEMETRY_RESET', 'Compteurs playtest remis à zéro');
    return this.store.telemetry;
  }
}

module.exports = {
  AdminManager,
  generateLicenseKey,
  validateLicenseSignature,
  PACK_TO_EXTS,
};
