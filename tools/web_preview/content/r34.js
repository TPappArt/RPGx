// Round 34 (owner, 2026-12-05: "meat is in the other bag. cooking stacks to 5 x. drop rate decreases as materials drop.
// mats drop from less of the monsters that you kill not all of them. Mostly white level weapons, then a lot less for
// each level. put a drop chance on every item and when you pick roll a dice for each type [legendary 1%, do a roll if not
// epic 10%, do a roll blue 35% etc]"; asked, the owner chose "Mostly white" odds and "Eating the same meal again adds to
// its effect, up to 5 times"): the data, in combat_data.json.
//
//   items[*].bag       'mats' for what you cook (raw meat, grain, cabbages): it goes in the materials bag
//   items[*].food.per  what one meal adds to its effect (up to food_stack meals of the same kind; eating it again
//                      adds one and starts its 10 minutes again; another food replaces it)
//   rarity_roll        a piece of gear's colour, a die rolled for each colour from the top: Legendary, if not Epic, if
//                      not blue, if not green, else white (grey, "Common"); colours its level may not have are not
//                      rolled (rarity_gate: blue 6, Epic and Legendary 20); a boss's pieces are blue at the least
//   drop_rate.mats_kill  how many fallen foes drop materials and meat at all (the rest drop none)
// Safe to run again.   node tools/web_preview/content/r34.js
'use strict';
const fs = require('fs');
const path = require('path');
const FILE = path.resolve(__dirname, '..', 'combat_data.json');
const D = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const say = (...a) => console.log('r34:', ...a);

// ------------------------------------------------------------------ the materials bag takes what you cook
const raw = Object.keys(D.items).filter((k) => D.items[k].cooks);
for (const k of raw) D.items[k].bag = 'mats';
say('to the materials bag:', raw.join(', '));

// ------------------------------------------------------------------ meals stack: up to 5 of the same
// one meal a little under half of what it gave before (two about the same), five about twice it
const PER = { hearty: -0.04, fire: 0.04, light: 0.03, well: 0.04, warm: 0.003 };
D.food_stack = 5;
for (const [k, it] of Object.entries(D.items)) {
  if (!it.food) continue;
  if (PER[it.food.effect] === undefined) throw new Error('no step for ' + it.food.effect);
  it.food.per = PER[it.food.effect];
  // `value` stays one meal's worth (what an old save or a single meal reads)
  it.food.value = it.food.effect === 'warm' ? PER.warm : Math.round((1 + PER[it.food.effect]) * 1000) / 1000;
}
const SAYS = { hearty: (p) => `you take ${p}% less damage`, fire: (p) => `you hit ${p}% harder`, light: (p) => `you run ${p}% faster`,
  well: (p) => `your health is ${p}% greater`, warm: (p) => `you get back ${p}% of your health a second` };
for (const it of Object.values(D.items)) {
  if (!it.food) continue;
  const one = Math.round(Math.abs(it.food.per) * 1000) / 10, five = Math.round(Math.abs(it.food.per) * D.food_stack * 1000) / 10;
  it.text = `Restores ${Math.round(it.heal * 100)}% of your health. Then for 10 minutes ${SAYS[it.food.effect](one)}; eat more of it while it lasts and each adds as much (up to ${D.food_stack}: ${five}%).`;
}
say('meals stack to', D.food_stack, Object.entries(PER).map(([k, v]) => `${k} ${v > 0 ? '+' : ''}${v}`).join(', '));

// ------------------------------------------------------------------ gear colours by dice, top first
D.rarity_roll = {
  order: ['orange', 'purple', 'blue', 'green'],
  chance: { orange: 0.01, purple: 0.04, blue: 0.12, green: 0.25 },
  floor: { boss: 'blue' },
  _: "Round 34 (owner: \"Mostly white level weapons, then a lot less for each level ... roll a dice for each type\"; chose the 'Mostly white' odds): Legendary 1%, if not Epic 4%, if not blue 12%, if not green 25%, else white. At level 20 and up that is 1 Legendary, 4 Epic, 11 blue, 21 green and 63 white in 100; 6 to 19: 12 blue, 22 green, 66 white; under 6: 25 green, 75 white.",
};
D.rarity_gate.orange = 20;
// (the old ways a colour came: a zone's green chance and a tier's purple chance for weapons, now the dice's)
say('rarity dice:', JSON.stringify(D.rarity_roll.chance), 'gate', JSON.stringify(D.rarity_gate));

// ------------------------------------------------------------------ materials from some foes, not all
D.drop_rate.mats_kill = 0.4;
D.drop_rate._ = "Round 32 (owner: \"make it 80% less overall drops\"): an item in a common foe's loot (not a boss's, a chest's or a quest's) drops a fifth as often; meat and materials as before. Round 34 (owner: \"mats drop from less of the monsters that you kill not all of them\"): 4 foes in 10 drop materials and meat at all (each roll of an elite's), the rest none.";
say('materials and meat from', D.drop_rate.mats_kill * 100 + '% of fallen foes');

fs.writeFileSync(FILE, JSON.stringify(D));
say('done');
