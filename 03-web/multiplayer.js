/* ============================================================================
 * ASTROBLUFF v0.7 — CLIENT MULTIJOUEUR WEBSOCKET (FR & EN)
 * Charge automatiquement dans 03-web/fr/jouer.html et 03-web/en/play.html.
 * ============================================================================ */
(function () {
  'use strict';

  // Optionnel : si le frontend est hébergé sur Netlify séparément du serveur Node,
  // renseigne ici l'URL publique wss://... de ton serveur (ex. Render / Fly.io) :
  const DEFAULT_WS_URL = '';

  const IS_EN = (document.documentElement.lang || '').toLowerCase().startsWith('en');

  // Mapping canonique serveur (FR) <-> client EN
  const CANON_TO_EN_FAM = {
    Colon: 'Colonist', Habitat: 'Habitat', Minerai: 'Ore', Terraformeur: 'Terraformer',
    Avarie: 'Malfunction', Propulseur: 'Thruster', Sonde: 'Probe', Grappin: 'Grapple',
    Abordage: 'Boarding', Leurre: 'Decoy', Contrebandier: 'Smuggler', Duo: 'Duo',
  };
  const EN_TO_CANON_FAM = Object.fromEntries(Object.entries(CANON_TO_EN_FAM).map(([k, v]) => [v, k]));

  const CANON_TO_EN_PLANET = {
    aurore: 'aurora', thalassa: 'thalassa', kepler: 'kepler', cendre: 'redash',
    voile: 'veil', orion: 'orion', fosse: 'rift', arche: 'ark', hyperion: 'hyperion',
    eclipse: 'eclipse', marche: 'marche', gravite: 'gravite', miroir: 'miroir',
    fantome: 'fantome', cristal: 'cristal',
  };

  const T = IS_EN ? {
    tabSolo: '🤖 Solo vs AI',
    tabMulti: '🌐 Online Multiplayer (2–6p)',
    pseudoLabel: 'Your pilot name',
    pseudoPh: 'e.g. Alex, Cmdr Vega…',
    createTitle: 'Create a Room',
    createDesc: 'Host a private table (2–6 players) with your chosen planet & extensions, then share the invite link.',
    fillAi: 'Fill empty seats with AI bots',
    createBtn: 'Create Room',
    joinTitle: 'Join a Room',
    joinDesc: 'Enter the 4-character room code shared by the host.',
    codePh: 'Code (e.g. K7M4)',
    joinBtn: 'Join',
    serverSummary: 'WebSocket server settings',
    serverHint: 'Auto-detected when opened via Node server (ws://localhost:3000/ws). Override with wss://… when hosted on Netlify.',
    roomTitle: 'Waiting Room',
    copyLink: 'Copy Invite Link',
    copied: 'Link copied!',
    leaveRoom: 'Leave Room',
    startMatch: 'Launch Online Match',
    waitingHost: 'Waiting for the host to launch the match…',
    playersLabel: 'Connected Pilots',
    hostBadge: 'HOST',
    offline: 'Offline',
    online: 'Online',
    kick: 'Kick',
    aiSeat: 'AI Bot (auto-filled)',
    openSeat: 'Waiting for player…',
    roomPill: 'Room',
    yourTurnAction: 'Your turn: "Inspect!" available, or choose 1 action',
    yourTurnActionNoC: 'Your turn: choose 1 action (Claim, Scan, or Dump)',
    yourTurnPost: 'Phase 2: play Duo pairs (optional) or end your turn',
    waitingTurn: (n) => `${n}'s turn…`,
    waitingPending: (n) => `${n} is making a secret choice…`,
    replaceBot: 'Replace w/ AI',
    emotes: ['100% honest!', 'Suspicious…', 'Watch out!', 'Nice bluff!'],
    dumpBtn: 'Dump 1 Card',
    passBtn: 'Pass (no move)',
    playDuo: (f, p) => `Play ${f} Duo (+${p})`,
    scrapDuo: 'Scrap Duo (+2 pts)',
    landNow: '"Land Now!"',
    lastOrbit: '"Last Orbit!"',
    extraTurn: 'Extra Turn (Thruster) →',
    endTurn: 'End Turn →',
    claimBtn: 'Claim',
    blindBet: (p) => `Blind Bet (+${p})`,
    emptyAirlock: 'Empty',
    noSealed: 'No sealed card',
    revealedInspect: 'Revealed by Inspect!',
    blockedTurn: '(blocked this turn)',
    claimBy: (l, n) => `Claim: <strong style="color:var(--gold);">"${l}"</strong> by ${n}`,
    oldUncovered: 'Previously buried card (no active claim)',
    noDuos: 'No duos played',
    none: 'None',
    handCnt: (n) => `Hand: <strong>${n}</strong> card(s)`,
    bluffRound: 'Round Bluff:',
    cumul: 'Total:',
    roundLbl: (r) => `Round ${r}`,
    targetLbl: (t) => `Target: ${t} pts`,
    threshLbl: (t) => `Threshold: ${t} pts`,
    guarLbl: (g, t) => `Safe Pts: ${g} / ${t}`,
    bluffLbl: (b) => `Bluff: ${b >= 0 ? '+' + b : b}`,
    colonyLbl: (p) => `★ Colony +${p}`,
    orbitAlert: (n) => `LAST ORBIT called by ${n}! Every other player gets one final turn.`,
    emptyHand: 'Your hold is empty — draw or claim a card to start!',
    connecting: 'Connecting to multiplayer server…',
    connFailed: 'Cannot reach multiplayer server. Start `node 03-web/serveur/server.js` or check the WebSocket URL.',
    disconnected: 'Connection lost — attempting to reconnect…',
    reconnected: 'Reconnected!',
    backLobbyRoom: 'Back to Waiting Room',
    rematchBtn: 'Play Again',
    nextRoundBtn: (r, s) => `Round ${r} — Reveal New Planet (${s} starts)`,
    waitHostNext: 'Waiting for host to start the next round…',
    waitHostRematch: 'Waiting for host to start a rematch or return to room…',
    continueBtn: 'Continue',
    cancelBtn: 'Cancel',
    noSwapBtn: 'Skip swap (keep points)',
    confirmLeave: 'Leave the online match?',
  } : {
    tabSolo: '🤖 Solo contre l\'IA',
    tabMulti: '🌐 Multijoueur en ligne (2–6j)',
    pseudoLabel: 'Votre pseudo de pilote',
    pseudoPh: 'Ex. Yoann, Camille, Cmdt…',
    createTitle: 'Créer un salon',
    createDesc: 'Hébergez une table privée (2 à 6 joueurs) avec votre planète & vos extensions, puis partagez le lien.',
    fillAi: 'Compléter les places libres avec des IA',
    createBtn: 'Créer un salon',
    joinTitle: 'Rejoindre un salon',
    joinDesc: 'Saisissez le code à 4 caractères donné par l\'hôte.',
    codePh: 'Code (ex. K7M4)',
    joinBtn: 'Rejoindre',
    serverSummary: 'Paramètres serveur WebSocket',
    serverHint: 'Détecté automatiquement via le serveur Node (ws://localhost:3000/ws). Indiquez une URL wss://… si le jeu est hébergé sur Netlify.',
    roomTitle: 'Salle d\'attente du salon',
    copyLink: 'Copier le lien d\'invitation',
    copied: 'Lien copié !',
    leaveRoom: 'Quitter le salon',
    startMatch: 'Lancer la partie en ligne',
    waitingHost: 'En attente que l\'hôte lance la partie…',
    playersLabel: 'Pilotes connectés',
    hostBadge: 'HÔTE',
    offline: 'Hors ligne',
    online: 'En ligne',
    kick: 'Exclure',
    aiSeat: 'Pilote IA (complément auto)',
    openSeat: 'En attente d\'un joueur…',
    roomPill: 'Salon',
    yourTurnAction: 'Votre tour : « Contrôle ! » possible, ou choisissez 1 action',
    yourTurnActionNoC: 'Votre tour : choisissez 1 action (Récupérer, Scanner ou Larguer)',
    yourTurnPost: 'Phase 2 : jouez vos paires de Duos (facultatif) ou terminez votre tour',
    waitingTurn: (n) => `Tour de ${n}…`,
    waitingPending: (n) => `${n} effectue un choix secret…`,
    replaceBot: 'Remplacer par IA',
    emotes: ['100 % honnête !', 'Méfiance…', 'Piège détecté !', 'Bien bluffé !'],
    dumpBtn: 'Larguer 1 carte',
    passBtn: 'Passer (aucun coup)',
    playDuo: (f, p) => `Jouer Duo ${f} (+${p})`,
    scrapDuo: 'Duo de récup\' (+2 pts)',
    landNow: '« Je me pose ! »',
    lastOrbit: '« Dernière orbite ! »',
    extraTurn: 'Rejouer (Propulseur) →',
    endTurn: 'Fin du tour →',
    claimBtn: 'Récupérer',
    blindBet: (p) => `Parier (+${p})`,
    emptyAirlock: 'Sas vide',
    noSealed: 'Aucune carte scellée',
    revealedInspect: 'Révélée par Contrôle !',
    blockedTurn: '(bloqué ce tour)',
    claimBy: (l, n) => `Annonce : <strong style="color:var(--gold);">« ${l} »</strong> par ${n}`,
    oldUncovered: 'Ancienne carte découverte (pas d\'annonce active)',
    noDuos: 'Aucun duo posé',
    none: 'Aucun',
    handCnt: (n) => `Main : <strong>${n}</strong> carte(s)`,
    bluffRound: 'Bluff manche :',
    cumul: 'Cumul :',
    roundLbl: (r) => `Manche ${r}`,
    targetLbl: (t) => `Objectif : ${t} pts`,
    threshLbl: (t) => `Points sûrs requis : ${t}`,
    guarLbl: (g, t) => `Points sûrs : ${g} / ${t}`,
    bluffLbl: (b) => `Bluff : ${b >= 0 ? '+' + b : b}`,
    colonyLbl: (p) => `★ Colonie +${p}`,
    orbitAlert: (n) => `DERNIÈRE ORBITE lancée par ${n} ! Chaque autre joueur joue un dernier tour.`,
    emptyHand: 'Votre soute est vide — piochez ou récupérez une carte pour démarrer !',
    connecting: 'Connexion au serveur multijoueur…',
    connFailed: 'Impossible de joindre le serveur multijoueur. Lance `node 03-web/serveur/server.js` ou vérifie l\'URL WebSocket.',
    disconnected: 'Connexion perdue — reconnexion en cours…',
    reconnected: 'Reconnecté !',
    backLobbyRoom: 'Retour à la salle d\'attente',
    rematchBtn: 'Rejouer une partie',
    nextRoundBtn: (r, s) => `Manche ${r} — Révéler une nouvelle Planète (${s} commence)`,
    waitHostNext: 'En attente que l\'hôte lance la manche suivante…',
    waitHostRematch: 'En attente de l\'hôte pour rejouer ou revenir au salon…',
    continueBtn: 'Continuer',
    cancelBtn: 'Annuler',
    noSwapBtn: 'Ne pas échanger (garder les points)',
    confirmLeave: 'Quitter la partie en ligne ?',
  };

  function locFam(canonFam) {
    if (!canonFam) return canonFam;
    return IS_EN ? (CANON_TO_EN_FAM[canonFam] || canonFam) : canonFam;
  }

  function canonFam(localFam) {
    if (!localFam) return localFam;
    return IS_EN ? (EN_TO_CANON_FAM[localFam] || localFam) : localFam;
  }

  function locCard(c) {
    if (!c) return null;
    const f = locFam(c.fam);
    const flArr = (typeof FLAVOR !== 'undefined' && FLAVOR[f]) ? FLAVOR[f] : null;
    const flavor = flArr ? flArr[(c.flavorIdx || 0) % flArr.length] : (c.flavor || '');
    return { id: c.id, fam: f, canonFam: c.fam, flavor, num: c.num || '' };
  }

  function locPlanet(canonId) {
    const lid = IS_EN ? (CANON_TO_EN_PLANET[canonId] || canonId) : canonId;
    const all = [...(typeof PLANETS !== 'undefined' ? PLANETS : []), ...(typeof PLANETS_EXT1 !== 'undefined' ? PLANETS_EXT1 : [])];
    return all.find(p => p.id === lid) || all[0];
  }

  function locMission(m) {
    if (!m || typeof MISSIONS_EXT1 === 'undefined') return null;
    const ref = MISSIONS_EXT1.find(x => x.id === m.id);
    return ref ? { ...ref, done: !!m.done } : null;
  }

  function escHtml(s) {
    return String(s || '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }

  function detectDefaultWsUrl() {
    try {
      const params = new URLSearchParams(window.location.search);
      const fromUrl = params.get('server');
      if (fromUrl) return fromUrl.trim();
      const saved = localStorage.getItem('astrobluff_ws_url');
      if (saved) return saved.trim();
    } catch (_) {}
    if (DEFAULT_WS_URL) return DEFAULT_WS_URL;
    if (window.location.hostname && window.location.hostname.endsWith('.netlify.app')) {
      return 'wss://astrobluff-multiplayer.onrender.com/ws';
    }
    if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      return `${proto}//${window.location.host}/ws`;
    }
    return 'ws://localhost:3000/ws';
  }

  // ============================================================================
  // ÉTAT DU CLIENT MULTIJOUEUR
  // ============================================================================
  const MP = {
    mode: 'solo', // 'solo' | 'multi'
    ws: null,
    wsUrl: detectDefaultWsUrl(),
    connected: false,
    inRoom: false,
    inMatch: false,
    room: null,
    code: null,
    token: null,
    isHost: false,
    state: null,
    dumpSelectedId: null,
    _reconnectTimer: null,
    _pendingJoin: null,
    _lastModalKey: null,
    _eventModalOpen: false,

    injectStyles() {
      const st = document.createElement('style');
      st.textContent = `
        .mp-mode-tabs { display:flex; gap:8px; margin:12px 0 16px; background:var(--panel2); padding:5px; border-radius:12px; border:1px solid var(--border); }
        .mp-mode-tab { flex:1; padding:10px 12px; border-radius:9px; font-weight:700; font-size:13.5px; color:var(--muted); background:transparent; }
        .mp-mode-tab.active { background:linear-gradient(135deg, #254182, #1b3166); color:var(--gold); border:1px solid rgba(229,184,66,0.55); box-shadow:0 4px 12px rgba(0,0,0,0.28); }
        .mp-box { background:rgba(10,18,40,0.65); border:1px solid var(--border); border-radius:14px; padding:14px; margin:12px 0; }
        .mp-grid { display:grid; grid-template-columns:1fr 1fr; gap:12px; margin-top:12px; }
        .mp-card { background:var(--panel2); border:1px solid var(--border); border-radius:12px; padding:14px; display:flex; flex-direction:column; gap:10px; }
        .mp-card h4 { margin:0; font-size:15px; color:var(--gold); }
        .mp-card p { margin:0; font-size:12.5px; color:var(--muted); line-height:1.4; }
        .mp-input { width:100%; background:#0a132c; color:var(--text); border:1px solid var(--border); border-radius:9px; padding:10px 12px; font-size:14px; font-family:inherit; }
        .mp-input:focus { outline:none; border-color:var(--cyan); }
        .mp-code-input { font-family:monospace; font-size:18px; font-weight:800; letter-spacing:3px; text-transform:uppercase; text-align:center; }
        .mp-status { font-size:12.5px; padding:8px 11px; border-radius:9px; margin-top:10px; display:none; }
        .mp-status.show { display:block; }
        .mp-status.ok { background:rgba(28,166,138,0.18); border:1px solid #1ca68a; color:#7cf2d8; }
        .mp-status.err { background:rgba(217,72,65,0.18); border:1px solid #d94841; color:#ffb4b0; }
        .mp-status.info { background:rgba(84,197,217,0.15); border:1px solid var(--cyan); color:#bfeff7; }
        .mp-room-code { font-family:monospace; font-size:32px; font-weight:900; letter-spacing:6px; color:var(--gold); background:#091024; padding:10px 20px; border-radius:12px; border:2px dashed rgba(229,184,66,0.6); display:inline-block; }
        .mp-member-list { display:flex; flex-direction:column; gap:7px; margin:12px 0; }
        .mp-member { display:flex; align-items:center; justify-content:space-between; gap:8px; padding:9px 12px; background:var(--panel2); border:1px solid var(--border); border-radius:10px; font-size:13.5px; }
        .mp-member.bot { opacity:0.8; border-style:dashed; }
        .mp-dot { width:9px; height:9px; border-radius:50%; display:inline-block; margin-right:6px; }
        .mp-dot.on { background:#27d9a3; box-shadow:0 0 8px #27d9a3; }
        .mp-dot.off { background:#d94841; }
        .mp-dot.bot { background:var(--cyan); }
        .mp-emotes { display:flex; flex-wrap:wrap; gap:6px; align-items:center; margin-top:2px; }
        .mp-emote-btn { font-size:11px; padding:4px 9px; border-radius:999px; background:rgba(255,255,255,0.06); border:1px solid var(--border); color:var(--muted); }
        .mp-emote-btn:hover { color:#fff; border-color:var(--gold); }
        .mp-pill-room { cursor:pointer; background:rgba(28,166,138,0.2); border:1px solid #1ca68a; color:#7cf2d8; }
        .mp-details { margin-top:10px; font-size:12px; color:var(--muted); }
        .mp-details summary { cursor:pointer; user-select:none; color:var(--cyan); }
        @media (max-width: 720px) { .mp-grid { grid-template-columns:1fr; } }
      `;
      document.head.appendChild(st);
    },

    injectUI() {
      const lobby = document.getElementById('lobby');
      if (!lobby) return;

      // 1. Onglets Solo / Multijoueur en haut du lobby
      const h2 = lobby.querySelector('h2');
      const tabs = document.createElement('div');
      tabs.className = 'mp-mode-tabs';
      tabs.innerHTML = `
        <button type="button" id="mp-tab-solo" class="mp-mode-tab active" onclick="MP.setMode('solo')">${T.tabSolo}</button>
        <button type="button" id="mp-tab-multi" class="mp-mode-tab" onclick="MP.setMode('multi')">${T.tabMulti}</button>
      `;
      if (h2) lobby.insertBefore(tabs, h2);
      else lobby.prepend(tabs);

      // 2. Panneau Multijoueur (Créer / Rejoindre) inséré avant les boutons finaux du lobby
      const savedName = (() => { try { return localStorage.getItem('astrobluff_player_name') || ''; } catch (_) { return ''; } })();
      const mpPanel = document.createElement('div');
      mpPanel.id = 'mp-lobby-panel';
      mpPanel.className = 'mp-box hidden';
      mpPanel.innerHTML = `
        <div>
          <label class="opt-label" for="mp-name">${T.pseudoLabel}</label>
          <input id="mp-name" class="mp-input" type="text" maxlength="20" placeholder="${T.pseudoPh}" value="${escHtml(savedName)}">
        </div>
        <div class="mp-grid">
          <div class="mp-card">
            <h4>🚀 ${T.createTitle}</h4>
            <p>${T.createDesc}</p>
            <label style="display:flex;align-items:center;gap:8px;font-size:12.5px;color:var(--text);cursor:pointer;">
              <input id="mp-fill-ai" type="checkbox" checked> ${T.fillAi}
            </label>
            <button type="button" onclick="MP.createRoom()" class="btn btn-primary" style="width:100%;padding:11px;">${T.createBtn}</button>
          </div>
          <div class="mp-card">
            <h4>🔗 ${T.joinTitle}</h4>
            <p>${T.joinDesc}</p>
            <input id="mp-code" class="mp-input mp-code-input" type="text" maxlength="10" placeholder="${T.codePh}" onkeydown="if(event.key==='Enter') MP.joinRoom()">
            <button type="button" onclick="MP.joinRoom()" class="btn btn-teal" style="width:100%;padding:11px;">${T.joinBtn}</button>
          </div>
        </div>
        <details class="mp-details">
          <summary>⚙️ ${T.serverSummary}</summary>
          <div style="margin-top:8px;display:flex;flex-direction:column;gap:6px;">
            <input id="mp-ws-url" class="mp-input" type="text" value="${escHtml(this.wsUrl)}" style="font-family:monospace;font-size:12.5px;" onchange="MP.setWsUrl(this.value)">
            <span>${T.serverHint}</span>
          </div>
        </details>
        <div id="mp-status" class="mp-status"></div>
      `;

      // Trouver la barre des boutons "Lancer la partie" / "Règles"
      const startBtn = lobby.querySelector('button[onclick="startGame()"]');
      const soloActionRow = startBtn ? startBtn.parentElement : null;
      if (soloActionRow) {
        soloActionRow.id = 'solo-action-row';
        lobby.insertBefore(mpPanel, soloActionRow);
      } else {
        lobby.appendChild(mpPanel);
      }

      // 3. Salle d'attente du salon (#mp-room-lobby)
      const roomView = document.createElement('div');
      roomView.id = 'mp-room-lobby';
      roomView.className = 'lobby hidden';
      roomView.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
          <div style="display:flex;align-items:center;gap:8px;">
            <span class="pill pill-gold">ASTROBLUFF v0.8</span>
            <span class="pill pill-cyan">${T.roomTitle}</span>
          </div>
          <button type="button" onclick="MP.leaveRoom()" class="btn btn-sm btn-red">${T.leaveRoom}</button>
        </div>
        <div style="text-align:center;padding:12px 0;">
          <div id="mp-room-code-big" class="mp-room-code">----</div>
          <div style="margin-top:10px;display:flex;justify-content:center;gap:8px;flex-wrap:wrap;">
            <button type="button" id="mp-copy-btn" onclick="MP.copyInviteLink()" class="btn btn-cyan btn-sm">📋 ${T.copyLink}</button>
          </div>
        </div>
        <div class="mp-box">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
            <strong style="font-size:13.5px;color:var(--gold);">${T.playersLabel}</strong>
            <span id="mp-room-summary" class="pill" style="font-size:11px;padding:2px 8px;"></span>
          </div>
          <div id="mp-members" class="mp-member-list"></div>
          <div id="mp-host-opts" class="hidden" style="margin-top:10px;padding-top:10px;border-top:1px solid var(--border);display:flex;flex-wrap:wrap;gap:10px;align-items:center;font-size:12.5px;">
            <label>Max :
              <select id="mp-opt-max" onchange="MP.pushHostOpts()" style="width:auto;padding:4px 8px;">
                <option value="2">2</option><option value="3">3</option><option value="4">4</option><option value="5">5 (E4)</option><option value="6">6 (E4)</option>
              </select>
            </label>
            <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
              <input id="mp-opt-fillai" type="checkbox" onchange="MP.pushHostOpts()"> ${T.fillAi}
            </label>
          </div>
        </div>
        <div id="mp-room-status" class="mp-status"></div>
        <div id="mp-room-actions" style="margin-top:12px;"></div>
      `;
      lobby.parentElement.insertBefore(roomView, lobby.nextSibling);

      // 4. Pill salon dans la topbar de #game + barre d'émotes dans #player-dock
      const brand = document.querySelector('#game .brand');
      if (brand) {
        const pill = document.createElement('span');
        pill.id = 'hud-room-pill';
        pill.className = 'pill mp-pill-room hidden';
        pill.onclick = () => MP.copyInviteLink();
        brand.appendChild(pill);
      }
      const dock = document.getElementById('player-dock');
      if (dock) {
        const em = document.createElement('div');
        em.id = 'mp-emote-bar';
        em.className = 'mp-emotes hidden';
        em.innerHTML = T.emotes.map(txt =>
          `<button type="button" class="mp-emote-btn" onclick="MP.sendEmote(${JSON.stringify(txt).replace(/"/g, '&quot;')})">💬 ${escHtml(txt)}</button>`
        ).join('');
        dock.appendChild(em);
      }
    },

    wrapHostFunctions() {
      const wrap = (name, mpHandler) => {
        const orig = window[name];
        window[name] = function (...args) {
          if (MP.inMatch) return mpHandler(...args);
          return orig ? orig.apply(this, args) : undefined;
        };
      };
      wrap('humanTakeOpen', () => MP.sendAction({ type: 'take_open' }));
      wrap('humanScan', () => MP.sendAction({ type: 'scan_start' }));
      wrap('humanContest', () => MP.sendAction({ type: 'contest' }));
      wrap('humanTakeSealed', () => MP.sendAction({ type: 'take_sealed' }));
      wrap('openLarguerModal', () => MP.openDumpModal());
      wrap('backToLobby', () => {
        if (confirm(T.confirmLeave)) MP.leaveRoom();
      });
    },

    setMode(mode) {
      this.mode = mode;
      const isMulti = mode === 'multi';
      document.getElementById('mp-tab-solo')?.classList.toggle('active', !isMulti);
      document.getElementById('mp-tab-multi')?.classList.toggle('active', isMulti);
      document.getElementById('mp-lobby-panel')?.classList.toggle('hidden', !isMulti);
      document.getElementById('solo-action-row')?.classList.toggle('hidden', isMulti);
    },

    setWsUrl(url) {
      this.wsUrl = String(url || '').trim();
      try { localStorage.setItem('astrobluff_ws_url', this.wsUrl); } catch (_) {}
    },

    showStatus(msg, kind = 'info') {
      for (const id of ['mp-status', 'mp-room-status']) {
        const el = document.getElementById(id);
        if (!el) continue;
        if (!msg) { el.className = 'mp-status'; el.textContent = ''; continue; }
        el.className = `mp-status show ${kind}`;
        el.textContent = msg;
      }
    },

    getPlayerName() {
      const el = document.getElementById('mp-name');
      const val = (el ? el.value : '').trim() || (IS_EN ? 'Pilot' : 'Pilote');
      try { localStorage.setItem('astrobluff_player_name', val); } catch (_) {}
      return val;
    },

    connect(onOpen) {
      if (this.ws && this.ws.readyState === 1) {
        if (onOpen) onOpen();
        return;
      }
      if (this.ws) {
        try { this.ws.close(); } catch (_) {}
      }
      const urlInput = document.getElementById('mp-ws-url');
      if (urlInput && urlInput.value.trim()) this.wsUrl = urlInput.value.trim();

      this.showStatus(T.connecting, 'info');
      let ws;
      try {
        ws = new WebSocket(this.wsUrl);
      } catch (e) {
        this.showStatus(T.connFailed, 'err');
        return;
      }
      this.ws = ws;

      ws.onopen = () => {
        this.connected = true;
        this.showStatus('', 'ok');
        if (onOpen) onOpen();
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          this.onServerMessage(msg);
        } catch (_) {}
      };

      ws.onerror = () => {
        if (!this.connected) this.showStatus(T.connFailed, 'err');
      };

      ws.onclose = () => {
        const wasOnline = this.connected;
        this.connected = false;
        if (this.inRoom && this.code && this.token) {
          this.showStatus(T.disconnected, 'err');
          this.updateRoomPill(false);
          clearTimeout(this._reconnectTimer);
          this._reconnectTimer = setTimeout(() => {
            if (!this.inRoom || !this.code || !this.token) return;
            this.connect(() => {
              this.send({ type: 'join_room', code: this.code, token: this.token, name: this.getPlayerName() });
            });
          }, 2200);
        } else if (!wasOnline) {
          this.showStatus(T.connFailed, 'err');
        }
      };
    },

    send(obj) {
      if (this.ws && this.ws.readyState === 1) {
        this.ws.send(JSON.stringify(obj));
      }
    },

    sendAction(action) {
      this.send({ type: 'action', action });
    },

    sendEmote(text) {
      this.sendAction({ type: 'emote', text });
    },

    createRoom() {
      const name = this.getPlayerName();
      const fillWithAI = !!document.getElementById('mp-fill-ai')?.checked;
      const activeExts = (typeof licenseState !== 'undefined' && Array.isArray(licenseState.enabled))
        ? licenseState.enabled.filter(id => licenseState.unlocked.includes(id)) : [];
      const planetChoice = document.getElementById('opt-planet')?.value || 'random';
      const maxPlayers = (typeof opts !== 'undefined' && opts.np) ? opts.np : 4;
      const aiSpeed = (typeof opts !== 'undefined' && opts.speed) ? opts.speed : 650;

      const inviteCode = (() => { try { return sessionStorage.getItem('astrobluff_invite_code') || ''; } catch (_) { return ''; } })();
      this.connect(() => {
        this.send({
          type: 'create_room',
          name,
          inviteCode,
          opts: { maxPlayers, activeExts, planetChoice, fillWithAI, aiSpeed },
          // Clés de licence mémorisées : le serveur les vérifie lui-même (il ne croit plus la liste du client).
          licenseKeys: (typeof licenseState !== 'undefined' && licenseState.keys) ? licenseState.keys : {},
        });
      });
    },

    joinRoom(explicitCode = null, explicitToken = null) {
      const rawCode = explicitCode !== null ? explicitCode : (document.getElementById('mp-code')?.value || '');
      const code = rawCode.trim().toUpperCase().replace(/^ASTRO-/, '');
      if (!code) {
        this.showStatus(IS_EN ? 'Please enter a room code.' : 'Veuillez saisir un code de salon.', 'err');
        return;
      }
      const name = this.getPlayerName();
      let token = explicitToken;
      if (!token) {
        try {
          const saved = JSON.parse(sessionStorage.getItem('astrobluff_mp_session') || 'null');
          if (saved && saved.code === code && saved.token) token = saved.token;
        } catch (_) {}
      }
      const inviteCode = (() => { try { return sessionStorage.getItem('astrobluff_invite_code') || ''; } catch (_) { return ''; } })();
      this.connect(() => {
        this.send({ type: 'join_room', code, name, token, inviteCode });
      });
    },

    leaveRoom() {
      clearTimeout(this._reconnectTimer);
      this.send({ type: 'leave_room' });
      this.inRoom = false;
      this.inMatch = false;
      this.room = null;
      this.state = null;
      this.code = null;
      this.token = null;
      this._lastModalKey = null;
      this._eventModalOpen = false;
      try { G = null; } catch (_) {}
      try { sessionStorage.removeItem('astrobluff_mp_session'); } catch (_) {}
      if (typeof closeModal === 'function') closeModal();
      document.getElementById('game')?.classList.add('hidden');
      document.getElementById('mp-room-lobby')?.classList.add('hidden');
      document.getElementById('hud-room-pill')?.classList.add('hidden');
      document.getElementById('mp-emote-bar')?.classList.add('hidden');
      document.getElementById('lobby')?.classList.remove('hidden');
      this.showStatus('', 'info');
    },

    pushHostOpts() {
      if (!this.isHost || !this.room) return;
      const maxPlayers = Number(document.getElementById('mp-opt-max')?.value || this.room.opts.maxPlayers);
      const fillWithAI = !!document.getElementById('mp-opt-fillai')?.checked;
      this.send({ type: 'update_room_opts', opts: { maxPlayers, fillWithAI } });
    },

    copyInviteLink() {
      if (!this.code) return;
      const u = new URL(window.location.href);
      u.searchParams.set('room', this.code);
      if (DEFAULT_WS_URL || (this.wsUrl && !this.wsUrl.includes(window.location.host))) {
        u.searchParams.set('server', this.wsUrl);
      }
      const text = u.toString();
      navigator.clipboard?.writeText(text).then(() => {
        const btn = document.getElementById('mp-copy-btn');
        if (btn) {
          const prev = btn.textContent;
          btn.textContent = `✅ ${T.copied}`;
          setTimeout(() => { btn.textContent = prev; }, 1800);
        }
        this.showStatus(`${T.copied} (${this.code})`, 'ok');
      }).catch(() => {
        prompt(T.copyLink, text);
      });
    },

    updateRoomPill(online) {
      const pill = document.getElementById('hud-room-pill');
      if (!pill || !this.code) return;
      pill.classList.remove('hidden');
      pill.textContent = `${online ? '🟢' : '🔴'} ${T.roomPill} ${this.code}`;
      pill.title = T.copyLink;
    },

    // ============================================================================
    // RÉCEPTION DES MESSAGES SERVEUR
    // ============================================================================
    onServerMessage(msg) {
      if (msg.type === 'error') {
        this.showStatus(msg.message, 'err');
        return;
      }

      if (msg.type === 'kicked') {
        alert(msg.message);
        this.leaveRoom();
        return;
      }

      if (msg.type === 'system_notice') {
        this.showAdminBanner(`📢 ${msg.message}`, true);
        return;
      }

      if (msg.type === 'joined') {
        this.inRoom = true;
        this.code = msg.code;
        this.token = msg.token;
        this.room = msg.room;
        this.isHost = !!msg.room.isHost;
        try {
          sessionStorage.setItem('astrobluff_mp_session', JSON.stringify({ code: msg.code, token: msg.token }));
          const u = new URL(window.location.href);
          u.searchParams.set('room', msg.code);
          window.history.replaceState({}, '', u.toString());
        } catch (_) {}
        if (msg.room.status === 'lobby') this.renderRoomLobby();
        return;
      }

      if (msg.type === 'room_state') {
        this.room = msg.room;
        this.isHost = !!msg.room.isHost;
        if (msg.room.status === 'lobby') {
          this.inMatch = false;
          this._lastModalKey = null;
          if (typeof closeModal === 'function') closeModal();
          this.renderRoomLobby();
        }
        return;
      }

      if (msg.type === 'game_state') {
        this.inMatch = true;
        this.isHost = !!msg.isHost;
        this.state = msg.state;
        this.showStatus('', 'ok');
        this.renderGame();
        if (msg.publicEvent) this.showPublicEvent(msg.publicEvent);
        else if (msg.privateEvent) this.showPrivateEvent(msg.privateEvent);
        else this.syncInteractiveModals();
      }
    },

    renderRoomLobby() {
      document.getElementById('lobby')?.classList.add('hidden');
      document.getElementById('game')?.classList.add('hidden');
      document.getElementById('mp-room-lobby')?.classList.remove('hidden');

      const r = this.room;
      document.getElementById('mp-room-code-big').textContent = r.code;
      const extsStr = r.opts.activeExts.length ? ` · Ext: ${r.opts.activeExts.join(', ')}` : '';
      document.getElementById('mp-room-summary').textContent = `${r.members.length}/${r.opts.maxPlayers} · ${r.opts.fillWithAI ? '+IA' : 'Humains'}${extsStr}`;

      const rows = r.members.map(m => `
        <div class="mp-member">
          <div>
            <span class="mp-dot ${m.connected ? 'on' : 'off'}"></span>
            <strong>${escHtml(m.name)}</strong>
            ${m.isHost ? `<span class="pill pill-gold" style="padding:1px 7px;font-size:10px;margin-left:6px;">${T.hostBadge}</span>` : ''}
            ${!m.connected ? `<span style="color:#ff9c96;font-size:11px;margin-left:6px;">(${T.offline})</span>` : ''}
          </div>
          ${this.isHost && !m.isHost ? `<button type="button" onclick="MP.send({type:'kick_member', idx:${m.idx}})" class="btn btn-sm btn-red" style="padding:3px 8px;font-size:11px;">${T.kick}</button>` : ''}
        </div>
      `);

      const remaining = Math.max(0, r.opts.maxPlayers - r.members.length);
      for (let i = 0; i < remaining; i++) {
        rows.push(`
          <div class="mp-member bot">
            <div><span class="mp-dot ${r.opts.fillWithAI ? 'bot' : 'off'}"></span><span style="color:var(--muted);">${r.opts.fillWithAI ? T.aiSeat : T.openSeat}</span></div>
          </div>
        `);
      }
      document.getElementById('mp-members').innerHTML = rows.join('');

      const hostOpts = document.getElementById('mp-host-opts');
      if (hostOpts) {
        hostOpts.classList.toggle('hidden', !this.isHost);
        if (this.isHost) {
          const sel = document.getElementById('mp-opt-max');
          const chk = document.getElementById('mp-opt-fillai');
          if (sel) sel.value = String(r.opts.maxPlayers);
          if (chk) chk.checked = !!r.opts.fillWithAI;
        }
      }

      const actions = document.getElementById('mp-room-actions');
      const totalReady = r.opts.fillWithAI ? r.opts.maxPlayers : r.members.filter(m => m.connected).length;
      if (this.isHost) {
        actions.innerHTML = `
          <button type="button" onclick="MP.send({type:'start_match'})" class="btn btn-primary" style="width:100%;padding:13px;font-size:15px;" ${totalReady < 2 ? 'disabled' : ''}>
            🚀 ${T.startMatch} (${totalReady} ${IS_EN ? 'players' : 'joueurs'})
          </button>`;
      } else {
        actions.innerHTML = `<div style="text-align:center;color:var(--muted);font-size:13.5px;padding:10px;">⏳ ${T.waitingHost}</div>`;
      }
    },

    // ============================================================================
    // RENDU DU PLATEAU MULTIJOUEUR (MÊME UI GOUACHE QUE LE SOLO)
    // ============================================================================
    renderGame() {
      const S = this.state;
      if (!S) return;

      document.getElementById('lobby')?.classList.add('hidden');
      document.getElementById('mp-room-lobby')?.classList.add('hidden');
      document.getElementById('game')?.classList.remove('hidden');
      document.getElementById('mp-emote-bar')?.classList.remove('hidden');
      this.updateRoomPill(this.connected);

      const planet = locPlanet(S.planetId);
      const myPlayer = S.players[S.myId];
      const myHand = (myPlayer.hand || []).map(locCard);
      const myDuos = (myPlayer.duos || []).map(d => ({ fam: locFam(d.fam), pts: d.pts }));

      // Mettre à jour G minimal pour que renderCardHTML / openRulesDetailed utilisent les bons points/planète
      const gProxy = {
        np: S.np,
        target: S.target,
        activeExts: S.activeExts,
        round: S.round,
        planet,
        players: [{ commander: myPlayer.commander }],
      };
      try { G = gProxy; } catch (_) { window.G = gProxy; }

      const th = getThreshold(S.np, planet.id);
      document.getElementById('hud-round').textContent = T.roundLbl(S.round);
      document.getElementById('hud-target').textContent = T.targetLbl(S.target);
      document.getElementById('hud-seuil').textContent = T.threshLbl(th);

      const extsHud = document.getElementById('hud-exts');
      if (extsHud) {
        if (S.activeExts && S.activeExts.length) {
          const syms = S.activeExts.map(id => (typeof EXPANSIONS !== 'undefined' ? EXPANSIONS.find(e => e.id === id)?.symbol : '') || '').join(' ');
          extsHud.textContent = `Ext. ${syms}`;
          extsHud.classList.remove('hidden');
        } else {
          extsHud.classList.add('hidden');
        }
      }

      // Planète active
      document.getElementById('ui-planet-name').textContent = planet.name;
      document.getElementById('ui-planet-biome').textContent = `· ${planet.biome}`;
      document.getElementById('ui-planet-rule').textContent = planet.rule;
      const pImg = document.getElementById('ui-planet-img');
      if (pImg) {
        const pFile = `planet_${S.planetId}.jpg`;
        pImg.style.display = '';
        pImg.dataset.alt = '';
        pImg.dataset.file = pFile;
        pImg.src = artUrl(pFile);
        pImg.alt = planet.name;
      }

      // Alerte dernière orbite
      const orb = document.getElementById('orbit-alert');
      if (S.inOrbit) {
        orb.classList.remove('hidden');
        orb.textContent = T.orbitAlert(S.players[S.orbitCaller]?.name || '?');
      } else {
        orb.classList.add('hidden');
      }

      // Adversaires dans l'ordre du tour à partir du joueur local
      const orderedOpps = [];
      for (let k = 1; k < S.np; k++) orderedOpps.push(S.players[(S.myId + k) % S.np]);

      document.getElementById('opponents').innerHTML = orderedOpps.map(p => {
        const isCur = S.cur === p.id && S.phase !== 'round_over' && S.phase !== 'game_over';
        const duosHTML = p.duos.length
          ? p.duos.map(d => {
              const lf = locFam(d.fam);
              return `<span class="mini-chip" style="background:${FAM[lf]?.col || '#334'};">${lf} (+${d.pts})</span>`;
            }).join('')
          : `<span style="font-size:11px;color:var(--muted);">${T.noDuos}</span>`;
        const cmd = getCommander(p.commander);
        const dotCls = p.isBot ? 'bot' : (p.connected ? 'on' : 'off');
        const replaceBtn = (this.isHost && !p.isBot && !p.connected)
          ? `<button type="button" onclick="MP.send({type:'replace_with_bot', seatId:${p.id}})" class="btn btn-sm btn-red" style="padding:2px 7px;font-size:10px;margin-left:6px;">${T.replaceBot}</button>`
          : '';
        return `
          <div class="opp-card${isCur ? ' active-turn' : ''}">
            <div class="opp-head">
              <span><span class="mp-dot ${dotCls}"></span>${escHtml(p.name)} ${isCur ? `<span style="color:var(--gold);">● ${IS_EN ? 'Turn' : 'Tour'}</span>` : ''}${replaceBtn}</span>
              <span class="pill" style="padding:2px 8px;font-size:11px;">${T.cumul} ${p.cumul}</span>
            </div>
            ${cmd ? `<div style="margin-top:4px;"><span class="cmd-pill" title="${escHtml(cmd.power)}">❖ ${escHtml(cmd.name)} · ${escHtml(cmd.title)}</span></div>` : ''}
            <div class="opp-meta">
              <span>${T.handCnt(p.handCount)}</span>
              <span>·</span>
              <span>${T.bluffRound} <strong style="color:${p.bluff < 0 ? '#ff8b85' : 'var(--gold)'}">${p.bluff >= 0 ? '+' + p.bluff : p.bluff}</strong></span>
            </div>
            <div class="opp-duos">${duosHTML}</div>
            ${p.speech ? `<div class="speech">${escHtml(p.speech)}</div>` : ''}
          </div>`;
      }).join('');

      // Piles centrales
      const myTurnAction = S.cur === S.myId && S.phase === 'action' && !S.pending;
      document.getElementById('cnt-open').textContent = `(${S.sasOpenCount})`;
      const topOpenCard = S.topOpen ? locCard(S.topOpen.card) : null;
      document.getElementById('slot-open').innerHTML = topOpenCard
        ? renderCardHTML(topOpenCard, { clickable: myTurnAction, onclick: myTurnAction ? 'humanTakeOpen()' : '' })
        : `<div class="gcard-empty">${T.emptyAirlock}</div>`;
      document.getElementById('btn-take-open').disabled = !(myTurnAction && topOpenCard);

      document.getElementById('cnt-deck').textContent = `(${S.deckCount})`;
      document.getElementById('slot-deck').innerHTML = S.deckCount > 0
        ? `<div class="${myTurnAction && S.deckCount >= 2 ? 'clickable' : ''}" ${myTurnAction && S.deckCount >= 2 ? 'onclick="humanScan()"' : ''}>${renderBackHTML(`${IS_EN ? 'DECK' : 'PIOCHE'}<br>${S.deckCount} ${IS_EN ? 'CARDS' : 'CARTES'}`)}</div>`
        : `<div class="gcard-empty">${IS_EN ? 'Empty' : 'Épuisée'}</div>`;
      document.getElementById('btn-scan').disabled = !(myTurnAction && S.deckCount >= 2);

      document.getElementById('cnt-sealed').textContent = `(${S.sasSealedCount})`;
      const topSealed = S.topSealed;
      const slotSealed = document.getElementById('slot-sealed');
      const sInfo = document.getElementById('sealed-info');
      if (!topSealed) {
        slotSealed.innerHTML = `<div class="gcard-empty">${T.emptyAirlock}</div>`;
        sInfo.textContent = T.noSealed;
      } else if (topSealed.faceUp && topSealed.card) {
        slotSealed.innerHTML = renderCardHTML(locCard(topSealed.card));
        sInfo.innerHTML = `${T.revealedInspect}${S.blockedSealedThisTurn ? ` <span style="color:#ff9c96;">${T.blockedTurn}</span>` : ''}`;
      } else {
        const annLoc = topSealed.annLab ? locFam(topSealed.annLab) : null;
        slotSealed.innerHTML = renderBackHTML(annLoc ? `${IS_EN ? 'SEALED' : 'SCELLÉ'}<br>« ${annLoc.toUpperCase()} »` : `${IS_EN ? 'FACE-DOWN' : 'FACE CACHÉE'}<br>(${IS_EN ? 'no claim' : 'sans annonce'})`);
        sInfo.innerHTML = annLoc
          ? T.claimBy(annLoc, escHtml(S.players[topSealed.annBy]?.name || '?'))
          : T.oldUncovered;
      }

      // Piste des 6 annonces
      const activeAnnLoc = (topSealed && !topSealed.faceUp && topSealed.annLab) ? locFam(topSealed.annLab) : null;
      document.getElementById('ann-track').innerHTML = ANNOUNCE_LABS.map(l => {
        const lit = activeAnnLoc === l;
        const bg = lit ? (FAM[l] ? FAM[l].col : '#126e96') : '';
        const shortL = (l === 'Terraformeur' || l === 'Terraformer') ? 'Terra.' : (l === 'Malfunction' ? 'Malf.' : l);
        return `<div class="ann-chip${lit ? ' lit' : ''}" ${lit ? `style="background:${bg};"` : ''}>${shortL}</div>`;
      }).join('');

      const canContest = myTurnAction && !S.contestedThisTurn && topSealed && !topSealed.faceUp && topSealed.annLab && topSealed.annBy !== S.myId;
      const canTakeSealed = myTurnAction && topSealed && !S.blockedSealedThisTurn;
      const primePari = getPrimePari(planet.id) * (S.planetId === 'miroir' ? 2 : 1);
      const willGetPrime = topSealed && !topSealed.faceUp && topSealed.annLab && topSealed.annBy !== S.myId;

      document.getElementById('btn-contest').disabled = !canContest;
      const btnTS = document.getElementById('btn-take-sealed');
      btnTS.disabled = !canTakeSealed;
      btnTS.textContent = !topSealed ? T.emptyAirlock : (topSealed.faceUp ? T.claimBtn : (willGetPrime ? T.blindBet(primePari) : T.claimBtn));

      // Journal
      document.getElementById('log-list').innerHTML = S.log.map(it =>
        `<div class="log-item ${it.cls || ''}">${escHtml(IS_EN ? (it.msgEn || it.msg) : it.msg)}</div>`
      ).join('');

      // Dock du joueur local
      sortHand(myHand);
      const hb = handBaseScore(myHand, planet.id, myPlayer.commander);
      const duoPts = myDuos.reduce((acc, pair) => acc + pair.pts, 0);
      const guar = hb.total + duoPts + myPlayer.bluff;

      const dock = document.getElementById('player-dock');
      dock.classList.toggle('your-turn', S.cur === S.myId && (S.phase === 'action' || S.phase === 'post'));

      document.getElementById('you-cumul').textContent = `${T.cumul} ${myPlayer.cumul}`;
      document.getElementById('you-guar').textContent = T.guarLbl(guar, th);
      document.getElementById('you-bluff').textContent = T.bluffLbl(myPlayer.bluff);

      const colBadge = document.getElementById('you-colony');
      if (hasColony(myHand, myPlayer.commander)) {
        colBadge.classList.remove('hidden');
        colBadge.textContent = T.colonyLbl(hb.pColony);
      } else {
        colBadge.classList.add('hidden');
      }

      const youCmdEl = document.getElementById('you-cmd');
      const myCmd = getCommander(myPlayer.commander);
      if (youCmdEl) {
        if (myCmd) {
          youCmdEl.classList.remove('hidden');
          youCmdEl.textContent = `❖ ${myCmd.name} : ${myCmd.power}`;
        } else {
          youCmdEl.classList.add('hidden');
        }
      }

      const misEl = document.getElementById('you-mission');
      if (misEl) {
        const myMis = locMission(myPlayer.mission);
        if (S.activeExts.includes('secteurs') && myMis) {
          misEl.classList.remove('hidden');
          misEl.classList.toggle('done', myMis.done);
          misEl.innerHTML = `
            <span><strong>★ ${IS_EN ? 'Secret Mission' : 'Mission secrète'} — ${myMis.name} :</strong> ${myMis.desc}</span>
            <span class="pill ${myMis.done ? 'pill-teal' : 'pill-gold'}" style="padding:2px 8px;font-size:11px;">${myMis.done ? `✓ ${IS_EN ? 'Achieved' : 'Accomplie'} (+${myMis.pts} pts)` : `+${myMis.pts} pts`}</span>
          `;
        } else {
          misEl.classList.add('hidden');
        }
      }

      document.getElementById('you-duos').innerHTML = myDuos.length
        ? myDuos.map(d => `<span class="mini-chip" style="background:${FAM[d.fam].col};">${d.fam} (+${d.pts} pts)</span>`).join('')
        : `<span>${T.none}</span>`;
      document.getElementById('you-hand-cnt').textContent = myHand.length;

      // Barre d'action & boutons
      const pm = document.getElementById('phase-msg');
      const db = document.getElementById('dock-buttons');
      const hh = document.getElementById('hand-hint');
      db.innerHTML = '';
      hh.textContent = '';

      if (S.cur !== S.myId && S.phase !== 'round_over' && S.phase !== 'game_over') {
        const curName = S.players[S.cur]?.name || '?';
        pm.textContent = S.pendingPublic ? T.waitingPending(curName) : T.waitingTurn(curName);
      } else if (S.phase === 'action') {
        pm.textContent = canContest ? T.yourTurnAction : T.yourTurnActionNoC;
        if (myHand.length > 0 && !S.pending) {
          db.innerHTML += `<button onclick="openLarguerModal()" class="btn btn-red btn-sm">${T.dumpBtn}</button>`;
        }
        if (S.inOrbit && S.deckCount < 2 && !topOpenCard && !topSealed && myHand.length === 0) {
          db.innerHTML += `<button onclick="MP.sendAction({type:'pass_empty'})" class="btn btn-sm">${T.passBtn}</button>`;
        }
      } else if (S.phase === 'post') {
        pm.textContent = T.yourTurnPost;
        const counts = {};
        for (const c of myHand) counts[c.fam] = (counts[c.fam] || 0) + 1;
        for (const dk of DUOS) {
          if ((counts[dk] || 0) >= 2) {
            const pts = duoPoints(dk, planet.id, myPlayer.commander);
            db.innerHTML += `<button onclick="MP.sendAction({type:'play_duo', fam:'${canonFam(dk)}'})" class="btn btn-sm" style="background:${FAM[dk].col};color:#fff;border-color:var(--gold);">${T.playDuo(dk, pts)}</button>`;
          }
        }
        if (S.planetId === 'orion') {
          if (myHand.filter(c => DUOS.includes(c.fam)).length >= 2) {
            db.innerHTML += `<button onclick="MP.sendAction({type:'play_scrap_duo'})" class="btn btn-sm" style="background:#3a4756;color:#fff;border-color:var(--cyan);">${T.scrapDuo}</button>`;
          }
        }
        if (!S.inOrbit && guar >= th) {
          db.innerHTML += `<button onclick="MP.sendAction({type:'land', kind:'pose'})" class="btn btn-teal btn-sm">${T.landNow}</button>`;
          db.innerHTML += `<button onclick="MP.sendAction({type:'land', kind:'orbite'})" class="btn btn-primary btn-sm">${T.lastOrbit}</button>`;
        }
        if (S.extraTurnQueued) {
          db.innerHTML += `<button onclick="MP.sendAction({type:'end_turn'})" class="btn btn-cyan btn-sm">${T.extraTurn}</button>`;
        } else {
          db.innerHTML += `<button onclick="MP.sendAction({type:'end_turn'})" class="btn btn-sm">${T.endTurn}</button>`;
        }
      }

      // Main du joueur local
      document.getElementById('you-hand').innerHTML = myHand.length
        ? myHand.map(c => renderCardHTML(c, { sm: true })).join('')
        : `<div style="color:var(--muted);font-size:13px;padding:18px 4px;">${T.emptyHand}</div>`;
    },

    // ============================================================================
    // MODALES INTERACTIVES & ÉVÉNEMENTS (SYNC PARFAITE AVEC LE SERVEUR)
    // ============================================================================
    dismissEventModal() {
      this._eventModalOpen = false;
      this._lastModalKey = null;
      closeModal();
      this.syncInteractiveModals();
    },

    showPublicEvent(ev) {
      if (ev.kind === 'contest') {
        const card = locCard(ev.card);
        const ann = locFam(ev.annLab);
        this._eventModalOpen = true;
        let title, desc;
        if (ev.outcome === 'decoy') {
          title = IS_EN ? '⚡ DECOY TRIGGERED!' : '⚡ LEURRE ACTIVÉ !';
          desc = IS_EN
            ? `${escHtml(ev.callerName)} inspected "${ann}" — ${escHtml(ev.poserName)} had planted a <strong>Decoy</strong>!`
            : `${escHtml(ev.callerName)} a contrôlé « ${ann} » — ${escHtml(ev.poserName)} avait glissé un <strong>Leurre</strong> !`;
        } else if (ev.outcome === 'true') {
          title = IS_EN ? '"Inspect!" — Claim was TRUE' : '« Contrôle ! » — Annonce VRAIE';
          desc = IS_EN
            ? `${escHtml(ev.poserName)} claimed <strong>"${ann}"</strong> and told the truth!`
            : `${escHtml(ev.poserName)} avait annoncé <strong>« ${ann} »</strong> et disait la vérité !`;
        } else {
          title = IS_EN ? '"Inspect!" — Lie Exposed!' : '« Contrôle ! » — Mensonge démasqué !';
          desc = IS_EN
            ? `${escHtml(ev.poserName)} claimed <strong>"${ann}"</strong>, but it was <strong>${card.fam}</strong>!`
            : `${escHtml(ev.poserName)} avait annoncé <strong>« ${ann} »</strong>, mais c'était <strong>${card.fam}</strong> !`;
        }
        const cCol = ev.callerDelta >= 0 ? '#5ce6c8' : '#ff9c96';
        const pCol = ev.poserDelta >= 0 ? 'var(--gold)' : '#ff9c96';
        showModal(`
          <h3>${title}</h3>
          <p>${desc}</p>
          <div class="modal-cards">${renderCardHTML(card)}</div>
          <p style="text-align:center;">
            <strong style="color:${cCol};">${escHtml(ev.callerName)} : ${ev.callerDelta >= 0 ? '+' + ev.callerDelta : ev.callerDelta} Bluff</strong>
            &nbsp;·&nbsp;
            <strong style="color:${pCol};">${escHtml(ev.poserName)} : ${ev.poserDelta >= 0 ? '+' + ev.poserDelta : ev.poserDelta} Bluff</strong>
          </p>
          <button onclick="MP.dismissEventModal()" class="btn btn-primary" style="width:100%;">${T.continueBtn}</button>
        `);
      }
    },

    showPrivateEvent(ev) {
      this._eventModalOpen = true;
      if (ev.kind === 'take_sealed') {
        const card = locCard(ev.card);
        const isAv = ev.card.fam === 'Avarie';
        const isDecoy = ev.card.fam === 'Leurre';
        let foot = isAv
          ? (IS_EN ? 'Malfunction claimed! You will need a Dump turn to get rid of it.' : 'Avarie récupérée ! Il faudra un tour de Largage pour vous en débarrasser.')
          : (isDecoy
            ? (IS_EN ? 'Decoy claimed! Great to dump later to trap an Inspect (+3 Bluff).' : 'Leurre récupéré ! Idéal à larguer pour piéger un Contrôle (+3 Bluff).')
            : (IS_EN ? 'Nice bet! The card joins your secret hand.' : 'Beau pari ! La carte rejoint votre main secrète.'));
        if (ev.isTrap) {
          foot = IS_EN
            ? `<strong>"Trap!"</strong> ${escHtml(ev.poserName)} hid a Malfunction and scores <strong style="color:var(--gold);">+${ev.trapGain} Bluff</strong>!`
            : `<strong>« Piège ! »</strong> ${escHtml(ev.poserName)} avait caché une Avarie et remporte <strong style="color:var(--gold);">+${ev.trapGain} Bluff</strong> !`;
        }
        showModal(`
          <h3>${IS_EN ? 'Sealed Container Opened!' : 'Conteneur ouvert en secret !'}</h3>
          <p>${ev.gotPrime ? `${IS_EN ? 'Blind Bet bonus' : 'Prime de pari'} : <strong style="color:var(--gold);">+${ev.prime} Bluff</strong>. ` : ''}${IS_EN ? 'Contents:' : 'Contenu du Sas scellé :'}</p>
          <div class="modal-cards">${renderCardHTML(card)}</div>
          <p style="text-align:center;color:${isAv ? '#ff9c96' : '#5ce6c8'};">${foot}</p>
          <button onclick="MP.dismissEventModal()" class="btn btn-primary" style="width:100%;">${T.continueBtn}</button>
        `);
      } else if (ev.kind === 'abordage_thief') {
        const card = locCard(ev.card);
        showModal(`
          <h3>${IS_EN ? `Boarding successful on ${escHtml(ev.targetName)}!` : `Abordage réussi sur ${escHtml(ev.targetName)} !`}</h3>
          <p>${IS_EN ? 'You stole this random card:' : 'Carte volée au hasard :'}</p>
          <div class="modal-cards">${renderCardHTML(card)}</div>
          <button onclick="MP.dismissEventModal()" class="btn btn-primary" style="width:100%;">${T.continueBtn}</button>
        `);
      } else if (ev.kind === 'abordage_victim') {
        const card = locCard(ev.card);
        showModal(`
          <h3>${IS_EN ? `Boarded by ${escHtml(ev.thiefName)}!` : `Abordé par ${escHtml(ev.thiefName)} !`}</h3>
          <p>${IS_EN ? 'They stole this card from your hand:' : 'Cette carte vous a été volée :'}</p>
          <div class="modal-cards">${renderCardHTML(card)}</div>
          <button onclick="MP.dismissEventModal()" class="btn btn-primary" style="width:100%;">${T.continueBtn}</button>
        `);
      } else if (ev.kind === 'contrebandier_swap' || ev.kind === 'contrebandier_draw' || ev.kind === 'contrebandier_take') {
        const card = locCard(ev.received || ev.card);
        showModal(`
          <h3>⚡ ${IS_EN ? 'Smuggler — Secret Gain!' : 'Contrebandier — Prise secrète !'}</h3>
          <div class="modal-cards">${renderCardHTML(card)}</div>
          <button onclick="MP.dismissEventModal()" class="btn btn-primary" style="width:100%;">${T.continueBtn}</button>
        `);
      } else if (ev.kind === 'propulseur_draw') {
        const card = locCard(ev.card);
        showModal(`
          <h3>🚀 ${IS_EN ? 'Thruster — Card Drawn' : 'Propulseur — Carte piochée'}</h3>
          <div class="modal-cards">${renderCardHTML(card)}</div>
          <button onclick="MP.dismissEventModal()" class="btn btn-primary" style="width:100%;">${T.continueBtn}</button>
        `);
      } else if (ev.kind === 'sonde_peek' && ev.peekSealed) {
        const sc = locCard(ev.peekSealed.card);
        const ann = ev.peekSealed.annLab ? locFam(ev.peekSealed.annLab) : '';
        showModal(`
          <h3>📡 ${IS_EN ? 'Probe — Sealed Airlock Intel!' : 'Sonde — Espionnage du Sas scellé !'}</h3>
          <p>${ann
            ? (IS_EN ? `Claimed <strong>"${ann}"</strong> by ${escHtml(ev.peekSealed.annByName)} — actual card:` : `Annoncée <strong>« ${ann} »</strong> par ${escHtml(ev.peekSealed.annByName)} — vraie carte :`)
            : (IS_EN ? 'Face-down card on top of the Sealed Airlock:' : 'Carte face cachée au sommet du Sas scellé :')}</p>
          <div class="modal-cards">${renderCardHTML(sc)}</div>
          <button onclick="MP.dismissEventModal()" class="btn btn-primary" style="width:100%;">${T.continueBtn}</button>
        `);
      }
    },

    syncInteractiveModals() {
      if (this._eventModalOpen) return;
      const S = this.state;
      if (!S) return;

      // Fin de manche / Fin de partie
      if ((S.phase === 'round_over' || S.phase === 'game_over') && S.lastRoundSummary) {
        const key = `summary_${S.round}_${S.phase}`;
        if (this._lastModalKey === key) return;
        this._lastModalKey = key;
        this.renderRoundSummaryModal(S.lastRoundSummary);
        return;
      }

      const pend = S.pending;
      if (!pend) {
        if (this._lastModalKey && this._lastModalKey.startsWith('pend_')) {
          this._lastModalKey = null;
          closeModal();
        }
        return;
      }

      const pKey = `pend_${pend.type}_${S.round}_${S.deckCount}_${S.sasSealedCount}`;
      if (this._lastModalKey === pKey) return;
      this._lastModalKey = pKey;

      if (pend.type === 'scan_keep') {
        const c0 = locCard(pend.cards[0]), c1 = locCard(pend.cards[1]);
        showModal(`
          <h3>${IS_EN ? 'Scan — Step 1/2: Pick 1 card to KEEP' : 'Scanner — Étape 1/2 : Choisissez la carte à GARDER'}</h3>
          <p>${IS_EN ? 'Click the card to add to your hand; the other goes to an Airlock.' : 'Cliquez sur la carte à garder en main ; l\'autre ira sur le sas de votre choix.'}</p>
          <div class="modal-cards">
            ${renderCardHTML(c0, { clickable: true, onclick: "MP.sendAction({type:'scan_keep', index:0})" })}
            ${renderCardHTML(c1, { clickable: true, onclick: "MP.sendAction({type:'scan_keep', index:1})" })}
          </div>
        `);
      } else if (pend.type === 'scan_place') {
        const keep = locCard(pend.keep), rej = locCard(pend.rej);
        const isEclipse = S.planetId === 'eclipse';
        showModal(`
          <h3>${IS_EN ? 'Scan — Step 2/2: Place the other card' : 'Scanner — Étape 2/2 : Où poser l\'autre carte ?'}</h3>
          <p>${IS_EN ? `You keep <strong>${keep.fam}</strong>. Place <strong>${rej.fam}</strong>:` : `Vous gardez <strong>${keep.fam}</strong>. Où poser <strong>${rej.fam}</strong> ?`}</p>
          <div class="modal-cards">${renderCardHTML(rej)}</div>
          <div style="display:flex;flex-direction:column;gap:10px;">
            ${isEclipse
              ? `<div class="pill pill-gold" style="justify-content:center;padding:8px;">★ ${IS_EN ? 'TOTAL ECLIPSE: Open Airlock disabled — must seal!' : 'ÉCLIPSE TOTALE : Sas ouvert interdit — vous devez sceller !'}</div>`
              : `<button onclick="MP.sendAction({type:'scan_place', dest:'open'})" class="btn btn-teal" style="width:100%;">${IS_EN ? 'Place FACE-UP on Open Airlock' : 'Poser FACE VISIBLE sur le Sas ouvert'}</button>`}
            <div style="${isEclipse ? '' : 'border-top:1px solid var(--border);padding-top:10px;'}">
              <div style="font-size:12px;font-weight:700;color:var(--gold);text-align:center;">${IS_EN ? 'OR SEAL on Sealed Airlock claiming:' : 'OU SCELLER sur le Sas scellé en annonçant :'}</div>
              <div class="ann-grid">
                ${ANNOUNCE_LABS.map(l => `<button onclick="MP.sendAction({type:'scan_place', dest:'sealed', annLab:'${canonFam(l)}'})" class="btn btn-sm" style="background:${FAM[l] ? FAM[l].col : '#126e96'};color:#fff;">« ${l} »</button>`).join('')}
              </div>
            </div>
          </div>
        `);
      } else if (pend.type === 'sonde_pick') {
        const cards = pend.cards.map(locCard);
        let spyHtml = '';
        if (pend.peekSealed) {
          const sc = locCard(pend.peekSealed.card);
          const ann = pend.peekSealed.annLab ? locFam(pend.peekSealed.annLab) : '';
          spyHtml = `
            <div style="background:rgba(18,110,150,0.18);border:1px solid var(--cyan);border-radius:12px;padding:10px;margin-bottom:12px;">
              <div style="font-size:12px;font-weight:800;color:var(--cyan);margin-bottom:6px;">
                📡 ${IS_EN ? 'SECRET INTEL — Top of Sealed Airlock' : 'ESPIONNAGE SECRET — Dessus du Sas scellé'}
                ${ann ? ` (${IS_EN ? 'Claimed' : 'Annoncée'} « ${ann} » ${IS_EN ? 'by' : 'par'} ${escHtml(pend.peekSealed.annByName)})` : ''}
              </div>
              <div class="modal-cards" style="margin:6px 0 0;">${renderCardHTML(sc, { sm: true })}</div>
            </div>`;
        }
        showModal(`
          <h3>📡 ${IS_EN ? 'Probe — Pick 1 deck card to take' : 'Sonde — Choisissez 1 carte de la pioche'}</h3>
          ${spyHtml}
          <div class="modal-cards">
            ${cards.map((c, i) => renderCardHTML(c, { clickable: true, onclick: `MP.sendAction({type:'sonde_pick', index:${i}})` })).join('')}
          </div>
        `);
      } else if (pend.type === 'propulseur_dump') {
        const myHand = (S.players[S.myId].hand || []).map(locCard);
        if (!myHand.length) return;
        if (!this.dumpSelectedId || !myHand.some(c => c.id === this.dumpSelectedId)) {
          this.dumpSelectedId = (myHand.find(c => c.canonFam === 'Avarie' || c.canonFam === 'Leurre') || myHand[0]).id;
        }
        this.renderPropulseurDumpModal();
      } else if (pend.type === 'abordage_hijack') {
        const sc = locCard(pend.card);
        const oldAnn = pend.oldAnnLab ? locFam(pend.oldAnnLab) : '';
        showModal(`
          <h3>🏴‍☠️ ${IS_EN ? 'Boarding — Hijack the Sealed Airlock!' : 'Abordage — Piratez l\'annonce du Sas scellé !'}</h3>
          <p>${IS_EN
            ? `You secretly see the top sealed card${oldAnn ? ` (was "${oldAnn}" by ${escHtml(pend.oldAnnByName)})` : ''}. Choose a NEW claim — YOU become the claimer (you score Trap! or face Inspect!):`
            : `Vous voyez en secret la carte du dessus du Sas scellé${oldAnn ? ` (était « ${oldAnn} » par ${escHtml(pend.oldAnnByName)})` : ''}. Choisissez une NOUVELLE annonce — VOUS devenez l'annonceur (Piège ! & Contrôle !) :`}</p>
          <div class="modal-cards">${renderCardHTML(sc)}</div>
          <div style="font-size:12px;font-weight:700;color:var(--gold);text-align:center;">${IS_EN ? 'Your new claim aloud:' : 'Votre nouvelle annonce :'}</div>
          <div class="ann-grid">
            ${ANNOUNCE_LABS.map(l => `<button onclick="MP.sendAction({type:'abordage_hijack', annLab:'${canonFam(l)}'})" class="btn btn-sm" style="background:${FAM[l] ? FAM[l].col : '#126e96'};color:#fff;">« ${l} »</button>`).join('')}
          </div>
        `);
      } else if (pend.type === 'sonde_order') {
        const cards = pend.cards.map(locCard);
        showModal(`
          <h3>${IS_EN ? 'Probe — Which card goes back ON TOP?' : 'Sonde — Quelle carte remettre tout AU-DESSUS ?'}</h3>
          <div class="modal-cards">
            ${cards.map((c, i) => renderCardHTML(c, { clickable: true, onclick: `MP.sendAction({type:'sonde_order', topIndex:${i}})` })).join('')}
          </div>
        `);
      } else if (pend.type === 'grappin_choose') {
        showModal(`
          <h3>${IS_EN ? 'Grapple — Which airlock to search?' : 'Grappin — Quel sas fouiller en secret ?'}</h3>
          <div style="display:flex;gap:10px;flex-wrap:wrap;">
            <button onclick="MP.sendAction({type:'grappin_choose', which:'open'})" class="btn btn-teal" style="flex:1;" ${S.sasOpenCount === 0 ? 'disabled' : ''}>${IS_EN ? 'Open Airlock' : 'Sas ouvert'} (${S.sasOpenCount})</button>
            <button onclick="MP.sendAction({type:'grappin_choose', which:'sealed'})" class="btn btn-primary" style="flex:1;" ${S.sasSealedCount === 0 ? 'disabled' : ''}>${IS_EN ? 'Sealed Airlock' : 'Sas scellé'} (${S.sasSealedCount})</button>
          </div>
        `);
      } else if (pend.type === 'grappin_pick') {
        const rev = [...pend.cards].reverse();
        showModal(`
          <h3>${IS_EN ? 'Grapple — Pick 1 card (top on left)' : 'Grappin — Choisissez 1 carte (dessus à gauche)'}</h3>
          <div class="modal-cards">
            ${rev.map(it => renderCardHTML(locCard(it.card), { sm: true, clickable: true, onclick: `MP.sendAction({type:'grappin_pick', index:${it.idx}})` })).join('')}
          </div>
        `);
      } else if (pend.type === 'abordage_target') {
        showModal(`
          <h3>${IS_EN ? 'Boarding — Choose a target' : 'Abordage — Choisissez une cible'}</h3>
          <div style="display:flex;flex-direction:column;gap:8px;">
            ${pend.targets.map(t => `<button onclick="MP.sendAction({type:'abordage_target', targetId:${t.id}})" class="btn btn-primary">${escHtml(t.name)} (${t.handCount} ${IS_EN ? 'card(s)' : 'carte(s)'})</button>`).join('')}
          </div>
        `);
      } else if (pend.type === 'contrebandier_swap') {
        const myHand = (S.players[S.myId].hand || []).map(locCard);
        showModal(`
          <h3>⚡ ${IS_EN ? 'Smuggler — Secret swap with Sealed Airlock' : 'Contrebandier — Échange secret avec le Sas scellé'}</h3>
          <p>${IS_EN ? 'Click 1 card from your hand to swap with the top of the Sealed Airlock:' : 'Cliquez sur 1 carte de votre main à échanger avec le dessus du Sas scellé :'}</p>
          <div class="modal-cards">
            ${myHand.map(c => renderCardHTML(c, { sm: true, clickable: true, onclick: `MP.sendAction({type:'contrebandier_swap', cardId:${c.id}})` })).join('')}
          </div>
          <button onclick="MP.sendAction({type:'contrebandier_swap', skip:true})" class="btn btn-sm" style="width:100%;">${T.noSwapBtn}</button>
        `);
      }
    },

    openDumpModal() {
      const S = this.state;
      if (!S) return;
      const myHand = (S.players[S.myId].hand || []).map(locCard);
      if (!myHand.length) return;
      if (!myHand.some(c => c.id === this.dumpSelectedId)) {
        this.dumpSelectedId = (myHand.find(c => c.canonFam === 'Avarie' || c.canonFam === 'Leurre') || myHand[0]).id;
      }
      const sel = myHand.find(c => c.id === this.dumpSelectedId) || myHand[0];
      showModal(`
        <h3>${IS_EN ? 'Dump 1 card onto Sealed Airlock' : 'Larguer une carte sur le Sas scellé'}</h3>
        <div class="modal-cards">
          ${myHand.map(c => renderCardHTML(c, { sm: true, clickable: true, selected: c.id === sel.id, onclick: `MP.dumpSelectedId=${c.id}; MP.openDumpModal();` })).join('')}
        </div>
        <div style="font-size:12px;font-weight:700;color:var(--gold);text-align:center;">${IS_EN ? 'Claim aloud:' : 'Annoncer à voix haute :'}</div>
        <div class="ann-grid">
          ${ANNOUNCE_LABS.map(l => `<button onclick="MP.confirmDump('${canonFam(l)}')" class="btn btn-sm" style="background:${FAM[l] ? FAM[l].col : '#126e96'};color:#fff;">« ${l} »</button>`).join('')}
        </div>
        <button onclick="closeModal()" class="btn btn-sm" style="margin-top:12px;width:100%;">${T.cancelBtn}</button>
      `);
    },

    confirmDump(canonAnn) {
      closeModal();
      this.sendAction({ type: 'dump', cardId: this.dumpSelectedId, annLab: canonAnn });
    },

    renderPropulseurDumpModal() {
      const S = this.state;
      if (!S) return;
      const myHand = (S.players[S.myId].hand || []).map(locCard);
      const sel = myHand.find(c => c.id === this.dumpSelectedId) || myHand[0];
      showModal(`
        <h3>🚀 ${IS_EN ? 'Thruster — Free Express Jettison!' : 'Propulseur — Largage express gratuit !'}</h3>
        <p>${IS_EN
          ? 'Pick 1 card from your hand to seal face-down with a claim for free (or draw 1 card instead):'
          : 'Choisissez 1 carte de votre main à larguer gratuitement sur le Sas scellé avec une annonce (ou piochez 1 carte) :'}</p>
        <div class="modal-cards">
          ${myHand.map(c => renderCardHTML(c, { sm: true, clickable: true, selected: c.id === sel.id, onclick: `MP.dumpSelectedId=${c.id}; MP.renderPropulseurDumpModal();` })).join('')}
        </div>
        <div style="font-size:12px;font-weight:700;color:var(--gold);text-align:center;">${IS_EN ? 'Claim aloud:' : 'Annoncer à voix haute :'}</div>
        <div class="ann-grid">
          ${ANNOUNCE_LABS.map(l => `<button onclick="MP.sendAction({type:'propulseur_dump', cardId:${sel.id}, annLab:'${canonFam(l)}'})" class="btn btn-sm" style="background:${FAM[l] ? FAM[l].col : '#126e96'};color:#fff;">« ${l} »</button>`).join('')}
        </div>
        <button onclick="MP.sendAction({type:'propulseur_dump', skip:true})" class="btn btn-cyan btn-sm" style="margin-top:12px;width:100%;">
          ${IS_EN ? 'Skip dump & Draw 1 card instead' : 'Ne pas larguer — Piocher 1 carte à la place'}
        </button>
      `);
    },

    renderRoundSummaryModal(sum) {
      const S = this.state;
      const planet = locPlanet(sum.planetId);
      const banner = IS_EN ? (sum.bannerEn || sum.banner) : sum.banner;
      const hypNote = sum.hyperionSwapped
        ? (IS_EN ? ' (Hyperion Vortex: everyone passed 1 card left!)' : ' (Vortex Hyperion : chacun a passé 1 carte à gauche !)')
        : '';

      const controls = sum.gameOver
        ? (this.isHost
          ? `<div style="display:flex;gap:10px;margin-top:12px;">
               <button onclick="closeModal(); MP.send({type:'rematch'})" class="btn btn-primary" style="flex:1;">${T.rematchBtn}</button>
               <button onclick="closeModal(); MP.send({type:'back_to_lobby'})" class="btn" style="flex:1;">${T.backLobbyRoom}</button>
             </div>`
          : `<p style="text-align:center;color:var(--muted);margin-top:12px;">⏳ ${T.waitHostRematch}</p>`)
        : (this.isHost
          ? `<button onclick="closeModal(); MP.sendAction({type:'next_round'})" class="btn btn-primary" style="width:100%;margin-top:10px;">${T.nextRoundBtn(sum.round + 1, escHtml(sum.nextStarterName))}</button>`
          : `<p style="text-align:center;color:var(--muted);margin-top:12px;">⏳ ${T.waitHostNext}</p>`);

      showModal(`
        <h3>${sum.gameOver
          ? (IS_EN ? `Game Over — ${escHtml(sum.winnerName)} Wins!` : `Fin de partie — Victoire de ${escHtml(sum.winnerName)} !`)
          : (IS_EN ? `End of Round ${sum.round} (${planet.name})` : `Fin de la manche ${sum.round} (${planet.name})`)}</h3>
        <p>${escHtml(banner)}${hypNote}</p>
        <div class="score-wrap"><table class="score-table">
          <thead>
            <tr>
              <th>${IS_EN ? 'Player' : 'Joueur'}</th>
              <th>${IS_EN ? 'Revealed Hand' : 'Main révélée'}</th>
              <th>Score</th><th>Bluff</th>
              <th>${IS_EN ? 'Round' : 'Manche'}</th>
              <th>${IS_EN ? 'Total' : 'Cumul'}</th>
            </tr>
          </thead>
          <tbody>
            ${sum.details.map(d => {
              const cmd = d.commander ? getCommander(d.commander) : null;
              const note = IS_EN ? (d.noteEn || d.note) : d.note;
              const misName = d.mission ? (IS_EN ? d.mission.nameEn : d.mission.name) : '';
              return `
                <tr>
                  <td><strong>${escHtml(d.name)}</strong>${cmd ? `<br><small style="color:#dfc2ff;">❖ ${escHtml(cmd.name)}</small>` : ''}${note ? `<br><small style="color:var(--gold);">${escHtml(note)}</small>` : ''}</td>
                  <td style="font-size:11.5px;color:var(--muted);">
                    ${d.hand.length ? d.hand.map(c => locFam(c.fam)).join(', ') : `<em>${IS_EN ? 'empty' : 'vide'}</em>`}
                    ${d.hb.pColony ? `<br><strong style="color:var(--gold);">★ ${IS_EN ? 'Colony' : 'Colonie'} +${d.hb.pColony}</strong>` : ''}
                    ${d.terBon ? `<br><strong style="color:#c89aff;">★ Maj. Terra +${d.terBon}</strong>` : ''}
                    ${d.misBon ? `<br><strong style="color:var(--cyan);">★ ${IS_EN ? 'Mission' : 'Mission'} ${escHtml(misName)} +${d.misBon}</strong>` : ''}
                    ${d.duoPts ? `<br><strong style="color:#5ce6c8;">Duos +${d.duoPts}</strong>` : ''}
                  </td>
                  <td style="font-family:monospace;">${d.finalScoreCol}</td>
                  <td style="font-family:monospace;color:var(--gold);">${d.bluff >= 0 ? '+' + d.bluff : d.bluff}</td>
                  <td style="font-family:monospace;font-weight:700;">${d.roundTotal}</td>
                  <td style="font-family:monospace;font-weight:800;color:${d.cumul >= S.target ? '#5ce6c8' : '#fff'};">${d.cumul} / ${S.target}</td>
                </tr>`;
            }).join('')}
          </tbody>
        </table></div>
        ${controls}
      `);
    },

    apiBase() {
      try {
        const u = new URL(this.wsUrl);
        const proto = u.protocol === 'wss:' ? 'https:' : 'http:';
        return `${proto}//${u.host}`;
      } catch (_) {
        return (window.location.protocol === 'http:' || window.location.protocol === 'https:') ? window.location.origin : 'http://localhost:3000';
      }
    },

    showAdminBanner(text, temporary = false) {
      let el = document.getElementById('mp-admin-banner');
      if (!text) { if (el) el.remove(); return; }
      if (!el) {
        el = document.createElement('div');
        el.id = 'mp-admin-banner';
        el.style.cssText = 'background:rgba(229,184,66,0.16);border:1px solid var(--gold);color:#fae39c;border-radius:11px;padding:9px 14px;margin-bottom:12px;font-size:13px;font-weight:700;display:flex;justify-content:space-between;align-items:center;gap:10px;';
        const wrap = document.querySelector('.wrap');
        if (wrap) wrap.prepend(el);
      }
      el.innerHTML = `<span>${escHtml(text)}</span><button type="button" onclick="this.parentElement.remove()" style="background:transparent;border:none;color:var(--gold);font-size:14px;padding:0 4px;">✕</button>`;
      if (temporary) {
        clearTimeout(el._t);
        el._t = setTimeout(() => { el.remove(); }, 10000);
      }
    },

    showGateOverlay(id, html) {
      let ov = document.getElementById(id);
      if (!ov) {
        ov = document.createElement('div');
        ov.id = id;
        ov.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(6,11,26,0.94);backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;padding:20px;';
        document.body.appendChild(ov);
      }
      ov.innerHTML = `<div style="max-width:440px;width:100%;background:var(--panel);border:1px solid var(--gold);border-radius:16px;padding:24px;text-align:center;">${html}</div>`;
    },

    async submitInviteGate() {
      const inp = document.getElementById('mp-gate-code');
      const err = document.getElementById('mp-gate-err');
      const code = (inp?.value || '').trim().toUpperCase();
      if (!code) return;
      try {
        const resp = await fetch(`${this.apiBase()}/api/access/verify`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code }),
        });
        const data = await resp.json();
        if (!data.valid) {
          if (err) err.textContent = data.error || (IS_EN ? 'Invalid invite code.' : 'Code d\'invitation invalide.');
          return;
        }
        try { sessionStorage.setItem('astrobluff_invite_code', data.code); } catch (_) {}
        document.getElementById('mp-invite-overlay')?.remove();
      } catch (_) {
        if (err) err.textContent = IS_EN ? 'Server unreachable.' : 'Serveur injoignable.';
      }
    },

    wrapLicenseVerification() {
      const origUnlock = window.unlockLicenseKey;
      if (typeof origUnlock !== 'function') return;
      window.unlockLicenseKey = async (rawKey, silent = false) => {
        if (this.serverOnline) {
          try {
            const resp = await fetch(`${this.apiBase()}/api/licenses/verify`, {
              method: 'POST', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ key: rawKey, recordActivation: true }),
            });
            const data = await resp.json();
            if (!data.valid) {
              if (!silent && typeof showLicMsg === 'function') {
                showLicMsg(data.error || (IS_EN ? 'Key rejected by server.' : 'Clé refusée par le serveur.'), false);
              }
              return { valid: false, error: data.error || 'Refused' };
            }
          } catch (_) {
            // Hors-ligne : bascule sur la vérification locale normale
          }
        }
        return origUnlock(rawKey, silent);
      };
    },

    async loadServerConfig() {
      try {
        const resp = await fetch(`${this.apiBase()}/api/config`, { cache: 'no-store' });
        if (!resp.ok) return;
        const cfg = await resp.json();
        this.serverOnline = true;
        this.serverConfig = cfg;

        // 1. Bandeau d'annonce public
        if (cfg.access && cfg.access.bannerMessage) {
          this.showAdminBanner(`📢 ${cfg.access.bannerMessage}`, false);
        }

        // 2. Mode maintenance
        if (cfg.access && cfg.access.mode === 'maintenance') {
          this.showGateOverlay('mp-maint-overlay', `
            <div style="font-size:34px;margin-bottom:8px;">🛠️</div>
            <h3 style="margin:0 0 8px;color:var(--gold);">${IS_EN ? 'Maintenance in progress' : 'Maintenance en cours'}</h3>
            <p style="color:var(--muted);font-size:13.5px;margin:0 0 16px;">${escHtml(cfg.access.maintenanceMessage)}</p>
            <a href="../admin.html" style="font-size:11.5px;color:var(--muted);opacity:0.65;">Admin</a>
          `);
          return;
        }

        // 3. Accès sur invitation
        if (cfg.access && cfg.access.mode === 'invite_only') {
          const savedInv = (() => { try { return sessionStorage.getItem('astrobluff_invite_code') || ''; } catch (_) { return ''; } })();
          if (!savedInv) {
            this.showGateOverlay('mp-invite-overlay', `
              <div style="font-size:32px;margin-bottom:8px;">🎟️</div>
              <h3 style="margin:0 0 8px;color:var(--gold);">${IS_EN ? 'Private Beta Access' : 'Accès sur invitation'}</h3>
              <p style="color:var(--muted);font-size:13px;margin:0 0 14px;">${IS_EN ? 'Enter your invite code to access AstroBluff.' : 'Saisissez votre code d\'invitation pour accéder à AstroBluff.'}</p>
              <input id="mp-gate-code" class="mp-input mp-code-input" type="text" placeholder="BETA2026" onkeydown="if(event.key==='Enter') MP.submitInviteGate()" style="margin-bottom:10px;">
              <button type="button" onclick="MP.submitInviteGate()" class="btn btn-primary" style="width:100%;padding:11px;">${IS_EN ? 'Enter' : 'Accéder'}</button>
              <div id="mp-gate-err" style="color:#ff9c96;font-size:12px;margin-top:8px;"></div>
            `);
          }
        }

        // 4. Restrictions Solo / Multijoueur
        if (cfg.access) {
          if (cfg.access.allowMultiplayer === false) {
            document.getElementById('mp-tab-multi')?.classList.add('hidden');
            this.setMode('solo');
          } else if (cfg.access.allowSolo === false) {
            document.getElementById('mp-tab-solo')?.classList.add('hidden');
            this.setMode('multi');
          }
        }

        // 5. Politique globale des extensions (free / disabled / licensed)
        if (cfg.extensions && typeof licenseState !== 'undefined') {
          let changed = false;
          for (const [eid, pol] of Object.entries(cfg.extensions)) {
            if (pol === 'free') {
              if (!licenseState.unlocked.includes(eid)) { licenseState.unlocked.push(eid); changed = true; }
              if (!licenseState.enabled.includes(eid)) { licenseState.enabled.push(eid); changed = true; }
            } else if (pol === 'disabled') {
              const hadU = licenseState.unlocked.includes(eid);
              const hadE = licenseState.enabled.includes(eid);
              if (hadU) { licenseState.unlocked = licenseState.unlocked.filter(x => x !== eid); changed = true; }
              if (hadE) { licenseState.enabled = licenseState.enabled.filter(x => x !== eid); changed = true; }
            }
          }
          if (changed && typeof refreshLobbyExtensions === 'function') refreshLobbyExtensions();
        }
      } catch (_) {
        this.serverOnline = false;
      }
    },

    init() {
      this.injectStyles();
      this.injectUI();
      this.wrapHostFunctions();
      this.wrapLicenseVerification();
      this.loadServerConfig();

      // Détection automatique d'un lien d'invitation ?room=XXXX ou d'une session active
      try {
        const params = new URLSearchParams(window.location.search);
        const roomParam = (params.get('room') || '').trim().toUpperCase();
        const saved = JSON.parse(sessionStorage.getItem('astrobluff_mp_session') || 'null');
        if (roomParam) {
          this.setMode('multi');
          const inp = document.getElementById('mp-code');
          if (inp) inp.value = roomParam;
          // Auto-reconnexion silencieuse si on a déjà un token pour ce salon
          if (saved && saved.code === roomParam && saved.token) {
            this.joinRoom(roomParam, saved.token);
          }
        }
      } catch (_) {}
    },
  };

  window.MP = MP;
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => MP.init());
  } else {
    MP.init();
  }
})();
