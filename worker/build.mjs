// Вставляет виджет в бандл Worker и проверяет лимиты Telegram до деплоя.
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const source = join(here, '..', 'widget', 'flappy-bird-widget.min.html');
const target = join(here, 'src', 'widget.js');

const html = readFileSync(source, 'utf8');
const raw = Buffer.byteLength(html);
const gz = gzipSync(Buffer.from(html), { level: 9 }).length;

if (raw > 32768) throw new Error(`виджет ${raw} байт — лимит Telegram 32768`);
if (gz > 4096) throw new Error(`виджет ${gz} байт gzip — лимит Telegram 4096`);

writeFileSync(target, `// сгенерировано build.mjs из ${source}\nexport const WIDGET = ${JSON.stringify(html)};\n`);
console.log(`widget.js: ${raw} байт raw, ${gz} байт gzip (лимиты 32768 / 4096)`);
