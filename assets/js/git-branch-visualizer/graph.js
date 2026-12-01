export function buildGraph(commits) {
  const commitMap = {};
  commits.forEach(c => commitMap[c.hash] = c);

  const children = {};
  commits.forEach(c => {
    c.parents.forEach(p => {
      if (!children[p]) children[p] = [];
      children[p].push(c.hash);
    });
  });

  function isBoundary(hash) {
    const c = commitMap[hash];
    if (!c) return true; // external / unknown commit
    if (c.parents.length !== 1) return true; // root or merge
    const kids = children[hash] || [];
    if (kids.length !== 1) return true; // branch point or tip/leaf
    if (c.refs.length > 0) return true; // named ref
    return false;
  }

  function traceFragment(startHash) {
    let cur = startHash;
    const collected = [];
    while (true) {
      const c = commitMap[cur];
      if (!c) return { commits: collected, endHash: cur, external: true };
      if (isBoundary(cur)) return { commits: collected, endHash: cur, external: false };
      collected.push(cur);
      cur = c.parents[0];
    }
  }

  // boundary nodes in original (topo, newest-first) order
  const boundaryOrder = commits.filter(c => isBoundary(c.hash));

  const nodes = [];
  const nodeByHash = {};
  const edges = [];
  const lanes = []; // lanes[i] = hash we expect next in that lane, or null

  let row = 0;
  boundaryOrder.forEach(c => {
    const hash = c.hash;
    const matching = [];
    lanes.forEach((expected, i) => { if (expected === hash) matching.push(i); });
    let lane;
    if (matching.length > 0) {
      lane = matching[0];
      matching.slice(1).forEach(i => { lanes[i] = null; });
    } else {
      lane = lanes.findIndex(l => l === null || l === undefined);
      if (lane === -1) lane = lanes.length;
    }

    const node = {
      hash, lane, row,
      refs: c.refs, branchLabel: pickLabel(c.refs), branchInferred: false,
      author: c.author, date: c.date, subject: c.subject,
      isRoot: c.parents.length === 0,
      isMerge: c.parents.length > 1,
      isLeaf: !(children[hash] && children[hash].length > 0)
    };
    nodes.push(node);
    nodeByHash[hash] = node;
    row++;

    const parentEdges = c.parents.map(p => traceFragment(p));
    if (parentEdges.length > 0) {
      lanes[lane] = parentEdges[0].endHash;
      for (let k = 1; k < parentEdges.length; k++) {
        const eh = parentEdges[k].endHash;
        if (!lanes.includes(eh)) {
          let newLane = lanes.findIndex(l => l === null || l === undefined);
          if (newLane === -1) newLane = lanes.length;
          lanes[newLane] = eh;
        }
      }
    } else {
      lanes[lane] = null;
    }

    parentEdges.forEach((fe, idx) => {
      edges.push({
        id: "e" + edges.length,
        fromHash: hash,
        toHash: fe.endHash,
        commits: fe.commits.map(h => commitMap[h]),
        external: fe.external,
        isPrimary: idx === 0
      });
    });
  });

  // handle any edge endpoints that never got a node (external / missing parent)
  edges.forEach(e => {
    if (!nodeByHash[e.toHash]) {
      const node = {
        hash: e.toHash, lane: nodeByHash[e.fromHash].lane, row: row,
        refs: [], branchLabel: null, author: "", date: "", subject: "(external / not in log)",
        isRoot: true, isMerge: false, isLeaf: true, isExternal: true
      };
      nodes.push(node);
      nodeByHash[e.toHash] = node;
      row++;
    }
  });

  // Propagate branch names down the primary (first-parent) chain so commits
  // that sit *before* any ref still carry the branch they belong to.
  nodes.forEach(n => {
    if (!n.branchLabel) return;
    const primaryEdge = edges.find(e => e.fromHash === n.hash && e.isPrimary);
    if (primaryEdge) {
      const target = nodeByHash[primaryEdge.toHash];
      if (target && !target.branchLabel) {
        target.branchLabel = n.branchLabel;
        target.branchInferred = true;
      }
    }
  });
  edges.forEach(e => {
    const from = nodeByHash[e.fromHash];
    e.branchLabel = from ? from.branchLabel : null;
  });

  return { nodes, edges, nodeByHash, laneCount: Math.max(1, lanes.length) };
}

function pickLabel(refs) {
  if (!refs || refs.length === 0) return null;
  const nonTag = refs.find(r => !r.toLowerCase().startsWith("tag:"));
  const raw = nonTag || refs[0];
  return raw.replace(/^HEAD\s*->\s*/, "").replace(/^tag:\s*/, "");
}
