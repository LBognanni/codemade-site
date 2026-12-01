import { buildGraph } from "./graph.js";
import { parseLog, US } from "./log.js";

const EXAMPLE_LOG = [
  ["b1b1b10000000000000000000000000000000b","a3a3a30000000000000000000000000000000a","feature-b","Bea Brancher","2024-01-10T10:00:00-05:00","Add login retry logic"],
  ["c1c1c10000000000000000000000000000000c","a1a1a10000000000000000000000000000000a","feature-c","Cass Coder","2024-01-08T09:00:00-05:00","Prototype alternate parser"],
  ["a3a3a30000000000000000000000000000000a","a2a2a20000000000000000000000000000000a","feature-a","Ann Author","2024-01-09T14:00:00-05:00","Wire up new API client"],
  ["a2a2a20000000000000000000000000000000a","a1a1a10000000000000000000000000000000a","","Ann Author","2024-01-07T14:00:00-05:00","Add request retries"],
  ["a1a1a10000000000000000000000000000000a","2b2b2b0000000000000000000000000000000b","","Ann Author","2024-01-05T11:00:00-05:00","Scaffold feature module"],
  ["2b2b2b0000000000000000000000000000000b","1a1a1a0000000000000000000000000000000a","HEAD -> main","Mo Maintainer","2024-01-03T08:00:00-05:00","Release 1.2.0"],
  ["1a1a1a0000000000000000000000000000000a","","","Mo Maintainer","2024-01-01T08:00:00-05:00","Initial commit"]
].map(r => r.join(US)).join("\n");

const els = {
  input: document.getElementById("input"),
  btnRender: document.getElementById("btn-render"),
  btnExample: document.getElementById("btn-example"),
  btnBack: document.getElementById("btn-back"),
  error: document.getElementById("error"),
  intro: document.getElementById("intro"),
  workspace: document.getElementById("workspace"),
  graphWrap: document.getElementById("graph-wrap"),
  headerStats: document.getElementById("header-stats"),
  copyCmd: document.getElementById("copy-cmd"),
  cmdText: document.getElementById("cmd-text"),
};

els.copyCmd.addEventListener("click", () => {
  navigator.clipboard.writeText(els.cmdText.textContent).then(() => {
    els.copyCmd.textContent = "Copied";
    setTimeout(() => els.copyCmd.textContent = "Copy", 1200);
  });
});

els.btnExample.addEventListener("click", () => {
  els.input.value = EXAMPLE_LOG;
});

els.btnBack.addEventListener("click", () => {
  els.workspace.classList.remove("active");
  els.intro.style.display = "block";
  els.btnBack.style.display = "none";
  els.headerStats.textContent = "";
});

els.btnRender.addEventListener("click", () => {
  els.error.textContent = "";
  try {
    const text = els.input.value.trim();
    if (!text) { els.error.textContent = "Paste some git log output first."; return; }
    const commits = parseLog(text);
    if (commits.length === 0) { els.error.textContent = "Couldn't find any parsable commit lines. Check the format matches the command above."; return; }
    const graph = buildGraph(commits);
    renderGraph(graph);
    els.intro.style.display = "none";
    els.workspace.classList.add("active");
    els.btnBack.style.display = "inline-block";
    els.headerStats.textContent = commits.length + " commits parsed \u00b7 " + graph.nodes.length + " nodes \u00b7 " + graph.edges.length + " fragments";
  } catch (e) {
    console.error(e);
    els.error.textContent = "Error: " + e.message;
  }
});

// ---------- Rendering ----------
const LANE_W = 130;
const ROW_H = 78;
const MARGIN_X = 60;
const MARGIN_Y = 40;
const PALETTE = ["#5eead4", "#f5a962", "#c792ea", "#7dc4e4", "#f07178", "#a6e22e", "#ffcb6b", "#82aaff"];

const NEUTRAL = "#5b6472";
function branchColor(label) {
  if (!label) return NEUTRAL;
  let h = 0;
  for (let i = 0; i < label.length; i++) h = (h * 31 + label.charCodeAt(i)) >>> 0;
  return PALETTE[h % PALETTE.length];
}

function pos(node) {
  return { x: MARGIN_X + node.lane * LANE_W, y: MARGIN_Y + node.row * ROW_H };
}

function short(hash) { return hash.slice(0, 7); }

