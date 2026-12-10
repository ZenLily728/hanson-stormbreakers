import { chromium } from 'playwright';

const errors = [];
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
const base = process.env.BASE_URL || 'http://127.0.0.1:5173/';
await page.goto(base);
await page.waitForTimeout(1200);
await page.fill('[data-testid="nickname"]', 'Tester');
await page.click('[data-testid="kind-practice"]').catch(() => {});
await page.click('[data-testid="set-sail"]');
await page.waitForTimeout(3500);

const heading = () => page.evaluate(() => window.__hanson.getSnapshot().ships.find(s => s.id === window.__hanson.playerId).heading);
console.log('AIM HUD:', await page.locator('.aim-hud').count(), 'reticles:', await page.locator('.aim-reticle').count());
await page.screenshot({ path: 'tests/artifacts/fpv-base.png' });

// A = 左舵：heading 增大（船头转向屏幕左）；D = 右舵：heading 减小。
const h0 = await heading();
await page.keyboard.down('a'); await page.waitForTimeout(900); await page.keyboard.up('a');
const h1 = await heading();
await page.screenshot({ path: 'tests/artifacts/fpv-left.png' });
await page.keyboard.down('d'); await page.waitForTimeout(900); await page.keyboard.up('d');
const h2 = await heading();
await page.screenshot({ path: 'tests/artifacts/fpv-right.png' });
console.log('HEADING start/A/D:', h0.toFixed(3), h1.toFixed(3), h2.toFixed(3), h1 > h0 && h2 < h1 ? 'OK' : 'WRONG');

// 把一艘敌船放到舰艏正前方，验证准星吸附与锁定提示。
await page.evaluate(() => {
  const s = window.__hanson.getSnapshot();
  const me = s.ships.find(x => x.id === window.__hanson.playerId);
  const f = { x: Math.sin(me.heading), z: Math.cos(me.heading) };
  const foe = s.ships.find(x => x.id !== me.id);
  foe.isBot = false; foe.speed = 0;
  foe.position = { x: me.position.x + f.x * 32, z: me.position.z + f.z * 32 };
});
await page.waitForTimeout(260);
await page.screenshot({ path: 'tests/artifacts/fpv-lock.png' });
console.log('LOCK HUD:', await page.locator('.aim-hud.has-lock').count(), 'readout:', (await page.locator('.aim-readout').innerText()).replace(/\s+/g, ' '));

// 舰艏炮：准星后坐脉冲 + 炮口火光。
await page.keyboard.down('f'); await page.waitForTimeout(260);
await page.screenshot({ path: 'tests/artifacts/fpv-fire.png' });
await page.keyboard.up('f');

// 竖屏：确认第一视角相机与瞄准 HUD 在窄屏下不错位。
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: 'tests/artifacts/fpv-phone.png' });

console.log('CONSOLE/PAGE ERRORS:', errors.length ? JSON.stringify(errors, null, 2) : 'none');
await browser.close();
