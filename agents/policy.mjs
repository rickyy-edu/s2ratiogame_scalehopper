// Informed Rate & Ratio policy for Scale Hopper across all 4 Worlds.
function speedOf(h) {
  if (h <= 40) return 8;
  if (h <= 80) return 5;
  return 3;
}

function satisfied(h, obs) {
  if (obs.obstacleType === 1) return h <= obs.obstacleReq;
  if (obs.obstacleType === 2) return h >= obs.obstacleReq;
  if (obs.obstacleType === 3) return speedOf(h) * obs.gateTime >= obs.gateDist;
  if (obs.obstacleType === 4) return h === obs.obstacleReq;
  if (obs.obstacleType === 5) return obs.airExact ? h === obs.obstacleReq : h <= obs.obstacleReq;
  return true;
}

export function chooseAction(_config, view) {
  const obs = view.observation;
  const rawLegal = view.legal || view.legalActions || [];
  const legal = new Set(rawLegal.map((a) => (typeof a === 'string' ? a : a.id)));
  if (legal.size === 0) return null;

  // World 3 Monster Kitchen: obstacleType === 7
  // bowl = { e: obs.height, w: obs.speed, m: obs.gateDist }, req = { e: obs.obstacleReq, w: obs.airExact, m: obs.gateTime }
  if (obs.obstacleType === 7) {
    if (obs.height > obs.obstacleReq || obs.speed > obs.airExact || obs.gateDist > obs.gateTime) {
      if (legal.has('scale-3')) return 'scale-3';
    }
    if (obs.height < obs.obstacleReq && legal.has('scale-0')) return 'scale-0';
    if (obs.speed < obs.airExact && legal.has('scale-1')) return 'scale-1';
    if (obs.gateDist < obs.gateTime && legal.has('scale-2')) return 'scale-2';
    if (legal.has('advance')) return 'advance';
    return [...legal][0];
  }

  // World 4 Boss Castle: obstacleType === 6
  // gear: obs.obstacleReq (1 = shield, 2 = gloves); item kind: obs.airExact (1 = bomb, 0 = heal);
  // obs.height = item.curVal, obs.speed = item.baseVal, obs.gateDist = item.targetVal
  if (obs.obstacleType === 6) {
    const needGear = obs.airExact === 1 ? 1 : 2;
    if (obs.obstacleReq !== needGear && legal.has('toggle-gear')) {
      return 'toggle-gear';
    }
    if (obs.height !== obs.gateDist && (obs.ratios?.length || 0) > 0) {
      let bestSlot = 0;
      let bestDiff = Infinity;
      for (let i = 0; i < obs.ratios.length; i++) {
        if (!legal.has(`scale-${i}`)) continue;
        const [n, d] = obs.ratios[i];
        const nextVal = Math.max(2, Math.min(120, Math.round((obs.speed * n) / d)));
        const diff = Math.abs(nextVal - obs.gateDist);
        if (diff < bestDiff) {
          bestDiff = diff;
          bestSlot = i;
        }
      }
      if (legal.has(`scale-${bestSlot}`)) return `scale-${bestSlot}`;
    }
    if (legal.has('advance')) return 'advance';
    return [...legal][0];
  }

  if (satisfied(obs.height, obs) && legal.has('advance')) {
    return 'advance';
  }

  // Worlds 1 & 2: BFS shortest ratio scaling path using only visible ratio buttons
  const ratios = obs.ratios || [];
  const queue = [{ h: obs.height, first: null, depth: 0 }];
  const seen = new Set([obs.height]);
  while (queue.length) {
    const cur = queue.shift();
    if (cur.depth >= 3) continue;
    for (let i = 0; i < ratios.length; i++) {
      const id = `scale-${i}`;
      if (cur.depth === 0 && !legal.has(id)) continue;
      const [num, den] = ratios[i];
      const nh = Math.max(20, Math.min(240, Math.round((cur.h * num) / den)));
      if (seen.has(nh)) continue;
      const first = cur.first ?? id;
      if (satisfied(nh, obs)) return first;
      seen.add(nh);
      queue.push({ h: nh, first, depth: cur.depth + 1 });
    }
  }

  return [...legal][0];
}
