// RPGx Lab: quests (Lab only so far). Owner, round 6: "Let's add a quest, one of the NPCs in the
// camp gives it to you. Reward is a warhammer."
//
// Quests and their givers are data (tools/asset_gen/quests_data.py → combat_data.json). A quest
// moves through four stages: 'offered' (the giver shows !), 'active' (you are on it), 'ready' (the
// goal is met: go back, the giver shows ?) and 'done'. Goals: defeat N of a creature species (wild
// creatures), of an enemy id or of any bandit of a faction; reach a place; clear a dungeon (bring
// down its boss). Round 8: quest chains (tools/asset_gen/questlines_data.py, questgen.py): a quest
// may need others done first (`requires`); a giver offers the first one you can take.
// 2026-10-26 (owner: "go from one to the other rather than aimlessly wandering"): the main story
// (tools/asset_gen/story_data.py, `main`) comes first wherever it is on offer; a "talk" step sends you
// on to someone else: it is done as soon as you take it and handed in to them (`turn_in`).
// Round 18 (owner, 2026-11-01: "make a bunch more Quests around the map ' find me this item', 'bring back some guy
// to a camp'"): three more goals. 'find': pick up something lying at a spot out in the land (the world index's
// quest_spots); 'bring': have N of an item in your bag (wood, ore, pelts...), given over when you hand in;
// 'escort': someone waits at a spot; talk to them and they follow you; bring them to a place.
// Round 19 (owner, 2026-11-02: "make secondary quests be available in every town"): a quest with `repeat` (s) is a
// bounty: handed in, it is on offer again `repeat` seconds of play later (tick()).
// Round 24: the arena is a quest (goal 'arena'), on offer again a while after you hand it in (`repeat`); its reward grows
// with your level (`reward.per_level`).
// Round 32 (owner, 2026-12-01: "add a bunch of social type quests where you try to convince someone to do something and
// depending on your answers gain or lose morale"): goal 'persuade': talk `goal.target` round (the page runs the three
// rounds of answers, q.persuade); settle() records how it went ('bad', 'neutral', 'good'). The outcome the giver wanted
// (`persuade.pays`) sends you back to them for the reward; the others end the quest there and then (the page pays what
// they bring: a gift, a bribe, a little experience).
// Round 36 (round 28's plan: "Fewer 'defeat 10' quests ... New kinds of quest: defend a camp from waves; hold a point;
// chase a thief; a timed rescue"): goals 'defend' (count: the waves), 'hold' (count: seconds held), 'chase' and 'rescue'
// (count 1), each at its quest spot (goal.spot). The page runs them (trials.js has their rules) and tells the log how
// far along it is: progressTo(id, n); a try that failed (you left, fell, or the time ran out) starts again: restart(id).
// A loaded game starts an unfinished one afresh.
// The log is kept in the save slot (save()/load()).
// No rendering here: run `node tools/web_preview/test_quests.js`.
(function (root) {
  'use strict';
  const C = root.RPGxCombat || require('./combat.js');
  const DATA = C.DATA;
  const QUESTS = DATA.quests || {};
  const GIVERS = DATA.quest_givers || {};
  const STAGES = ['offered', 'active', 'ready', 'done'];
  const TASKS = ['defend', 'hold', 'chase', 'rescue'];       // (round 36)

  // (round 25: who gives which quests, and who each is handed in to, worked out once: questOf() runs for every giver in
  // sight every frame, and there are hundreds of quests)
  const BY_GIVER = new Map(), BY_HANDIN = new Map(), BY_TARGET = new Map();
  for (const id of Object.keys(QUESTS)) {
    if (QUESTS[id].goal.kind === 'persuade') { const t = QUESTS[id].goal.target; if (!BY_TARGET.has(t)) BY_TARGET.set(t, []); BY_TARGET.get(t).push(id); }
    const g = QUESTS[id].giver, h = QUESTS[id].turn_in || g;
    if (!BY_GIVER.has(g)) BY_GIVER.set(g, []);
    BY_GIVER.get(g).push(id);
    if (!BY_HANDIN.has(h)) BY_HANDIN.set(h, []);
    BY_HANDIN.get(h).push(id);
  }
  // What a fallen fighter counts as: a creature's species, or an enemy's id.
  const kindOf = (c) => (c.wild ? c.wild.species : c.id);

  class QuestLog {
    constructor() {
      this.state = {};          // quest id -> {stage, count}
      this.path = null;         // (round 23) your path ('melee', 'ranged', 'magic') and level, for path and level quests
      this.level = 1;
      this.events = [];         // {type: 'quest', what: 'accepted'|'declined'|'progress'|'ready'|'done', id, count?}
    }

    stage(id) { return (this.state[id] && this.state[id].stage) || 'offered'; }
    count(id) { return (this.state[id] && this.state[id].count) || 0; }

    // True when every quest this one needs is done (and a bounty is not still waiting to come back).
    open(id) {
      const st = this.state[id];
      if (st && st.wait > 0) return false;
      // (round 23: a path's own quest line is only for that path; some lines wait for a level: the page keeps
      // this.path and this.level up to date)
      const q = QUESTS[id];
      if (q.path && this.path && q.path !== this.path) return false;
      if (q.min_level && this.level < q.min_level) return false;
      return (QUESTS[id].requires || []).every((r) => this.stage(r) === 'done');
    }
    // (round 19) time passes: bounties come back
    tick(dt) { for (const st of Object.values(this.state)) if (st.wait > 0) st.wait = Math.max(0, st.wait - dt); }
    times(id) { return (this.state[id] && this.state[id].times) || 0; }

    // Who you hand a quest in to: its giver, or for a "talk" step the person it sends you to.
    static handInTo(id) { return QUESTS[id].turn_in || QUESTS[id].giver; }

    // The quest a giver talks about: one to hand in to them, else one on offer (the main story's
    // first), else one you are on (the story's first), else the last one done.
    questOf(giver) {
      const talk = this.persuading(giver);                 // (round 32: someone you are to talk round)
      if (talk) return talk;
      const mine = BY_GIVER.get(giver) || [];
      const main = (q) => !!QUESTS[q].main, own = (q) => !QUESTS[q].repeat;
      const offered = mine.filter((q) => this.stage(q) === 'offered' && this.open(q));
      const active = mine.filter((q) => this.stage(q) === 'active');
      // (round 19: their own work before their bounties, which are always there)
      return (BY_HANDIN.get(giver) || []).find((q) => this.stage(q) === 'ready') ||
        offered.find(main) || offered.find(own) || active.find(main) || active.find(own) || offered[0] || active[0] ||
        mine.filter((q) => this.stage(q) === 'done').pop() ||
        mine.find((q) => QUESTS[q].repeat && this.stage(q) === 'offered') || null;      // (round 24: a bounty or the arena resting)
    }
    // (round 19) everything else this giver has on offer now, besides `but` (the dialog lists them)
    alsoOffered(giver, but) {
      return (BY_GIVER.get(giver) || []).filter((q) => q !== but && this.stage(q) === 'offered' && this.open(q));
    }
    // (round 19) 'bounty' when the ! over a giver is for a bounty (drawn in another colour)
    // (round 26, owner: "class specific quests and story quest need better highloght like a sparkle or star behind the
    // questionmark"): 'story' for the main story (and the opening that leads into it), 'path' for your path's own line,
    // 'bounty' for a bounty on offer, '' for the rest
    markerKind(giver) {
      const id = this.questOf(giver);
      if (!id) return '';
      const q = QUESTS[id];
      if (q.repeat && this.stage(id) === 'offered') return 'bounty';
      if (q.main || q.opening) return 'story';
      if (q.path) return 'path';
      return '';
    }
    // Round 32: the persuasion quest you are on that sends you to talk `who` round (null if none).
    persuading(who) { return (BY_TARGET.get(who) || []).find((q) => this.stage(q) === 'active') || null; }
    static persuadeTargets() { return [...BY_TARGET.keys()]; }
    // How a persuasion went ('bad', 'neutral', 'good'; null before you talked).
    outcome(id) { return (this.state[id] && this.state[id].outcome) || null; }
    // Settle a persuasion: 'ready' (go back to the giver) when it went the giver's way, else 'done' there and then.
    settle(id, outcome) {
      const q = QUESTS[id];
      if (!q || q.goal.kind !== 'persuade' || this.stage(id) !== 'active' || !['bad', 'neutral', 'good'].includes(outcome)) return null;
      this.state[id].outcome = outcome;
      this.state[id].count = 1;
      if (outcome === q.persuade.pays) {
        this.state[id].stage = 'ready';
        this.events.push({ type: 'quest', what: 'ready', id });
        return 'ready';
      }
      this.state[id].stage = 'done';
      this.events.push({ type: 'quest', what: 'done', id, outcome });
      return 'done';
    }

    // Over the giver's head: '!' a quest to give, '?' come back for the reward, '…' on it, '' nothing.
    marker(giver) {
      const id = this.questOf(giver);
      if (!id) return '';
      const st = this.stage(id);
      if (st === 'active' && QUESTS[id].goal.kind === 'persuade' && QUESTS[id].goal.target === giver) return '?';   // (round 32: talk to me)
      if (st === 'ready' && QuestLog.handInTo(id) !== giver) return '';
      if (st === 'offered' && !this.open(id)) return '';                  // (round 24: resting, not on offer yet)
      return { offered: '!', active: '…', ready: '?', done: '' }[st];
    }

    accept(id, inv = null) {
      if (!QUESTS[id] || this.stage(id) !== 'offered' || !this.open(id)) return false;
      this.state[id] = { stage: 'active', count: 0 };
      if (inv && QUESTS[id].goal.kind === 'bring') { this.events.push({ type: 'quest', what: 'accepted', id }); this.onBag(inv); return true; }
      this.events.push({ type: 'quest', what: 'accepted', id });
      if (QUESTS[id].goal.kind === 'talk') this._step(id, QUESTS[id]);     // go and talk to them: done on the spot
      return true;
    }

    // The main story's next step after `id` (for following the story on), or null.
    nextMain(id) {
      const q = QUESTS[id];
      if (!q || !q.main) return null;
      return Object.keys(QUESTS).find((n) => QUESTS[n].main && (QUESTS[n].requires || []).includes(id)) || null;
    }
    // The main story step you are at: one on offer, on, or to hand in (null when it's all done).
    currentMain() {
      return Object.keys(QUESTS).find((q) => QUESTS[q].main && this.stage(q) !== 'done' && this.open(q)) || null;
    }
    decline(id) {
      if (QUESTS[id] && this.stage(id) === 'offered') this.events.push({ type: 'quest', what: 'declined', id });
    }

    // A creature or enemy fell: count it for every quest that wants it (its species or id, or any
    // bandit of the faction the quest names).
    onDefeat(combatant) {
      if (!combatant || combatant.isPlayer) return;
      const kind = kindOf(combatant), group = combatant.profile && combatant.profile.group;
      for (const [id, q] of Object.entries(QUESTS)) {
        if (this.stage(id) !== 'active' || q.goal.kind !== 'defeat') continue;
        if (q.goal.faction ? q.goal.faction !== group : q.goal.species !== kind) continue;
        // (round 42: the last one is whoever leads them, `goal.leader`: the page sends them out and marks them)
        if (q.goal.leader && this.count(id) >= q.goal.count - 1 && combatant.questLeader !== id) continue;
        this._step(id, q);
      }
    }
    // Round 23: a quest's own boss fell (world.js WorldBosses, a spot with `quest`): "slay" quests that want it are met.
    onSlay(bossId) {
      for (const [id, q] of Object.entries(QUESTS)) {
        if (this.stage(id) === 'active' && q.goal.kind === 'slay' && q.goal.boss === bossId) this._step(id, q);
      }
    }
    // You came to a place (world.js Atlas): quests that want you there are met.
    onReach(placeId) {
      for (const [id, q] of Object.entries(QUESTS)) {
        if (this.stage(id) === 'active' && q.goal.kind === 'reach' && q.goal.place === placeId && !q.goal.clues) this._step(id, q);
      }
    }
    // Round 42: a place with things to look at (goal.clues): you looked at the kth (each counts once). clues(id): those seen.
    clues(id) { return (this.state[id] && this.state[id].clues) || []; }
    onClue(id, k) {
      const q = QUESTS[id], st = this.state[id];
      if (!q || !q.goal.clues || !q.goal.clues[k] || this.stage(id) !== 'active' || this.clues(id).includes(k)) return false;
      st.clues = this.clues(id).concat(k);
      this._step(id, q);
      return true;
    }
    // Round 42: how you took the job: 'more' (they pay more) or 'free' (they keep their coins): DATA.deals
    deal(id, how) { if (this.state[id] && DATA.deals && DATA.deals[how]) this.state[id].deal = how; }
    // A dungeon's boss fell.
    onClear(dungeonId) {
      for (const [id, q] of Object.entries(QUESTS)) {
        if (this.stage(id) === 'active' && q.goal.kind === 'clear' && q.goal.dungeon === dungeonId) this._step(id, q);
      }
    }
    // (round 18) you picked up what a 'find' quest wants
    onFind(id) {
      const q = QUESTS[id];
      if (q && this.stage(id) === 'active' && q.goal.kind === 'find') this._step(id, q);
    }
    // (round 18) an 'escort': you spoke to them and they follow you; they reached the place
    following(id) { return !!(this.state[id] && this.state[id].following); }
    meet(id) {
      const q = QUESTS[id];
      if (!q || this.stage(id) !== 'active' || q.goal.kind !== 'escort' || this.following(id)) return false;
      this.state[id].following = true;
      this.events.push({ type: 'quest', what: 'follow', id });
      return true;
    }
    arrive(id) {
      const q = QUESTS[id];
      if (q && this.stage(id) === 'active' && q.goal.kind === 'escort' && this.following(id)) this._step(id, q);
    }
    // (round 18) a 'bring' quest counts what is in your bag (and goes back to "on it" if you sell some)
    onBag(inv) {
      for (const [id, q] of Object.entries(QUESTS)) {
        if (q.goal.kind !== 'bring') continue;
        const st = this.state[id];
        if (!st || (st.stage !== 'active' && st.stage !== 'ready')) continue;
        const have = Math.min(q.goal.count, inv.count(q.goal.item));
        if (have === st.count) continue;
        const was = st.stage;
        st.count = have;
        st.stage = have >= q.goal.count ? 'ready' : 'active';
        if (st.stage === 'ready' && was !== 'ready') this.events.push({ type: 'quest', what: 'ready', id, count: have });
        else if (st.stage === 'active') this.events.push({ type: 'quest', what: 'progress', id, count: have });
      }
    }
    _step(id, q) {
      const st = this.state[id];
      st.count = Math.min(q.goal.count, st.count + 1);
      if (st.count >= q.goal.count) { st.stage = 'ready'; this.events.push({ type: 'quest', what: 'ready', id, count: st.count }); }
      else this.events.push({ type: 'quest', what: 'progress', id, count: st.count });
    }

    // Round 20 (the path is chosen at the start now): a plain weapon in a quest's reward that your path can't use comes
    // as your path's weapon nearest it in price (its rarity and bonuses kept); named weapons and everything else as they are.
    // `inv`: anything with `cls` and `allowed(id)` (inventory.js). The reward's items, as you would get them.
    rewardItems(id, inv) {
      const q = QUESTS[id];
      if (!q) return [];
      const classes = (DATA.talents && DATA.talents.classes) || {}, P = inv && inv.cls && classes[inv.cls];
      return q.reward.items.map((x) => {
        const wid = typeof x === 'string' ? x : x.id, it = DATA.items[wid];
        if (!P || !it || it.kind !== 'weapon' || (typeof x === 'object' && x.leg) || inv.allowed(wid)) return x;
        const swap = P.weapons.filter((w) => DATA.items[w]).sort((a, b) => Math.abs(DATA.items[a].price - it.price) - Math.abs(DATA.items[b].price - it.price))[0];
        return !swap ? x : typeof x === 'string' ? swap : Object.assign({}, x, { id: swap });
      });
    }

    // Hand in a finished quest: the reward goes into `inv` (inventory.js) and its experience to
    // `progress` (progression.js, optional). 'ok', 'full' or 'not_ready'. A reward item is an id or
    // {id, r, s} for a green or blue piece.
    handIn(id, inv, progress) {
      const q = QUESTS[id];
      if (!q || this.stage(id) !== 'ready') return 'not_ready';
      if (q.goal.kind === 'bring' && inv.count(q.goal.item) < q.goal.count) { this.onBag(inv); return 'not_ready'; }
      if (!(inv.fits ? inv.fits(q.reward.items) : inv.bag.length + q.reward.items.length <= DATA.bag_size)) return 'full';   // (round 21b: each in its own bag)
      if (q.goal.kind === 'bring') inv.remove(q.goal.item, q.goal.count);        // (round 18: what you brought is theirs now)
      for (const item of this.rewardItems(id, inv)) inv.add(item, 1);
      const R = this.reward(id);
      inv.coins += R.coins;
      if (progress && R.xp) progress.gain(R.xp);
      if (q.repeat) {                                   // (round 19: a bounty: on offer again in a while)
        this.state[id] = { stage: 'offered', count: 0, wait: q.repeat, times: this.times(id) + 1 };
        this.events.push({ type: 'quest', what: 'done', id });
        return 'ok';
      }
      this.state[id].stage = 'done';
      this.events.push({ type: 'quest', what: 'done', id });
      return 'ok';
    }

    // Round 24: the coins and experience a quest pays now; a reward with `per_level` grows with your level (the arena).
    reward(id) {
      const r = QUESTS[id].reward || {}, k = r.per_level || null, L = this.level || 1;
      const how = this.state[id] && this.state[id].deal, pay = how && DATA.deals && DATA.deals[how] ? 1 + DATA.deals[how].coins : 1;       // (round 42)
      return { coins: Math.round(((r.coins || 0) + (k ? (k.coins || 0) * L : 0)) * pay), xp: Math.round((r.xp || 0) + (k ? (k.xp || 0) * L : 0)) };
    }
    // Round 24 (owner: "make the arena a quest with a cooldown"): the arena's last wave fell.
    onArena() {
      for (const [id, q] of Object.entries(QUESTS)) if (this.stage(id) === 'active' && q.goal.kind === 'arena') this._step(id, q);
    }
    // Round 36: a defend / hold / chase / rescue quest is `n` along (waves held off, seconds held, 1 when caught or freed).
    // `quiet`: no 'progress' event (holding counts every second).
    progressTo(id, n, quiet = false) {
      const q = QUESTS[id], st = this.state[id];
      if (!q || !TASKS.includes(q.goal.kind) || this.stage(id) !== 'active') return false;
      const v = Math.max(0, Math.min(q.goal.count, Math.floor(n)));
      if (v === st.count) return false;
      st.count = v;
      if (v >= q.goal.count) { st.stage = 'ready'; this.events.push({ type: 'quest', what: 'ready', id, count: v }); }
      else if (!quiet) this.events.push({ type: 'quest', what: 'progress', id, count: v });
      return true;
    }
    // Round 36: the try failed (you left, fell, the clock ran out): back to the start, still on it.
    restart(id) {
      const q = QUESTS[id];
      if (!q || !TASKS.includes(q.goal.kind) || this.stage(id) !== 'active') return false;
      this.state[id].count = 0;
      return true;
    }
    static isTask(id) { return !!QUESTS[id] && TASKS.includes(QUESTS[id].goal.kind); }
    // Seconds until a bounty (or the arena) is on offer again (0: it is).
    waitOf(id) { return (this.state[id] && this.state[id].wait) || 0; }

    // What the giver says at a stage ('offer', 'accepted', 'active', 'ready', 'full', 'done', …).
    say(id, key) {
      const q = QUESTS[id], total = q.goal.count, count = this.count(id);
      return (q.talk[key] || '').replace(/\{left\}/g, String(total - count)).replace(/\{count\}/g, String(count)).replace(/\{total\}/g, String(total))
        .replace(/^(\d)/, (d) => ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'][+d]);
    }

    // For the tracker under your health: quests you are on, with their progress.
    tracked() {
      const out = [];
      for (const [id, q] of Object.entries(QUESTS)) {
        const st = this.stage(id);
        if (st !== 'active' && st !== 'ready') continue;
        const persuade = q.goal.kind === 'persuade' && st === 'active';       // (round 32: go and talk them round)
        const to = persuade ? q.goal.target : QuestLog.handInTo(id);
        const label = q.goal.kind === 'escort' && this.following(id) && q.goal.label_follow ? q.goal.label_follow : q.goal.label;
        out.push({ id, name: q.name, ready: st === 'ready', count: this.count(id), total: q.goal.count, label,
          giver: GIVERS[to] ? GIVERS[to].name : '', back: to === q.giver, main: !!q.main, kind: persuade ? 'talk' : q.goal.kind,
          chain: q.line_name ? `${q.line_name} ${q.step} / ${q.of}` : '' });
      }
      return out.sort((a, b) => (b.main ? 1 : 0) - (a.main ? 1 : 0));
    }

    save() { return JSON.parse(JSON.stringify(this.state)); }

    static load(saved) {
      const log = new QuestLog();
      if (!saved || typeof saved !== 'object') return log;
      for (const [id, st] of Object.entries(saved)) {
        if (QUESTS[id] && st && QUESTS[id].repeat && st.stage === 'offered') {       // (round 19: a bounty waiting to come back)
          log.state[id] = { stage: 'offered', count: 0, wait: Math.max(0, Math.min(QUESTS[id].repeat, Number(st.wait) || 0)), times: Math.max(0, Math.floor(Number(st.times) || 0)) };
          continue;
        }
        if (!QUESTS[id] || !st || STAGES.indexOf(st.stage) < 1) continue;
        const total = QUESTS[id].goal.count;
        log.state[id] = { stage: st.stage, count: Math.max(0, Math.min(total, Math.floor(Number(st.count) || 0))) };
        if (st.following && QUESTS[id].goal.kind === 'escort') log.state[id].following = true;       // (round 18)
        if (st.deal && DATA.deals && DATA.deals[st.deal]) log.state[id].deal = st.deal;               // (round 42)
        if (QUESTS[id].goal.clues) {
          const seen = Array.isArray(st.clues) ? [...new Set(st.clues)].filter((k) => QUESTS[id].goal.clues[k]) : [];
          log.state[id].clues = seen;
          if (st.stage === 'active') log.state[id].count = seen.length;
        }
        if (st.times) log.state[id].times = Math.max(0, Math.floor(Number(st.times) || 0));          // (round 19)
        if (['bad', 'neutral', 'good'].includes(st.outcome)) log.state[id].outcome = st.outcome;     // (round 32)
        if (st.stage === 'active' && TASKS.includes(QUESTS[id].goal.kind)) log.state[id].count = 0;          // (round 36: a fresh try)
        if (st.stage === 'active' && log.state[id].count >= total && QUESTS[id].goal.kind !== 'persuade') log.state[id].stage = 'ready';
      }
      return log;
    }
  }

  const api = { QuestLog, QUESTS, GIVERS, TASKS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RPGxQuests = api;
})(typeof window !== 'undefined' ? window : globalThis);
