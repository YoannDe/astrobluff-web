'use strict';

const assert = require('assert');
const { createAstroBluffServer } = require('./server');
const { AstroBluffGame } = require('./engine');
const { AdminManager, generateLicenseKey } = require('./admin');

function connectClient(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const queue = [];
    const waiters = [];

    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (waiters.length) {
        const idx = waiters.findIndex(w => w.pred(msg));
        if (idx >= 0) {
          const w = waiters.splice(idx, 1)[0];
          clearTimeout(w.t);
          w.resolve(msg);
          return;
        }
      }
      queue.push(msg);
    });

    const api = {
      ws,
      send(obj) { ws.send(JSON.stringify(obj)); },
      waitFor(pred, timeoutMs = 4000) {
        const idx = queue.findIndex(pred);
        if (idx >= 0) return Promise.resolve(queue.splice(idx, 1)[0]);
        return new Promise((res, rej) => {
          const w = {
            pred,
            resolve: res,
            t: setTimeout(() => {
              const i = waiters.indexOf(w);
              if (i >= 0) waiters.splice(i, 1);
              rej(new Error('Timeout waiting for WS message'));
            }, timeoutMs),
          };
          waiters.push(w);
        });
      },
      drain() { queue.length = 0; },
      close() {
        return new Promise((res) => {
          if (ws.readyState === WebSocket.CLOSED) return res();
          ws.addEventListener('close', () => res(), { once: true });
          ws.close();
        });
      },
    };

    ws.addEventListener('open', () => resolve(api), { once: true });
    ws.addEventListener('error', (err) => reject(err), { once: true });
  });
}

