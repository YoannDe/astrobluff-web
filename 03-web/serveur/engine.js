'use strict';

// ============================================================================
// ASTROBLUFF v0.8 — MOTEUR DE JEU AUTORITAIRE CÔTÉ SERVEUR (BASE + 4 EXTENSIONS)
// Nouveautés v0.8 : Duos orientés Bluff (Propulseur, Sonde, Abordage, Grappin)
//                   + barème unique ±2 au Sas scellé + télémétrie playtest.
// ============================================================================

// Source de vérité unique : regles.json (copié dans 03-web/ par outils/sync_regles.py).
const REGLES = require('../regles.json');
const RS = REGLES.scoring;
const RB = REGLES.bluff;

const DUOS = ['Propulseur', 'Sonde', 'Grappin', 'Abordage', 'Contrebandier'];
const COLONY_FAMS = ['Colon', 'Habitat', 'Minerai', 'Terraformeur'];
const ANNOUNCE_LABS = ['Colon', 'Habitat', 'Minerai', 'Terraformeur', 'Duo', 'Avarie'];

const FAM_EN = {
  Colon: 'Colonist', Habitat: 'Habitat', Minerai: 'Ore', Terraformeur: 'Terraformer',
  Avarie: 'Malfunction', Propulseur: 'Thruster', Sonde: 'Probe', Grappin: 'Grapple',
  Abordage: 'Boarding', Leurre: 'Decoy', Contrebandier: 'Smuggler', Duo: 'Duo',
};

const FLAVOR_FR = {
  Colon: ['Pilote de navette','Botaniste orbital','Ingénieure coque','Médecin de bord','Géologue terrain','Astrophysicien','Mécanicienne sas','Commandante','Éclaireur polaire','Biologiste de bord','Officier radio'],
  Habitat: ['Serre hydroponique','Dôme boréal','Station cratère','Biosphère corail','Observatoire','Base géothermique','Jardin suspendu','Dôme orbital','Avant-poste nord','Coupole solaire'],
  Minerai: ['Quartz solaire','Ambre stellaire','Pyrite orbitale','Topaze brute','Cuivre natif','Ocre cristallin','Béryllium doré','Silice ambrée','Titane pur','Cobalt astral','Nickel pur','Iridium brut'],
  Terraformeur: ["Générateur d'ozone",'Ensemenceur marin','Miroir orbital','Condenseur nuageux',"Fixateur d'azote",'Équilibreur thermique','Catalyseur vert','Bouclier magnétique'],
  Avarie: ["Fuite d'oxygène",'Micro-météorites','Court-circuit','Brèche de coque','Panne de réacteur','Dépressurisation','Surchauffe pile','Capteur aveugle','Surtension sas','Givre moteur','Brouillage radar'],
  Propulseur: ['Booster ionique','Postcombustion','Propulseur plasma','Impulsion grav.','Injecteur nitro','Tuyère vect.'],
  Sonde: ['Sonde orbitale','Radar profond','Spectromètre','Balise éclaireur','Drone cartographe','Télescope relais','Sonde spectrale','Relais lidar'],
  Grappin: ['Pince magnétique',"Treuil d'épave",'Bras articulé','Harpon de soute','Grappin lourd','Capture orbitale','Câble tracteur'],
  Abordage: ['Navette corsaire','Module pirate','Intercepteur','Sas de force','Frégate rapide'],
  Leurre: ['Balise fantôme','Conteneur factice','Émetteur leurre','Faux signal'],
  Contrebandier: ['Cargo discret','Soute cachée','Passeur orbital','Navette noire'],
};

const DECK_DEF = Object.entries(REGLES.deckBase);

const CONVOI_EXTRA_CARDS = Object.entries(REGLES.deckConvoyExtra);

const PLANETS = [
  { id: 'aurore',   name: 'AURORE IV',       nameEn: 'AURORA IV',      biome: 'Monde tempéré',      rule: 'Règles standard sans modificateur.' },
  { id: 'thalassa', name: 'THALASSA',        nameEn: 'THALASSA',       biome: 'Monde océanique',    rule: 'Habitats dès 2 modules (2:4, 3:6, 4:8…).' },
  { id: 'kepler',   name: 'KÉPLER-OR',       nameEn: 'KEPLER-GOLD',    biome: 'Ceinture riche',     rule: 'Dès 3 Minerais en main, chacun vaut 2 points.' },
  { id: 'cendre',   name: 'CENDRE ROUGE',    nameEn: 'RED ASH',        biome: 'Atmosphère toxique', rule: 'Majorité stricte des Terraformeurs = +6.' },
  { id: 'voile',    name: 'NÉBULEUSE VOILE', nameEn: 'VEIL NEBULA',    biome: 'Secteur brouillé',   rule: 'Prime de pari sur le Sas scellé = +3 en Bluff.' },
  { id: 'orion',    name: "ÉPAVE D'ORION",   nameEn: "ORION'S WRECK",  biome: 'Cimetière orbital',  rule: '2 Duos différents = paire à 2 pts (sans effet). Paires identiques : 3 pts + effet.' },
  { id: 'fosse',    name: 'FOSSE SOLAIRE',   nameEn: 'SOLAR RIFT',     biome: 'Tempête magnétique', rule: '3 Avaries ou plus en main s\'inversent et valent +3 pts chacune (au lieu de −2) !' },
  { id: 'arche',    name: 'ARCHE NOUVELLE',  nameEn: 'NEW ARK',        biome: 'Terre promise',      rule: 'Bonus Colonie autonome = +4 points.' },
  { id: 'hyperion', name: 'HYPERION',        nameEn: 'HYPERION',       biome: 'Vortex orbital',     rule: 'À la révélation, chacun passe 1 carte de sa main à gauche ; seuil −1.' },
];

const PLANETS_EXT1 = [
  { id: 'eclipse', ext: 'secteurs', name: 'ÉCLIPSE TOTALE',      nameEn: 'TOTAL ECLIPSE', biome: 'Système obscur ★',  rule: 'Scanner ne peut pas poser sur le Sas ouvert (tout va sur le Sas scellé). Prime de pari = +3.' },
  { id: 'marche',  ext: 'secteurs', name: 'MARCHÉ NOIR',         nameEn: 'BLACK MARKET',  biome: 'Station franche ★', rule: 'Tous les Duos valent +4 pts, mais chaque Avarie vaut −3 pts.' },
  { id: 'gravite', ext: 'secteurs', name: 'GRAVITÉ ZÉRO',        nameEn: 'ZERO GRAVITY',  biome: 'Orbite libre ★',    rule: 'Chaque Colon vaut 2 points fixes (au lieu du barème progressif).' },
  { id: 'miroir',  ext: 'secteurs', name: 'PLANÈTE MIROIR',      nameEn: 'MIRROR PLANET', biome: 'Champ quantique ★', rule: 'Tous les gains et pertes de Bluff sont DOUBLÉS (×2) cette manche !' },
  { id: 'fantome', ext: 'secteurs', name: 'STATION FANTÔME',     nameEn: 'GHOST STATION', biome: 'Zone abandonnée ★', rule: 'Pas de majorité Terraformeurs ; dès 2 Terraformeurs en main, chacun vaut 3 pts !' },
  { id: 'cristal', ext: 'secteurs', name: 'CEINTURE DE CRISTAL', nameEn: 'CRYSTAL BELT',  biome: 'Anneau dense ★',    rule: 'Bonus Colonie autonome = +5 points, mais le seuil augmente de +1.' },
];

const MISSIONS_EXT1 = [
  { id: 'm_colon', name: 'Pionnier',     nameEn: 'Pioneer',     pts: 3, check: p => p.hand.filter(c => c.fam === 'Colon').length >= 2 },
  { id: 'm_hab',   name: 'Architecte',   nameEn: 'Architect',   pts: 3, check: p => p.hand.filter(c => c.fam === 'Habitat').length >= 2 },
  { id: 'm_min',   name: 'Prospecteur',  nameEn: 'Prospector',  pts: 3, check: p => p.hand.filter(c => c.fam === 'Minerai').length >= 2 },
  { id: 'm_duo',   name: 'Tacticien',    nameEn: 'Tactician',   pts: 3, check: p => p.duos.length >= 1 },
  { id: 'm_bluff', name: 'Manipulateur', nameEn: 'Mastermind',  pts: 3, check: p => p.bluff >= 4 },
  { id: 'm_clean', name: 'Soute propre', nameEn: 'Clean Cargo', pts: 3, check: p => !p.hand.some(c => c.fam === 'Avarie') && p.hand.length >= 4 },
];

const COMMANDERS_EXT3 = [
  { id: 'nova',  name: 'Cmdt Nova',    nameEn: 'Cmdr Nova' },
  { id: 'kael',  name: 'Amiral Kael',  nameEn: 'Admiral Kael' },
  { id: 'lyra',  name: 'Ing. Lyra',    nameEn: 'Eng. Lyra' },
  { id: 'vex',   name: 'Corsaire Vex', nameEn: 'Corsair Vex' },
  { id: 'soren', name: 'Mineur Soren', nameEn: 'Miner Soren' },
  { id: 'aria',  name: 'Gouv. Aria',   nameEn: 'Gov. Aria' },
];

// Textes de règle des planètes : toujours ceux de regles.json.
for (const p of [...PLANETS, ...PLANETS_EXT1]) {
  const r = [...REGLES.planetsBase, ...REGLES.planetsExt1].find(x => x.id === p.id);
  if (r) { p.rule = r.ruleFr; p.ruleEn = r.ruleEn; }
}

