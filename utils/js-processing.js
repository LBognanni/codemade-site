import { build } from 'esbuild';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const vibeletSlugs = [
  'git-branch-visualizer',
  'image-to-base64',
  'json-to-yaml',
  'rent-vs-buy-uk',
  'svg-to-png',
  'terraform-state-viewer',
  'webjq',
  'webp-converter'
];

export default function processJavaScript() {
  const sourceDir = path.join(__dirname, '../assets/js');
  const entryPoints = { app: path.join(sourceDir, 'main.js') };
  for (const slug of vibeletSlugs) {
    entryPoints[slug] = path.join(sourceDir, slug, 'ui.js');
  }

  return build({
    entryPoints,
    bundle: true,
    minify: process.env.NODE_ENV === 'production',
    outdir: sourceDir,
    target: 'es2020'
  });
}
