// Scale Hopper — Deterministic Rate & Ratio rules across 4 Worlds:
// World 1: Sunlit Meadow (7 Blocks · 2-term Size Ratios)
// World 2: Stormy Woods (7 Blocks · Combine 3-term Ratios H:M:T)
// World 3: Monster Kitchen (5 Dishes · Mix Egg : Water : Milk Ratios)
// World 4: Boss Castle (Moving Boss · Reflective Shield & Absorb Gloves)
(() => {
  const MIN_H = 20;
  const MAX_H = 240;
  const MAX_HEARTS = 3;
  const SCOOP_ML = 25;

  const WORLDS = [
    {
      id: 0,
      key: 'meadow',
      name: 'World 1 · Sunlit Meadow',
      shortName: '1. Meadow',
      sub: '7 Blocks · Resize Hero by Ratio (cm)',
      unit: 'cm',
      mode: 'size',
      star2Sec: 85,
      star3Sec: 55,
      theme: 'meadow',
      mapPos: { x: 23, y: 70 },
    },
    {
      id: 1,
      key: 'storm',
      name: 'World 2 · Stormy Woods',
      shortName: '2. Stormy Woods',
      sub: '7 Blocks · Outrun Storm Beast & Combine 3-Term Ratios',
      unit: 'cm',
      mode: 'size',
      star2Sec: 95,
      star3Sec: 65,
      theme: 'storm',
      mapPos: { x: 41, y: 38 },
    },
    {
      id: 2,
      key: 'kitchen',
      name: 'World 3 · Monster Kitchen',
      shortName: '3. Kitchen',
      sub: '5 Deep Recipes · Ratios, Parts & Differences (25 mL)',
      unit: 'mL',
      mode: 'cook',
      star2Sec: 110,
      star3Sec: 70,
      theme: 'kitchen',
      mapPos: { x: 62, y: 77 },
    },
    {
      id: 3,
      key: 'boss',
      name: 'World 4 · Boss Castle',
      shortName: '4. Boss Castle',
      sub: 'Moving Boss · Exact Rate & Ratio Counter-Shield',
      unit: 'HP',
      mode: 'boss',
      star2Sec: 100,
      star3Sec: 65,
      theme: 'boss',
      mapPos: { x: 72, y: 41 },
    },
  ];

  function speedOf(height) {
    if (height <= 40) return 8;
    if (height <= 80) return 5;
    return 3;
  }

  function applyRatio(height, num, den) {
    return Math.max(MIN_H, Math.min(MAX_H, Math.round((height * num) / den)));
  }

  function applyItemRatio(val, num, den) {
    return Math.max(2, Math.min(120, Math.round((val * num) / den)));
  }

  function gcd(a, b) {
    let x = Math.abs(a);
    let y = Math.abs(b);
    while (y) {
      [x, y] = [y, x % y];
    }
    return x || 1;
  }

  function shuffleArr(arr, random) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  // World 1: Sunlit Meadow — canonical seed-1 template + procedural 7-block generator
  const WORLD1_TEMPLATES = [
    {
      startH: 60,
      obstacles: [
        { type: 'hole', maxH: 30, ratios: [[1, 2], [2, 1], [2, 3], [3, 2]], stage: 1 },
        { type: 'wall', minH: 120, ratios: [[1, 2], [2, 1], [2, 3], [3, 2]], stage: 1 },
        { type: 'exact', exactH: 90, ratios: [[3, 4], [4, 3], [2, 4], [3, 2]], stage: 2, equiv: true },
        { type: 'air', maxH: 45, ratios: [[1, 2], [2, 1], [2, 3], [3, 2]], stage: 2, equiv: true },
        { type: 'exact', exactH: 60, ratios: [[4, 3], [3, 4], [2, 1], [1, 2]], stage: 2 },
        { type: 'gate', dist: 24, time: 4, minSpeed: 6, ratios: [[2, 3], [3, 2], [1, 3], [3, 1]], stage: 3 },
        { type: 'wall', minH: 120, ratios: [[3, 1], [1, 3], [2, 1], [1, 2]], stage: 3 },
      ],
    },
  ];

  // Clean HK S2 scaling ratio pairs (including common equivalent ratios)
  const RATIO_CANDIDATES = [
    [1, 2], [2, 1], [1, 3], [3, 1], [1, 4], [4, 1],
    [2, 3], [3, 2], [3, 4], [4, 3], [2, 5], [5, 2], [3, 5], [5, 3],
    [2, 4], [4, 2], [2, 6], [6, 2], [4, 6], [6, 4],
  ];

  function buildRatioButtons(goodPair, fromH, obCheck, random) {
    const [gn, gd] = goodPair;
    const goodRate = gn / gd;
    const out = [[gn, gd]];
    const usedRates = new Set([goodRate]);
    const pool = shuffleArr([...RATIO_CANDIDATES], random);
    for (const [n, d] of pool) {
      if (out.length >= 4) break;
      const rate = n / d;
      if (usedRates.has(rate)) continue;
      const candH = applyRatio(fromH, n, d);
      if (obCheck(candH)) continue; // Distractors must NOT satisfy the obstacle in 1 click
      usedRates.add(rate);
      out.push([n, d]);
    }
    while (out.length < 4) {
      out.push(out.length === 1 ? [gd, gn] : [1, out.length + 2]);
    }
    return shuffleArr(out, random);
  }

  function generateWorld1Course(random) {
    const starts = [60, 80, 90, 100, 120];
    const startH = starts[Math.floor(random() * starts.length)];
    // Guaranteed variety of all 5 obstacle mechanics across 7 blocks (no adjacent duplicates)
    const coreTypes = shuffleArr(['hole', 'wall', 'exact', 'air', 'gate'], random);
    const extras = shuffleArr(['hole', 'wall', 'exact', 'air'], random).slice(0, 2);
    const seq = [...coreTypes, ...extras];
    for (let i = 1; i < seq.length; i++) {
      if (seq[i] === seq[i - 1]) {
        const swapIdx = (i + 2) % seq.length;
        [seq[i], seq[swapIdx]] = [seq[swapIdx], seq[i]];
      }
    }

    let simH = startH;
    const obstacles = [];
    const midTargets = [60, 75, 80, 90, 100];

    for (let i = 0; i < 7; i++) {
      let type = seq[i];
      if (simH <= 40 && (type === 'hole' || type === 'gate')) type = 'wall';
      if (simH >= 150 && type === 'wall') type = 'hole';

      const stage = i < 2 ? 1 : i < 5 ? 2 : 3;
      const cands = shuffleArr(
        RATIO_CANDIDATES.filter(([n, d]) => (simH * n) % d === 0 && n !== d),
        random
      );

      let chosen = null;
      let ob = null;

      if (type === 'hole') {
        chosen = cands.find(([n, d]) => {
          const nh = (simH * n) / d;
          return nh >= 20 && nh <= 45 && nh < simH;
        });
        if (chosen) {
          const maxH = (simH * chosen[0]) / chosen[1];
          ob = { type: 'hole', maxH, ratios: buildRatioButtons(chosen, simH, (h) => h <= maxH, random), stage };
        }
      } else if (type === 'wall') {
        chosen = cands.find(([n, d]) => {
          const nh = (simH * n) / d;
          return nh >= 120 && nh <= 180 && nh > simH;
        });
        if (chosen) {
          const nh = (simH * chosen[0]) / chosen[1];
          const minH = nh >= 150 ? 150 : 120;
          if (simH < minH) {
            ob = {
              type: 'wall', minH,
              equiv: chosen[0] > 3 || chosen[1] > 3 || gcd(chosen[0], chosen[1]) > 1,
              ratios: buildRatioButtons(chosen, simH, (h) => h >= minH, random),
              stage,
            };
          }
        }
      } else if (type === 'exact') {
        chosen = cands.find(([n, d]) => {
          const nh = (simH * n) / d;
          return nh !== simH && midTargets.includes(nh);
        }) || cands.find(([n, d]) => {
          const nh = (simH * n) / d;
          return nh !== simH && nh >= 40 && nh <= 120;
        });
        if (chosen) {
          const exactH = (simH * chosen[0]) / chosen[1];
          ob = {
            type: 'exact', exactH,
            equiv: gcd(chosen[0], chosen[1]) > 1 || i >= 2,
            ratios: buildRatioButtons(chosen, simH, (h) => h === exactH, random),
            stage,
          };
        }
      } else if (type === 'air') {
        chosen = cands.find(([n, d]) => {
          const nh = (simH * n) / d;
          return nh !== simH && nh >= 30 && nh <= 90;
        });
        if (chosen) {
          const nh = (simH * chosen[0]) / chosen[1];
          const useExact = nh > 45 || random() > 0.5;
          ob = useExact
            ? { type: 'air', exactH: nh, equiv: true, ratios: buildRatioButtons(chosen, simH, (h) => h === nh, random), stage }
            : { type: 'air', maxH: nh, equiv: true, ratios: buildRatioButtons(chosen, simH, (h) => h <= nh, random), stage };
        }
      } else if (type === 'gate') {
        chosen = cands.find(([n, d]) => {
          const nh = (simH * n) / d;
          return nh >= 25 && nh <= 40 && speedOf(simH) < 8;
        });
        if (chosen) {
          const use28 = random() > 0.5;
          const dist = use28 ? 28 : 24;
          const time = use28 ? 4 : 3;
          const minSpeed = use28 ? 7 : 8;
          ob = {
            type: 'gate', dist, time, minSpeed,
            ratios: buildRatioButtons(chosen, simH, (h) => speedOf(h) * time >= dist, random),
            stage,
          };
        }
      }

      // Guaranteed safe fallback transition so every course is 100% solvable
      if (!ob || !chosen) {
        if (simH < 120) {
          const fac = simH <= 40 ? [3, 1] : [2, 1];
          chosen = fac;
          const minH = 120;
          ob = { type: 'wall', minH, ratios: buildRatioButtons(chosen, simH, (h) => h >= minH, random), stage };
        } else {
          chosen = [1, 3];
          const maxH = Math.round(simH / 3);
          ob = { type: 'hole', maxH, ratios: buildRatioButtons(chosen, simH, (h) => h <= maxH, random), stage };
        }
      }

      simH = applyRatio(simH, chosen[0], chosen[1]);
      obstacles.push(ob);
    }

    return { startH, obstacles };
  }

  // World 2: Rainy Stormy Woods — canonical seed-1 + randomized 3-term combined ratio generator
  const WORLD2_TEMPLATE = {
    startH: 80,
    obstacles: [
      {
        type: 'hole', maxH: 40,
        clue: { hm: [4, 3], mt: [3, 2], combined: [4, 3, 2] },
        ratios: [[1, 2], [2, 1], [3, 4], [4, 3]], stage: 1,
      },
      {
        type: 'exact', exactH: 90,
        clue: { hm: [2, 3], mt: [2, 3], combined: [4, 6, 9] },
        ratios: [[9, 4], [4, 9], [3, 2], [2, 3]], stage: 1, equiv: true,
      },
      {
        type: 'wall', minH: 150,
        clue: { hm: [3, 2], mt: [2, 5], combined: [3, 2, 5] },
        ratios: [[5, 3], [3, 5], [5, 2], [2, 5]], stage: 2,
      },
      {
        type: 'air', exactH: 60,
        clue: { hm: [5, 4], mt: [2, 1], combined: [5, 4, 2] },
        ratios: [[2, 5], [5, 2], [1, 2], [4, 5]], stage: 2, equiv: true,
      },
      {
        type: 'exact', exactH: 75,
        clue: { hm: [2, 3], mt: [6, 5], combined: [4, 6, 5] },
        ratios: [[5, 4], [4, 5], [5, 6], [3, 2]], stage: 2, equiv: true,
      },
      {
        type: 'gate', dist: 24, time: 3, minSpeed: 8,
        clue: { hm: [5, 3], mt: [3, 2], combined: [5, 3, 2] },
        ratios: [[2, 5], [5, 2], [3, 5], [2, 3]], stage: 3,
      },
      {
        type: 'wall', minH: 135,
        clue: { hm: [2, 3], mt: [1, 3], combined: [2, 3, 9] },
        ratios: [[9, 2], [2, 9], [3, 1], [3, 2]], stage: 3,
      },
    ],
  };

  function makeCombinedClue(fromH, toH, random) {
    const g = gcd(fromH, toH);
    const hBase = fromH / g;
    const tBase = toH / g;
    const mult = 1 + Math.floor(random() * 2);
    const h = hBase * mult;
    const t = tBase * mult;
    let m = 2 + Math.floor(random() * 5);
    if (m === h || m === t) m += 2;
    const gh = gcd(h, m);
    const gt = gcd(m, t);
    const cg = gcd(gcd(h, m), t);
    return {
      hm: [h / gh, m / gh],
      mt: [m / gt, t / gt],
      combined: [h / cg, m / cg, t / cg],
      ratio: [tBase, hBase],
    };
  }

  function generateWorld2Course(random) {
    const w2Heights = [30, 40, 45, 60, 75, 80, 90, 120, 135, 150];
    const starts = [60, 80, 90, 120];
    const startH = starts[Math.floor(random() * starts.length)];
    let simH = startH;
    const obstacles = [];
    const wantTypes = shuffleArr(['hole', 'exact', 'wall', 'air', 'exact', 'gate', 'wall'], random);

    for (let i = 0; i < 7; i++) {
      let type = wantTypes[i];
      if (simH <= 40 && (type === 'hole' || type === 'gate')) type = 'wall';
      if (simH >= 135 && type === 'wall') type = 'air';

      const stage = i < 2 ? 1 : i < 5 ? 2 : 3;
      const pool = shuffleArr(
        w2Heights.filter((nh) => {
          if (nh === simH) return false;
          const g = gcd(simH, nh);
          if (simH / g > 6 || nh / g > 9) return false;
          if (type === 'hole') return nh <= 45 && nh < simH;
          if (type === 'wall') return nh >= 120 && nh > simH;
          if (type === 'gate') return nh <= 40 && speedOf(simH) < 8;
          if (type === 'air') return nh <= 90;
          return nh >= 45 && nh <= 120;
        }),
        random
      );

      let toH = pool[0];
      if (!toH) {
        if (simH < 120) {
          type = 'wall';
          toH = simH === 75 ? 150 : 120;
        } else {
          type = 'hole';
          toH = simH === 135 ? 45 : 40;
        }
      }

      const clueData = makeCombinedClue(simH, toH, random);
      const clue = { hm: clueData.hm, mt: clueData.mt, combined: clueData.combined };
      const good = clueData.ratio;

      let ob;
      if (type === 'hole') {
        ob = { type: 'hole', maxH: toH, clue, ratios: buildRatioButtons(good, simH, (h) => h <= toH, random), stage };
      } else if (type === 'wall') {
        ob = { type: 'wall', minH: toH, clue, ratios: buildRatioButtons(good, simH, (h) => h >= toH, random), stage };
      } else if (type === 'gate') {
        ob = { type: 'gate', dist: 24, time: 3, minSpeed: 8, clue, ratios: buildRatioButtons(good, simH, (h) => speedOf(h) * 3 >= 24, random), stage };
      } else if (type === 'air') {
        ob = { type: 'air', exactH: toH, clue, equiv: true, ratios: buildRatioButtons(good, simH, (h) => h === toH, random), stage };
      } else {
        ob = { type: 'exact', exactH: toH, clue, equiv: true, ratios: buildRatioButtons(good, simH, (h) => h === toH, random), stage };
      }

      simH = toH;
      obstacles.push(ob);
    }

    return { startH, obstacles };
  }

  // World 3: Deep Monster Kitchen — 8 HK S2 recipes (Total, Given Part, Difference, & Continued Ratios, 25 mL scoops)
  const COOK_ORDERS = [
    { name: 'Steamed Egg', sprite: 'dishSteamed', ratio: [2, 3, 1], totalMl: 150, clueLine1: 'E : W : M = 2 : 3 : 1', clueLine2: 'Total = 150 mL', req: { e: 50, w: 75, m: 25 } },
    { name: 'Tamagoyaki', sprite: 'dishTamago', ratio: [3, 2, 1], totalMl: 300, clueLine1: 'E : W : M = 3 : 2 : 1', clueLine2: 'Given: Egg = 150 mL', req: { e: 150, w: 100, m: 50 } },
    { name: 'Crème Brûlée', sprite: 'dishBrulee', ratio: [2, 1, 5], totalMl: 200, clueLine1: 'E : W : M = 2 : 1 : 5', clueLine2: 'Milk − Egg = 75 mL', req: { e: 50, w: 25, m: 125 } },
    { name: 'Monster Custard', sprite: 'dishBrulee', ratio: [4, 6, 5], totalMl: 375, clueLine1: 'E:W = 2:3  ·  W:M = 6:5', clueLine2: 'Total = 375 mL', req: { e: 100, w: 150, m: 125 } },
    { name: 'Royal Soufflé', sprite: 'dishTamago', ratio: [6, 4, 3], totalMl: 325, clueLine1: 'E:W = 3:2  ·  W:M = 4:3', clueLine2: 'Given: Milk = 75 mL', req: { e: 150, w: 100, m: 75 } },
    { name: 'Chawanmushi', sprite: 'dishSteamed', ratio: [1, 4, 2], totalMl: 175, clueLine1: 'E : W : M = 1 : 4 : 2', clueLine2: 'Water − Milk = 50 mL', req: { e: 25, w: 100, m: 50 } },
    { name: 'Scrambled Egg', sprite: 'dishTamago', ratio: [5, 1, 2], totalMl: 400, clueLine1: 'E : W : M = 5 : 1 : 2', clueLine2: 'Given: Water = 50 mL', req: { e: 250, w: 50, m: 100 } },
    { name: 'Storm Pudding', sprite: 'dishSteamed', ratio: [3, 6, 4], totalMl: 325, clueLine1: 'E:W = 1:2  ·  W:M = 3:2', clueLine2: 'Total = 325 mL', req: { e: 75, w: 150, m: 100 } },
  ];

  // World 4: Moving Boss — match exact armor break / Rate×Time shield targets & exact safe heal doses!
  const BOSS_THROWS = [
    { kind: 'bomb', baseVal: 40, targetVal: 60, rateClue: { rate: 15, time: 4 }, ratios: [[3, 2], [2, 1], [3, 4], [5, 4]] },
    { kind: 'heal', baseVal: 40, targetVal: 30, rateClue: null, ratios: [[3, 4], [2, 1], [1, 2], [3, 2]] },
    { kind: 'bomb', baseVal: 30, targetVal: 45, rateClue: { rate: 9, time: 5 }, ratios: [[6, 4], [3, 1], [2, 3], [4, 3]] },
    { kind: 'bomb', baseVal: 80, targetVal: 60, rateClue: { rate: 20, time: 3 }, ratios: [[3, 4], [2, 1], [1, 2], [5, 4]] },
    { kind: 'heal', baseVal: 24, targetVal: 36, rateClue: { rate: 12, time: 3 }, ratios: [[3, 2], [3, 1], [2, 3], [5, 4]] },
    { kind: 'bomb', baseVal: 45, targetVal: 60, rateClue: null, ratios: [[4, 3], [2, 1], [2, 3], [5, 3]] },
    { kind: 'heal', baseVal: 60, targetVal: 40, rateClue: { rate: 8, time: 5 }, ratios: [[2, 3], [3, 2], [1, 2], [4, 3]] },
    { kind: 'bomb', baseVal: 50, targetVal: 40, rateClue: { rate: 10, time: 4 }, ratios: [[4, 5], [2, 1], [3, 5], [6, 5]] },
  ];

  // Difficulty tiers: 0 = warm-up (1 block); 1 = browser default (7 obstacles); 2 = tight charges
  const TIERS = [
    { count: 1, charges: 18, hearts: 12, warmup: true },
    { count: 7, charges: 16, hearts: 3, warmup: false },
    { count: 7, charges: 12, hearts: 3, warmup: false },
  ];

  const clone = (v) => JSON.parse(JSON.stringify(v));

  function obstacleSatisfied(height, ob) {
    if (!ob) return true;
    if (ob.type === 'hole') return height <= ob.maxH;
    if (ob.type === 'wall') return height >= ob.minH;
    if (ob.type === 'exact') return height === ob.exactH;
    if (ob.type === 'air') return ob.exactH ? height === ob.exactH : height <= ob.maxH;
    if (ob.type === 'gate') return speedOf(height) * ob.time >= ob.dist;
    return true;
  }

  function shortestPlan(height, ob) {
    if (!ob) return [];
    if (obstacleSatisfied(height, ob)) return [];
    const queue = [{ h: height, path: [] }];
    const seen = new Set([height]);
    while (queue.length) {
      const cur = queue.shift();
      if (cur.path.length >= 3) continue;
      for (let i = 0; i < ob.ratios.length; i++) {
        const [num, den] = ob.ratios[i];
        const nh = applyRatio(cur.h, num, den);
        if (seen.has(nh)) continue;
        const np = [...cur.path, i];
        if (obstacleSatisfied(nh, ob)) return np;
        seen.add(nh);
        queue.push({ h: nh, path: np });
      }
    }
    return null;
  }

  function makeBossThrow(idx, random, allowShuffle, deckOrder = null) {
    const pick = deckOrder ? deckOrder[idx % deckOrder.length] : (idx % BOSS_THROWS.length);
    const base = BOSS_THROWS[pick];
    const ratios = clone(base.ratios);
    if (allowShuffle) {
      shuffleArr(ratios, random);
    }
    return {
      id: idx,
      kind: base.kind,
      baseVal: base.baseVal,
      targetVal: base.targetVal,
      rateClue: base.rateClue ? { ...base.rateClue } : null,
      curVal: base.baseVal,
      selectedSlot: null,
      scaled: false,
      ratios,
    };
  }

  function applyBeastCatch(S) {
    if (!S || S.worldId !== 1) return S;
    S.hearts = Math.max(0, S.hearts - 1);
    S.bad += 1;
    S.ok = false;
    S.notice = 'beastCaught';
    S.events = ['beastCaught'];
    return S;
  }

  function cookMatched(bowl, order) {
    if (!bowl || !order) return false;
    return bowl.e === order.req.e && bowl.w === order.req.w && bowl.m === order.req.m;
  }

  function buildWorld(seed, tierIdx, random, worldId = 0) {
    const tier = TIERS[tierIdx] ?? TIERS[1];
    const worldMeta = WORLDS[worldId] ?? WORLDS[0];

    if (worldMeta.mode === 'cook') {
      const pool = clone(COOK_ORDERS);
      const orders = seed === 1 ? pool.slice(0, 5) : shuffleArr(pool, random).slice(0, 5);
      return {
        seed,
        tier: tierIdx,
        worldId: worldMeta.id,
        mode: 'cook',
        unit: worldMeta.unit,
        courseIdx: 0,
        height: 0,
        speed: 0,
        index: 0,
        good: 0,
        bad: 0,
        target: orders.length,
        hearts: MAX_HEARTS,
        maxHearts: MAX_HEARTS,
        charges: 90,
        maxCharges: 90,
        coins: 0,
        obstacles: [],
        future: [],
        orders,
        orderIdx: 0,
        bowl: { e: 0, w: 0, m: 0 },
        maxBowlMl: 450,
        lastCook: null,
        last: '',
        notice: 'ready',
        ok: true,
        events: [],
        lastScale: null,
        lastEventPos: 0,
      };
    }

    if (worldMeta.mode === 'boss') {
      const maxTurns = 14;
      // Guarantee at least 10 bombs so randomized decks always have plenty of damage to beat 180 HP
      const baseDeck = [0, 1, 2, 3, 4, 5, 6, 7, 0, 2, 3, 5, 7, 1];
      const indices = seed === 1 ? baseDeck : shuffleArr([...baseDeck], random);
      const q = [];
      for (let i = 0; i < maxTurns; i++) {
        q.push(makeBossThrow(i, random, seed !== 1, indices));
      }
      return {
        seed,
        tier: tierIdx,
        worldId: worldMeta.id,
        mode: 'boss',
        unit: worldMeta.unit,
        courseIdx: 0,
        height: 60,
        speed: 5,
        index: 0,
        good: 0,
        bad: 0,
        target: 6,
        hearts: MAX_HEARTS,
        maxHearts: MAX_HEARTS,
        charges: maxTurns,
        maxCharges: maxTurns,
        coins: 0,
        obstacles: [],
        future: [],
        playerHp: 100,
        maxPlayerHp: 100,
        bossHp: 180,
        maxBossHp: 180,
        bossTurn: 0,
        maxBossTurns: maxTurns,
        gear: 'shield',
        fallingItem: q.shift(),
        bossQueue: q,
        lastBossHit: null,
        last: '',
        notice: 'ready',
        ok: true,
        events: [],
        lastScale: null,
        lastEventPos: 0,
      };
    }

    let tpl;
    if (worldMeta.id === 1) {
      tpl = seed === 1 || tier.warmup ? WORLD2_TEMPLATE : generateWorld2Course(random);
    } else {
      tpl = seed === 1 || tier.warmup ? WORLD1_TEMPLATES[0] : generateWorld1Course(random);
    }

    const list = tpl.obstacles.slice(0, tier.count).map((o, idx) => {
      const ratios = clone(o.ratios);
      if (seed !== 1 && !tier.warmup) {
        shuffleArr(ratios, random);
      }
      return {
        ...clone(o),
        ratios,
        id: idx,
        x: 520 + idx * 520,
        cleared: false,
      };
    });

    const future = tpl.obstacles.slice(tier.count).map((o) => clone(o));

    return {
      seed,
      tier: tierIdx,
      worldId: worldMeta.id,
      mode: worldMeta.mode,
      unit: worldMeta.unit,
      courseIdx: 0,
      height: tpl.startH,
      speed: speedOf(tpl.startH),
      index: 0,
      good: 0,
      bad: 0,
      target: list.length,
      hearts: tier.hearts,
      maxHearts: tier.hearts,
      charges: tier.charges,
      maxCharges: tier.charges,
      coins: 0,
      obstacles: list,
      future,
      last: '',
      notice: 'ready',
      ok: true,
      events: [],
      lastScale: null,
      lastEventPos: 0,
    };
  }

  function status(S) {
    if (S.mode === 'cook') {
      if (S.good >= S.target) return 'won';
      if (S.hearts <= 0 || S.charges <= 0) return 'lost';
      return 'playing';
    }
    if (S.mode === 'boss') {
      if (S.bossHp <= 0) return 'won';
      if (S.playerHp <= 0 || S.bossTurn >= S.maxBossTurns) return 'lost';
      return 'playing';
    }
    if (S.good >= S.target) return 'won';
    if (S.hearts <= 0) return 'lost';
    const cur = S.obstacles[S.index];
    if (S.charges <= 0 && cur && !obstacleSatisfied(S.height, cur)) return 'lost';
    return 'playing';
  }

  function actions(S) {
    if (status(S) !== 'playing') return [];
    if (S.mode === 'cook') {
      const sum = S.bowl.e + S.bowl.w + S.bowl.m;
      const list = [];
      if (sum < S.maxBowlMl && S.charges > 0) {
        list.push({ id: 'scale-0', type: 'cook-add', ing: 'e' });
        list.push({ id: 'scale-1', type: 'cook-add', ing: 'w' });
        list.push({ id: 'scale-2', type: 'cook-add', ing: 'm' });
      }
      if (sum > 0) {
        list.push({ id: 'scale-3', type: 'cook-clear' });
      }
      list.push({ id: 'advance', type: 'advance' });
      list.push({ id: 'wait', type: 'wait', idle: true });
      return list;
    }

    if (S.mode === 'boss') {
      const list = [{ id: 'toggle-gear', type: 'toggle-gear' }];
      const item = S.fallingItem;
      if (item) {
        for (let i = 0; i < item.ratios.length; i++) {
          const [num, den] = item.ratios[i];
          list.push({ id: `scale-${i}`, type: 'scale', slot: i, num, den });
        }
      }
      list.push({ id: 'advance', type: 'advance' });
      list.push({ id: 'wait', type: 'wait', idle: true });
      return list;
    }

    const cur = S.obstacles[S.index];
    const list = [];
    if (cur && S.charges > 0) {
      for (let i = 0; i < cur.ratios.length; i++) {
        const [num, den] = cur.ratios[i];
        list.push({ id: `scale-${i}`, type: 'scale', slot: i, num, den });
      }
    }
    list.push({ id: 'advance', type: 'advance' });
    list.push({ id: 'wait', type: 'wait', idle: true });
    return list;
  }

  function ruleIdFor(ob) {
    if (!ob) return 'K1';
    if (ob.type === 'gate') return 'K4';
    if (ob.equiv || ob.type === 'exact') return 'K3';
    return ob.type === 'wall' ? 'K2' : 'K1';
  }

  function tags(S, a) {
    if (S.mode === 'cook') {
      const order = S.orders[S.orderIdx];
      if (!order) return [];
      if (a.type === 'cook-add') {
        const needMore =
          (a.ing === 'e' && S.bowl.e < order.req.e) ||
          (a.ing === 'w' && S.bowl.w < order.req.w) ||
          (a.ing === 'm' && S.bowl.m < order.req.m);
        return needMore ? ['K1:follow', 'K3:follow'] : ['K1:violate', 'K3:violate'];
      }
      if (a.type === 'advance') {
        return cookMatched(S.bowl, order) ? ['K3:follow'] : ['K3:violate'];
      }
      return [];
    }

    if (S.mode === 'boss') {
      const item = S.fallingItem;
      if (!item) return [];
      const rightGear = (item.kind === 'bomb' && S.gear === 'shield') || (item.kind === 'heal' && S.gear === 'gloves');
      if (a.type === 'toggle-gear') {
        return rightGear ? ['K1:violate'] : ['K1:follow'];
      }
      if (a.type === 'scale') {
        const nextVal = applyItemRatio(item.baseVal, a.num, a.den);
        const good = rightGear && nextVal === item.targetVal;
        return good ? ['K1:follow', 'K2:follow'] : ['K1:violate', 'K2:violate'];
      }
      if (a.type === 'advance') {
        return rightGear && item.curVal === item.targetVal
          ? ['K1:follow', 'K2:follow']
          : ['K1:violate', 'K2:violate'];
      }
      return [];
    }

    const cur = S.obstacles[S.index];
    if (!cur) return [];
    const rid = ruleIdFor(cur);
    const sat = obstacleSatisfied(S.height, cur);

    if (a.type === 'advance') {
      if (sat) {
        const out = [rid + ':follow'];
        if (rid === 'K3' && (cur.type === 'wall' || cur.type === 'hole')) {
          out.push(cur.type === 'wall' ? 'K2:follow' : 'K1:follow');
        }
        return out;
      }
      const out = [rid + ':violate'];
      if (rid === 'K3' && (cur.type === 'wall' || cur.type === 'hole')) {
        out.push(cur.type === 'wall' ? 'K2:violate' : 'K1:violate');
      }
      return out;
    }

    if (a.type === 'scale') {
      if (sat) return [rid + ':violate'];
      const beforePlan = shortestPlan(S.height, cur);
      const nh = applyRatio(S.height, a.num, a.den);
      const afterPlan = shortestPlan(nh, cur);
      const improves =
        beforePlan !== null &&
        afterPlan !== null &&
        afterPlan.length < beforePlan.length;
      if (improves) {
        const out = [rid + ':follow'];
        if (rid === 'K3' && (cur.type === 'wall' || cur.type === 'hole')) {
          out.push(cur.type === 'wall' ? 'K2:follow' : 'K1:follow');
        }
        return out;
      }
      const out = [rid + ':violate'];
      if (rid === 'K3' && (cur.type === 'wall' || cur.type === 'hole')) {
        out.push(cur.type === 'wall' ? 'K2:violate' : 'K1:violate');
      }
      return out;
    }
    return [];
  }

  function apply(S, a, tools) {
    S.last = a.id;
    S.events = [];
    S.lastScale = null;
    S.lastBossHit = null;
    S.lastCook = null;

    if (S.mode === 'cook') {
      const order = S.orders[S.orderIdx];
      if (a.type === 'wait') {
        S.charges = Math.max(0, S.charges - 1);
        S.ok = false;
        S.notice = 'waited';
        S.events = ['waited'];
        return;
      }
      if (a.type === 'cook-add') {
        const sum = S.bowl.e + S.bowl.w + S.bowl.m;
        if (sum + SCOOP_ML <= S.maxBowlMl && S.charges > 0) {
          S.bowl[a.ing] += SCOOP_ML;
          S.charges = Math.max(0, S.charges - 1);
          S.ok = true;
          S.notice = `added_${a.ing}`;
          S.lastCook = { action: 'add', ing: a.ing };
          S.events = [S.notice];
        }
        return;
      }
      if (a.type === 'cook-clear') {
        S.bowl = { e: 0, w: 0, m: 0 };
        S.ok = true;
        S.notice = 'bowlCleared';
        S.lastCook = { action: 'clear' };
        S.events = ['bowlCleared'];
        return;
      }
      if (a.type === 'advance' && order) {
        const sum = S.bowl.e + S.bowl.w + S.bowl.m;
        if (cookMatched(S.bowl, order)) {
          S.good += 1;
          S.orderIdx += 1;
          S.coins += 25;
          S.bowl = { e: 0, w: 0, m: 0 };
          S.ok = true;
          S.notice = 'dishServed';
          S.lastCook = { action: 'serve', ok: true, dish: order.name, sprite: order.sprite };
          S.events = ['dishServed'];
        } else {
          S.hearts = Math.max(0, S.hearts - 1);
          S.bad += 1;
          S.ok = false;
          S.bowl = { e: 0, w: 0, m: 0 };
          S.notice = sum !== order.totalMl ? 'cookWrongTotal' : 'cookWrongRatio';
          S.lastCook = { action: 'serve', ok: false, reason: S.notice };
          S.events = [S.notice];
        }
        return;
      }
      return;
    }

    if (S.mode === 'boss') {
      const item = S.fallingItem;
      if (a.type === 'wait') {
        S.bossTurn = Math.min(S.maxBossTurns, S.bossTurn + 1);
        S.ok = false;
        S.notice = 'waited';
        S.events = ['waited'];
        return;
      }
      if (a.type === 'toggle-gear') {
        S.gear = S.gear === 'shield' ? 'gloves' : 'shield';
        S.ok = true;
        S.notice = S.gear === 'shield' ? 'gearShield' : 'gearGloves';
        S.events = [S.notice];
        return;
      }
      if (a.type === 'scale' && item) {
        const prevVal = item.curVal;
        const newVal = applyItemRatio(item.baseVal, a.num, a.den);
        item.curVal = newVal;
        item.selectedSlot = a.slot;
        item.scaled = true;
        S.ok = true;
        S.notice = newVal > prevVal ? 'grew' : 'shrunk';
        S.lastScale = { oldH: item.baseVal, newH: newVal, num: a.num, den: a.den };
        S.events = [S.notice];
        return;
      }
      if (a.type === 'advance' && item) {
        let goodMove = false;
        if (item.kind === 'bomb') {
          if (S.gear === 'shield') {
            if (item.curVal === item.targetVal) {
              S.bossHp = Math.max(0, S.bossHp - item.curVal);
              goodMove = true;
              S.notice = 'bombReflected';
              S.coins += 25;
              S.lastBossHit = { kind: 'bomb', action: 'reflect', target: 'boss', amount: item.curVal, goodMove: true };
            } else if (item.curVal > item.targetVal) {
              S.playerHp = Math.max(0, S.playerHp - 12);
              S.notice = 'bombOvercharge';
              S.lastBossHit = { kind: 'bomb', action: 'overcharge', target: 'player', amount: 12, goodMove: false };
            } else {
              S.notice = 'bombTooWeak';
              S.lastBossHit = { kind: 'bomb', action: 'glanced', target: 'boss', amount: 0, goodMove: false };
            }
          } else {
            const dmg = Math.min(25, item.baseVal);
            S.playerHp = Math.max(0, S.playerHp - dmg);
            S.notice = 'bombWrongGear';
            S.lastBossHit = { kind: 'bomb', action: 'hitPlayer', target: 'player', amount: dmg, goodMove: false };
          }
        } else {
          if (S.gear === 'gloves') {
            if (item.curVal === item.targetVal) {
              S.playerHp = Math.min(S.maxPlayerHp, S.playerHp + item.curVal);
              goodMove = true;
              S.notice = 'healAbsorbed';
              S.coins += 18;
              S.lastBossHit = { kind: 'heal', action: 'absorb', target: 'player', amount: item.curVal, goodMove: true };
            } else {
              S.playerHp = Math.min(S.maxPlayerHp, S.playerHp + 5);
              S.notice = item.curVal > item.targetVal ? 'healOverdose' : 'healUnderdose';
              S.lastBossHit = { kind: 'heal', action: 'weakHeal', target: 'player', amount: 5, goodMove: false };
            }
          } else {
            const healAmt = Math.min(25, item.curVal);
            S.bossHp = Math.min(S.maxBossHp, S.bossHp + healAmt);
            S.notice = 'healReflectedBoss';
            S.lastBossHit = { kind: 'heal', action: 'reflectHeal', target: 'boss', amount: healAmt, goodMove: false };
          }
        }
        S.bossTurn += 1;
        S.charges = Math.max(0, S.maxBossTurns - S.bossTurn);
        S.good = Math.min(S.target, Math.round(((S.maxBossHp - S.bossHp) / S.maxBossHp) * S.target));
        S.hearts = Math.max(1, Math.ceil((S.playerHp / S.maxPlayerHp) * MAX_HEARTS));
        if (S.playerHp <= 0) S.hearts = 0;
        S.ok = goodMove;
        S.events = [S.notice];
        if (S.bossHp > 0 && S.playerHp > 0 && S.bossTurn < S.maxBossTurns) {
          if (S.bossQueue.length > 0) S.fallingItem = S.bossQueue.shift();
          else S.fallingItem = makeBossThrow(S.bossTurn, tools?.rand || (() => 0.5), S.seed !== 1);
        }
        return;
      }
      return;
    }

    const cur = S.obstacles[S.index];

    if (a.type === 'wait') {
      if (S.charges > 0) S.charges -= 1;
      else S.hearts = Math.max(0, S.hearts - 1);
      S.ok = false;
      S.notice = 'waited';
      S.events = ['waited'];
      return;
    }

    if (a.type === 'scale' && cur && S.charges > 0) {
      const oldH = S.height;
      const newH = applyRatio(oldH, a.num, a.den);
      S.height = newH;
      S.speed = speedOf(newH);
      S.charges = Math.max(0, S.charges - 1);
      S.ok = true;
      S.notice = newH > oldH ? 'grew' : newH < oldH ? 'shrunk' : 'sameSize';
      S.lastScale = { oldH, newH, num: a.num, den: a.den };
      S.events = [S.notice];
      return;
    }

    if (a.type === 'advance' && cur) {
      const pass = obstacleSatisfied(S.height, cur);
      S.lastEventPos = cur.x;
      if (pass) {
        cur.cleared = true;
        S.good += 1;
        S.index += 1;
        S.coins += cur.type === 'wall' ? 20 : cur.type === 'gate' ? 25 : (cur.type === 'exact' || cur.type === 'air') ? 22 : 15;
        S.ok = true;
        S.notice = cur.type === 'wall'
          ? 'wallSmashed'
          : cur.type === 'gate'
            ? 'gateCleared'
            : cur.type === 'exact'
              ? 'exactFit'
              : cur.type === 'air'
                ? 'airPassed'
                : 'holePassed';
        S.events = [S.notice];
      } else {
        S.hearts = Math.max(0, S.hearts - 1);
        S.bad += 1;
        S.ok = false;
        if (cur.type === 'exact' || (cur.type === 'air' && cur.exactH)) {
          S.notice = S.height > cur.exactH ? 'exactTooTall' : 'exactTooShort';
        } else {
          S.notice = cur.type === 'wall' ? 'tooSmall' : cur.type === 'gate' ? 'tooSlow' : 'tooTall';
        }
        S.events = [S.notice];
      }
      return;
    }
  }

  function progress(S) {
    if (S.mode === 'cook') {
      return Math.max(0, Math.min(1, S.good / S.target));
    }
    if (S.mode === 'boss') {
      return Math.max(0, Math.min(1, (S.maxBossHp - S.bossHp) / S.maxBossHp));
    }
    const cur = S.obstacles[S.index];
    let bonus = 0;
    if (cur) {
      if (obstacleSatisfied(S.height, cur)) bonus = 0.5;
      else {
        const plan = shortestPlan(S.height, cur);
        if (plan && plan.length === 1) bonus = 0.25;
      }
    }
    return Math.max(0, Math.min(1, (S.good + bonus) / S.target));
  }

  function observe(S) {
    if (S.mode === 'cook') {
      const order = S.orders[S.orderIdx];
      return {
        index: S.orderIdx,
        good: S.good,
        bad: S.bad,
        target: S.target,
        height: S.bowl.e,
        speed: S.bowl.w,
        hearts: S.hearts,
        charges: S.charges,
        coins: S.coins,
        obstacleType: 7,
        obstacleReq: order ? order.req.e : 0,
        airExact: order ? order.req.w : 0,
        gateDist: S.bowl.m,
        gateTime: order ? order.req.m : 0,
        ratios: [],
      };
    }

    if (S.mode === 'boss') {
      const item = S.fallingItem;
      return {
        index: S.bossTurn,
        good: S.good,
        bad: S.bad,
        target: S.target,
        height: item ? item.curVal : 0,
        speed: item ? item.baseVal : 0,
        hearts: S.playerHp,
        charges: S.charges,
        coins: S.coins,
        obstacleType: 6,
        obstacleReq: S.gear === 'shield' ? 1 : 2,
        airExact: item?.kind === 'bomb' ? 1 : 0,
        gateDist: item ? item.targetVal : 0,
        gateTime: S.bossHp,
        ratios: item ? item.ratios.map(([n, d]) => [n, d]) : [],
      };
    }

    const cur = S.obstacles[S.index];
    const typeCode = !cur ? 0
      : cur.type === 'hole' ? 1
      : cur.type === 'wall' ? 2
      : cur.type === 'gate' ? 3
      : cur.type === 'exact' ? 4
      : 5; // air
    const reqVal = !cur ? 0
      : cur.type === 'hole' ? cur.maxH
      : cur.type === 'wall' ? cur.minH
      : cur.type === 'gate' ? cur.minSpeed
      : cur.type === 'exact' ? cur.exactH
      : (cur.exactH || cur.maxH);
    return {
      index: S.index,
      good: S.good,
      bad: S.bad,
      target: S.target,
      height: S.height,
      speed: S.speed,
      hearts: S.hearts,
      charges: S.charges,
      coins: S.coins,
      obstacleType: typeCode,
      obstacleReq: reqVal,
      airExact: cur?.type === 'air' && cur?.exactH ? 1 : 0,
      gateDist: cur?.dist ?? 0,
      gateTime: cur?.time ?? 0,
      ratios: cur ? cur.ratios.map(([n, d]) => [n, d]) : [],
    };
  }

  const config = {
    family: 'scale-hopper',
    rounds: 7,
    browserTier: 1,
  };

  const GAME_RULES = {
    config,
    WORLDS,
    COOK_ORDERS,
    SCOOP_ML,
    selectedWorld: 0,
    speedOf,
    applyRatio,
    applyItemRatio,
    obstacleSatisfied,
    shortestPlan,
    cookMatched,
    applyBeastCatch,
    init(seed, tools) {
      return buildWorld(seed, config.browserTier, tools.rand, GAME_RULES.selectedWorld || 0);
    },
    status,
    actions,
    apply,
    tags,
    phase(S) {
      if (S.mode === 'cook') {
        if (S.orderIdx < 2) return 'opening';
        if (S.orderIdx < 4) return 'mid';
        return 'closing';
      }
      if (S.mode === 'boss') {
        if (S.bossTurn < 4) return 'opening';
        if (S.bossTurn < 9) return 'mid';
        return 'closing';
      }
      if (S.index < 2) return 'opening';
      if (S.index < 5) return 'mid';
      return 'closing';
    },
    progress,
    observe,
    env: {
      observe,
      task({ difficulty }, random) {
        const tier = Math.max(0, Math.min(TIERS.length - 1, difficulty ?? 1));
        const offset = 1 + Math.floor(random() * 997);
        return { tier, offset };
      },
      setup(S, task) {
        let word = (S.seed ^ Math.imul(task.spec.offset, 2654435761)) >>> 0;
        const random = () => {
          word = (Math.imul(word, 1664525) + 1013904223) >>> 0;
          return word / 4294967296;
        };
        Object.assign(S, buildWorld(S.seed, task.spec.tier, random, 0));
      },
      verify(S) {
        const outcome = status(S);
        return {
          success: outcome === 'won',
          outcome,
          score: S.coins + S.hearts * 15 + S.charges * 4,
          metrics: {
            completed: S.good,
            failed: S.bad,
            target: S.target,
            hearts: S.hearts,
            chargesLeft: S.charges,
            coins: S.coins,
          },
        };
      },
      counterfactual(S) {
        const alt = clone(S);
        alt._rng = (alt._rng ^ 0x45d9f3b) >>> 0;
        alt.future = alt.future.map((o) => ({ ...o, maxH: (o.maxH || 40) + 10 }));
        return [alt];
      },
    },
  };

  if (typeof window !== 'undefined') window.GAME_RULES = GAME_RULES;
  if (typeof globalThis !== 'undefined') globalThis.__SCALE_HOPPER_RULES__ = GAME_RULES;
})();
