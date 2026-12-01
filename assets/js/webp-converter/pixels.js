export const LEVELS = [256, 128, 64, 48, 32, 24, 16, 12, 8, 6, 4];

// Transform the Canvas RGBA buffer in place, in the order used for encoding.
export function applyFilters(data, width, height, { smooth, merge, levels, snapAlpha }) {
  if (smooth) smoothNoise(data, width, height, smooth);
  if (merge) mergeSimilar(data, width, height, merge);
  if (levels < 256) posterize(data, levels);
  if (snapAlpha) snapAlphaEdges(data);
}

function smoothNoise(data, width, height, amount) {
  const source = new Uint8ClampedArray(data);
  const row = width * 4;
  for (let y = 0; y < height; y++) {
    const above = y > 0 ? -row : 0;
    const below = y < height - 1 ? row : 0;
    for (let x = 0; x < width; x++) {
      const pixel = y * row + x * 4;
      const left = x > 0 ? -4 : 0;
      const right = x < width - 1 ? 4 : 0;
      for (let channel = 0; channel < 3; channel++) {
        const i = pixel + channel;
        // 3×3 kernel with replicated edge pixels: 1 2 1 / 2 4 2 / 1 2 1
        const blurred = (source[i + above + left] + 2 * source[i + above] + source[i + above + right] +
                         2 * source[i + left] + 4 * source[i] + 2 * source[i + right] +
                         source[i + below + left] + 2 * source[i + below] + source[i + below + right]) / 16;
        data[i] = source[i] + (blurred - source[i]) * amount;
      }
    }
  }
}

function colorDistance(data, a, b) {
  return Math.max(
    Math.abs(data[a] - data[b]),
    Math.abs(data[a + 1] - data[b + 1]),
    Math.abs(data[a + 2] - data[b + 2]),
    Math.abs(data[a + 3] - data[b + 3])
  );
}

function mergeSimilar(data, width, height, tolerance) {
  const row = width * 4;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * row + x * 4;
      let best = -1;
      let bestDistance = tolerance + 1;
      // Compare with the already-processed left and upper pixels; ties favor the left.
      if (x > 0) {
        const left = i - 4;
        const distance = colorDistance(data, i, left);
        if (distance < bestDistance) {
          bestDistance = distance;
          best = left;
        }
      }
      if (y > 0) {
        const above = i - row;
        if (colorDistance(data, i, above) < bestDistance) best = above;
      }
      if (best >= 0) {
        data[i] = data[best];
        data[i + 1] = data[best + 1];
        data[i + 2] = data[best + 2];
        data[i + 3] = data[best + 3];
      }
    }
  }
}

function posterize(data, levels) {
  const lookup = new Uint8Array(256);
  const steps = levels - 1;
  for (let value = 0; value < 256; value++) {
    lookup[value] = Math.round(Math.round(value / 255 * steps) * 255 / steps);
  }
  for (let i = 0; i < data.length; i += 4) {
    data[i] = lookup[data[i]];
    data[i + 1] = lookup[data[i + 1]];
    data[i + 2] = lookup[data[i + 2]];
  }
}

function snapAlphaEdges(data) {
  for (let i = 3; i < data.length; i += 4) {
    const alpha = data[i];
    if (alpha < 8) {
      data[i] = 0;
      data[i - 1] = data[i - 2] = data[i - 3] = 0;
    } else if (alpha > 247) {
      data[i] = 255;
    }
  }
}
