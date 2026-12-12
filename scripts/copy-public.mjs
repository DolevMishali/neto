// Copy public/ (reel videos and posters) into dist/ next to the built index.html. Cross-platform.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
fs.cpSync(path.join(root, 'public'), path.join(root, 'dist'), { recursive: true });
console.log('dist ready:', path.join(root, 'dist', 'index.html'));
