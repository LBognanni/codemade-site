import { boundPan, fitScale, outputSize, zoomAround } from './geometry.js';
import { applyFilters, LEVELS } from './pixels.js';

(() => {
  const $ = id => document.getElementById(id);
  const els = {
    root:document.querySelector('.wpc'),
    file:$('file'), drop:$('drop'), stats:$('stats'), warn:$('warn'),
    quality:$('quality'), qualityOut:$('qualityOut'), scale:$('scale'), scaleOut:$('scaleOut'), wIn:$('wIn'), hIn:$('hIn'),
    merge:$('merge'), mergeOut:$('mergeOut'), smooth:$('smooth'), smoothOut:$('smoothOut'),
    levels:$('levels'), levelsOut:$('levelsOut'), alphaSnap:$('alphaSnap'), resetTricks:$('resetTricks'),
    dl:$('dl'), dlNote:$('dlNote'), busy:$('busy'),
    zOut:$('zOut'), zIn:$('zIn'), zFit:$('zFit'), z100:$('z100'), zoomLbl:$('zoomLbl'),
    paneL:$('paneL'), paneR:$('paneR'), imgL:$('imgL'), imgR:$('imgR'), tagL:$('tagL'), tagR:$('tagR'), emptyL:$('emptyL')
  };
  const state = {
    file:null, img:null, w:0, h:0, origUrl:null,
    webpBlob:null, webpUrl:null, outW:0, outH:0,
    scale:100, gen:0, procKey:null, procCanvas:null, timer:null
  };
  const view = { s:1, tx:0, ty:0, fitted:true };

  /* ---------- helpers ---------- */
  const fmtBytes = b => b < 1024 ? b + ' B' : b < 1048576 ? (b/1024).toFixed(1) + ' KB' : (b/1048576).toFixed(2) + ' MB';
  const nextFrame = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
  const fmtType = t => (t || '').replace('image/','').replace('svg+xml','svg').toUpperCase() || 'IMAGE';

  /* ---------- loading ---------- */
  function loadFile(file){
    if (!file || !file.type.startsWith('image/')) { showWarn('That file doesn’t look like an image.'); return; }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      if (state.origUrl) URL.revokeObjectURL(state.origUrl);
      Object.assign(state, { file, img, w: img.naturalWidth, h: img.naturalHeight, origUrl: url, procKey:null, procCanvas:null });
      els.imgL.src = url;
      els.imgL.style.width = els.imgR.style.width = state.w + 'px';
      els.imgL.style.height = els.imgR.style.height = state.h + 'px';
      els.emptyL.style.display = 'none';
      [els.zOut, els.zIn, els.zFit, els.z100].forEach(b => b.disabled = false);
      els.tagL.innerHTML = `<b>Original</b> · ${fmtType(file.type)} · ${fmtBytes(file.size)}`;
      setScale(100);
      showWarn('');
      fit();
      scheduleEncode(0);
    };
    img.onerror = () => { URL.revokeObjectURL(url); showWarn('Your browser couldn’t decode this image format.'); };
    img.src = url;
  }

  els.drop.addEventListener('click', () => els.file.click());
  els.drop.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); els.file.click(); } });
  els.file.addEventListener('change', () => { if (els.file.files[0]) loadFile(els.file.files[0]); els.file.value = ''; });

  let dragDepth = 0;
  window.addEventListener('dragenter', e => { e.preventDefault(); dragDepth++; els.root.classList.add('dragging'); els.drop.classList.add('over'); });
  window.addEventListener('dragleave', e => { if (--dragDepth <= 0) { dragDepth = 0; els.root.classList.remove('dragging'); els.drop.classList.remove('over'); } });
  window.addEventListener('dragover', e => e.preventDefault());
  window.addEventListener('drop', e => {
    e.preventDefault(); dragDepth = 0; els.root.classList.remove('dragging'); els.drop.classList.remove('over');
    const f = [...(e.dataTransfer?.files || [])].find(f => f.type.startsWith('image/'));
    if (f) loadFile(f);
  });
  window.addEventListener('paste', e => {
    const item = [...(e.clipboardData?.items || [])].find(i => i.type.startsWith('image/'));
    if (item) { const f = item.getAsFile(); if (f) loadFile(new File([f], 'pasted-image.' + f.type.split('/')[1], { type: f.type })); }
  });

  function showWarn(msg){ els.warn.textContent = msg; els.warn.style.display = msg ? 'block' : 'none'; }

  /* ---------- controls ---------- */
  function setScale(pct){
    const { scale, width, height } = outputSize(state.w, state.h, pct);
    state.scale = scale;
    els.scale.value = Math.round(scale);
    els.scaleOut.textContent = (Number.isInteger(scale) ? scale : scale.toFixed(1)) + '%';
    if (document.activeElement !== els.wIn) els.wIn.value = state.w ? width : '';
    if (document.activeElement !== els.hIn) els.hIn.value = state.h ? height : '';
  }
  function updateLabels(){
    els.qualityOut.textContent = els.quality.value;
    els.mergeOut.textContent = +els.merge.value ? '±' + els.merge.value : 'Off';
    els.smoothOut.textContent = +els.smooth.value ? els.smooth.value + '%' : 'Off';
    const lv = LEVELS[+els.levels.value];
    els.levelsOut.textContent = lv === 256 ? 'Off' : lv + ' / channel';
  }
  updateLabels();

  els.quality.addEventListener('input', () => { updateLabels(); scheduleEncode(); });
  els.scale.addEventListener('input', () => { setScale(+els.scale.value); scheduleEncode(); });
  els.wIn.addEventListener('input', () => { if (!state.w || !+els.wIn.value) return; setScale(+els.wIn.value / state.w * 100); scheduleEncode(); });
  els.hIn.addEventListener('input', () => { if (!state.h || !+els.hIn.value) return; setScale(+els.hIn.value / state.h * 100); scheduleEncode(); });
  [els.wIn, els.hIn].forEach(i => i.addEventListener('blur', () => setScale(state.scale)));
  [els.merge, els.smooth, els.levels].forEach(i => i.addEventListener('input', () => { updateLabels(); scheduleEncode(); }));
  els.alphaSnap.addEventListener('change', () => scheduleEncode(0));
  els.resetTricks.addEventListener('click', () => {
    els.merge.value = 0; els.smooth.value = 0; els.levels.value = 0; els.alphaSnap.checked = true;
    updateLabels(); scheduleEncode(0);
  });

  /* ---------- processing ---------- */
  function processKey(){
    return [state.scale, els.merge.value, els.smooth.value, els.levels.value, els.alphaSnap.checked].join('|');
  }

  function getProcessed(){
    const key = processKey();
    if (state.procKey === key && state.procCanvas) return state.procCanvas;
    const { width: w, height: h } = outputSize(state.w, state.h, state.scale);
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    // Downscale in halving steps for better quality on big reductions
    let src = state.img, sw = state.w, sh = state.h;
    while (sw / 2 > w && sh / 2 > h) {
      const t = document.createElement('canvas');
      t.width = Math.round(sw / 2); t.height = Math.round(sh / 2);
      const tc = t.getContext('2d'); tc.imageSmoothingQuality = 'high';
      tc.drawImage(src, 0, 0, t.width, t.height);
      src = t; sw = t.width; sh = t.height;
    }
    ctx.drawImage(src, 0, 0, w, h);

    const merge = +els.merge.value;
    const smooth = +els.smooth.value / 100;
    const levels = LEVELS[+els.levels.value];
    const snapAlpha = els.alphaSnap.checked;
    if (merge || smooth || levels < 256 || snapAlpha) {
      const imageData = ctx.getImageData(0, 0, w, h);
      applyFilters(imageData.data, w, h, { smooth, merge, levels, snapAlpha });
      ctx.putImageData(imageData, 0, 0);
    }
    state.procKey = key; state.procCanvas = c;
    return c;
  }

  /* ---------- encoding ---------- */
  function scheduleEncode(delay = 180){
    if (!state.img) return;
    clearTimeout(state.timer);
    els.busy.classList.add('on');
    state.timer = setTimeout(encode, delay);
  }

  async function encode(){
    const gen = ++state.gen;
    els.busy.classList.add('on');
    await nextFrame();
    if (gen !== state.gen) return;
    let canvas;
    try { canvas = getProcessed(); }
    catch (err) { els.busy.classList.remove('on'); showWarn('Processing failed: ' + err.message); return; }
    const q = +els.quality.value / 100;
    const blob = await new Promise(r => canvas.toBlob(r, 'image/webp', q));
    if (gen !== state.gen) return;
    els.busy.classList.remove('on');
    if (!blob) { showWarn('Encoding failed — the image may be too large for this browser.'); return; }
    if (blob.type !== 'image/webp') {
      showWarn('This browser can’t encode WebP (Safari falls back to PNG). Please use Chrome, Edge or Firefox.');
    } else if (els.warn.textContent.startsWith('This browser')) showWarn('');

    if (state.webpUrl) URL.revokeObjectURL(state.webpUrl);
    state.webpBlob = blob; state.webpUrl = URL.createObjectURL(blob);
    state.outW = canvas.width; state.outH = canvas.height;
    els.imgR.src = state.webpUrl;
    els.dl.disabled = false;
    renderStats();
  }

  function renderStats(){
    const o = state.file.size, n = state.webpBlob.size;
    const ratio = n / o;
    const saved = (1 - ratio) * 100;
    const cls = saved >= 0 ? 'good' : 'bad';
    const savedTxt = saved >= 0 ? `${saved.toFixed(1)}% smaller` : `${(-saved).toFixed(1)}% larger`;
    els.stats.innerHTML =
      `<div class="chip">Original <b>${fmtBytes(o)}</b> · ${state.w}×${state.h}</div>` +
      `<div class="chip">WebP <b>${fmtBytes(n)}</b> · ${state.outW}×${state.outH}</div>` +
      `<div class="chip ${cls}"><b>${savedTxt}</b></div>`;
    els.tagR.innerHTML = `<b>WebP</b> · q${els.quality.value} · ${fmtBytes(n)}` +
      (state.outW !== state.w ? ` · ${state.outW}×${state.outH}` : '');
  }

  /* ---------- download ---------- */
  els.dl.addEventListener('click', () => {
    if (!state.webpBlob) return;
    const base = (state.file.name || 'image').replace(/\.[^.]+$/, '') || 'image';
    const filename = base + '.webp';
    const a = document.createElement('a');
    a.href = state.webpUrl; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    els.dlNote.textContent = 'Downloading ' + filename;
  });

  /* ---------- synced zoom & pan ---------- */
  const panes = [els.paneL, els.paneR];
  const paneSize = () => ({ w: els.paneL.clientWidth, h: els.paneL.clientHeight });
  function applyView(){
    if (!state.img) return;
    const pane = paneSize();
    Object.assign(view, boundPan(view, state.w, state.h, pane.w, pane.h));
    const t = `translate(${view.tx}px,${view.ty}px) scale(${view.s})`;
    const px = view.s >= 2;
    for (const img of [els.imgL, els.imgR]) { img.style.transform = t; img.classList.toggle('px', px); }
    els.zoomLbl.textContent = Math.round(view.s * 100) + '%';
  }
  function fit(){
    const pane = paneSize();
    view.s = fitScale(state.w, state.h, pane.w, pane.h);
    view.fitted = true;
    applyView();
  }
  function zoomAt(factor, px, py){
    if (!state.img) return;
    const pane = paneSize();
    const minScale = fitScale(state.w, state.h, pane.w, pane.h);
    Object.assign(view, zoomAround(view, factor, px, py, minScale));
    view.fitted = false;
    applyView();
  }
  function zoomTo(s, px, py){ zoomAt(s / view.s, px, py); }
  const center = () => { const p = paneSize(); return [p.w / 2, p.h / 2]; };

  els.zIn.addEventListener('click', () => zoomAt(1.5, ...center()));
  els.zOut.addEventListener('click', () => zoomAt(1 / 1.5, ...center()));
  els.zFit.addEventListener('click', fit);
  els.z100.addEventListener('click', () => zoomTo(1, ...center()));

  const pointers = new Map();
  let pinch = null;

  for (const pane of panes) {
    pane.addEventListener('wheel', e => {
      if (!state.img) return;
      e.preventDefault();
      const r = pane.getBoundingClientRect();
      const delta = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      zoomAt(Math.exp(-delta * (e.ctrlKey ? 0.01 : 0.0018)), e.clientX - r.left, e.clientY - r.top);
    }, { passive: false });

    pane.addEventListener('dblclick', e => {
      if (!state.img) return;
      const r = pane.getBoundingClientRect();
      if (Math.abs(view.s - 1) < 0.01) fit(); else zoomTo(1, e.clientX - r.left, e.clientY - r.top);
    });

    pane.addEventListener('pointerdown', e => {
      if (!state.img) return;
      pane.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, pane });
      pane.classList.add('drag');
      pinch = null;
    });
    pane.addEventListener('pointermove', e => {
      const p = pointers.get(e.pointerId);
      if (!p) return;
      const prev = { x: p.x, y: p.y };
      p.x = e.clientX; p.y = e.clientY;
      if (pointers.size === 1) {
        view.tx += p.x - prev.x; view.ty += p.y - prev.y; view.fitted = false;
        applyView();
      } else if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        const r = pane.getBoundingClientRect();
        const mx = (a.x + b.x) / 2 - r.left, my = (a.y + b.y) / 2 - r.top;
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch) {
          view.tx += mx - pinch.mx; view.ty += my - pinch.my;
          zoomAt(dist / pinch.dist, mx, my);
        }
        pinch = { mx, my, dist };
      }
    });
    const end = e => {
      pointers.delete(e.pointerId);
      pinch = null;
      if (!pointers.size) pane.classList.remove('drag');
    };
    pane.addEventListener('pointerup', end);
    pane.addEventListener('pointercancel', end);
  }

  window.addEventListener('keydown', e => {
    if (!state.img || e.target.tagName === 'INPUT') return;
    if (e.key === '+' || e.key === '=') zoomAt(1.5, ...center());
    else if (e.key === '-') zoomAt(1 / 1.5, ...center());
    else if (e.key === '0') fit();
    else if (e.key === '1') zoomTo(1, ...center());
  });

  new ResizeObserver(() => { if (!state.img) return; if (view.fitted) fit(); else applyView(); }).observe(els.paneL);
})();
