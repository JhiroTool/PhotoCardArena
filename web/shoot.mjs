import {chromium} from 'playwright';
import {mkdirSync} from 'node:fs';

mkdirSync('docs/shots', {recursive: true});

const base = 'http://127.0.0.1:3000/?screen=';
const channel = process.env.SHOT_CHANNEL ?? 'msedge';
const browser = await chromium.launch({channel});
const page = await browser.newPage({
  viewport: {width: 390, height: 844},
  deviceScaleFactor: 2,
});

async function shot(name, file) {
  await page.goto(base + name, {waitUntil: 'networkidle'});
  await page.waitForTimeout(1800);
  await page.screenshot({path: `docs/shots/${file}.png`});
  console.log('saved', file);
}

await shot('arena', 'arena');
await shot('card', 'card');
await shot('binder', 'binder');
await shot('battle', 'battle');

// Binder leaderboard tab
await page.goto(base + 'binder', {waitUntil: 'networkidle'});
await page.getByText('LEADERBOARD').click();
await page.waitForTimeout(800);
await page.screenshot({path: 'docs/shots/leaderboard.png'});
console.log('saved leaderboard');

// Mid-battle and result
await page.goto(base + 'battle', {waitUntil: 'networkidle'});
await page.waitForTimeout(900);
await page.getByText('Fight', {exact: true}).click();
await page.waitForTimeout(1500);
await page.screenshot({path: 'docs/shots/battle-live.png'});
await page.waitForTimeout(6000);
await page.screenshot({path: 'docs/shots/battle-result.png'});
console.log('saved battle frames');

await page.goto(base + 'pack', {waitUntil: 'networkidle'});
await page.waitForTimeout(800);
await page.getByText('Tear it open').click();
await page.waitForTimeout(1500);
await page.screenshot({path: 'docs/shots/pack.png'});
console.log('saved pack');

await browser.close();
