import { convertJsonToYaml } from './convert.js';

const input = document.getElementById('input');
const output = document.getElementById('output');
const status = document.getElementById('status');
const clearBtn = document.getElementById('clearBtn');
const copyBtn = document.getElementById('copyBtn');

function updateOutput() {
  let yaml;
  try {
    yaml = convertJsonToYaml(input.value);
  } catch (error) {
    output.textContent = 'Invalid JSON:\n' + error.message;
    output.classList.add('error-text');
    status.textContent = 'Invalid JSON';
    status.className = 'vstatus error';
    return;
  }

  output.textContent = yaml;
  output.classList.remove('error-text');
  status.textContent = yaml ? 'Valid JSON — converted' : 'Paste JSON on the left';
  status.className = yaml ? 'vstatus ok' : 'vstatus';
}

input.addEventListener('input', updateOutput);

clearBtn.addEventListener('click', () => {
  input.value = '';
  updateOutput();
  input.focus();
});

copyBtn.addEventListener('click', () => {
  if (!output.textContent) return;
  navigator.clipboard.writeText(output.textContent).then(() => {
    const old = copyBtn.textContent;
    copyBtn.textContent = 'Copied';
    setTimeout(() => (copyBtn.textContent = old), 1200);
  });
});

updateOutput();