function renderGraph(graph) {
  const { nodes, edges, nodeByHash } = graph;
  const maxLane = Math.max(...nodes.map(n => n.lane), 0);
  const maxRow = Math.max(...nodes.map(n => n.row), 0);
  const width = MARGIN_X * 2 + (maxLane + 1) * LANE_W;
  const height = MARGIN_Y * 2 + (maxRow + 1) * ROW_H;

  const svgNS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("width", Math.max(width, 400));
  svg.setAttribute("height", Math.max(height, 300));
  svg.setAttribute("viewBox", "0 0 " + Math.max(width, 400) + " " + Math.max(height, 300));

  const edgeLayer = document.createElementNS(svgNS, "g");
  const nodeLayer = document.createElementNS(svgNS, "g");
  svg.appendChild(edgeLayer);
  svg.appendChild(nodeLayer);

  let selectedEl = null;

  edges.forEach(edge => {
    const from = nodeByHash[edge.fromHash];
    const to = nodeByHash[edge.toHash];
    if (!from || !to) return;
    const p1 = pos(from), p2 = pos(to);
    const color = branchColor(edge.branchLabel);

    let d;
    if (p1.x === p2.x) {
      d = `M ${p1.x} ${p1.y} L ${p2.x} ${p2.y}`;
    } else {
      const midY = (p1.y + p2.y) / 2;
      d = `M ${p1.x} ${p1.y} C ${p1.x} ${midY}, ${p2.x} ${midY}, ${p2.x} ${p2.y}`;
    }

    const hit = document.createElementNS(svgNS, "path");
    hit.setAttribute("d", d);
    hit.setAttribute("class", "edge-hit");

    const visible = document.createElementNS(svgNS, "path");
    visible.setAttribute("d", d);
    visible.setAttribute("class", "edge-path");
    visible.setAttribute("stroke", color);
    visible.style.color = color;
    if (!edge.branchLabel) visible.setAttribute("stroke-dasharray", "3 4");

    function select() {
      if (selectedEl) selectedEl.classList.remove("selected");
      visible.classList.add("selected");
      selectedEl = visible;
      showFragment(edge, from, to, color);
    }
    hit.addEventListener("click", select);
    visible.addEventListener("click", select);

    edgeLayer.appendChild(visible);
    edgeLayer.appendChild(hit);

    if (edge.branchLabel && edge.commits.length > 0) {
      const label = document.createElementNS(svgNS, "text");
      label.setAttribute("x", (p1.x + p2.x) / 2 + 10);
      label.setAttribute("y", (p1.y + p2.y) / 2);
      label.setAttribute("class", "edge-label");
      label.setAttribute("fill", color);
      label.textContent = edge.branchLabel;
      edgeLayer.appendChild(label);
    }
  });

  nodes.forEach(node => {
    const p = pos(node);
    const color = branchColor(node.branchLabel);
    const g = document.createElementNS(svgNS, "g");

    const circle = document.createElementNS(svgNS, "circle");
    circle.setAttribute("cx", p.x);
    circle.setAttribute("cy", p.y);
    circle.setAttribute("r", node.isMerge || node.isRoot ? 8 : 6.5);
    circle.setAttribute("class", "node-circle");
    circle.setAttribute("fill", node.isExternal ? "#3a4152" : "#0b0e14");
    circle.setAttribute("stroke", color);

    circle.addEventListener("click", () => {
      if (selectedEl) selectedEl.classList.remove("selected");
      circle.classList.add("selected");
      selectedEl = circle;
      showCommit(node, color);
    });

    g.appendChild(circle);

    let labelY = p.y - 6;
    if (node.refs && node.refs.length) {
      const refText = document.createElementNS(svgNS, "text");
      refText.setAttribute("x", p.x + 12);
      refText.setAttribute("y", labelY);
      refText.setAttribute("class", "node-ref");
      refText.setAttribute("fill", color);
      refText.textContent = node.refs.join(", ");
      g.appendChild(refText);
      labelY += 12;
    } else if (node.branchLabel) {
      const inferredText = document.createElementNS(svgNS, "text");
      inferredText.setAttribute("x", p.x + 12);
      inferredText.setAttribute("y", labelY);
      inferredText.setAttribute("class", "node-ref-inferred");
      inferredText.setAttribute("fill", color);
      inferredText.textContent = "(" + node.branchLabel + ")";
      g.appendChild(inferredText);
      labelY += 12;
    }

    const hashText = document.createElementNS(svgNS, "text");
    hashText.setAttribute("x", p.x + 12);
    hashText.setAttribute("y", labelY + 4);
    hashText.setAttribute("class", "node-label");
    hashText.textContent = node.isExternal ? "external" : short(node.hash);
    g.appendChild(hashText);

    nodeLayer.appendChild(g);
  });

  els.graphWrap.innerHTML = "";
  els.graphWrap.appendChild(svg);
  renderLegend(nodes);
}