async function runTests() {
  const fs = require('fs');
  const tmpStore = `/tmp/astrobluff-test-admin-${Date.now()}.json`;
  // Les parties de test jouent avec toutes les extensions : politique « free » (la vérification des
  // licences côté serveur est testée explicitement plus bas).
  fs.writeFileSync(tmpStore, JSON.stringify({ extensions: { secteurs: 'free', contrebande: 'free', commandants: 'free', convoi: 'free' } }));
  const srv = createAstroBluffServer({ adminPassword: 'secret-test-password', dataFile: tmpStore });
  await new Promise(res => srv.httpServer.listen(0, '127.0.0.1', res));
  const port = srv.httpServer.address().port;
  const baseHttp = `http://127.0.0.1:${port}`;
  const wsUrl = `ws://127.0.0.1:${port}/ws`;
  console.log(`Test server started on ${baseHttp}`);

  try {
    // 1. HTTP Health & Static serving
    const hRes = await fetch(`${baseHttp}/health`);
    assert.strictEqual(hRes.status, 200);
    const hJson = await hRes.json();
    assert.strictEqual(hJson.ok, true);
    assert.strictEqual(hJson.version, '0.8');

    for (const p of ['/03-web/index.html', '/03-web/fr/jouer.html', '/03-web/en/play.html', '/03-web/admin.html', '/03-web/multiplayer.js', '/assets/web/art_colon.jpg', '/assets/web/gamme_3d.jpg', '/assets/web/integrale_3d.jpg']) {
      const r = await fetch(baseHttp + p);
      assert.strictEqual(r.status, 200, `Expected 200 for ${p}, got ${r.status}`);
    }
    const rootRedir = await fetch(`${baseHttp}/`, { redirect: 'manual' });
    assert.strictEqual(rootRedir.status, 302);
    assert.strictEqual(rootRedir.headers.get('location'), '/03-web/index.html');
    const roomRedir = await fetch(`${baseHttp}/?room=K7M4`, { redirect: 'manual' });
    assert.strictEqual(roomRedir.status, 302);
    assert.strictEqual(roomRedir.headers.get('location'), '/03-web/fr/jouer.html?room=K7M4');
    console.log('✓ HTTP /health, landing redirects & static assets verified');

    // 2. Create room + Join room (2 humans + 1 AI bot, all expansions)
    const c1 = await connectClient(wsUrl);
    const c2 = await connectClient(wsUrl);

    c1.send({
      type: 'create_room',
      name: 'Yoann',
      opts: {
        maxPlayers: 3,
        activeExts: ['secteurs', 'contrebande', 'commandants'],
        planetChoice: 'aurore_first',
        fillWithAI: true,
        aiSpeed: 150,
      },
    });
    const j1 = await c1.waitFor(m => m.type === 'joined');
    assert.strictEqual(j1.code.length, 4);
    assert.strictEqual(j1.room.isHost, true);
    assert.strictEqual(j1.room.members.length, 1);

    c2.send({ type: 'join_room', code: j1.code, name: 'Camille' });
    const j2 = await c2.waitFor(m => m.type === 'joined');
    assert.strictEqual(j2.code, j1.code);
    assert.strictEqual(j2.room.isHost, false);
    assert.strictEqual(j2.room.members.length, 2);

    // 3. Start match & verify strict anti-cheat projection
    c1.drain(); c2.drain();
    c1.send({ type: 'start_match' });
    const g1 = await c1.waitFor(m => m.type === 'game_state');
    const g2 = await c2.waitFor(m => m.type === 'game_state');

    assert.strictEqual(g1.state.np, 3);
    assert.strictEqual(g1.state.myId, 0);
    assert.strictEqual(g2.state.myId, 1);
    assert.strictEqual(g1.state.planetId, 'aurore');
    // Anti-cheat: Player 0 sees own hand & mission, NEVER Player 1 or 2's hand/mission
    assert(Array.isArray(g1.state.players[0].hand));
    assert.strictEqual(g1.state.players[1].hand, null);
    assert.strictEqual(g1.state.players[2].hand, null);
    assert(g1.state.players[0].mission !== null);
    assert.strictEqual(g1.state.players[1].mission, null);
    // Anti-cheat: Player 1 sees own hand & mission, NEVER Player 0's
    assert.strictEqual(g2.state.players[0].hand, null);
    assert(Array.isArray(g2.state.players[1].hand));
    assert(g2.state.players[1].mission !== null);
    assert.strictEqual(g2.state.players[0].mission, null);
    console.log('✓ Room creation, join, start_match & anti-cheat projection verified');

    // 4. Turn 0 (Yoann): Scan 2 cards -> keep 0 -> seal 1 claiming 'Colon' -> end_turn
    c1.drain(); c2.drain();
    c1.send({ type: 'action', action: { type: 'scan_start' } });
    const s1 = await c1.waitFor(m => m.type === 'game_state');
    const s2 = await c2.waitFor(m => m.type === 'game_state');
    assert.strictEqual(s1.state.pending.type, 'scan_keep');
    assert.strictEqual(s1.state.pending.cards.length, 2);
    // Anti-cheat: Player 1 must NOT see Player 0's scanned cards
    assert.strictEqual(s2.state.pending, null);
    assert.strictEqual(s2.state.pendingPublic.type, 'scan_keep');

    c1.send({ type: 'action', action: { type: 'scan_keep', index: 0 } });
    const k1 = await c1.waitFor(m => m.type === 'game_state' && m.state.pending?.type === 'scan_place');
    assert(k1.state.pending.rej);

    c1.send({ type: 'action', action: { type: 'scan_place', dest: 'sealed', annLab: 'Colon' } });
    const p1 = await c1.waitFor(m => m.type === 'game_state' && m.state.phase === 'post');
    const p2 = await c2.waitFor(m => m.type === 'game_state' && m.state.phase === 'post');
    assert.strictEqual(p1.state.phase, 'post');
    assert.strictEqual(p1.state.topSealed.annLab, 'Colon');
    assert.strictEqual(p1.state.topSealed.card, null, 'Sealed face-down card must NEVER leak');
    assert.strictEqual(p2.state.topSealed.card, null, 'Sealed face-down card must NEVER leak');

    c1.send({ type: 'action', action: { type: 'end_turn' } });
    const t1 = await c2.waitFor(m => m.type === 'game_state' && m.state.cur === 1);
    assert.strictEqual(t1.state.phase, 'action');
    console.log('✓ Scan + Seal + anti-cheat sealed card hiding verified');

    // 5. Turn 1 (Camille): Contest! -> verify publicEvent -> take_open -> end_turn -> Bot plays automatically!
    c1.drain(); c2.drain();
    c2.send({ type: 'action', action: { type: 'contest' } });
    const ev1 = await c1.waitFor(m => m.type === 'game_state' && m.publicEvent?.kind === 'contest');
    const ev2 = await c2.waitFor(m => m.type === 'game_state' && m.publicEvent?.kind === 'contest');
    assert(ev1.publicEvent.card && ev2.publicEvent.card);

    c2.send({ type: 'action', action: { type: 'take_open' } });
    await c2.waitFor(m => m.type === 'game_state' && m.state.phase === 'post');
    c2.send({ type: 'action', action: { type: 'end_turn' } });

    // Bot (seat 2) plays automatically and returns turn to seat 0 (Yoann)
    const backTo0 = await c1.waitFor(m => m.type === 'game_state' && m.state.cur === 0 && m.state.phase === 'action', 4000);
    assert.strictEqual(backTo0.state.cur, 0);
    console.log('✓ Contest publicEvent + automatic AI Bot turn verified');

    // 6. Seamless reconnection test for Player 1 (Camille)
    const savedHandCount = backTo0.state.players[1].handCount;
    await c2.close();
    await c1.waitFor(m => m.type === 'game_state' && m.state.players[1].connected === false);

    const c2Re = await connectClient(wsUrl);
    c2Re.send({ type: 'join_room', code: j1.code, name: 'Camille', token: j2.token });
    const reJoined = await c2Re.waitFor(m => m.type === 'joined');
    assert.strictEqual(reJoined.room.mySeatId, 1);
    const reGame = await c2Re.waitFor(m => m.type === 'game_state');
    assert.strictEqual(reGame.state.players[1].connected, true);
    assert.strictEqual(reGame.state.players[1].hand.length, savedHandCount);
    console.log('✓ Mid-game disconnect & token reconnection verified');

    // 7. Play until round ends cleanly (verify round_over + hand reveal)
    c1.drain(); c2Re.drain();
    c1.send({ type: 'action', action: { type: 'emote', text: 'Test!' } });
    let state0 = (await c1.waitFor(m => m.type === 'game_state')).state;
    c2Re.drain();

    let safety = 0;
    while (state0.phase !== 'round_over' && state0.phase !== 'game_over' && safety < 120) {
      safety++;
      if (state0.cur === 2) {
        state0 = (await c1.waitFor(m => m.type === 'game_state' && (m.state.cur !== 2 || m.state.phase === 'round_over' || m.state.phase === 'game_over'))).state;
        continue;
      }
      const actor = state0.cur === 0 ? c1 : c2Re;
      const actorId = state0.cur;
      if (state0.phase === 'action') {
        c1.drain(); c2Re.drain();
        if (state0.topOpen) {
          actor.send({ type: 'action', action: { type: 'take_open' } });
        } else if (state0.deckCount >= 2) {
          actor.send({ type: 'action', action: { type: 'scan_start' } });
          await actor.waitFor(m => m.type === 'game_state' && m.state.pending?.type === 'scan_keep');
          actor.send({ type: 'action', action: { type: 'scan_keep', index: 0 } });
          await actor.waitFor(m => m.type === 'game_state' && m.state.pending?.type === 'scan_place');
          actor.send({ type: 'action', action: { type: 'scan_place', dest: 'open' } });
        } else if (state0.topSealed && !state0.blockedSealedThisTurn) {
          actor.send({ type: 'action', action: { type: 'take_sealed' } });
        } else {
          actor.send({ type: 'action', action: { type: 'pass_empty' } });
        }
        state0 = (await c1.waitFor(m => m.type === 'game_state' && (m.state.phase === 'post' || m.state.phase === 'round_over' || m.state.phase === 'game_over'))).state;
      }
      if (state0.phase === 'post') {
        c1.drain(); c2Re.drain();
        actor.send({ type: 'action', action: { type: 'end_turn' } });
        state0 = (await c1.waitFor(m => m.type === 'game_state' && (m.state.cur !== actorId || m.state.phase !== 'post'))).state;
      }
    }

    assert(state0.phase === 'round_over' || state0.phase === 'game_over', `Expected round_over/game_over, got ${state0.phase}`);
    assert(state0.lastRoundSummary && state0.lastRoundSummary.details.length === 3);
    assert(Array.isArray(state0.players[1].hand), 'All hands must be revealed at round_over');
    console.log(`✓ Full round played to completion (${safety} turns, summary verified)`);

    // 8. Next round transition
    if (state0.phase === 'round_over') {
      c1.send({ type: 'action', action: { type: 'next_round' } });
      const r2 = await c1.waitFor(m => m.type === 'game_state' && m.state.round === 2);
      assert.strictEqual(r2.state.round, 2);
      assert.strictEqual(r2.state.players[1].hand, null, 'Hands must be hidden again in round 2');
      console.log('✓ Round 2 transition & hand re-hiding verified');
    }

    await c1.close();
    await c2Re.close();

    // 9. 6-player Grand Convoi room test (2 humans + 4 AI)
    const a1 = await connectClient(wsUrl);
    const a2 = await connectClient(wsUrl);
    a1.send({
      type: 'create_room',
      name: 'Host6',
      opts: { maxPlayers: 6, activeExts: ['convoi', 'secteurs', 'contrebande', 'commandants'], fillWithAI: true, aiSpeed: 150 },
    });
    const aj1 = await a1.waitFor(m => m.type === 'joined');
    a2.send({ type: 'join_room', code: aj1.code, name: 'Guest6' });
    await a2.waitFor(m => m.type === 'joined');
    a1.send({ type: 'start_match' });
    const ag1 = await a1.waitFor(m => m.type === 'game_state');
    assert.strictEqual(ag1.state.np, 6);
    assert.strictEqual(ag1.state.target, 26);
    assert.strictEqual(ag1.state.players[2].bluff, 1);
    assert.strictEqual(ag1.state.players[4].bluff, 2);
    assert.strictEqual(ag1.state.players[5].bluff, 2);
    await a1.close();
    await a2.close();
    console.log('✓ 6-player Grand Convoi (regles.json round-1 tokens +1/+2) verified');

    // 10. Admin API: Auth, Licenses (generate/verify/revoke/cap), Extensions, Access & Rooms
    const unauth = await fetch(`${baseHttp}/api/admin/overview`);
    assert.strictEqual(unauth.status, 401);

    const badLogin = await fetch(`${baseHttp}/api/admin/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'wrong' }),
    });
    assert.strictEqual(badLogin.status, 401);

    const goodLogin = await fetch(`${baseHttp}/api/admin/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'secret-test-password' }),
    });
    assert.strictEqual(goodLogin.status, 200);
    const { token: adminToken } = await goodLogin.json();
    const authH = { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` };

    // Generate a FULL license with maxActivations = 1, verify once OK, twice REJECTED, then revoke
    const licCreate = await (await fetch(`${baseHttp}/api/admin/licenses`, {
      method: 'POST', headers: authH,
      body: JSON.stringify({ pack: 'FULL', count: 1, customId: 'PASS', label: 'VIP', maxActivations: 1 }),
    })).json();
    assert.strictEqual(licCreate.ok, true);
    const key = licCreate.created[0].key;
    assert(key.startsWith('ASTRO-FULL-PASS-'));

    const v1 = await (await fetch(`${baseHttp}/api/licenses/verify`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key }),
    })).json();
    assert.strictEqual(v1.valid, true);
    assert.strictEqual(v1.packs.length, 4);

    const v2 = await (await fetch(`${baseHttp}/api/licenses/verify`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key }),
    })).json();
    assert.strictEqual(v2.valid, false, 'Max activations cap must reject 2nd activation');

    await fetch(`${baseHttp}/api/admin/licenses/${encodeURIComponent(key)}`, {
      method: 'PATCH', headers: authH,
      body: JSON.stringify({ maxActivations: 0, status: 'revoked' }),
    });
    const v3 = await (await fetch(`${baseHttp}/api/licenses/verify`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key }),
    })).json();
    assert.strictEqual(v3.valid, false, 'Revoked license must be rejected');

    // Extensions policy (free & disabled)
    await fetch(`${baseHttp}/api/admin/extensions`, {
      method: 'PUT', headers: authH,
      body: JSON.stringify({ secteurs: 'free', contrebande: 'disabled', commandants: 'licensed', convoi: 'licensed' }),
    });
    const pubCfg = await (await fetch(`${baseHttp}/api/config`)).json();
    assert.strictEqual(pubCfg.extensions.secteurs, 'free');
    assert.strictEqual(pubCfg.extensions.contrebande, 'disabled');

    // Sécurité : une extension « licensed » exige une VRAIE licence vérifiée côté serveur
    await fetch(`${baseHttp}/api/admin/access`, {
      method: 'PUT', headers: authH, body: JSON.stringify({ strictLicenseRegistry: true }),
    });
    const cmdtLic = await (await fetch(`${baseHttp}/api/admin/licenses`, {
      method: 'POST', headers: authH, body: JSON.stringify({ pack: 'CMDT', count: 1, maxActivations: 1 }),
    })).json();
    const cmdtKey = cmdtLic.created[0].key;
    const forgedKey = generateLicenseKey('CMDT', 'ABCD'); // signature valide mais jamais émise par l'admin

    async function createWithKeys(licenseKeys) {
      const c = await connectClient(wsUrl);
      c.send({ type: 'create_room', name: 'LicTester', opts: { maxPlayers: 2, activeExts: ['commandants'], fillWithAI: true }, licenseKeys });
      const j = await c.waitFor(m => m.type === 'joined');
      await c.close();
      return j.room.opts.activeExts;
    }
    assert.deepStrictEqual(await createWithKeys(undefined), [], 'No key => licensed extension refused');
    assert.deepStrictEqual(await createWithKeys({ commandants: forgedKey }), [], 'Forged key (unregistered) refused in strict mode');
    assert.deepStrictEqual(await createWithKeys({ commandants: cmdtKey }), ['commandants'], 'Registered key accepted (even when activation cap reached)');
    assert.deepStrictEqual(await createWithKeys({ commandants: 'ASTRO-FULL-ZZZZ-ZZZZ' }), [], 'Invalid signature refused');
    await fetch(`${baseHttp}/api/admin/licenses/${encodeURIComponent(cmdtKey)}`, {
      method: 'PATCH', headers: authH, body: JSON.stringify({ status: 'revoked' }),
    });
    assert.deepStrictEqual(await createWithKeys({ commandants: cmdtKey }), [], 'Revoked key refused');

    // Admin creates a pre-configured room, player joins, admin announces & closes room
    const rmRes = await (await fetch(`${baseHttp}/api/admin/rooms`, {
      method: 'POST', headers: authH,
      body: JSON.stringify({ maxPlayers: 4, activeExts: ['secteurs', 'contrebande'], fillWithAI: true }),
    })).json();
    assert.strictEqual(rmRes.ok, true);
    // Disabled extension 'contrebande' must be stripped automatically
    assert.deepStrictEqual(rmRes.room.opts.activeExts, ['secteurs']);

    const pAdm = await connectClient(wsUrl);
    pAdm.send({ type: 'join_room', code: rmRes.room.code, name: 'TestGuest' });
    const pJoined = await pAdm.waitFor(m => m.type === 'joined');
    assert.strictEqual(pJoined.room.isHost, true, 'First player joining admin-created room becomes host');

    await fetch(`${baseHttp}/api/admin/rooms/${rmRes.room.code}/announce`, {
      method: 'POST', headers: authH,
      body: JSON.stringify({ message: 'Bienvenue au tournoi !' }),
    });
    const notice = await pAdm.waitFor(m => m.type === 'system_notice');
    assert.strictEqual(notice.message, 'Bienvenue au tournoi !');

    await fetch(`${baseHttp}/api/admin/rooms/${rmRes.room.code}`, { method: 'DELETE', headers: authH });
    const kicked = await pAdm.waitFor(m => m.type === 'kicked');
    assert(kicked.message.includes('administrateur'));

    // Access control: invite_only blocks WS without valid code, allows with valid code
    await fetch(`${baseHttp}/api/admin/invite-codes`, {
      method: 'POST', headers: authH,
      body: JSON.stringify({ code: 'BETA26', label: 'Beta', maxUses: 5 }),
    });
    await fetch(`${baseHttp}/api/admin/access`, {
      method: 'PUT', headers: authH,
      body: JSON.stringify({ mode: 'invite_only', bannedNames: ['BadBot'] }),
    });

    pAdm.send({ type: 'create_room', name: 'NoInvite' });
    const denied = await pAdm.waitFor(m => m.type === 'error' && m.code === 'ACCESS_DENIED');
    assert(denied.message.includes('invitation'));

    pAdm.send({ type: 'create_room', name: 'BadBot', inviteCode: 'BETA26' });
    const bannedErr = await pAdm.waitFor(m => m.type === 'error' && m.code === 'ACCESS_DENIED');
    assert(bannedErr.message.includes('pseudo'));

    pAdm.send({ type: 'create_room', name: 'GoodPilot', inviteCode: 'BETA26' });
    const allowed = await pAdm.waitFor(m => m.type === 'joined');
    assert.strictEqual(allowed.code.length, 4);

    await pAdm.close();
    console.log('✓ Admin Console API (auth, licenses, revocations, extensions, invite-only, bans & rooms) verified');

    // 10b. Waitlist / Pre-order API + Admin management
    const badWl = await fetch(`${baseHttp}/api/waitlist`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'not-an-email', edition: 'integrale' }),
    });
    assert.strictEqual(badWl.status, 400);

    const okWl = await (await fetch(`${baseHttp}/api/waitlist`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'Alex@Exemple.CH', name: 'Alex', quantity: 2, edition: 'integrale', note: 'Genève', lang: 'fr' }),
    })).json();
    assert.strictEqual(okWl.ok, true);
    assert.strictEqual(okWl.updated, false);
    assert.strictEqual(okWl.entry.email, 'alex@exemple.ch');
    assert.strictEqual(okWl.entry.quantity, 2);

    const dupWl = await (await fetch(`${baseHttp}/api/waitlist`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'alex@exemple.ch', quantity: 3, edition: 'pro' }),
    })).json();
    assert.strictEqual(dupWl.ok, true);
    assert.strictEqual(dupWl.updated, true);
    assert.strictEqual(dupWl.entry.id, okWl.entry.id);
    assert.strictEqual(dupWl.entry.quantity, 3);
    assert.strictEqual(dupWl.entry.edition, 'pro');

    const ovWl = await (await fetch(`${baseHttp}/api/admin/overview`, { headers: authH })).json();
    assert.strictEqual(ovWl.stats.waitlistCount, 1);
    assert.strictEqual(ovWl.waitlist.length, 1);
    assert.strictEqual(ovWl.waitlist[0].email, 'alex@exemple.ch');

    const delWl = await (await fetch(`${baseHttp}/api/admin/waitlist/${encodeURIComponent(okWl.entry.id)}`, {
      method: 'DELETE', headers: authH,
    })).json();
    assert.strictEqual(delWl.ok, true);
    const ovWlAfter = await (await fetch(`${baseHttp}/api/admin/overview`, { headers: authH })).json();
    assert.strictEqual(ovWlAfter.stats.waitlistCount, 0);
    console.log('✓ Pre-order waitlist API (validation, dedup, admin listing & delete) verified');

    // 10c. v0.8 Rules unit tests: ±2 truth reward, Propulseur free dump, Sonde peekSealed, Abordage hijack + Telemetry API
    {
      const g = new AstroBluffGame([
        { name: 'Alice', isBot: false },
        { name: 'Bob', isBot: false },
      ], { activeExts: [], planetChoice: 'aurore_first' });

      // Test ±2: Alice dumps a real Colon claiming 'Colon', Bob inspects -> Alice gets +2 (not +1!), Bob -2
      g.players[0].hand = [
        { id: 901, fam: 'Colon', flavor: 'Test' },
        { id: 902, fam: 'Propulseur', flavor: 'Test' },
        { id: 903, fam: 'Propulseur', flavor: 'Test' },
        { id: 904, fam: 'Avarie', flavor: 'Test' },
      ];
      g.cur = 0; g.phase = 'action';
      assert.strictEqual(g.applyAction(0, { type: 'dump', cardId: 901, annLab: 'Colon' }).ok, true);
      assert.strictEqual(g.applyAction(0, { type: 'end_turn' }).ok, true);
      const cRes = g.applyAction(1, { type: 'contest' });
      assert.strictEqual(cRes.ok, true);
      assert.strictEqual(cRes.publicEvent.outcome, 'true');
      assert.strictEqual(g.players[0].bluff, 2, 'v0.8: truthful claim surviving Inspect! must grant +2');
      assert.strictEqual(g.players[1].bluff, -2);

      // Test Propulseur v0.8 (free express jettison with claim)
      g.cur = 0; g.phase = 'post';
      assert.strictEqual(g.applyAction(0, { type: 'play_duo', fam: 'Propulseur' }).ok, true);
      assert.strictEqual(g.pending.type, 'propulseur_dump');
      assert.strictEqual(g.applyAction(0, { type: 'propulseur_dump', cardId: 904, annLab: 'Minerai' }).ok, true);
      assert.strictEqual(g.pending, null);
      assert.strictEqual(g.sasSealed[g.sasSealed.length - 1].annLab, 'Minerai');
      assert.strictEqual(g.sasSealed[g.sasSealed.length - 1].annBy, 0);

      // Test Sonde v0.8 (peekSealed secret intel + top-2 deck, NEVER leaked to opponent)
      g.players[1].hand = [
        { id: 910, fam: 'Sonde', flavor: 'Test' },
        { id: 911, fam: 'Sonde', flavor: 'Test' },
        { id: 912, fam: 'Abordage', flavor: 'Test' },
        { id: 913, fam: 'Abordage', flavor: 'Test' },
      ];
      g.cur = 1; g.phase = 'post';
      assert.strictEqual(g.applyAction(1, { type: 'play_duo', fam: 'Sonde' }).ok, true);
      const projSelf = g.projectStateFor(1);
      const projOther = g.projectStateFor(0);
      assert.strictEqual(projSelf.pending.type, 'sonde_pick');
      assert.strictEqual(projSelf.pending.cards.length, 2);
      assert.strictEqual(projSelf.pending.peekSealed.card.fam, 'Avarie');
      assert.strictEqual(projOther.pending, null, 'Anti-cheat: opponent must NEVER see Sonde peekSealed');
      assert.strictEqual(g.applyAction(1, { type: 'sonde_pick', index: 0 }).ok, true);

      // Test Abordage v0.8 (hijack Sealed Airlock claim & become claimer)
      assert.strictEqual(g.applyAction(1, { type: 'play_duo', fam: 'Abordage' }).ok, true);
      assert.strictEqual(g.pending.type, 'abordage_hijack');
      assert.strictEqual(g.pending.card.fam, 'Avarie');
      assert.strictEqual(g.applyAction(1, { type: 'abordage_hijack', annLab: 'Habitat' }).ok, true);
      const topAfter = g.sasSealed[g.sasSealed.length - 1];
      assert.strictEqual(topAfter.annLab, 'Habitat');
      assert.strictEqual(topAfter.annBy, 1, 'v0.8: Abordage hijacker must become the new claimer');
    }

    // Playtest Telemetry recorded from earlier match & resettable via Admin API
    assert(ovWlAfter.telemetry && ovWlAfter.telemetry.rounds >= 1, 'Telemetry must record played rounds');
    assert(ovWlAfter.telemetry.sealedPlaced >= 1, 'Telemetry must record sealed cards');
    assert(ovWlAfter.telemetry.contests >= 1, 'Telemetry must record contests');
    const rstTel = await (await fetch(`${baseHttp}/api/admin/telemetry/reset`, { method: 'POST', headers: authH })).json();
    assert.strictEqual(rstTel.ok, true);
    assert.strictEqual(rstTel.telemetry.rounds, 0);
    console.log('✓ v0.8 Rules (±2 truth, Propulseur dump, Sonde spy, Abordage hijack) & Playtest Telemetry verified');

    // 10d. Télémétrie : actions des bots exclues des compteurs humains + victoires par siège
    {
      const osMod = require('os');
      const pathMod = require('path');
      const adm = new AdminManager({ dataFile: pathMod.join(osMod.tmpdir(), `astrobluff-tel-${process.pid}-${Date.now()}.json`), adminPassword: 'test-password-123' });
      adm.resetTelemetry();
      adm.recordTelemetry('sealed_placed', { isBot: true, isLie: true });
      adm.recordTelemetry('sealed_placed', { isBot: false, isLie: false });
      adm.recordTelemetry('contest', { isBot: true, outcome: 'false' });
      const t0 = adm.store.telemetry;
      assert.strictEqual(t0.sealedPlaced, 1, 'Seules les poses humaines comptent à la racine');
      assert.strictEqual(t0.liesPlaced, 0);
      assert.strictEqual(t0.bots.sealedPlaced, 1);
      assert.strictEqual(t0.contests, 0);
      assert.strictEqual(t0.bots.contests, 1);
      // Partie 100 % bots : aucune manche ni action humaine, mais une victoire par siège enregistrée
      const gb = new AstroBluffGame([0, 1, 2].map(i => ({ name: 'Bot' + i, isBot: true })), { onTelemetry: (k, d) => adm.recordTelemetry(k, d) });
      let guard = 0;
      while (gb.phase !== 'game_over' && guard++ < 4000) {
        if (gb.phase === 'round_over') { gb.startRound(); continue; }
        gb.runBotTurn();
      }
      const t1 = adm.store.telemetry;
      assert.strictEqual(gb.phase, 'game_over');
      assert.strictEqual(t1.rounds, 0, 'Les manches sans humain sont ignorées');
      assert(t1.roundsAllBots >= 1);
      assert(t1.bots.sealedPlaced >= 1);
      assert.strictEqual(t1.games['3'].games, 1);
      assert.strictEqual(t1.games['3'].gamesAllHuman, 0);
      assert.strictEqual(t1.games['3'].seatWins.reduce((a, b) => a + (b || 0), 0), 1);
      // Compensation de départ lue dans regles.json (4 j : J3 +1, J4 +2)
      const g4 = new AstroBluffGame([0, 1, 2, 3].map(i => ({ name: 'B' + i, isBot: true })), {});
      assert.deepStrictEqual(g4.players.map(p => p.bluff), require('../regles.json').playersConfig['4'].round1Comp);
      console.log('✓ Telemetry excludes bots (humans-only counters, seat wins per player count) & regles.json round-1 tokens verified');
    }

    // 11. Durcissement sécurité : anti brute-force (x-forwarded-for falsifié ignoré), limiteur public, mot de passe prod
    let lockedOut = false;
    for (let i = 0; i < 14 && !lockedOut; i++) {
      const r = await fetch(`${baseHttp}/api/admin/login`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': `10.0.0.${i + 1}` },
        body: JSON.stringify({ password: `guess-${i}` }),
      });
      const j = await r.json();
      if (String(j.error || '').includes('Trop de tentatives')) lockedOut = true;
    }
    assert.strictEqual(lockedOut, true, 'Spoofed X-Forwarded-For must NOT bypass the brute-force lockout');

    let limited = false;
    for (let i = 0; i < 40 && !limited; i++) {
      const r = await fetch(`${baseHttp}/api/licenses/verify`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: 'ASTRO-SEC1-AAAA-AAAA' }),
      });
      if (r.status === 429) limited = true;
    }
    assert.strictEqual(limited, true, 'Public license verification must be rate-limited');

    const prevEnv = { NODE_ENV: process.env.NODE_ENV, ADMIN_PASSWORD: process.env.ADMIN_PASSWORD };
    try {
      process.env.NODE_ENV = 'production';
      delete process.env.ADMIN_PASSWORD;
      assert.throws(() => new AdminManager({ dataFile: '/tmp/ab-prod-test.json' }), /ADMIN_PASSWORD/, 'Production must refuse the default password');
      assert.throws(() => new AdminManager({ dataFile: '/tmp/ab-prod-test.json', adminPassword: 'short' }), /10 caract/, 'Production must refuse a short password');
      const prodOk = new AdminManager({ dataFile: '/tmp/ab-prod-test-ok.json', adminPassword: 'un-mot-de-passe-solide' });
      assert.strictEqual(prodOk.store.access.strictLicenseRegistry, true, 'Strict license registry is the production default');
    } finally {
      for (const k of Object.keys(prevEnv)) { if (prevEnv[k] === undefined) delete process.env[k]; else process.env[k] = prevEnv[k]; }
      try { fs.unlinkSync('/tmp/ab-prod-test-ok.json'); } catch (_) {}
    }
    console.log('✓ Security hardening (brute-force lockout, public rate-limits, server-side license enforcement, production password) verified');

    console.log('\n🎉 ALL MULTIPLAYER & ADMIN TESTS PASSED!');
  } finally {
    await new Promise(res => srv.close(res));
    try { fs.unlinkSync(tmpStore); } catch (_) {}
  }
}

runTests().catch((err) => {
  console.error('❌ TEST FAILED:', err);
  process.exit(1);
});
