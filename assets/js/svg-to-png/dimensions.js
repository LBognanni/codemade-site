export function getDimensions({ width: widthAttr, height: heightAttr, viewBox }, multiplier) {
  let width, height;

  if (widthAttr && heightAttr && !widthAttr.includes('%') && !heightAttr.includes('%')) {
    width = parseFloat(widthAttr);
    height = parseFloat(heightAttr);
  } else if (viewBox) {
    const parts = viewBox.trim().split(/[\s,]+/).map(Number);
    width = parts[2];
    height = parts[3];
  } else {
    width = 300;
    height = 150;
  }

  if (!width || !height) return null;

  return {
    width,
    height,
    outWidth: Math.max(1, Math.round(width * multiplier)),
    outHeight: Math.max(1, Math.round(height * multiplier))
  };
}
