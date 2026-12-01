import { getDimensions } from './dimensions.js';

const dropzone = document.getElementById('dropzone');
const fileInput = document.getElementById('fileInput');
const dzSubtext = document.getElementById('dz-subtext');
const errorBox = document.getElementById('errorBox');
const output = document.getElementById('output');
const outputImg = document.getElementById('outputImg');
const outputDims = document.getElementById('outputDims');
const downloadBtn = document.getElementById('downloadBtn');
const multiplierRange = document.getElementById('multiplierRange');
const multiplierNumber = document.getElementById('multiplierNumber');

let currentSvgText = null;
let currentFileName = 'converted';

dropzone.addEventListener('click', () => fileInput.click());

dropzone.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropzone.classList.add('dragover');
});

dropzone.addEventListener('dragleave', () => {
  dropzone.classList.remove('dragover');
});

dropzone.addEventListener('drop', (e) => {
  e.preventDefault();
  dropzone.classList.remove('dragover');
  const file = e.dataTransfer.files[0];
  if (file) handleFile(file);
});

fileInput.addEventListener('change', () => {
  const file = fileInput.files[0];
  if (file) handleFile(file);
});

multiplierRange.addEventListener('input', () => {
  multiplierNumber.value = multiplierRange.value;
  if (currentSvgText) renderPng();
});

multiplierNumber.addEventListener('input', () => {
  const val = parseFloat(multiplierNumber.value);
  if (isNaN(val) || val <= 0) return;
  if (val > parseFloat(multiplierRange.max)) {
    multiplierRange.value = multiplierRange.max;
  } else if (val < parseFloat(multiplierRange.min)) {
    multiplierRange.value = multiplierRange.min;
  } else {
    multiplierRange.value = val;
  }
  if (currentSvgText) renderPng();
});

function showError(msg) {
  errorBox.textContent = msg;
  errorBox.classList.add('visible');
}

function clearError() {
  errorBox.classList.remove('visible');
  errorBox.textContent = '';
}

function handleFile(file) {
  clearError();

  const isSvg = file.type === 'image/svg+xml' || file.name.toLowerCase().endsWith('.svg');
  if (!isSvg) {
    showError('Please upload a valid .svg file.');
    return;
  }

  currentFileName = file.name.replace(/\.svg$/i, '') || 'converted';

  const reader = new FileReader();
  reader.onload = (e) => {
    currentSvgText = e.target.result;
    dzSubtext.textContent = `Loaded: ${file.name}`;
    renderPng();
  };
  reader.onerror = () => showError('Could not read the file.');
  reader.readAsText(file);
}

function renderPng() {
  clearError();
  const multiplier = parseFloat(multiplierNumber.value) || 1;

  const parser = new DOMParser();
  const doc = parser.parseFromString(currentSvgText, 'image/svg+xml');
  const svgEl = doc.documentElement;

  if (!svgEl || svgEl.nodeName === 'parsererror' || svgEl.tagName.toLowerCase() !== 'svg') {
    showError('That file does not look like a valid SVG.');
    return;
  }

  const viewBox = svgEl.getAttribute('viewBox');
  const dimensions = getDimensions({
    width: svgEl.getAttribute('width'),
    height: svgEl.getAttribute('height'),
    viewBox
  }, multiplier);

  if (!dimensions) {
    showError('Could not determine SVG dimensions.');
    return;
  }

  const { width, height, outWidth, outHeight } = dimensions;
  if (!viewBox) {
    svgEl.setAttribute('viewBox', `0 0 ${width} ${height}`);
  }
  svgEl.setAttribute('width', outWidth);
  svgEl.setAttribute('height', outHeight);

  const scaledSvgText = new XMLSerializer().serializeToString(svgEl);
  const svgBlob = new Blob([scaledSvgText], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  const img = new Image();
  img.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = outWidth;
    canvas.height = outHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, outWidth, outHeight);
    URL.revokeObjectURL(url);

    canvas.toBlob((blob) => {
      const pngUrl = URL.createObjectURL(blob);
      outputImg.src = pngUrl;
      outputDims.textContent = `${outWidth} × ${outHeight} px`;
      downloadBtn.href = pngUrl;
      downloadBtn.download = `${currentFileName}@${multiplier}x.png`;
      output.classList.add('visible');
    }, 'image/png');
  };
  img.onerror = () => {
    URL.revokeObjectURL(url);
    showError('Failed to render the SVG. It may contain unsupported features.');
  };
  img.src = url;
}
