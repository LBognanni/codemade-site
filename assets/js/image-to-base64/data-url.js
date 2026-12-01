export function svgToDataUrl(svgText) {
    const payload = svgText
        .replace(/'/g, '%27')
        .replace(/\r/g, '')
        .replace(/\n/g, '');

    return 'data:image/svg+xml,' + payload;
}
