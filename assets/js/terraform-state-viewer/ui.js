import { normalize } from "./state.js";
import {
  NONE,
  countDataSources,
  dimensionOptions,
  filterResources,
  searchOptions,
  tagKeyOptions,
  tagValueOptions,
} from "./filters.js";

const $ = (id) => document.getElementById(id);
const root = document.querySelector(".tfsv");
const PAGE = 150;

let items = [];                 // normalized resource instances
let filters = {};               // dim -> Set of selected values
let showData = false;
let tagFilters = {};            // tag key -> Set of selected values (empty = no filter)
const tagOpen = new Set();
let tagKeyQuery = "";
let query = "";
let shown = PAGE;
const groupSearch = {};         // dim -> text

const DIMS = [
  { key: "account", title: "AWS Accounts" },
  { key: "type",    title: "Resource Types" },
  { key: "module",  title: "Modules" },
];

/* ---------- loading ---------- */

function load(text, label) {
  $("err").textContent = "";
  let json;
  try { json = JSON.parse(text); } catch (e) { $("err").textContent = "Invalid JSON: " + e.message; return; }
  try { items = normalize(json); } catch (e) { $("err").textContent = e.message; return; }
  if (!items.length) { $("err").textContent = "No resources found in this state."; return; }

  filters = {};
  for (const d of DIMS) filters[d.key] = new Set(items.map((i) => i[d.key]));
  query = ""; $("q").value = ""; shown = PAGE; tagFilters = {}; tagOpen.clear(); tagKeyQuery = "";
  for (const k in groupSearch) delete groupSearch[k];
  $("fileLabel").textContent = label || "pasted JSON";
  $("loadView").classList.add("hidden");
  $("mainView").classList.remove("hidden");
  $("loadAnother").classList.remove("hidden");
  root.classList.remove("vibelet-compact");   // results: fill the viewport
  renderSidebar();
  renderList();
}

function readFile(f) {
  const r = new FileReader();
  r.onload = () => load(r.result, f.name);
  r.readAsText(f);
}

$("pick").onclick = () => $("file").click();
$("file").onchange = (e) => e.target.files[0] && readFile(e.target.files[0]);
$("parseBtn").onclick = () => $("paste").value.trim() ? load($("paste").value) : ($("err").textContent = "Paste some JSON first.");
$("loadAnother").onclick = () => {
  $("mainView").classList.add("hidden"); $("loadView").classList.remove("hidden");
  $("loadAnother").classList.add("hidden"); $("fileLabel").textContent = "";
  root.classList.add("vibelet-compact");      // load screen: size to content
};
const drop = $("drop");
["dragenter", "dragover"].forEach((ev) => document.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add("over"); }));
["dragleave", "drop"].forEach((ev) => document.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove("over"); }));
document.addEventListener("drop", (e) => { const f = e.dataTransfer.files[0]; if (f) readFile(f); });

/* ---------- sidebar ---------- */

