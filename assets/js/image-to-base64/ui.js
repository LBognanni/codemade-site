import { svgToDataUrl } from './data-url.js';

const dropZone = document.getElementById('dropZone');
const previewContainer = document.getElementById('previewContainer');
const previewImage = document.getElementById('previewImage');
const dataUrlElement = document.getElementById('dataUrl');
const copyButton = document.getElementById('copyButton');

function processImageFile(file) {
    const isSvg = file.type === 'image/svg+xml';
    const reader = new FileReader();
    reader.onload = (e) => {
        const result = e.target.result;
        const dataUrl = isSvg ? svgToDataUrl(result) : result;
        previewImage.src = dataUrl;
        dataUrlElement.textContent = dataUrl;
        previewContainer.style.display = 'block';
    };

    if (isSvg) {
        reader.readAsText(file);
    } else {
        reader.readAsDataURL(file);
    }
}

document.addEventListener('paste', (e) => {
    const items = e.clipboardData.items;

    for (const item of items) {
        if (item.type.indexOf('image') !== -1) {
            const blob = item.getAsFile();
            processImageFile(blob);
            break;
        }
    }
});

copyButton.addEventListener('click', () => {
    navigator.clipboard.writeText(dataUrlElement.textContent)
        .then(() => {
            copyButton.textContent = 'Copied!';
            setTimeout(() => {
                copyButton.textContent = 'Copy Data URL';
            }, 2000);
        })
        .catch(err => {
            console.error('Failed to copy:', err);
        });
});

dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropZone.classList.add('dragover');
});

dropZone.addEventListener('dragleave', () => {
    dropZone.classList.remove('dragover');
});

dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.classList.remove('dragover');

    const files = e.dataTransfer.files;
    if (files.length > 0 && files[0].type.startsWith('image/')) {
        processImageFile(files[0]);
    }
});
