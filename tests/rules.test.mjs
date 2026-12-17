import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { chooseAction } from '../agents/policy.mjs';

function loadEngine(worldId = 0) {
  const sandbox = { window: {}, globalThis: {} };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.runInNewContext(fs.readFileSync(new URL('../game/ga-kernel.js', import.meta.url), 'utf8'), sandbox);
  vm.runInNewContext(fs.readFileSync(new URL('../game/rules.js', import.meta.url), 'utf8'), sandbox);
  sandbox.GAME_RULES.selectedWorld = worldId;
  return { rules: sandbox.GAME_RULES, kernel: sandbox.GAKernel(sandbox.GAME_RULES) };
}

// K1: Reduce ratio to pass hole vs ratio-order reversal
{
  const { kernel } = loadEngine(0);
  kernel.api.reset(1); // Start 60 cm, Obstacle 0 = hole <= 30 cm, 7 blocks total
  assert.equal(kernel.api.state().target, 7);
  const snap = kernel.api.snapshot();

  kernel.api.step('scale-1'); // 2:1 grows to 120 cm
  assert.equal(kernel.api.state().height, 120);
  kernel.api.step('advance');
  assert.equal(kernel.api.state().notice, 'tooTall');

  kernel.api.restore(snap);
  kernel.api.step('scale-0'); // 1:2 shrinks to 30 cm
  assert.equal(kernel.api.state().height, 30);
  kernel.api.step('advance');
  assert.equal(kernel.api.state().notice, 'holePassed');
  console.log('✓ K1-reduce-ratio-hole (World 1 has 7 blocks)');
}

// K2 & K3: Wall smash + Exact-height crystal gate + Air block on World 1
{
  const { kernel } = loadEngine(0);
  kernel.api.reset(1);
  kernel.api.step('scale-0'); // 30
  kernel.api.step('advance'); // hole
  kernel.api.step('scale-1'); // 60
  kernel.api.step('scale-1'); // 120
  kernel.api.step('advance'); // wall smashed -> Obstacle 2: exact 90 cm
  const snap = kernel.api.snapshot();

  kernel.api.step('advance');
  assert.equal(kernel.api.state().notice, 'exactTooTall');

  kernel.api.restore(snap);
  kernel.api.step('scale-2'); // 2:4 -> 60
  kernel.api.step('advance');
  assert.equal(kernel.api.state().notice, 'exactTooShort');

  kernel.api.restore(snap);
  kernel.api.step('scale-0'); // 3:4 -> 90
  kernel.api.step('advance');
  assert.equal(kernel.api.state().notice, 'exactFit');

  // Obstacle 3: Mid-air jump block <= 45 cm
  kernel.api.step('scale-0'); // 1:2 -> 45 cm
  kernel.api.step('advance');
  assert.equal(kernel.api.state().notice, 'airPassed');
  console.log('✓ K2-enlarge-ratio-wall & K3-exact-height-lock & air-block');
}

// World 1 held-out: 20/20 informed wins vs <= 3 random wins
{
  let informedWins = 0;
  let randomWins = 0;
  for (let s = 400001; s <= 400020; s++) {
    const { kernel, rules } = loadEngine(0);
    kernel.api.reset(s);
    while (kernel.api.status() === 'playing') {
      const obs = rules.observe(kernel.api.state());
      const act = chooseAction(null, { observation: obs, legal: kernel.api.legalActions() });
      assert.ok(kernel.api.step(act));
    }
    if (kernel.api.status() === 'won') informedWins++;

    const r = loadEngine(0);
    r.kernel.api.reset(s);
    let i = 0;
    while (r.kernel.api.status() === 'playing') {
      const legal = r.kernel.api.legalActions();
      r.kernel.api.step(legal[(s + i * 5) % legal.length].id);
      i++;
    }
    if (r.kernel.api.status() === 'won') randomWins++;
  }
  assert.equal(informedWins, 20);
  assert.ok(randomWins <= 3);
  console.log(`✓ World 1 held-out 7-block (informed ${informedWins}/20 vs random ${randomWins}/20)`);
}

// World 2: Rainy Stormy Woods (7 blocks with 3-term combined ratio clues H:M:T + Storm Beast catch check)
{
  const { kernel, rules } = loadEngine(1);
  kernel.api.reset(1);
  const s0 = kernel.api.state();
  assert.equal(s0.target, 7);
  assert.ok(s0.obstacles.every((o) => o.clue && o.clue.combined.length === 3));
  rules.applyBeastCatch(s0);
  assert.equal(s0.hearts, 2);
  assert.equal(s0.notice, 'beastCaught');

  kernel.api.reset(1);
  while (kernel.api.status() === 'playing') {
    const obs = rules.observe(kernel.api.state());
    const act = chooseAction(null, { observation: obs, legal: kernel.api.legalActions() });
    assert.ok(kernel.api.step(act));
  }
  assert.equal(kernel.api.status(), 'won');
  console.log('✓ World 2 (Stormy Woods 3-term ratios & Storm Beast catch) cleared');
}

