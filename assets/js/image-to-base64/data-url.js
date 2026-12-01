export function svgToDataUrl(svgText) {
    const payload = encodeURIComponent(svgText)
        .replace(/'/g, '%27')
        .replace(/\(/g, '%28')
        .replace(/\)/g, '%29');

    return 'data:image/svg+xml,' + payload;
}
