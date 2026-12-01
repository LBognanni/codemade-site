import test from 'node:test';
import assert from 'node:assert/strict';
import { svgToDataUrl } from '../../assets/js/image-to-base64/data-url.js';

test('SVG data URLs round-trip colors, percentages, Unicode, and line breaks', async () => {
    const svgText = '<svg fill="#abc" width=\'50%\'>\r\n<text>café &amp; %23</text>\r</svg>\n';
    const url = new URL(svgToDataUrl(svgText));

    assert.equal(url.hash, '');
    assert.equal(url.search, '');
    const response = await fetch(url);
    assert.equal(response.headers.get('content-type'), 'image/svg+xml');
    assert.equal(await response.text(), svgText);
});

test('SVG data URL payloads escape quotes and parentheses for embedding', () => {
    const url = svgToDataUrl('<text>"(a\'b)"?</text>');
    assert.doesNotMatch(url, /["'()?]/);
    assert.equal(decodeURIComponent(url.split(',')[1]), '<text>"(a\'b)"?</text>');
});