const VALID_EXTS = ['secteurs', 'contrebande', 'commandants', 'convoi'];

function shuffle(a) {
  const arr = [...a];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function labOf(fam) { return DUOS.includes(fam) ? 'Duo' : fam; }
function getPrimePari(pid) { return (pid === 'voile' || pid === 'eclipse') ? RB.blindBetBonusVoileOrEclipse : RB.blindBetBonus; }
function getThreshold(np, pid) {
  const base = (REGLES.playersConfig[String(np)] || REGLES.playersConfig['4']).threshold;
  if (pid === 'hyperion') return base + RS.thresholdDeltaHyperion;
  if (pid === 'cristal') return base + RS.thresholdDeltaCristal;
  return base;
}
function getTarget(np) { return (REGLES.playersConfig[String(np)] || REGLES.playersConfig['4']).target; }
function getRound1Comp(np, seat) { return ((REGLES.playersConfig[String(np)] || {}).round1Comp || [])[seat] || 0; }
function duoPoints(fam, pid, cmdId = null) {
  let pts = pid === 'marche' ? RS.duoPointsMarche : RS.duoPointsBase;
  if (cmdId === 'vex') pts += 1;
  return pts;
}
function hasColony(hand, cmdId = null) {
  const s = new Set(hand.map(c => c.fam));
  const needed = cmdId === 'aria' ? 3 : 4;
  return COLONY_FAMS.filter(f => s.has(f)).length >= needed;
}
function handBaseScore(hand, pid, cmdId = null) {
  const c = {};
  for (const x of hand) c[x.fam] = (c[x.fam] || 0) + 1;
  const nCol = c.Colon || 0;
  const nHab = c.Habitat || 0;
  const nMin = c.Minerai || 0;
  const nTer = c.Terraformeur || 0;
  const nAv  = c.Avarie || 0;
  const habMin = (pid === 'thalassa' || cmdId === 'lyra') ? RS.habitatMinThalassa : RS.habitatMin;
  const pCol = pid === 'gravite' ? (nCol * RS.gravityColonPointsEach) : (RS.colonScale[nCol] ?? (nCol * (nCol - 1) / 2));
  const pHab = nHab >= habMin ? nHab * RS.habitatPointsEach : 0;
  const pMinBase = (pid === 'kepler' && nMin >= RS.mineraiKeplerMin) ? nMin * RS.mineraiKeplerPointsEach : nMin * RS.mineraiPointsEach;
  const pMin = pMinBase + (cmdId === 'soren' && nMin >= 2 ? 2 : 0);
  const pTerBase = (pid === 'fantome' && nTer >= RS.terraformeurFantomeMin) ? (nTer * RS.terraformeurFantomePointsEach) : nTer * RS.terraformeurPointsEach;
  const pAv  = (pid === 'fosse' && nAv >= RS.avarieFosseMin) ? (nAv * RS.avarieFossePointsEach) : (pid === 'marche' ? (nAv * RS.avarieMarchePointsEach) : (nAv * RS.avariePointsEach));
  const colBase = pid === 'cristal' ? RS.colonyBonusCristal : (pid === 'arche' ? RS.colonyBonusArche : RS.colonyBonus);
  const pColony = hasColony(hand, cmdId) ? colBase : 0;
  return { total: pCol + pHab + pMin + pTerBase + pAv + pColony, pCol, pHab, pMin, pTerBase, pAv, pColony };
}

function aiCardVal(fam, hand, pid, cmdId = null) {
  const fams = hand.map(c => c.fam);
  if (fam === 'Avarie') {
    if (pid === 'fosse') {
      const nAv = fams.filter(x => x === 'Avarie').length;
      if (nAv >= 2) return 7.5;
      if (nAv === 1) return 0.5;
      return -2.2;
    }
    return pid === 'marche' ? -4.2 : -3.2;
  }
  if (fam === 'Leurre') return 0.35;
  if (DUOS.includes(fam)) {
    const pts = duoPoints(fam, pid, cmdId);
    const eff = { Propulseur: 2.2, Sonde: 1.5, Grappin: 1.4, Abordage: 1.4, Contrebandier: 1.6 }[fam] || 1.4;
    return fams.includes(fam) ? (pts + eff) : (0.75 + 0.25 * (pts - 2 + eff));
  }
  const cur = handBaseScore(hand, pid, cmdId).total;
  const nxt = handBaseScore([...hand, { fam }], pid, cmdId).total;
  const imm = nxt - cur;
  const present = COLONY_FAMS.filter(f => fams.includes(f)).length;
  const colBump = (COLONY_FAMS.includes(fam) && !fams.includes(fam) && present === 2)
    ? ((pid === 'arche' || pid === 'cristal' || cmdId === 'aria') ? 1.3 : 0.7) : 0;

  if (fam === 'Habitat') {
    const n = fams.filter(x => x === 'Habitat').length;
    if (pid === 'thalassa' || cmdId === 'lyra') return n === 0 ? 1.65 + colBump : imm;
    return n === 0 ? 0.9 + colBump : (n === 1 ? 1.75 : imm);
  }
  if (fam === 'Colon') {
    if (pid === 'gravite') return 2.0 + colBump;
    const n = fams.filter(x => x === 'Colon').length;
    return n === 0 ? 0.85 + colBump : (n === 1 ? 1.35 : imm);
  }
  if (fam === 'Minerai') {
    if (pid === 'kepler' || cmdId === 'soren') {
      const n = fams.filter(x => x === 'Minerai').length;
      return n === 0 ? 1.3 + colBump : (n === 1 ? 1.9 : imm);
    }
    return imm + colBump;
  }
  if (fam === 'Terraformeur') {
    const n = fams.filter(x => x === 'Terraformeur').length;
    if (pid === 'fantome') return n === 0 ? 2.1 + colBump : imm;
    const m = pid === 'cendre' ? 1.35 : 1.0;
    return n === 0 ? 1.4 * m + colBump : (n === 1 ? 2.6 * m : (n === 2 ? 2.0 * m : 1.2));
  }
  return imm;
}

class AstroBluffGame {
  /**
   * @param {Array<{name:string, isBot:boolean, seatToken?:string}>} seatDefs
   * @param {{activeExts?:string[], planetChoice?:string}} options
   */
  constructor(seatDefs, options = {}) {
    const np = Math.max(2, Math.min(6, seatDefs.length));
    const activeExts = (options.activeExts || []).filter(e => VALID_EXTS.includes(e));
    if (np >= 5 && !activeExts.includes('convoi')) activeExts.push('convoi');

    const planetPool = activeExts.includes('secteurs') ? [...PLANETS, ...PLANETS_EXT1] : [...PLANETS];
    let pOrder = shuffle(planetPool);
    const pChoice = options.planetChoice || 'random';
    if (pChoice === 'aurore_first' || pChoice === 'aurora_first') {
      const a = pOrder.find(p => p.id === 'aurore');
      if (a) pOrder = [a, ...pOrder.filter(p => p.id !== 'aurore')];
    } else if (pChoice !== 'random') {
      const alias = { aurora: 'aurore', redash: 'cendre', veil: 'voile', rift: 'fosse', ark: 'arche' };
      const canon = alias[pChoice] || pChoice;
      const chosen = pOrder.find(p => p.id === canon);
      if (chosen) pOrder = [chosen, ...pOrder.filter(p => p.id !== canon)];
    }

    let assignedCmds = new Array(np).fill(null);
    if (activeExts.includes('commandants')) {
      const cmdPool = shuffle(COMMANDERS_EXT3);
      assignedCmds = seatDefs.slice(0, np).map((_, idx) => cmdPool[idx % cmdPool.length].id);
    }

    this.np = np;
    this.target = getTarget(np);
    this.activeExts = activeExts;
    this.onTelemetry = typeof options.onTelemetry === 'function' ? options.onTelemetry : null;
    this.round = 0;
    this.planetDeck = pOrder;
    this.planet = null;
    this.players = seatDefs.slice(0, np).map((s, idx) => ({
      id: idx,
      name: s.name,
      isBot: !!s.isBot,
      seatToken: s.seatToken || null,
      connected: s.isBot ? true : (s.connected !== false),
      cumul: 0,
      landings: 0,
      commander: assignedCmds[idx],
      mission: null,
      hand: [],
      duos: [],
      bluff: 0,
      speech: '',
    }));
    this.starter = 0;
    this.firstStarter = 0;
    this.cur = 0;
    this.phase = 'action';
    this.deck = [];
    this.sasOpen = [];
    this.sasSealed = [];
    this.contestedThisTurn = false;
    this.blockedSealedThisTurn = false;
    this.inOrbit = false;
    this.orbitCaller = null;
    this.orbitQueue = [];
    this.pending = null;
    this.lastRoundSummary = null;
    this.log = [];
    this._seq = 0;

    this.startRound();
  }

  extOn(id) { return this.activeExts.includes(id); }

  addBluff(player, delta) {
    const mult = (this.planet && this.planet.id === 'miroir') ? 2 : 1;
    const applied = delta * mult;
    player.bluff += applied;
    return applied;
  }

  addLog(msg, msgEn, cls = '') {
    this.log.unshift({ id: ++this._seq, msg, msgEn: msgEn || msg, cls });
    if (this.log.length > 70) this.log.pop();
  }

  playerGuaranteed(p) {
    const h = handBaseScore(p.hand, this.planet.id, p.commander).total;
    const d = p.duos.reduce((acc, pair) => acc + pair.pts, 0);
    return h + d + p.bluff;
  }

  makeDeck() {
    const d = [];
    let uid = 1;
    const counts = {};
    for (const [fam, cnt] of DECK_DEF) counts[fam] = cnt;
    if (this.extOn('convoi') && this.np >= 5) {
      for (const [fam, extra] of CONVOI_EXTRA_CARDS) counts[fam] = (counts[fam] || 0) + extra;
    }
    if (this.extOn('contrebande')) {
      Object.assign(counts, REGLES.deckContrebandeExtra);
    }
    for (const [fam, cnt] of Object.entries(counts)) {
      for (let i = 0; i < cnt; i++) {
        d.push({
          id: uid++,
          fam,
          flavorIdx: i % FLAVOR_FR[fam].length,
          flavor: FLAVOR_FR[fam][i % FLAVOR_FR[fam].length],
          num: `${i + 1}/${cnt}`,
        });
      }
    }
    return shuffle(d);
  }

  startRound() {
    this.round++;
    this.planet = this.planetDeck[(this.round - 1) % this.planetDeck.length];
    this.deck = this.makeDeck();
    this.sasOpen = [{ card: this.deck.pop(), faceUp: true }];
    this.sasSealed = [];
    const missionsPool = this.extOn('secteurs') ? shuffle(MISSIONS_EXT1) : [];

    for (let i = 0; i < this.players.length; i++) {
      const p = this.players[i];
      p.hand = [];
      p.duos = [];
      p.bluff = this.round === 1 ? getRound1Comp(this.np, p.id) : 0;
      p.speech = '';
      p.mission = this.extOn('secteurs') ? missionsPool[i % missionsPool.length] : null;
    }

    this.cur = this.starter;
    this.phase = 'action';
    this.contestedThisTurn = false;
    this.blockedSealedThisTurn = false;
    this.inOrbit = false;
    this.orbitCaller = null;
    this.orbitQueue = [];
    this.pending = null;
    this.lastRoundSummary = null;

    this.addLog(
      `— Manche ${this.round} sur ${this.planet.name} —`,
      `— Round ${this.round} on ${this.planet.nameEn} —`,
      'good'
    );
    if (this.round === 1) {
      const comp = this.players.filter(p => p.bluff > 0).map(p => `${p.name} (+${p.bluff} Bluff)`).join(' · ');
      if (comp) this.addLog(`Compensation manche 1 : ${comp}.`, `Round 1 compensation: ${comp}.`, 'bluff');
    }
    this.addLog(
      `${this.players[this.cur].name} commence la manche.`,
      `${this.players[this.cur].name} starts the round.`,
      ''
    );
  }

  emitTelemetry(kind, data = {}) {
    if (!this.onTelemetry) return;
    try { this.onTelemetry(kind, data); } catch (_) {}
  }

  sealCard(card, annLab, byId) {
    if (this.sasSealed.length > 0) {
      const prev = this.sasSealed[this.sasSealed.length - 1];
      prev.annLab = null;
      prev.annBy = null;
    }
    this.sasSealed.push({ card, faceUp: false, annLab, annBy: byId });
    if (annLab) {
      this.emitTelemetry('sealed_placed', {
        isBot: !!(this.players[byId] && this.players[byId].isBot),
        isLie: annLab !== labOf(card.fam),
        isAvarie: card.fam === 'Avarie',
      });
    }
  }

  // --------------------------------------------------------------------------
  // DISPATCH DES ACTIONS JOUEUR (100 % VALIDÉES CÔTÉ SERVEUR)
  // Retourne { ok, error?, publicEvent?, privateEvents?: { [playerId]: ev } }
  // --------------------------------------------------------------------------
  applyAction(playerId, action) {
    if (!action || typeof action.type !== 'string') return { ok: false, error: 'Action invalide.' };

    // Réactions / bulles de parole (autorisées à tout moment)
    if (action.type === 'emote') {
      const p = this.players[playerId];
      if (!p) return { ok: false, error: 'Joueur inconnu.' };
      const text = String(action.text || '').trim().slice(0, 60);
      p.speech = text;
      return { ok: true };
    }

    if (action.type === 'next_round') {
      if (this.phase !== 'round_over') return { ok: false, error: 'La manche n\'est pas terminée.' };
      this.startRound();
      return { ok: true };
    }

    if (this.phase === 'round_over' || this.phase === 'game_over') {
      return { ok: false, error: 'La manche ou la partie est terminée.' };
    }

    if (playerId !== this.cur) {
      return { ok: false, error: 'Ce n\'est pas votre tour.' };
    }

    const p = this.players[playerId];

    // Si une sous-action interactive est en attente, seules ses réponses sont acceptées
    if (this.pending) {
      if (this.pending.playerId !== playerId) return { ok: false, error: 'Action en attente d\'un autre joueur.' };
      return this._handlePending(p, action);
    }

    // ---- PHASE ACTION ----
    if (this.phase === 'action') {
      if (action.type === 'contest') return this._actContest(p);
      if (action.type === 'take_open') return this._actTakeOpen(p);
      if (action.type === 'take_sealed') return this._actTakeSealed(p);
      if (action.type === 'scan_start') return this._actScanStart(p);
      if (action.type === 'dump') return this._actDump(p, action.cardId, action.annLab);
      if (action.type === 'pass_empty') {
        if (this.inOrbit && this.deck.length < 2 && !this.sasOpen.length && !this.sasSealed.length && !p.hand.length) {
          this.phase = 'post';
          return { ok: true };
        }
        return { ok: false, error: 'Un coup est encore possible.' };
      }
      return { ok: false, error: `Action '${action.type}' non autorisée en phase action.` };
    }

    // ---- PHASE POST (Duos / Fin de tour / Se poser) ----
    if (this.phase === 'post') {
      if (action.type === 'play_duo') return this._actPlayDuo(p, action.fam);
      if (action.type === 'play_scrap_duo') return this._actPlayScrapDuo(p);
      if (action.type === 'land') return this._actLand(p, action.kind);
      if (action.type === 'end_turn') return this._actEndTurn(p);
      return { ok: false, error: `Action '${action.type}' non autorisée en phase post.` };
    }

    return { ok: false, error: 'État inconnu.' };
  }

  _actContest(p) {
    const top = this.sasSealed[this.sasSealed.length - 1];
    if (!top || top.faceUp || !top.annLab || top.annBy === p.id || this.contestedThisTurn) {
      return { ok: false, error: 'Contrôle impossible.' };
    }
    this.contestedThisTurn = true;
    top.faceUp = true;
    const annBy = top.annBy;
    const annLab = top.annLab;
    top.annLab = null;
    top.annBy = null;
    const poser = this.players[annBy];

    if (top.card.fam === 'Leurre') {
      const pen = this.addBluff(p, p.commander === 'kael' ? RB.inspectTruthInspectorKael : RB.decoyInspectInspector);
      const gain = this.addBluff(poser, RB.decoyInspectPoser);
      this.blockedSealedThisTurn = true;
      this.emitTelemetry('contest', { outcome: 'decoy', isBot: !!p.isBot });
      p.speech = `⚡ LEURRE ! (${pen} Bluff)`;
      this.addLog(
        `⚡ LEURRE ! ${p.name} contrôle « ${annLab} » : ${p.name} ${pen}, ${poser.name} +${gain}. Carte bloquée ce tour.`,
        `⚡ DECOY! ${p.name} inspects "${FAM_EN[annLab]}": ${p.name} ${pen}, ${poser.name} +${gain}. Card blocked this turn.`,
        'alert'
      );
      return {
        ok: true,
        publicEvent: {
          kind: 'contest', outcome: 'decoy', card: top.card, annLab,
          callerId: p.id, callerName: p.name, poserId: poser.id, poserName: poser.name,
          callerDelta: pen, poserDelta: gain,
        },
      };
    }

    const vrai = annLab === labOf(top.card.fam);
    if (vrai) {
      const pen = this.addBluff(p, p.commander === 'kael' ? RB.inspectTruthInspectorKael : RB.inspectTruthInspector);
      const gain = this.addBluff(poser, RB.inspectTruthPoser);
      this.blockedSealedThisTurn = true;
      this.emitTelemetry('contest', { outcome: 'true', isBot: !!p.isBot });
      p.speech = `« Contrôle ! » Vrai (${pen})`;
      this.addLog(
        `CONTRÔLE ! ${p.name} sur « ${annLab} » : VRAI (${top.card.fam}) → ${p.name} ${pen}, ${poser.name} +${gain}.`,
        `INSPECT! ${p.name} on "${FAM_EN[annLab]}": TRUE (${FAM_EN[top.card.fam]}) → ${p.name} ${pen}, ${poser.name} +${gain}.`,
        'bluff'
      );
      return {
        ok: true,
        publicEvent: {
          kind: 'contest', outcome: 'true', card: top.card, annLab,
          callerId: p.id, callerName: p.name, poserId: poser.id, poserName: poser.name,
          callerDelta: pen, poserDelta: gain,
        },
      };
    }

    const gain = this.addBluff(p, RB.inspectLieInspector);
    const pen = this.addBluff(poser, RB.inspectLiePoser);
    this.emitTelemetry('contest', { outcome: 'false', isBot: !!p.isBot });
    p.speech = `« Contrôle ! » Mensonge (+${gain}) !`;
    this.addLog(
      `CONTRÔLE ! ${p.name} sur « ${annLab} » : FAUX (${top.card.fam}) → ${p.name} +${gain}, ${poser.name} ${pen} !`,
      `INSPECT! ${p.name} on "${FAM_EN[annLab]}": LIE (${FAM_EN[top.card.fam]}) → ${p.name} +${gain}, ${poser.name} ${pen}!`,
      'good'
    );
    return {
      ok: true,
      publicEvent: {
        kind: 'contest', outcome: 'false', card: top.card, annLab,
        callerId: p.id, callerName: p.name, poserId: poser.id, poserName: poser.name,
        callerDelta: gain, poserDelta: pen,
      },
    };
  }

  _actTakeOpen(p) {
    if (!this.sasOpen.length) return { ok: false, error: 'Sas ouvert vide.' };
    const item = this.sasOpen.pop();
    p.hand.push(item.card);
    p.speech = `Prend ${item.card.fam} (Sas ouvert).`;
    this.addLog(
      `${p.name} récupère ${item.card.fam} sur le Sas ouvert.`,
      `${p.name} takes ${FAM_EN[item.card.fam]} from the Open Airlock.`
    );
    this.phase = 'post';
    return { ok: true };
  }

  _actTakeSealed(p) {
    if (!this.sasSealed.length || this.blockedSealedThisTurn) {
      return { ok: false, error: 'Sas scellé indisponible.' };
    }
    const item = this.sasSealed.pop();
    const basePrime = getPrimePari(this.planet.id);
    const gotPrime = !item.faceUp && !!item.annLab && item.annBy !== p.id;
    const prime = gotPrime ? this.addBluff(p, basePrime) : 0;
    p.hand.push(item.card);

    if (!item.faceUp) {
      const isTrap = gotPrime && item.card.fam === 'Avarie' && item.annLab !== 'Avarie';
      let trapGain = 0;
      const poser = (item.annBy !== null && item.annBy !== undefined) ? this.players[item.annBy] : null;
      if (isTrap && poser) {
        trapGain = this.addBluff(poser, poser.commander === 'nova' ? RB.trapRewardNova : RB.trapRewardPoser);
      }
      if (gotPrime) this.emitTelemetry('blind_bet', { isTrap: !!isTrap, isBot: !!p.isBot });
      const annTxtFr = item.annLab ? ` (annoncée « ${item.annLab} »)` : '';
      const annTxtEn = item.annLab ? ` (claimed "${FAM_EN[item.annLab]}")` : '';
      p.speech = isTrap
        ? `« PIÈGE ! » (${poser.name} +${trapGain})`
        : (gotPrime ? `Parie (+${prime} Bluff) !` : `Prend sur le Sas scellé.`);
      this.addLog(
        `${p.name} parie sur le Sas scellé${annTxtFr}${gotPrime ? ` (+${prime} Bluff)` : ''}${isTrap ? ` — PIÈGE ! ${poser.name} marque +${trapGain} Bluff !` : '.'}`,
        `${p.name} blind-bets the Sealed Airlock${annTxtEn}${gotPrime ? ` (+${prime} Bluff)` : ''}${isTrap ? ` — TRAP! ${poser.name} scores +${trapGain} Bluff!` : '.'}`,
        isTrap ? 'alert' : 'bluff'
      );
      this.phase = 'post';
      return {
        ok: true,
        privateEvents: {
          [p.id]: {
            kind: 'take_sealed',
            card: item.card,
            gotPrime,
            prime,
            isTrap,
            trapGain,
            annLab: item.annLab,
            poserName: poser ? poser.name : '',
          },
        },
      };
    }

    p.speech = `Récupère ${item.card.fam} révélée.`;
    this.addLog(
      `${p.name} récupère ${item.card.fam} révélée sur le Sas scellé.`,
      `${p.name} takes revealed ${FAM_EN[item.card.fam]} from the Sealed Airlock.`
    );
    this.phase = 'post';
    return { ok: true };
  }

  _actScanStart(p) {
    if (this.deck.length < 2) return { ok: false, error: 'Pioche insuffisante (< 2 cartes).' };
    const cards = [this.deck.pop(), this.deck.pop()];
    this.pending = { type: 'scan_keep', playerId: p.id, cards };
    return { ok: true };
  }

  _actDump(p, cardId, annLab) {
    if (!ANNOUNCE_LABS.includes(annLab)) return { ok: false, error: 'Annonce invalide.' };
    const idx = p.hand.findIndex(c => c.id === Number(cardId));
    if (idx < 0) return { ok: false, error: 'Carte introuvable dans votre main.' };
    const [card] = p.hand.splice(idx, 1);
    this.sealCard(card, annLab, p.id);
    p.speech = `Largue : « ${annLab} ! »`;
    this.addLog(
      `${p.name} largue une carte sur le Sas scellé en annonçant « ${annLab} ».`,
      `${p.name} dumps a card onto the Sealed Airlock claiming "${FAM_EN[annLab]}".`,
      'bluff'
    );
    this.phase = 'post';
    return { ok: true };
  }

  _actPlayDuo(p, fam) {
    if (!DUOS.includes(fam)) return { ok: false, error: 'Famille Duo invalide.' };
    const matching = p.hand.filter(c => c.fam === fam);
    if (matching.length < 2) return { ok: false, error: 'Vous n\'avez pas cette paire en main.' };
    let rem = 0;
    for (let i = p.hand.length - 1; i >= 0 && rem < 2; i--) {
      if (p.hand[i].fam === fam) { p.hand.splice(i, 1); rem++; }
    }
    const pts = duoPoints(fam, this.planet.id, p.commander);
    p.duos.push({ fam, pts });
    this.emitTelemetry('duo_played', { fam, isBot: !!p.isBot });
    this.addLog(
      `${p.name} pose une paire de ${fam} (+${pts} pts) !`,
      `${p.name} plays a ${FAM_EN[fam]} Duo (+${pts} pts)!`,
      'good'
    );

    if (fam === 'Propulseur') {
      // v0.8 : Largage express gratuit sur le Sas scellé (avec annonce) OU pioche 1 carte !
      if (p.hand.length > 0) {
        this.pending = { type: 'propulseur_dump', playerId: p.id, canDraw: this.deck.length > 0 };
        return { ok: true };
      }
      if (this.deck.length > 0) {
        const drawn = this.deck.pop();
        p.hand.push(drawn);
        this.addLog(
          `Effet Propulseur : main vide, ${p.name} pioche 1 carte.`,
          `Thruster effect: empty hand, ${p.name} draws 1 card.`,
          'good'
        );
        return { ok: true, privateEvents: { [p.id]: { kind: 'propulseur_draw', card: drawn } } };
      }
      return { ok: true };
    }

    if (fam === 'Sonde') {
      // v0.8 : Espionne secrètement le dessus du Sas scellé (si face cachée) + regarde top 2 pioche (ou 3 si sas vide)
      const topS = this.sasSealed.length ? this.sasSealed[this.sasSealed.length - 1] : null;
      const peekSealed = (topS && !topS.faceUp)
        ? {
            card: topS.card,
            annLab: topS.annLab,
            annByName: (topS.annBy !== null && topS.annBy !== undefined && this.players[topS.annBy]) ? this.players[topS.annBy].name : '',
          }
        : null;
      const k = Math.min(peekSealed ? 2 : 3, this.deck.length);
      if (k === 0) {
        if (peekSealed) {
          this.addLog(
            `${p.name} espionne secrètement le dessus du Sas scellé (Sonde).`,
            `${p.name} secretly spies on the top Sealed Airlock card (Probe).`,
            'bluff'
          );
          return { ok: true, privateEvents: { [p.id]: { kind: 'sonde_peek', peekSealed } } };
        }
        return { ok: true };
      }
      const drawn = [];
      for (let i = 0; i < k; i++) drawn.push(this.deck.pop());
      this.pending = { type: 'sonde_pick', playerId: p.id, cards: drawn, peekSealed };
      return { ok: true };
    }

    if (fam === 'Grappin') {
      if (!this.sasOpen.length && !this.sasSealed.length) return { ok: true };
      this.pending = { type: 'grappin_choose', playerId: p.id };
      return { ok: true };
    }

    if (fam === 'Abordage') {
      // v0.8 : Pirate l'annonce du dessus du Sas scellé (si face cachée) ! Sinon, vol aléatoire classique.
      const topS = this.sasSealed.length ? this.sasSealed[this.sasSealed.length - 1] : null;
      if (topS && !topS.faceUp) {
        this.pending = {
          type: 'abordage_hijack',
          playerId: p.id,
          card: topS.card,
          oldAnnLab: topS.annLab,
          oldAnnByName: (topS.annBy !== null && topS.annBy !== undefined && this.players[topS.annBy]) ? this.players[topS.annBy].name : '',
        };
        return { ok: true };
      }
      const targets = this.players.filter(x => x.id !== p.id && x.hand.length > 0);
      if (!targets.length) return { ok: true };
      if (targets.length === 1) return this._executeAbordage(p, targets[0].id);
      this.pending = {
        type: 'abordage_target',
        playerId: p.id,
        targets: targets.map(t => ({ id: t.id, name: t.name, handCount: t.hand.length })),
      };
      return { ok: true };
    }

    if (fam === 'Contrebandier') {
      if (!this.sasSealed.length) {
        if (this.deck.length > 0) {
          const drawn = this.deck.pop();
          p.hand.push(drawn);
          this.addLog(
            `⚡ ${p.name} utilise Contrebandier et pioche 1 carte en secret.`,
            `⚡ ${p.name} uses Smuggler and secretly draws 1 card.`,
            'bluff'
          );
          return { ok: true, privateEvents: { [p.id]: { kind: 'contrebandier_draw', card: drawn } } };
        }
        return { ok: true };
      }
      if (!p.hand.length) {
        const top = this.sasSealed.pop();
        p.hand.push(top.card);
        this.addLog(
          `⚡ ${p.name} utilise Contrebandier et récupère secrètement le dessus du Sas scellé.`,
          `⚡ ${p.name} uses Smuggler and secretly takes the top Sealed card.`,
          'bluff'
        );
        return { ok: true, privateEvents: { [p.id]: { kind: 'contrebandier_take', card: top.card } } };
      }
      this.pending = { type: 'contrebandier_swap', playerId: p.id };
      return { ok: true };
    }

    return { ok: true };
  }

  _actPlayScrapDuo(p) {
    if (this.planet.id !== 'orion') return { ok: false, error: 'Disponible uniquement sur Épave d\'Orion.' };
    const duos = p.hand.filter(c => DUOS.includes(c.fam));
    if (duos.length < 2) return { ok: false, error: 'Pas assez de cartes Duo en main.' };
    const d1 = duos[0];
    const d2 = duos.find(c => c.id !== d1.id && c.fam !== d1.fam) || duos[1];
    p.hand = p.hand.filter(c => c.id !== d1.id && c.id !== d2.id);
    p.duos.push({ fam: d1.fam, pts: RS.duoSalvageOrionPoints });
    this.addLog(
      `Épave d'Orion : ${p.name} pose un Duo de récup' (+${RS.duoSalvageOrionPoints} pts).`,
      `Orion's Wreck: ${p.name} plays a Scrap Duo (+${RS.duoSalvageOrionPoints} pts).`,
      'good'
    );
    return { ok: true };
  }

  _executeAbordage(p, targetId) {
    const tgt = this.players[targetId];
    if (!tgt || tgt.id === p.id || !tgt.hand.length) return { ok: false, error: 'Cible invalide.' };
    const r = Math.floor(Math.random() * tgt.hand.length);
    const [stolen] = tgt.hand.splice(r, 1);
    p.hand.push(stolen);
    this.pending = null;
    this.addLog(
      `${p.name} aborde ${tgt.name} et lui vole 1 carte au hasard !`,
      `${p.name} boards ${tgt.name} and steals 1 random card!`,
      'alert'
    );
    return {
      ok: true,
      privateEvents: {
        [p.id]: { kind: 'abordage_thief', card: stolen, targetName: tgt.name },
        [tgt.id]: { kind: 'abordage_victim', card: stolen, thiefName: p.name },
      },
    };
  }

  _handlePending(p, action) {
    const pend = this.pending;

    if (pend.type === 'scan_keep' && action.type === 'scan_keep') {
      const idx = Number(action.index);
      if (idx !== 0 && idx !== 1) return { ok: false, error: 'Index invalide.' };
      const keep = pend.cards[idx];
      const rej = pend.cards[1 - idx];
      p.hand.push(keep);
      this.pending = { type: 'scan_place', playerId: p.id, keep, rej };
      return { ok: true };
    }

    if (pend.type === 'scan_place' && action.type === 'scan_place') {
      const dest = action.dest;
      if (dest === 'open') {
        if (this.planet.id === 'eclipse') return { ok: false, error: 'Éclipse totale : pose sur le Sas ouvert interdite.' };
        this.sasOpen.push({ card: pend.rej, faceUp: true });
        p.speech = `Scanne et pose ${pend.rej.fam} (ouvert).`;
        this.addLog(
          `${p.name} scanne 2 cartes et pose ${pend.rej.fam} face visible sur le Sas ouvert.`,
          `${p.name} scans 2 cards and places ${FAM_EN[pend.rej.fam]} face-up on the Open Airlock.`
        );
      } else if (dest === 'sealed') {
        if (!ANNOUNCE_LABS.includes(action.annLab)) return { ok: false, error: 'Annonce invalide.' };
        this.sealCard(pend.rej, action.annLab, p.id);
        p.speech = `Scanne et scelle : « ${action.annLab} ! »`;
        this.addLog(
          `${p.name} scanne 2 cartes et scelle une carte en annonçant « ${action.annLab} ».`,
          `${p.name} scans 2 cards and seals one claiming "${FAM_EN[action.annLab]}".`,
          'bluff'
        );
      } else {
        return { ok: false, error: 'Destination invalide.' };
      }
      this.pending = null;
      this.phase = 'post';
      return { ok: true };
    }

    if (pend.type === 'sonde_pick' && action.type === 'sonde_pick') {
      const idx = Number(action.index);
      if (idx < 0 || idx >= pend.cards.length) return { ok: false, error: 'Index invalide.' };
      const rem = [...pend.cards];
      const [picked] = rem.splice(idx, 1);
      p.hand.push(picked);
      if (rem.length <= 1) {
        if (rem.length === 1) this.deck.push(rem[0]);
        this.pending = null;
        this.addLog(`${p.name} résout Sonde.`, `${p.name} resolves Probe.`);
        return { ok: true };
      }
      this.pending = { type: 'sonde_order', playerId: p.id, cards: rem };
      return { ok: true };
    }

    if (pend.type === 'sonde_order' && action.type === 'sonde_order') {
      const topIdx = Number(action.topIndex);
      if (topIdx !== 0 && topIdx !== 1) return { ok: false, error: 'Index invalide.' };
      this.deck.push(pend.cards[1 - topIdx]);
      this.deck.push(pend.cards[topIdx]);
      this.pending = null;
      this.addLog(
        `${p.name} prend 1 carte et réordonne le dessus de la pioche (Sonde).`,
        `${p.name} takes 1 card and reorders the top of the deck (Probe).`
      );
      return { ok: true };
    }

    if (pend.type === 'grappin_choose' && action.type === 'grappin_choose') {
      const which = action.which;
      if (which !== 'open' && which !== 'sealed') return { ok: false, error: 'Sas invalide.' };
      const pile = which === 'open' ? this.sasOpen : this.sasSealed;
      if (!pile.length) return { ok: false, error: 'Ce sas est vide.' };
      this.pending = {
        type: 'grappin_pick',
        playerId: p.id,
        which,
        cards: pile.map((it, idx) => ({ idx, card: it.card })),
      };
      return { ok: true };
    }

    if (pend.type === 'grappin_pick' && action.type === 'grappin_pick') {
      const pile = pend.which === 'open' ? this.sasOpen : this.sasSealed;
      const idx = Number(action.index);
      if (idx < 0 || idx >= pile.length) return { ok: false, error: 'Carte invalide.' };
      const [it] = pile.splice(idx, 1);
      p.hand.push(it.card);
      this.pending = null;
      this.addLog(
        `${p.name} fouille le ${pend.which === 'open' ? 'Sas ouvert' : 'Sas scellé'} au Grappin et repêche 1 carte.`,
        `${p.name} searches the ${pend.which === 'open' ? 'Open' : 'Sealed'} Airlock with Grapple and retrieves 1 card.`,
        'good'
      );
      return { ok: true };
    }

    if (pend.type === 'propulseur_dump' && action.type === 'propulseur_dump') {
      if (action.skip) {
        this.pending = null;
        if (this.deck.length > 0) {
          const drawn = this.deck.pop();
          p.hand.push(drawn);
          this.addLog(
            `Propulseur : ${p.name} préfère piocher 1 carte.`,
            `Thruster: ${p.name} chooses to draw 1 card.`,
            'good'
          );
          return { ok: true, privateEvents: { [p.id]: { kind: 'propulseur_draw', card: drawn } } };
        }
        return { ok: true };
      }
      if (!ANNOUNCE_LABS.includes(action.annLab)) return { ok: false, error: 'Annonce invalide.' };
      const idx = p.hand.findIndex(c => c.id === Number(action.cardId));
      if (idx < 0) return { ok: false, error: 'Carte introuvable dans votre main.' };
      const [card] = p.hand.splice(idx, 1);
      this.sealCard(card, action.annLab, p.id);
      this.pending = null;
      p.speech = `Propulseur — largue : « ${action.annLab} ! »`;
      this.addLog(
        `Propulseur : ${p.name} largue gratuitement 1 carte sur le Sas scellé en annonçant « ${action.annLab} » !`,
        `Thruster: ${p.name} dumps 1 card for free onto the Sealed Airlock claiming "${FAM_EN[action.annLab]}"!`,
        'bluff'
      );
      return { ok: true };
    }

    if (pend.type === 'abordage_hijack' && action.type === 'abordage_hijack') {
      if (!ANNOUNCE_LABS.includes(action.annLab)) return { ok: false, error: 'Annonce invalide.' };
      const topS = this.sasSealed.length ? this.sasSealed[this.sasSealed.length - 1] : null;
      this.pending = null;
      if (!topS || topS.faceUp) return { ok: true };
      topS.annLab = action.annLab;
      topS.annBy = p.id;
      this.emitTelemetry('sealed_placed', {
        isBot: !!p.isBot,
        isLie: action.annLab !== labOf(topS.card.fam),
        isAvarie: topS.card.fam === 'Avarie',
      });
      p.speech = `Abordage ! « ${action.annLab} ! »`;
      this.addLog(
        `🏴‍☠️ Abordage : ${p.name} pirate l'annonce du Sas scellé → désormais « ${action.annLab} » par ${p.name} !`,
        `🏴‍☠️ Boarding: ${p.name} hijacks the Sealed Airlock claim → now "${FAM_EN[action.annLab]}" by ${p.name}!`,
        'bluff'
      );
      return { ok: true };
    }

    if (pend.type === 'abordage_target' && action.type === 'abordage_target') {
      return this._executeAbordage(p, Number(action.targetId));
    }

    if (pend.type === 'contrebandier_swap' && action.type === 'contrebandier_swap') {
      if (action.skip) {
        this.pending = null;
        return { ok: true };
      }
      const idx = p.hand.findIndex(c => c.id === Number(action.cardId));
      if (idx < 0 || !this.sasSealed.length) {
        this.pending = null;
        return { ok: false, error: 'Échange impossible.' };
      }
      const [given] = p.hand.splice(idx, 1);
      const top = this.sasSealed.pop();
      this.sasSealed.push({ card: given, faceUp: false, annLab: null, annBy: null });
      p.hand.push(top.card);
      this.pending = null;
      this.addLog(
        `⚡ ${p.name} échange secrètement 1 carte avec le Sas scellé (Contrebandier).`,
        `⚡ ${p.name} secretly swaps 1 card with the Sealed Airlock (Smuggler).`,
        'bluff'
      );
      return {
        ok: true,
        privateEvents: { [p.id]: { kind: 'contrebandier_swap', given, received: top.card } },
      };
    }

    return { ok: false, error: `Réponse inattendue pour '${pend.type}'.` };
  }

  _actLand(p, kind) {
    if (this.inOrbit) return { ok: false, error: 'Dernière orbite déjà en cours.' };
    const th = getThreshold(this.np, this.planet.id);
    if (this.playerGuaranteed(p) < th) return { ok: false, error: 'Seuil de Points sûrs non atteint.' };
    if (kind === 'pose') {
      p.speech = '« JE ME POSE ! »';
      this.addLog(`${p.name} annonce « JE ME POSE ! »`, `${p.name} calls "TOUCHDOWN!"`, 'good');
      this.resolveRound('pose', p.id);
      return { ok: true };
    }
    if (kind === 'orbite') {
      this.inOrbit = true;
      this.orbitCaller = p.id;
      this.orbitQueue = [];
      for (let k = 1; k < this.np; k++) this.orbitQueue.push((p.id + k) % this.np);
      p.speech = '« DERNIÈRE ORBITE ! »';
      this.addLog(
        `${p.name} lance la « DERNIÈRE ORBITE ! » Chaque autre joueur joue un dernier tour.`,
        `${p.name} calls "FINAL ORBIT!" Every other player gets one final turn.`,
        'bluff'
      );
      this.advanceTurn();
      return { ok: true };
    }
    return { ok: false, error: 'Type de fermeture invalide.' };
  }

  _actEndTurn(p) {
    if (!this.inOrbit && this.deck.length < 2) {
      this.addLog(
        `Pioche épuisée (< 2 cartes) : fin immédiate de la manche.`,
        `Deck depleted (< 2 cards): round ends immediately.`,
        'alert'
      );
      this.resolveRound('deck', null);
      return { ok: true };
    }
    this.advanceTurn();
    return { ok: true };
  }

  advanceTurn() {
    this.contestedThisTurn = false;
    this.blockedSealedThisTurn = false;
    this.pending = null;

    if (!this.inOrbit && this.deck.length < 2) {
      this.addLog(
        `Pioche épuisée (< 2 cartes) : fin immédiate de la manche.`,
        `Deck depleted (< 2 cards): round ends immediately.`,
        'alert'
      );
      this.resolveRound('deck', null);
      return;
    }

    if (this.inOrbit) {
      if (this.orbitQueue.length === 0) {
        this.resolveRound('orbite', this.orbitCaller);
        return;
      }
      this.cur = this.orbitQueue.shift();
    } else {
      this.cur = (this.cur + 1) % this.np;
    }
    this.phase = 'action';
  }

  // --------------------------------------------------------------------------
  // TOUR AUTOMATIQUE POUR UN SIÈGE IA (BOT)
  // --------------------------------------------------------------------------
  runBotTurn() {
    const p = this.players[this.cur];
    if (!p || !p.isBot || this.phase === 'round_over' || this.phase === 'game_over') return null;

    p.speech = '';
    const pid = this.planet.id;
    const cmd = p.commander;
    const th = getThreshold(this.np, pid);
    const basePrime = getPrimePari(pid);
    const effPrime = basePrime * (pid === 'miroir' ? 2 : 1);
    let publicEvent = null;
    const privateEvents = {};

    // 0. Contrôle facultatif
    const topS = this.sasSealed[this.sasSealed.length - 1];
    if (topS && !topS.faceUp && topS.annLab && topS.annBy !== p.id) {
      const cProb = (topS.annLab === 'Avarie' ? 0.28 : 0.24) + (cmd === 'kael' ? 0.12 : 0);
      if (Math.random() < cProb) {
        const res = this._actContest(p);
        if (res.publicEvent) publicEvent = res.publicEvent;
      }
    }

    // 1. Choisir l'action principale
    const acts = [];
    const topO = this.sasOpen[this.sasOpen.length - 1];
    if (topO) acts.push({ val: aiCardVal(topO.card.fam, p.hand, pid, cmd), kind: 'open' });

    const curS = this.sasSealed[this.sasSealed.length - 1];
    if (curS && !this.blockedSealedThisTurn) {
      if (curS.faceUp) {
        acts.push({ val: aiCardVal(curS.card.fam, p.hand, pid, cmd), kind: 'sealed_open' });
      } else if (!curS.annLab) {
        acts.push({ val: 0.7, kind: 'sealed_plain' });
      } else if (curS.annLab === 'Avarie') {
        acts.push({ val: -1.5, kind: 'sealed_bet' });
      } else {
        const rep = curS.annLab === 'Duo' ? 'Propulseur' : curS.annLab;
        const bonus = curS.annBy !== p.id ? effPrime : 0;
        const avRisk = pid === 'marche' ? -4.2 : -3.2;
        const esp = 0.65 * aiCardVal(rep, p.hand, pid, cmd) + 0.35 * avRisk + bonus;
        acts.push({ val: esp, kind: 'sealed_bet' });
      }
    }
    if (this.deck.length >= 2) acts.push({ val: 1.4, kind: 'scan' });
    const avCount = p.hand.filter(c => c.fam === 'Avarie').length;
    if (avCount > 0 && !(pid === 'fosse' && avCount >= 2)) {
      const urg = (pid === 'marche' ? 2.8 : 2.0) * (this.playerGuaranteed(p) >= th - 3 ? 1.15 : 0.85);
      acts.push({ val: urg, kind: 'dump' });
    } else if (p.hand.some(c => c.fam === 'Leurre') && p.hand.length >= 2) {
      acts.push({ val: 1.25, kind: 'dump_leurre' });
    }

    acts.sort((a, b) => b.val - a.val);
    const chosen = acts[0];

    if (chosen) {
      if (chosen.kind === 'open') {
        this._actTakeOpen(p);
      } else if (chosen.kind === 'sealed_open' || chosen.kind === 'sealed_bet' || chosen.kind === 'sealed_plain') {
        this._actTakeSealed(p);
      } else if (chosen.kind === 'dump' || chosen.kind === 'dump_leurre') {
        const targetFam = chosen.kind === 'dump_leurre' ? 'Leurre' : 'Avarie';
        const card = p.hand.find(c => c.fam === targetFam);
        const ann = (targetFam === 'Leurre' || Math.random() < 0.62)
          ? ['Colon', 'Habitat', 'Minerai', 'Terraformeur', 'Duo'][Math.floor(Math.random() * 5)]
          : 'Avarie';
        this._actDump(p, card.id, ann);
      } else if (chosen.kind === 'scan') {
        const a = this.deck.pop(), b = this.deck.pop();
        const keep = aiCardVal(a.fam, p.hand, pid, cmd) >= aiCardVal(b.fam, p.hand, pid, cmd) ? a : b;
        const rej = keep === a ? b : a;
        p.hand.push(keep);
        const rejVal = aiCardVal(rej.fam, p.hand, pid, cmd);
        const mustSeal = pid === 'eclipse';
        if (rej.fam === 'Leurre') {
          const ann = ['Colon', 'Habitat', 'Terraformeur', 'Duo'][Math.floor(Math.random() * 4)];
          this.sealCard(rej, ann, p.id);
          p.speech = `Scanne et scelle : « ${ann} ! »`;
          this.addLog(`${p.name} scanne et scelle en annonçant « ${ann} ».`, `${p.name} scans and seals claiming "${FAM_EN[ann]}".`, 'bluff');
        } else if (rej.fam === 'Avarie' && (mustSeal || Math.random() < 0.82)) {
          const ann = Math.random() < 0.58 ? ['Colon', 'Habitat', 'Terraformeur', 'Duo'][Math.floor(Math.random() * 4)] : 'Avarie';
          this.sealCard(rej, ann, p.id);
          p.speech = `Scanne et scelle : « ${ann} ! »`;
          this.addLog(`${p.name} scanne et scelle en annonçant « ${ann} ».`, `${p.name} scans and seals claiming "${FAM_EN[ann]}".`, 'bluff');
        } else if (rejVal >= 1.5 && (p.hand.some(c => c.fam === 'Grappin') || Math.random() < 0.22)) {
          this.sealCard(rej, 'Avarie', p.id);
          p.speech = `Scanne et scelle : « Avarie ! »`;
          this.addLog(`${p.name} scanne et scelle en annonçant « Avarie ».`, `${p.name} scans and seals claiming "Malfunction".`, 'bluff');
        } else if (mustSeal || Math.random() < 0.25) {
          const ann = labOf(rej.fam);
          this.sealCard(rej, ann, p.id);
          p.speech = `Scanne et scelle : « ${ann} ! »`;
          this.addLog(`${p.name} scanne et scelle en annonçant « ${ann} ».`, `${p.name} scans and seals claiming "${FAM_EN[ann]}".`, 'bluff');
        } else {
          this.sasOpen.push({ card: rej, faceUp: true });
          p.speech = `Scanne et pose ${rej.fam} (ouvert).`;
          this.addLog(`${p.name} scanne 2 cartes et pose ${rej.fam} sur le Sas ouvert.`, `${p.name} scans 2 cards and places ${FAM_EN[rej.fam]} on the Open Airlock.`);
        }
      }
    }

    // 2. Jouer des Duos
    let played = true;
    while (played) {
      played = false;
      const cnt = {};
      for (const c of p.hand) cnt[c.fam] = (cnt[c.fam] || 0) + 1;
      for (const dk of DUOS) {
        if ((cnt[dk] || 0) >= 2) {
          let rem = 0;
          for (let i = p.hand.length - 1; i >= 0 && rem < 2; i--) {
            if (p.hand[i].fam === dk) { p.hand.splice(i, 1); rem++; }
          }
          const pts = duoPoints(dk, pid, cmd);
          p.duos.push({ fam: dk, pts });
          this.emitTelemetry('duo_played', { fam: dk, isBot: !!p.isBot });
          this.addLog(`${p.name} joue une paire de ${dk} (+${pts} pts) !`, `${p.name} plays a ${FAM_EN[dk]} Duo (+${pts} pts)!`, 'good');
          played = true;

          if (dk === 'Propulseur') {
            // v0.8 : Largage express gratuit d'une carte faible (ex. Avarie / Leurre) sur le Sas scellé, sinon pioche 1 carte
            let worstIdx = -1, worstVal = Infinity;
            p.hand.forEach((c, idx) => {
              const v = aiCardVal(c.fam, p.hand.filter((_, j) => j !== idx), pid, cmd);
              if (v < worstVal) { worstVal = v; worstIdx = idx; }
            });
            if (worstIdx >= 0 && worstVal <= 1.1) {
              const [card] = p.hand.splice(worstIdx, 1);
              const ann = (card.fam === 'Avarie' || card.fam === 'Leurre')
                ? ['Colon', 'Habitat', 'Minerai', 'Terraformeur', 'Duo'][Math.floor(Math.random() * 5)]
                : labOf(card.fam);
              this.sealCard(card, ann, p.id);
              p.speech = `Propulseur — largue : « ${ann} ! »`;
              this.addLog(
                `Propulseur : ${p.name} largue gratuitement 1 carte sur le Sas scellé en annonçant « ${ann} » !`,
                `Thruster: ${p.name} dumps 1 card for free onto the Sealed Airlock claiming "${FAM_EN[ann]}"!`,
                'bluff'
              );
            } else if (this.deck.length > 0) {
              p.hand.push(this.deck.pop());
              this.addLog(`Propulseur : ${p.name} pioche 1 carte.`, `Thruster: ${p.name} draws 1 card.`, 'good');
            }
          } else if (dk === 'Sonde') {
            const hasSealed = this.sasSealed.length > 0 && !this.sasSealed[this.sasSealed.length - 1].faceUp;
            const k = Math.min(hasSealed ? 2 : 3, this.deck.length);
            if (k > 0) {
              const dr = [];
              for (let j = 0; j < k; j++) dr.push(this.deck.pop());
              dr.sort((x, y) => aiCardVal(y.fam, p.hand, pid, cmd) - aiCardVal(x.fam, p.hand, pid, cmd));
              p.hand.push(dr.shift());
              dr.sort((x, y) => aiCardVal(x.fam, p.hand, pid, cmd) - aiCardVal(y.fam, p.hand, pid, cmd));
              for (const x of dr) this.deck.push(x);
            }
            if (hasSealed) {
              this.addLog(`${p.name} espionne le Sas scellé et la pioche (Sonde).`, `${p.name} spies on the Sealed Airlock & deck (Probe).`, 'bluff');
            }
          } else if (dk === 'Grappin') {
            let best = null;
            for (const [which, pile] of [['open', this.sasOpen], ['sealed', this.sasSealed]]) {
              pile.forEach((it, idx) => {
                const v = aiCardVal(it.card.fam, p.hand, pid, cmd);
                if (!best || v > best.v) best = { v, which, idx };
              });
            }
            if (best && best.v > -1.0) {
              const pile = best.which === 'open' ? this.sasOpen : this.sasSealed;
              const [it] = pile.splice(best.idx, 1);
              p.hand.push(it.card);
              this.addLog(
                `${p.name} fouille le ${best.which === 'open' ? 'Sas ouvert' : 'Sas scellé'} au Grappin.`,
                `${p.name} searches the ${best.which === 'open' ? 'Open' : 'Sealed'} Airlock with Grapple.`
              );
            }
          } else if (dk === 'Abordage') {
            const topS = this.sasSealed.length ? this.sasSealed[this.sasSealed.length - 1] : null;
            if (topS && !topS.faceUp) {
              const newAnn = (topS.card.fam === 'Avarie' || topS.card.fam === 'Leurre')
                ? ['Colon', 'Habitat', 'Minerai', 'Terraformeur', 'Duo'][Math.floor(Math.random() * 5)]
                : labOf(topS.card.fam);
              topS.annLab = newAnn;
              topS.annBy = p.id;
              this.emitTelemetry('sealed_placed', {
                isBot: !!p.isBot,
                isLie: newAnn !== labOf(topS.card.fam),
                isAvarie: topS.card.fam === 'Avarie',
              });
              p.speech = `Abordage ! « ${newAnn} ! »`;
              this.addLog(
                `🏴‍☠️ Abordage : ${p.name} pirate l'annonce du Sas scellé → « ${newAnn} » par ${p.name} !`,
                `🏴‍☠️ Boarding: ${p.name} hijacks the Sealed Airlock claim → "${FAM_EN[newAnn]}" by ${p.name}!`,
                'bluff'
              );
            } else {
              const tgts = this.players.filter(x => x.id !== p.id && x.hand.length > 0);
              if (tgts.length) {
                tgts.sort((a, b) => b.hand.length - a.hand.length);
                const res = this._executeAbordage(p, tgts[0].id);
                if (res.privateEvents && res.privateEvents[tgts[0].id]) {
                  privateEvents[tgts[0].id] = res.privateEvents[tgts[0].id];
                }
              }
            }
          } else if (dk === 'Contrebandier') {
            if (this.sasSealed.length > 0 && p.hand.length > 0) {
              let worstIdx = 0, worstVal = Infinity;
              p.hand.forEach((c, idx) => {
                const v = aiCardVal(c.fam, p.hand.filter((_, j) => j !== idx), pid, cmd);
                if (v < worstVal) { worstVal = v; worstIdx = idx; }
              });
              const [given] = p.hand.splice(worstIdx, 1);
              const top = this.sasSealed.pop();
              this.sasSealed.push({ card: given, faceUp: false, annLab: null, annBy: null });
              p.hand.push(top.card);
              this.addLog(`⚡ ${p.name} échange secrètement 1 carte avec le Sas scellé (Contrebandier).`, `⚡ ${p.name} secretly swaps 1 card with the Sealed Airlock (Smuggler).`, 'bluff');
            } else if (this.deck.length > 0) {
              p.hand.push(this.deck.pop());
              this.addLog(`⚡ ${p.name} pioche 1 carte en secret (Contrebandier).`, `⚡ ${p.name} secretly draws 1 card (Smuggler).`, 'bluff');
            }
          }
          break;
        }
      }
    }

    // 3. Fin de tour IA
    if (!this.inOrbit) {
      const guar = this.playerGuaranteed(p);
      if (guar >= th) {
        if (guar >= th + 3 && Math.random() < 0.62) {
          this._actLand(p, 'orbite');
          return { publicEvent, privateEvents };
        }
        this._actLand(p, 'pose');
        return { publicEvent, privateEvents };
      }
    }

    if (!this.inOrbit && this.deck.length < 2) {
      this.addLog(`Pioche épuisée (< 2 cartes) : fin de la manche.`, `Deck depleted (< 2 cards): round ends.`, 'alert');
      this.resolveRound('deck', null);
      return { publicEvent, privateEvents };
    }


    this.advanceTurn();
    return { publicEvent, privateEvents };
  }

  // --------------------------------------------------------------------------
  // RÉSOLUTION DE FIN DE MANCHE & SCORE
  // --------------------------------------------------------------------------
  resolveRound(reason, callerId) {
    this.phase = 'round_over';
    this.pending = null;
    const pid = this.planet.id;

    let hyperionSwapped = false;
    if (pid === 'hyperion') {
      const passed = this.players.map(pl => {
        if (!pl.hand.length) return null;
        let worstIdx = 0, worstGain = Infinity;
        const baseAll = handBaseScore(pl.hand, pid, pl.commander).total;
        pl.hand.forEach((c, idx) => {
          const without = handBaseScore(pl.hand.filter((_, i) => i !== idx), pid, pl.commander).total;
          const gain = baseAll - without;
          if (gain < worstGain) { worstGain = gain; worstIdx = idx; }
        });
        return pl.hand.splice(worstIdx, 1)[0];
      });
      passed.forEach((card, j) => {
        if (card) this.players[(j + 1) % this.np].hand.push(card);
      });
      hyperionSwapped = true;
    }

    const terCounts = this.players.map(p => p.hand.filter(c => c.fam === 'Terraformeur').length);
    const mxTer = Math.max(...terCounts);
    const terWinIdx = (pid !== 'fantome' && mxTer >= RS.terraformeurMajorityMin && terCounts.filter(x => x === mxTer).length === 1)
      ? terCounts.indexOf(mxTer) : -1;
    const terBonusVal = pid === 'cendre' ? RS.terraformeurMajorityBonusCendre : RS.terraformeurMajorityBonus;

    const details = this.players.map(p => {
      const hb = handBaseScore(p.hand, pid, p.commander);
      const duoPts = p.duos.reduce((s, d) => s + d.pts, 0);
      const terBon = p.id === terWinIdx ? terBonusVal : 0;
      const misOk = this.extOn('secteurs') && p.mission && p.mission.check(p);
      const misBon = misOk ? p.mission.pts : 0;
      const full = hb.total + duoPts + terBon + misBon + p.bluff;
      return {
        playerId: p.id,
        name: p.name,
        commander: p.commander,
        mission: p.mission ? { id: p.mission.id, name: p.mission.name, nameEn: p.mission.nameEn, pts: p.mission.pts } : null,
        hand: p.hand.map(c => ({ ...c })),
        hb,
        duoPts,
        terBon,
        misOk,
        misBon,
        full,
        bluff: p.bluff,
        finalScoreCol: hb.total + duoPts + terBon + misBon,
        note: '',
        noteEn: '',
      };
    });

    const mxFull = Math.max(...details.map(d => d.full));
    const strictlyBest = id => details[id].full === mxFull && details.filter(d => d.full === mxFull).length === 1;

    let banner = '';
    let bannerEn = '';
    if (reason === 'pose') {
      if (strictlyBest(callerId)) {
        details[callerId].finalScoreCol += RS.poseBonusSoloFirst;
        details[callerId].note = `Je me pose (+${RS.poseBonusSoloFirst})`;
        details[callerId].noteEn = `Touchdown (+${RS.poseBonusSoloFirst})`;
        this.players[callerId].landings++;
        banner = `${this.players[callerId].name} s'est posé en tête et gagne +${RS.poseBonusSoloFirst} point !`;
        bannerEn = `${this.players[callerId].name} landed in 1st place and scores +${RS.poseBonusSoloFirst} pt!`;
      } else {
        details[callerId].note = 'Posé (pas seul 1er)';
        details[callerId].noteEn = 'Landed (not solo 1st)';
        banner = `${this.players[callerId].name} s'est posé, mais sans être strictement seul en tête.`;
        bannerEn = `${this.players[callerId].name} landed, but was not strictly solo 1st.`;
      }
    } else if (reason === 'orbite') {
      if (strictlyBest(callerId)) {
        details[callerId].finalScoreCol += RS.orbitBonusSoloFirst;
        details[callerId].note = `Orbite GAGNÉE (+${RS.orbitBonusSoloFirst}) !`;
        details[callerId].noteEn = `Orbit WON (+${RS.orbitBonusSoloFirst})!`;
        this.players[callerId].landings++;
        for (const d of details) {
          if (d.playerId !== callerId) {
            d.finalScoreCol = d.duoPts;
            d.note = 'Main perdue (Duos+Bluff)';
            d.noteEn = 'Hand lost (Duos+Bluff)';
          }
        }
        banner = `Dernière orbite RÉUSSIE par ${this.players[callerId].name} (+${RS.orbitBonusSoloFirst} pts) ! Les autres ne gardent que Duos + Bluff.`;
        bannerEn = `Final Orbit WON by ${this.players[callerId].name} (+${RS.orbitBonusSoloFirst} pts)! Others keep only Duos + Bluff.`;
      } else {
        details[callerId].finalScoreCol = details[callerId].duoPts;
        details[callerId].note = 'Orbite PERDUE !';
        details[callerId].noteEn = 'Orbit LOST!';
        banner = `Dernière orbite RATÉE par ${this.players[callerId].name} ! Il ne garde que ses Duos + Bluff.`;
        bannerEn = `Final Orbit FAILED by ${this.players[callerId].name}! They keep only Duos + Bluff.`;
      }
    } else {
      banner = `Pioche épuisée : tout le monde marque son score complet (sans bonus de fermeture).`;
      bannerEn = `Deck depleted: everyone scores their Full Score (no closing bonus).`;
    }

    for (const d of details) {
      d.roundTotal = d.finalScoreCol + d.bluff;
      this.players[d.playerId].cumul += d.roundTotal;
      d.cumul = this.players[d.playerId].cumul;
    }

    const gameOver = this.players.some(p => p.cumul >= this.target);
    if (gameOver) this.phase = 'game_over';

    const mnCum = Math.min(...this.players.map(p => p.cumul));
    const lowCands = this.players.filter(p => p.cumul === mnCum);
    this.starter = lowCands.length === 1 ? lowCands[0].id : (this.starter + 1) % this.np;

    const sortedWinners = [...this.players].sort((a, b) => b.cumul - a.cumul || b.landings - a.landings);
    const winner = sortedWinners[0];

    this.emitTelemetry('round_end', {
      planetId: this.planet.id,
      reason,
      orbitWon: reason === 'orbite' ? strictlyBest(callerId) : null,
      callerIsBot: callerId !== null && callerId !== undefined ? !!this.players[callerId].isBot : null,
      humans: this.players.filter(p => !p.isBot).length,
      np: this.np,
    });
    if (gameOver) {
      // Siège relatif au 1er joueur de la manche 1 (J1 = 0) : mesure l'avantage du premier joueur.
      this.emitTelemetry('game_end', {
        np: this.np,
        winnerSeat: (winner.id - this.firstStarter + this.np) % this.np,
        winnerIsBot: !!winner.isBot,
        humans: this.players.filter(p => !p.isBot).length,
        rounds: this.round,
      });
    }

    this.lastRoundSummary = {
      round: this.round,
      planetId: this.planet.id,
      reason,
      callerId,
      hyperionSwapped,
      banner,
      bannerEn,
      gameOver,
      winnerId: winner.id,
      winnerName: winner.name,
      nextStarterId: this.starter,
      nextStarterName: this.players[this.starter].name,
      details,
    };
  }

  // --------------------------------------------------------------------------
  // PROJECTION ANTI-TRICHE POUR UN JOUEUR DONNÉ
  // (Aucune carte secrète adverse, aucune carte scellée face cachée, aucun paquet)
  // --------------------------------------------------------------------------
  projectStateFor(viewerId) {
    const revealAll = this.phase === 'round_over' || this.phase === 'game_over';
    const topOpen = this.sasOpen.length ? this.sasOpen[this.sasOpen.length - 1] : null;
    const rawTopSealed = this.sasSealed.length ? this.sasSealed[this.sasSealed.length - 1] : null;

    let topSealed = null;
    if (rawTopSealed) {
      topSealed = {
        faceUp: !!rawTopSealed.faceUp,
        annLab: rawTopSealed.annLab,
        annBy: rawTopSealed.annBy,
        card: rawTopSealed.faceUp ? rawTopSealed.card : null, // JAMAIS envoyé si face cachée !
      };
    }

    let pendingPrivate = null;
    let pendingPublic = null;
    if (this.pending) {
      pendingPublic = { type: this.pending.type, playerId: this.pending.playerId };
      if (this.pending.playerId === viewerId) {
        pendingPrivate = this.pending;
      }
    }

    return {
      myId: viewerId,
      np: this.np,
      target: this.target,
      activeExts: this.activeExts,
      round: this.round,
      planetId: this.planet.id,
      cur: this.cur,
      phase: this.phase,
      deckCount: this.deck.length,
      sasOpenCount: this.sasOpen.length,
      topOpen: topOpen ? { card: topOpen.card, faceUp: true } : null,
      sasSealedCount: this.sasSealed.length,
      topSealed,
      contestedThisTurn: this.contestedThisTurn,
      blockedSealedThisTurn: this.blockedSealedThisTurn,
      inOrbit: this.inOrbit,
      orbitCaller: this.orbitCaller,
      starter: this.starter,
      pending: pendingPrivate,
      pendingPublic,
      lastRoundSummary: this.lastRoundSummary,
      log: this.log.slice(0, 45),
      players: this.players.map(p => {
        const isSelf = p.id === viewerId;
        return {
          id: p.id,
          name: p.name,
          isBot: p.isBot,
          connected: p.connected,
          cumul: p.cumul,
          landings: p.landings,
          commander: p.commander,
          duos: p.duos,
          bluff: p.bluff,
          speech: p.speech,
          handCount: p.hand.length,
          // Main uniquement pour soi-même (ou en fin de manche lors de la révélation)
          hand: (isSelf || revealAll) ? p.hand : null,
          // Mission secrète uniquement pour soi-même (ou en fin de manche)
          mission: (isSelf || revealAll) && p.mission
            ? { id: p.mission.id, pts: p.mission.pts, done: p.mission.check(p) }
            : null,
        };
      }),
    };
  }
}

module.exports = {
  AstroBluffGame,
  // Fonctions de règle exposées pour outils/verifier_coherence.py
  getThreshold,
  getTarget,
  getRound1Comp,
  getPrimePari,
  duoPoints,
  handBaseScore,
  DUOS,
  COLONY_FAMS,
  ANNOUNCE_LABS,
  VALID_EXTS,
  PLANETS,
  PLANETS_EXT1,
  MISSIONS_EXT1,
  COMMANDERS_EXT3,
};
