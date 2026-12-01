import test from 'node:test';
import assert from 'node:assert/strict';
import { svgToDataUrl } from '../../assets/js/image-to-base64/data-url.js';

test('SVG data URLs escape apostrophes and strip line breaks, leaving other characters intact', () => {
    const svgText = '<svg fill="#abc" width=\'50%\'>\r\n<text>café</text>\r</svg>\n';

    assert.equal(
        svgToDataUrl(svgText),
        'data:image/svg+xml,<svg fill="#abc" width=%2750%%27><text>café</text></svg>',
    );
});
