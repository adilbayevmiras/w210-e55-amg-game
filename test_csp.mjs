import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage(); await page.setViewport({ width: 960, height: 540 });
const logs = []; page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.text()); }); page.on('pageerror', e => logs.push('PAGEERROR ' + e.message));
await page.goto('http://127.0.0.1:8766/index.html');
await page.waitForFunction(() => window.__game?.state.loaded, { timeout: 120000 });
await page.click('#start'); await new Promise(r => setTimeout(r, 4000));
await page.screenshot({ path: '/home/claude/chk/csp.png' });

const csp = logs.filter(l => /Content Security Policy|Refused/i.test(l));
console.log('CSP violations:', csp.length); csp.slice(0, 5).forEach(l => console.log('  ', l.slice(0, 200)));
console.log('other errors:', logs.filter(l => !csp.includes(l)).slice(0, 5));
await browser.close();