function renderLegend(nodes) {
  const labels = new Map();
  nodes.forEach(n => {
    if (!n.branchLabel || n.isExternal) return;
    if (!labels.has(n.branchLabel)) labels.set(n.branchLabel, branchColor(n.branchLabel));
  });
  const el = document.getElementById("panel-legend");
  if (labels.size === 0) { el.innerHTML = ""; return; }
  let html = '<div class="legend-title">Branches</div>';
  labels.forEach((color, name) => {
    html += `<div class="legend-row"><span class="legend-swatch" style="background:${color}"></span>${escapeHtml(name)}</div>`;
  });
  html += `<div class="legend-row"><span class="legend-swatch" style="background:${NEUTRAL}"></span><em>unassigned / ambiguous</em></div>`;
  el.innerHTML = html;
}

function showCommit(node, color) {
  const panel = document.getElementById("panel-detail");
  panel.innerHTML = "";
  const h2 = document.createElement("h2");
  h2.textContent = "Commit";
  h2.style.color = color;
  panel.appendChild(h2);

  const sub = document.createElement("div");
  sub.className = "panel-sub";
  sub.textContent = node.isExternal ? node.hash + " (not present in the pasted log)" : node.hash;
  panel.appendChild(sub);

  if (node.refs && node.refs.length) {
    const legend = document.createElement("div");
    legend.className = "legend-row";
    legend.innerHTML = `<span class="legend-swatch" style="background:${color}"></span> ${escapeHtml(node.refs.join(", "))}`;
    panel.appendChild(legend);
  } else if (node.branchLabel) {
    const legend = document.createElement("div");
    legend.className = "legend-row";
    legend.innerHTML = `<span class="legend-swatch" style="background:${color}"></span> Inferred branch: <strong style="color:${color}">${escapeHtml(node.branchLabel)}</strong> (no ref here, carried over from history)`;
    panel.appendChild(legend);
  }

  if (!node.isExternal) {
    panel.appendChild(commitCard({ hash: node.hash, subject: node.subject, author: node.author, date: node.date }));
    const tags = [];
    if (node.isRoot) tags.push("root commit");
    if (node.isMerge) tags.push("merge commit");
    if (node.isLeaf) tags.push("branch tip / leaf");
    if (!node.branchLabel) tags.push("not an ancestor of any ref \u2014 branch unknown");
    if (tags.length) {
      const t = document.createElement("div");
      t.className = "frag-empty";
      t.textContent = tags.join(" \u00b7 ");
      panel.appendChild(t);
    }
  }
}

function showFragment(edge, from, to, color) {
  const panel = document.getElementById("panel-detail");
  panel.innerHTML = "";
  const h2 = document.createElement("h2");
  h2.textContent = "Fragment";
  h2.style.color = color;
  panel.appendChild(h2);

  const sub = document.createElement("div");
  sub.className = "panel-sub";
  sub.textContent = short(from.hash) + (from.refs.length ? " (" + from.refs.join(", ") + ")" : "") +
    "  \u2192  " + (edge.external ? edge.toHash + " (external)" : short(to.hash) + (to.refs && to.refs.length ? " (" + to.refs.join(", ") + ")" : ""));
  panel.appendChild(sub);

  const branchLine = document.createElement("div");
  branchLine.className = "legend-row";
  branchLine.innerHTML = `<span class="legend-swatch" style="background:${color}"></span> Branch: <strong style="color:${color}">${escapeHtml(edge.branchLabel || "unassigned / ambiguous")}</strong>`;
  panel.appendChild(branchLine);

  if (edge.commits.length === 0) {
    const e = document.createElement("div");
    e.className = "frag-empty";
    e.textContent = "No intermediate commits \u2014 these two nodes connect directly.";
    panel.appendChild(e);
    return;
  }

  const count = document.createElement("div");
  count.className = "legend-row";
  count.textContent = edge.commits.length + " commit" + (edge.commits.length === 1 ? "" : "s") + " on this fragment";
  panel.appendChild(count);

  edge.commits.forEach(c => panel.appendChild(commitCard(c)));
}

function commitCard(c) {
  const card = document.createElement("div");
  card.className = "commit-card";
  const hash = document.createElement("div");
  hash.className = "hash";
  hash.textContent = short(c.hash);
  const subject = document.createElement("div");
  subject.className = "subject";
  subject.textContent = c.subject || "(no subject)";
  const meta = document.createElement("div");
  meta.className = "meta";
  meta.textContent = (c.author || "unknown") + "  \u00b7  " + formatDate(c.date);
  card.appendChild(hash);
  card.appendChild(subject);
  card.appendChild(meta);
  return card;
}

function formatDate(d) {
  if (!d) return "";
  const parsed = new Date(d);
  if (isNaN(parsed.getTime())) return d;
  return parsed.toISOString().slice(0, 16).replace("T", " ");
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
}
