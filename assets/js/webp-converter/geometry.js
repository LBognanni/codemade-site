function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function outputSize(width, height, percent) {
  const scale = clamp(percent, 0.1, 100);
  return {
    scale,
    width: Math.max(1, Math.round(width * scale / 100)),
    height: Math.max(1, Math.round(height * scale / 100))
  };
}

export function fitScale(width, height, paneWidth, paneHeight) {
  return Math.min(paneWidth / width, paneHeight / height, 1);
}

function boundOffset(offset, imageSize, paneSize) {
  const space = paneSize - imageSize;
  return space >= 0 ? space / 2 : clamp(offset, space, 0);
}

export function boundPan({ s, tx, ty }, width, height, paneWidth, paneHeight) {
  return {
    tx: boundOffset(tx, width * s, paneWidth),
    ty: boundOffset(ty, height * s, paneHeight)
  };
}

export function zoomAround({ s, tx, ty }, factor, x, y, minScale) {
  const scale = clamp(s * factor, minScale, 32);
  const ratio = scale / s;
  return {
    s: scale,
    tx: x - (x - tx) * ratio,
    ty: y - (y - ty) * ratio
  };
}
