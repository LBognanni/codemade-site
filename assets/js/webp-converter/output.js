const FORMATS = new Map([
  ['image/webp', { label: 'WebP', extension: 'webp' }],
  ['image/png', { label: 'PNG', extension: 'png' }],
]);

export function describeOutput(mimeType, sourceName = '') {
  const format = FORMATS.get(mimeType);
  if (!format) return null;

  const base = sourceName.replace(/\.[^.]+$/, '') || 'image';
  return { label: format.label, filename: `${base}.${format.extension}` };
}