// World 3: Deep Monster Kitchen (25 mL scoops, Given Part, Difference & Continued Ratio recipes)
{
  const { kernel, rules } = loadEngine(2);
  kernel.api.reset(1);
  const snap = kernel.api.snapshot();

  // Wrong total test (Steamed Egg needs 50E:75W:25M = 150mL total)
  kernel.api.step('scale-0'); // +25 Egg
  kernel.api.step('advance');
  assert.equal(kernel.api.state().notice, 'cookWrongTotal');

  // Wrong ratio with right total test (150 mL = 6 scoops Egg instead of 2:3:1)
  kernel.api.restore(snap);
  for (let i = 0; i < 6; i++) kernel.api.step('scale-0');
  kernel.api.step('advance');
  assert.equal(kernel.api.state().notice, 'cookWrongRatio');

  // Informed policy clears all 5 deep dishes (Steamed Egg, Tamagoyaki, Crème Brûlée, Monster Custard, Royal Soufflé)
  kernel.api.restore(snap);
  while (kernel.api.status() === 'playing') {
    const obs = rules.observe(kernel.api.state());
    const act = chooseAction(null, { observation: obs, legal: kernel.api.legalActions() });
    assert.ok(kernel.api.step(act));
  }
  assert.equal(kernel.api.status(), 'won');
  assert.equal(kernel.api.state().good, 5);
  console.log('✓ World 3 (Deep Monster Kitchen 25 mL ratios, parts & differences) cleared');
}

// World 4: Moving Boss + Exact Rate×Time Armor Break & Overcharge Mechanics
{
  const { kernel, rules } = loadEngine(3);
  kernel.api.reset(1);
  const snap = kernel.api.snapshot();

  // Turn 0: Bomb base 40, target 60 (15*4). Using Gloves hurts player!
  kernel.api.step('toggle-gear'); // switch shield -> gloves
  assert.equal(kernel.api.state().gear, 'gloves');
  kernel.api.step('advance');
  assert.equal(kernel.api.state().notice, 'bombWrongGear');
  assert.equal(kernel.api.state().playerHp, 75);

  // Overcharge test: Shield + 2:1 (80 > target 60) cracks Shield for -12 HP & Boss takes 0!
  kernel.api.restore(snap);
  assert.equal(kernel.api.state().gear, 'shield');
  kernel.api.step('scale-1'); // 2:1 -> 80 HP (overcharge!)
  kernel.api.step('advance');
  assert.equal(kernel.api.state().notice, 'bombOvercharge');
  assert.equal(kernel.api.state().playerHp, 88);
  assert.equal(kernel.api.state().bossHp, 180);

  // Exact armor break: Shield + 3:2 -> 60 === target 60 -> -60 Boss HP!
  kernel.api.restore(snap);
  kernel.api.step('scale-0'); // 3:2 -> 60 HP
  kernel.api.step('advance');
  assert.equal(kernel.api.state().notice, 'bombReflected');
  assert.equal(kernel.api.state().bossHp, 120);

  // Turn 1: Heal base 40, target 30. Shield heals boss; Gloves + 3:4 absorbs exact +30 HP!
  const snap2 = kernel.api.snapshot();
  kernel.api.step('advance');
  assert.equal(kernel.api.state().notice, 'healReflectedBoss');

  kernel.api.restore(snap2);
  while (kernel.api.status() === 'playing') {
    const obs = rules.observe(kernel.api.state());
    const act = chooseAction(null, { observation: obs, legal: kernel.api.legalActions() });
    assert.ok(kernel.api.step(act));
  }
  assert.equal(kernel.api.status(), 'won');
  assert.equal(kernel.api.state().bossHp, 0);
  console.log('✓ World 4 (Boss Castle Exact Rate×Time Armor, Overcharge & Safe Dose) cleared');
}

// Multi-seed randomization check across all 4 worlds
{
  const sigs = { 0: new Set(), 1: new Set(), 2: new Set(), 3: new Set() };
  for (const seed of [101, 202, 303, 404]) {
    for (const w of [0, 1, 2, 3]) {
      const { kernel, rules } = loadEngine(w);
      kernel.api.reset(seed);
      const S0 = kernel.api.state();
      if (w === 0 || w === 1) {
        sigs[w].add(`${S0.height}:${S0.obstacles.map((o) => `${o.type}-${o.maxH || o.minH || o.exactH || o.dist}`).join(',')}`);
      } else if (w === 2) {
        sigs[w].add(S0.orders.map((o) => o.name).join(','));
      } else {
        sigs[w].add(`${S0.fallingItem.kind}:${S0.bossQueue.slice(0, 4).map((q) => q.kind + q.baseVal).join(',')}`);
      }
      while (kernel.api.status() === 'playing') {
        const obs = rules.observe(kernel.api.state());
        const act = chooseAction(null, { observation: obs, legal: kernel.api.legalActions() });
        assert.ok(kernel.api.step(act));
      }
      assert.equal(kernel.api.status(), 'won', `Seed ${seed} World ${w} should win cleanly`);
    }
  }
  for (const w of [0, 1, 2, 3]) {
    assert.ok(sigs[w].size >= 2, `World ${w} should randomize layout across seeds (got ${sigs[w].size})`);
  }
  console.log('✓ Procedural randomization verified across Worlds 1–4 (all randomized seeds winnable!)');
}
