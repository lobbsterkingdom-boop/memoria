/**
 * Builds Memoria as a static Progressive Web App (PWA) for GitHub Pages
 * or any static HTTPS host. No backend server required.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';

const root = path.resolve(import.meta.dirname, '..');
const output = path.join(root, 'dist');
const rawBase = process.env.BASE_PATH || '/memoria/';
const base = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
if (!/^\/[a-zA-Z0-9._/-]*\/$/.test(base)) {
  throw new Error(`Invalid BASE_PATH: ${base}`);
}

const runtimeRequire = createRequire(path.join(root, 'package.json'));
const expoCli = runtimeRequire.resolve('expo/bin/cli');
const expoRequire = createRequire(expoCli);
const cliRequire = createRequire(expoRequire.resolve('@expo/cli'));
const { generateImageAsync } = cliRequire('@expo/image-utils');

const appJsonPath = path.join(root, 'app.json');
const originalAppJson = await fs.readFile(appJsonPath, 'utf8');

try {
  const config = JSON.parse(originalAppJson);
  config.expo.web = {
    ...config.expo.web,
    output: 'single',
    favicon: './assets/images/memoria-brain.png',
  };
  config.expo.experiments = {
    ...config.expo.experiments,
    baseUrl: base === '/' ? '' : base.replace(/\/$/, ''),
  };
  await fs.writeFile(appJsonPath, JSON.stringify(config, null, 2));

  await fs.rm(output, { recursive: true, force: true });
  await new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      [expoCli, 'export', '--platform', 'web', '--max-workers', '2', '--clear', '--output-dir', output],
      {
        cwd: root,
        stdio: 'inherit',
        env: { ...process.env, CI: '1', NODE_ENV: 'production', EXPO_NO_TELEMETRY: '1' },
      },
    );
    child.once('error', reject);
    child.once('exit', (code) => (code === 0 ? resolve() : reject(new Error(`Expo web export failed (${code})`))));
  });
} finally {
  await fs.writeFile(appJsonPath, originalAppJson);
}

await fs.cp(path.join(root, 'public'), output, { recursive: true });
await fs.mkdir(path.join(output, 'icons'), { recursive: true });

for (const size of [180, 192, 512]) {
  const { source } = await generateImageAsync(
    { projectRoot: root, cacheType: 'memoria-web-icons' },
    {
      src: path.join(root, 'assets/images/memoria-brain.png'),
      width: size,
      height: size,
      resizeMode: 'contain',
      backgroundColor: '#FFFFFF',
      removeTransparency: true,
    },
  );
  await fs.writeFile(path.join(output, `icons/icon-${size}-brain.png`), source);
}
await fs.copyFile(path.join(output, 'icons/icon-512-brain.png'), path.join(output, 'icons/icon-512-maskable.png'));

const manifest = {
  id: base,
  name: 'Memoria',
  short_name: 'Memoria',
  description: 'Your second brain – deine persönliche Gedächtnishilfe.',
  lang: 'de',
  start_url: base,
  scope: base,
  display: 'standalone',
  background_color: '#F4F5F7',
  theme_color: '#F4F5F7',
  icons: [
    ...[192, 512].map((size) => ({
      src: `icons/icon-${size}-brain.png`,
      sizes: `${size}x${size}`,
      type: 'image/png',
      purpose: 'any',
    })),
    {
      src: 'icons/icon-512-maskable.png',
      sizes: '512x512',
      type: 'image/png',
      purpose: 'maskable',
    },
  ],
};
await fs.writeFile(path.join(output, 'manifest.webmanifest'), JSON.stringify(manifest, null, 2));

const htmlPath = path.join(output, 'index.html');
let html = await fs.readFile(htmlPath, 'utf8');
html = html.replace('<html lang="en">', '<html lang="de">');
html = html.replace(/<title>[\s\S]*?<\/title>/, '<title>Memoria – Your second brain</title>');
html = html.replace(
  '</head>',
  `
<meta name="description" content="Deine persönliche Gedächtnishilfe: Erinnerungen aufnehmen, wiederfinden und den Alltag planen.">
<meta name="theme-color" content="#F4F5F7">
<meta property="og:title" content="Memoria – Your second brain">
<meta property="og:description" content="Deine persönliche Gedächtnishilfe.">
<link rel="stylesheet" href="${base}install.css">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Memoria">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<link rel="manifest" href="${base}manifest.webmanifest">
<link rel="apple-touch-icon" sizes="180x180" href="${base}icons/icon-180-brain.png">
<script src="${base}install.js" defer></script>
<script src="${base}register-sw.js" defer></script>
</head>`,
);
await fs.writeFile(htmlPath, html);

// GitHub Pages SPA fallback + disable Jekyll so _expo/ assets are served.
await fs.copyFile(htmlPath, path.join(output, '404.html'));
await fs.writeFile(path.join(output, '.nojekyll'), '');

const version = createHash('sha256').update(html).digest('hex').slice(0, 12);
const workerPath = path.join(output, 'sw.js');
const worker = (await fs.readFile(workerPath, 'utf8'))
  .replaceAll('__MEMORIA_BASE__', base)
  .replaceAll('__MEMORIA_VERSION__', version);
await fs.writeFile(workerPath, worker);

console.log(`Memoria standalone PWA built at ${output} (base: ${base})`);
