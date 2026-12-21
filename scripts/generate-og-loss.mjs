import { writeFileSync, readFileSync, unlinkSync } from 'node:fs'
import { execSync } from 'node:child_process'
import { resolve, join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = resolve(__dirname, '..')

function getFontBase64(relPath) {
  const fullPath = join(root, 'node_modules/@fontsource', relPath)
  return readFileSync(fullPath).toString('base64')
}

const outfit700 = getFontBase64('outfit/files/outfit-latin-700-normal.woff2')
const outfit600 = getFontBase64('outfit/files/outfit-latin-600-normal.woff2')
const dmSans400 = getFontBase64('dm-sans/files/dm-sans-latin-400-normal.woff2')
const dmSans500 = getFontBase64('dm-sans/files/dm-sans-latin-500-normal.woff2')
const dmSans600 = getFontBase64('dm-sans/files/dm-sans-latin-600-normal.woff2')

const sanctuaryLogoSvg = readFileSync(join(root, 'public/sanctuary-logo.svg'), 'utf8')
const mohsinLogoSvg = readFileSync(join(root, 'public/mohsin-project-logo-white.svg'), 'utf8')

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<style>
@font-face {
  font-family: 'Outfit';
  font-weight: 700;
  src: url(data:font/woff2;base64,${outfit700}) format('woff2');
}
@font-face {
  font-family: 'Outfit';
  font-weight: 600;
  src: url(data:font/woff2;base64,${outfit600}) format('woff2');
}
@font-face {
  font-family: 'DM Sans';
  font-weight: 400;
  src: url(data:font/woff2;base64,${dmSans400}) format('woff2');
}
@font-face {
  font-family: 'DM Sans';
  font-weight: 500;
  src: url(data:font/woff2;base64,${dmSans500}) format('woff2');
}
@font-face {
  font-family: 'DM Sans';
  font-weight: 600;
  src: url(data:font/woff2;base64,${dmSans600}) format('woff2');
}

* { box-sizing: border-box; margin: 0; padding: 0; }

body {
  width: 1200px;
  height: 630px;
  background: radial-gradient(circle at 18% 22%, #143522 0%, #0d1c12 52%, #07120a 100%);
  font-family: 'DM Sans', sans-serif;
  color: #e8eee9;
  overflow: hidden;
}

.og {
  width: 1200px;
  height: 630px;
  padding: 3.8rem 5.2rem 4.2rem;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
}

.top-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding-bottom: 1.8rem;
  border-bottom: 1px solid rgba(212, 229, 208, 0.18);
}

.brand-lockup { display: flex; align-items: center; gap: 0.9rem; }
.brand-logo { width: 44px; height: 44px; border-radius: 50%; overflow: hidden; }
.brand-logo svg { width: 100%; height: 100%; display: block; }
.brand-name {
  font-family: 'Outfit', sans-serif;
  font-weight: 700;
  font-size: 2rem;
  color: #ffffff;
  letter-spacing: -0.03em;
  line-height: 1;
}

.credit {
  display: flex;
  align-items: center;
  gap: 0.55rem;
  font-size: 0.92rem;
  font-weight: 500;
  color: #d4e5d0;
  background: rgba(255, 255, 255, 0.07);
  padding: 0.45rem 0.95rem;
  border-radius: 999px;
  border: 1px solid rgba(212, 229, 208, 0.22);
}
.credit svg { height: 15px; width: auto; }

.main {
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding-top: 1.6rem;
  max-width: 46rem;
}

.hero-title {
  font-family: 'Outfit', sans-serif;
  font-size: 3.35rem;
  font-weight: 700;
  line-height: 1.1;
  letter-spacing: -0.03em;
  color: #ffffff;
  margin-bottom: 1.1rem;
}

.hero-subhead {
  font-family: 'DM Sans', sans-serif;
  font-size: 1.28rem;
  font-weight: 400;
  line-height: 1.45;
  color: #c5d0c8;
  max-width: 38ch;
}
</style>
</head>
<body>
  <div class="og">
    <div class="top-bar">
      <div class="brand-lockup">
        <div class="brand-logo">${sanctuaryLogoSvg}</div>
        <div class="brand-name">Sanctuary</div>
      </div>
      <div class="credit">
        <span>A free software by The Mohsin Project</span>
        ${mohsinLogoSvg}
      </div>
    </div>
    <div class="main">
      <h1 class="hero-title">We're sorry for your loss.</h1>
      <p class="hero-subhead">A private place to share what happened, so we can care for others.</p>
    </div>
  </div>
</body>
</html>`

const tempHtmlPath = join(root, 'scripts/.temp-og-loss.html')
const tempPngPath = join(root, 'scripts/.temp-og-loss.png')
const targetJpgPath = join(root, 'public/og-loss.jpg')

const chromeBin =
  process.platform === 'darwin'
    ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
    : '/usr/bin/google-chrome'

writeFileSync(tempHtmlPath, html, 'utf8')
execSync(
  `"${chromeBin}" --headless=new --no-sandbox --disable-gpu --force-device-scale-factor=1 --hide-scrollbars --screenshot="${tempPngPath}" --window-size=1200,630 "file://${tempHtmlPath}"`,
  { stdio: 'inherit' },
)
execSync(
  `python3 -c "from PIL import Image; Image.open('${tempPngPath}').convert('RGB').save('${targetJpgPath}', quality=92)"`,
  { stdio: 'inherit' },
)
try {
  unlinkSync(tempHtmlPath)
  unlinkSync(tempPngPath)
} catch {}

console.log(`Successfully updated ${targetJpgPath}`)
