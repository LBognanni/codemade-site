import { parseDocs } from './documents.js';
import { evaluate, JqError, parse, short, type } from './interpreter.js';

const app = document.querySelector('.webjq');
const $ = id => app.querySelector(`#${id}`);
const store = {
  get(key) {
    try { return localStorage.getItem(`webjq.${key}`); }
    catch { return null; }
  },
  set(key, value) {
    try { localStorage.setItem(`webjq.${key}`, value); }
    catch { /* The editor still works with local storage disabled. */ }
  }
};

const escapeHtml = text => text.replace(/[&<>]/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;'
})[char]);
const jsonTokens = /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g;
function highlight(json) {
  return escapeHtml(json).replace(jsonTokens, (token, string, colon, literal) => {
    if (colon) return `<span class="k">${string}</span>${colon}`;
    if (string) return `<span class="s">${string}</span>`;
    if (literal) return `<span class="l">${literal}</span>`;
    return `<span class="n">${token}</span>`;
  });
}

function formatBytes(size) {
  if (size < 1024) return `${size} B`;
  if (size < 1048576) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / 1048576).toFixed(1)} MB`;
}

const SAMPLE = `{
  "store": "Harbor Books",
  "updated": "2026-11-28T09:30:00Z",
  "books": [
    {"id": 101, "title": "The Salt Road", "author": "M. Okafor", "price": 18.5, "tags": ["travel", "history"], "stock": 4},
    {"id": 102, "title": "Small Engines", "author": "R. Lindqvist", "price": 32, "tags": ["technical"], "stock": 0},
    {"id": 103, "title": "Night Ferry", "author": "M. Okafor", "price": 14.99, "tags": ["fiction"], "stock": 12},
    {"id": 104, "title": "A Field Guide to Moss", "author": "J. Arden", "price": 22, "tags": ["nature", "guide"], "stock": 7}
  ],
  "staff": {"manager": "Priya", "weekend": ["Tom", "Ana"]}
}`;
const EXAMPLES = [
  '.books[] | select(.stock > 0) | {title, price}',
  '.books | map(.price) | add',
  '.books | group_by(.author) | map({author: .[0].author, count: length})',
  '[.books[].tags[]] | unique',
  '.books[] | "\\(.title) — $\\(.price)"',
  '.books |= sort_by(-.price) | .books[0].title',
  '[paths(type == "number")] | length',
  '.books[] | [.id, .title, .price] | @csv'
];
const MAX_RESULTS = 20000;
const flags = { c: false, r: false, s: false, n: false };
const savedHistory = readStoredJson('hist');
const history = Array.isArray(savedHistory) ? savedHistory : [];
let historyIndex = -1;
let docs = [];
let lastText = '';

function readStoredJson(key) {
  try { return JSON.parse(store.get(key)); }
  catch { return null; }
}

function showWorkspace(open) {
  $('paste').hidden = open;
  $('work').hidden = !open;
  app.classList.toggle('vibelet-compact', !open);
}

function loadInput(raw) {
  docs = parseDocs(raw);
  const text = docs.map(doc => JSON.stringify(doc, null, 2)).join('\n');
  $('src').innerHTML = text.length < 800000 ? highlight(text) : escapeHtml(text);
  const inputType = docs.length === 1 ? type(docs[0]) : `${docs.length} documents`;
  $('srcinfo').textContent = `${inputType} · ${formatBytes(new Blob([raw]).size)}`;
  showWorkspace(true);
}

function continueToWorkspace() {
  const raw = $('json').value;
  try {
    loadInput(raw);
  } catch (error) {
    $('pmsg').textContent = error.message;
    return;
  }
  $('pmsg').textContent = '';
  if (raw.length < 2e6) store.set('json', raw);
  $('cmd').focus();
  run();
}

function run() {
  const command = $('cmd').value;
  const filter = command.trim() || '.';
  const out = $('out');
  const status = $('status');
  store.set('cmd', command);
  if (filter !== '.' && history[0] !== filter) {
    history.unshift(filter);
    if (history.length > 50) history.length = 50;
    store.set('hist', JSON.stringify(history));
  }
  historyIndex = -1;

  let ast;
  try {
    ast = parse(filter);
  } catch (error) {
    out.innerHTML = `<span class="e">${escapeHtml(`jq: syntax error: ${error.message}`)}</span>`;
    status.textContent = 'syntax error';
    lastText = '';
    return;
  }

  const inputs = flags.n ? [null] : flags.s ? [docs] : docs;
  const html = [];
  const plain = [];
  let errorText;
  const start = performance.now();
  try {
    for (const value of evaluate(ast, inputs)) {
      const rawString = flags.r && typeof value === 'string';
      const text = rawString ? value : JSON.stringify(value, null, flags.c ? 0 : 2) ?? 'null';
      plain.push(text);
      html.push(rawString || text.length >= 300000 ? escapeHtml(text) : highlight(text));
      if (plain.length >= MAX_RESULTS) {
        errorText = `stopped after ${MAX_RESULTS} results`;
        break;
      }
    }
  } catch (error) {
    const message = error instanceof JqError && typeof error.value !== 'string'
      ? `${short(error.value)} (not a string)`
      : error.message;
    errorText = `jq: error: ${message}`;
  }
  const count = plain.length;
  const ms = performance.now() - start;
  if (errorText) {
    html.push(`<span class="e">${escapeHtml(errorText)}</span>`);
    plain.push(errorText);
  }
  out.innerHTML = html.length ? html.join('\n') : '<span class="empty">(no output)</span>';
  lastText = plain.join('\n');
  status.textContent = `${count} result${count === 1 ? '' : 's'} · ${ms < 10 ? ms.toFixed(1) : Math.round(ms)} ms${errorText ? ' · error' : ''}`;
}

$('go').addEventListener('click', continueToWorkspace);
$('sample').addEventListener('click', () => {
  $('json').value = SAMPLE;
  $('pmsg').textContent = '';
  if (!store.get('cmd')) $('cmd').value = EXAMPLES[0];
  $('json').focus();
});
$('json').addEventListener('keydown', event => {
  if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
    event.preventDefault();
    continueToWorkspace();
  }
});
$('edit').addEventListener('click', () => {
  showWorkspace(false);
  $('json').focus();
});
$('bar').addEventListener('submit', event => {
  event.preventDefault();
  run();
});
$('cmd').addEventListener('keydown', event => {
  if (event.key === 'ArrowUp' && history.length) {
    event.preventDefault();
    historyIndex = Math.min(historyIndex + 1, history.length - 1);
    $('cmd').value = history[historyIndex];
  } else if (event.key === 'ArrowDown' && historyIndex >= 0) {
    event.preventDefault();
    historyIndex--;
    $('cmd').value = historyIndex >= 0 ? history[historyIndex] : '';
  }
});

const savedFlags = readStoredJson('flags');
for (const button of app.querySelectorAll('.flag')) {
  const flag = button.dataset.f;
  flags[flag] = Boolean(savedFlags?.[flag]);
  button.setAttribute('aria-pressed', flags[flag]);
  button.addEventListener('click', () => {
    flags[flag] = !flags[flag];
    button.setAttribute('aria-pressed', flags[flag]);
    store.set('flags', JSON.stringify(flags));
    run();
  });
}

const copyButton = $('copy');
copyButton.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(lastText);
    copyButton.textContent = 'Copied';
  } catch {
    copyButton.textContent = 'Copy failed';
  }
  setTimeout(() => { copyButton.textContent = 'Copy'; }, 1500);
});

const help = $('help');
for (const filter of EXAMPLES) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = filter;
  button.addEventListener('click', () => {
    $('cmd').value = filter;
    help.open = false;
    run();
    $('cmd').focus();
  });
  $('examples').append(button);
}
document.addEventListener('click', event => {
  if (help.open && !help.contains(event.target)) help.open = false;
});

const savedCommand = store.get('cmd');
if (savedCommand) $('cmd').value = savedCommand;
const savedInput = store.get('json');
if (savedInput) {
  $('json').value = savedInput;
  try {
    loadInput(savedInput);
    run();
  } catch { /* Leave invalid saved input in the editor so it can be corrected. */ }
}