function renderSidebar() {
  const sb = $("sidebar");
  sb.textContent = "";
  const selections = { filters, tagFilters, showData, query };

  const tg = document.createElement("label");
  tg.className = "toggle";
  const cb = document.createElement("input"); cb.type = "checkbox"; cb.checked = showData;
  cb.onchange = () => { showData = cb.checked; refresh(); };
  const nData = countDataSources(items);
  tg.append(cb, document.createTextNode(`Include data sources (${nData})`));
  sb.append(tg);

  for (const d of DIMS) {
    const options = dimensionOptions(items, d.key, selections);

    const g = document.createElement("div"); g.className = "group";
    const head = document.createElement("div"); head.className = "ghead";
    const h = document.createElement("h2"); h.textContent = `${d.title} (${options.length})`;
    const links = document.createElement("span"); links.className = "links";
    const all = document.createElement("a"); all.textContent = "all";
    const none = document.createElement("a"); none.textContent = "none";
    all.onclick = () => { options.forEach(({ value }) => filters[d.key].add(value)); refresh(); };
    none.onclick = () => { options.forEach(({ value }) => filters[d.key].delete(value)); refresh(); };
    links.append(all, none); head.append(h, links); g.append(head);

    let search;
    if (options.length > 8) {
      search = document.createElement("input"); search.type = "text"; search.className = "gsearch";
      search.placeholder = "Filter list…"; search.value = groupSearch[d.key] || "";
      g.append(search);
    }
    const opts = document.createElement("div"); opts.className = "opts"; g.append(opts);

    const fill = () => {
      opts.textContent = "";
      for (const { value, count } of searchOptions(options, groupSearch[d.key] || "")) {
        const row = document.createElement("label"); row.className = "opt" + (count === 0 ? " zero" : "");
        const box = document.createElement("input"); box.type = "checkbox"; box.checked = filters[d.key].has(value);
        box.onchange = () => { box.checked ? filters[d.key].add(value) : filters[d.key].delete(value); refresh(); };
        const lbl = document.createElement("span"); lbl.className = "lbl"; lbl.textContent = value; lbl.title = value;
        const cnt = document.createElement("span"); cnt.className = "cnt"; cnt.textContent = count;
        row.append(box, lbl, cnt); opts.append(row);
      }
    };
    fill();
    if (search) search.oninput = () => { groupSearch[d.key] = search.value; fill(); };
    sb.append(g);
  }
  renderTagGroup(sb, selections);
}

function renderTagGroup(sb, selections) {
  const keys = tagKeyOptions(items, selections.showData);
  const g = document.createElement("div"); g.className = "group";
  const head = document.createElement("div"); head.className = "ghead";
  const h = document.createElement("h2"); h.textContent = `Tags (${keys.length})`;
  const links = document.createElement("span"); links.className = "links";
  const clear = document.createElement("a"); clear.textContent = "clear";
  clear.onclick = () => { tagFilters = {}; refresh(); };
  links.append(clear); head.append(h, links); g.append(head);
  if (!keys.length) {
    const n = document.createElement("div"); n.className = "hint"; n.textContent = "No tags found in this state.";
    g.append(n); sb.append(g); return;
  }
  if (keys.length > 8) {
    const ks = document.createElement("input"); ks.type = "text"; ks.className = "gsearch"; ks.placeholder = "Filter tag keys…"; ks.value = tagKeyQuery;
    ks.oninput = () => { tagKeyQuery = ks.value; drawKeys(); };
    g.append(ks);
  }
  const wrap = document.createElement("div"); g.append(wrap);

  const drawKeys = () => {
    wrap.textContent = "";
    for (const { value: key, count } of searchOptions(keys, tagKeyQuery, tagFilters)) {
      const sel = tagFilters[key] || new Set();
      const d = document.createElement("details"); d.className = "tag"; d.open = tagOpen.has(key) || sel.size > 0;
      d.ontoggle = () => { d.open ? tagOpen.add(key) : tagOpen.delete(key); };
      const sum = document.createElement("summary");
      const kk = document.createElement("span"); kk.className = "k"; kk.textContent = key; kk.title = key;
      sum.append(kk);
      if (sel.size) { const b = document.createElement("span"); b.className = "sel"; b.textContent = sel.size; sum.append(b); }
      const kc = document.createElement("span"); kc.className = "cnt"; kc.style.cssText = "color:var(--tf-muted);font-size:12px"; kc.textContent = count;
      sum.append(kc); d.append(sum);

      const options = tagValueOptions(items, key, selections);
      const body = document.createElement("div"); body.className = "body";
      let vs;
      if (options.length > 8) {
        vs = document.createElement("input"); vs.type = "text"; vs.className = "gsearch"; vs.placeholder = "Filter values…";
        body.append(vs);
      }
      const opts = document.createElement("div"); opts.className = "opts"; body.append(opts);
      const fill = () => {
        opts.textContent = "";
        for (const { value, label, count } of searchOptions(options, vs?.value || "")) {
          const row = document.createElement("label"); row.className = "opt" + (count === 0 ? " zero" : "");
          const box = document.createElement("input"); box.type = "checkbox"; box.checked = sel.has(value);
          box.onchange = () => {
            const set = tagFilters[key] || (tagFilters[key] = new Set());
            box.checked ? set.add(value) : set.delete(value);
            tagOpen.add(key); refresh();
          };
          const lbl = document.createElement("span"); lbl.className = "lbl"; lbl.textContent = label; lbl.title = label;
          if (value === NONE) lbl.style.fontStyle = "italic";
          const cnt = document.createElement("span"); cnt.className = "cnt"; cnt.textContent = count;
          row.append(box, lbl, cnt); opts.append(row);
        }
      };
      fill(); if (vs) vs.oninput = fill;
      d.append(body); wrap.append(d);
    }
  };
  drawKeys();
  sb.append(g);
}

