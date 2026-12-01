import { build } from 'esbuild';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default function processJavaScript() {
  return build({
    entryPoints: {
      app: path.join(__dirname, '../assets/js/main.js'),
      webjq: path.join(__dirname, '../assets/js/webjq/ui.js')
    },
    bundle: true,
    minify: process.env.NODE_ENV === 'production',
    outdir: path.join(__dirname, '../assets/js'),
    target: 'es2020'
  });
}