function refresh() { shown = PAGE; renderSidebar(); renderList(); }

/* ---------- list ---------- */

function chip(text, cls) { const s = document.createElement("span"); s.className = "chip " + (cls || ""); s.textContent = text; return s; }

function renderRes(it) {
  const el = document.createElement("div"); el.className = "res";
  const top = document.createElement("div"); top.className = "top";
  const main = document.createElement("div"); main.className = "main";

  const type = document.createElement("div"); type.className = "type mono"; type.textContent = it.type;
  if (it.mode === "data") { const m = document.createElement("span"); m.className = "mode"; m.textContent = "data"; type.append(m); }
  main.append(type);
  if (it.fname) { const n = document.createElement("div"); n.className = "name"; n.textContent = it.fname; main.append(n); }
  const addr = document.createElement("div"); addr.className = "addr mono"; addr.textContent = it.address; main.append(addr);

  const chips = document.createElement("div"); chips.className = "chips";
  if (it.account !== "(not AWS)") chips.append(chip("account " + it.account, "acct"));
  chips.append(chip(it.module, "mod"));
  if (it.region) chips.append(chip(it.region));
  for (const k in tagFilters) if (tagFilters[k].size && it.tags[k] !== undefined) chips.append(chip(`${k}=${it.tags[k]}`, "tag"));
  main.append(chips);

  const caret = document.createElement("span"); caret.className = "caret"; caret.textContent = "▶";
  top.append(main, caret);

  const attrs = document.createElement("div"); attrs.className = "attrs";
  let built = false;
  top.onclick = () => {
    el.classList.toggle("open");
    if (el.classList.contains("open") && !built) {
      built = true;
      const json = JSON.stringify(it.raw, null, 2);
      const copy = document.createElement("button"); copy.className = "copy"; copy.textContent = "Copy";
      copy.onclick = () => navigator.clipboard.writeText(json).then(() => { copy.textContent = "Copied"; setTimeout(() => copy.textContent = "Copy", 1200); });
      const pre = document.createElement("pre"); pre.className = "mono"; pre.textContent = json;
      attrs.append(copy, pre);
    }
  };
  el.append(top, attrs);
  return el;
}

function renderList() {
  const list = $("list"); list.textContent = "";
  const { resources, total } = filterResources(items, { filters, tagFilters, showData, query });
  $("count").textContent = `${resources.length} of ${total} resources`;
  if (!resources.length) { const e = document.createElement("div"); e.className = "empty"; e.textContent = "No resources match the current filters."; list.append(e); return; }
  for (const it of resources.slice(0, shown)) list.append(renderRes(it));
  if (resources.length > shown) {
    const b = document.createElement("button"); b.className = "more"; b.textContent = `Show more (${resources.length - shown} remaining)`;
    b.onclick = () => { shown += PAGE; renderList(); };
    list.append(b);
  }
}

$("q").oninput = (e) => { query = e.target.value; refresh(); };
$("expandAll").onclick = () => document.querySelectorAll("#list .res:not(.open) .top").forEach((t) => t.click());
$("collapseAll").onclick = () => document.querySelectorAll("#list .res.open .top").forEach((t) => t.click());
