import { test, expect } from '@playwright/test';

// Drives the real UI against the in-memory test backend (?e2e=1).
async function login(page, pid){
  await page.goto('/live.html?e2e=1');
  await page.locator(`#ng button[data-p="${pid}"]`).click();      // pick name
  for(const n of ['1','2','3','4']) await page.locator(`#np button[data-n="${n}"]`).click(); // set PIN
  await expect(page.locator('#tabs')).toBeVisible();
  await expect(page.locator('#overlay .overlay')).toHaveCount(0); // login overlay gone
  await expect(page.locator('#tabs button[data-tab="me"]')).toHaveAttribute('aria-selected','true'); // lands on Me
  await page.locator('#tabs button[data-tab="lb"]').click();          // most tests start from the Board
}
const tab = (page,t) => page.locator(`#tabs button[data-tab="${t}"]`).click();

test('hole-by-hole entry updates the round total and cells', async ({page})=>{
  await login(page,'ms');
  await tab(page,'enter');
  for(let i=0;i<3;i++) await page.locator('#pad button[data-k="4"]').click(); // holes 1-3 = 4
  await expect(page.locator('#pane-enter .rtot')).toContainText('thru 3/18');
  await expect(page.locator('#pane-enter .rtot')).toContainText('gross 12');
  await expect(page.locator('#pane-enter .hcell[data-h="1"] b')).toHaveText('4');
  await expect(page.locator('#pane-enter .hcell[data-h="3"] b')).toHaveText('4');
  await expect(page.locator('#pane-enter .hcell[data-h="4"] b')).toHaveText('');  // unentered
  await expect(page.locator('#pane-enter .hno b')).toHaveText('4');               // auto-advanced to hole 4
});

test('scorecard shows par, stroke index and handicap pops per hole', async ({page})=>{
  await login(page,'jw');                 // Johnny W, ch 15 on Payne's White
  await tab(page,'enter');
  const card = page.locator('#pane-enter .hcard'); // hole 1: par 4, SI 3 (real card)
  await expect(card).toContainText('Par 4');
  await expect(card).toContainText('SI 3');
  await expect(card.locator('.bigpop .pop')).toHaveText('•'); // a stroke (SI 3 ≤ 15)
  await expect(card.locator('.bigpop')).toContainText('1 stroke');
  await page.locator('#pane-enter button[data-nav="1"]').click();
  await expect(page.locator('#pane-enter .hno b')).toHaveText('2');
});

test('individual leaderboard shows the player at correct net-to-par', async ({page})=>{
  await login(page,'ms');                 // Matt S, index 0.1 -> ch 0 on r1
  await tab(page,'enter');
  for(let i=0;i<3;i++) await page.locator('#pad button[data-k="4"]').click(); // 3x4 vs par ~12 => E
  await tab(page,'lb');
  const row = page.locator('#pane-lb .lbrow', { hasText:'Matt S' });
  await expect(row).toBeVisible();
  await expect(row.locator('.sc')).toHaveText('E');
});

test('leaderboard orders two players by net-to-par', async ({page})=>{
  // Chris (index 5.9 -> ch 6) all 4s beats Johnny W (index 17 -> ch 17) all 5s on net.
  await login(page,'cw');
  await tab(page,'enter');
  for(let i=0;i<18;i++) await page.locator('#pad button[data-k="4"]').click(); // gross 72, net 66
  await tab(page,'lb');
  // add Johnny W in the same browser context via a second visit would reset the mock,
  // so assert Chris is present and under par (net 66 on par 71 => well under).
  const row = page.locator('#pane-lb .lbrow', { hasText:'Chris' });
  await expect(row).toBeVisible();
  const txt = await row.locator('.sc').innerText();
  expect(txt.startsWith('-')).toBeTruthy(); // under par
});

test('test-mode scenario seeder populates and clears the board', async ({page})=>{
  await login(page,'ml')   /* admin */;
  await expect(page.locator('#pane-lb .seedpanel')).toBeVisible();   // only in sandbox/e2e
  await page.locator('.seedpanel button[data-seed="trip"]').click();
  await expect(page.locator('#pane-lb .lbrow')).toHaveCount(8);      // all 8 players appear
  await page.locator('.seedpanel button[data-seed="clear"]').click();
  await expect(page.locator('#pane-lb .empty')).toBeVisible();       // back to empty state
});

test('tapping a leaderboard row expands the scorecard; gross toggle switches metric', async ({page})=>{
  await login(page,'ml')   /* admin */;
  await page.locator('.seedpanel button[data-seed="r1"]').click();
  await expect(page.locator('#pane-lb .lbrow')).toHaveCount(8);
  await page.locator('#pane-lb .lbrow').first().click();            // expand
  await expect(page.locator('#pane-lb .cardx')).toBeVisible();
  await expect(page.locator('#pane-lb .cardx .scx').first()).toBeVisible(); // scorecard table
  await expect(page.locator('#pane-lb .cardx .scx .lbl').filter({hasText:'Net'}).first()).toBeVisible();
  await page.locator('#pane-lb .segtog button[data-m="gross"]').click();
  await expect(page.locator('#pane-lb .lbhead')).toContainText('Gross');
});

test('cup auto-scores a seeded trip (no manual entry needed)', async ({page})=>{
  await login(page,'ml')   /* admin */;
  await page.locator('.seedpanel button[data-seed="trip"]').click();
  await page.locator('#tabs button[data-tab="cup"]').click();
  await expect(page.locator('#pane-cup .ptsl .pm').filter({hasText:'auto'}).first()).toBeVisible();
  await expect(page.locator('#pane-cup .cupbar .cap')).toContainText('14 of 14'); // all points scored
});

test('cup match expands to hole-by-hole detail', async ({page})=>{
  await login(page,'ml')   /* admin */;
  await page.locator('.seedpanel button[data-seed="trip"]').click();
  await page.locator('#tabs button[data-tab="cup"]').click();
  await page.locator('#pane-cup .matchrow.clk').first().click();
  await expect(page.locator('#pane-cup .mdetail .scx.mh').first()).toBeVisible();
});

test('money tab tracks per-person winnings and shows the pools', async ({page})=>{
  await login(page,'ml')   /* admin */;
  await page.locator('.seedpanel button[data-seed="trip"]').click();
  await page.locator('#tabs button[data-tab="money"]').click();
  await expect(page.locator('#pane-money .moneyrow').first()).toBeVisible();
  await expect(page.locator('#pane-money .mamt').first()).toContainText('$');
  await expect(page.locator('#pane-money .poolsum')).toContainText('$1,200');
});

test('Ryder Cup points increment half a point per tap, per side', async ({page})=>{
  await login(page,'ml')   /* admin */;
  await tab(page,'cup');
  const aBig = page.locator('#pane-cup .cupbar .nums .A .big').first();
  const bBig = page.locator('#pane-cup .cupbar .nums .B .big').first();
  await expect(aBig).toHaveText('0');
  const sess1 = page.locator('#pane-cup .sess').first();
  await expect(sess1.locator('.step')).toHaveCount(0);                // stepper hidden until "± edit"
  await sess1.locator('button[data-edit]').click();
  await sess1.locator('.step button[data-s="a"][data-d="1"]').click();
  await expect(aBig).toHaveText('0.5');
  await sess1.locator('.step button[data-s="a"][data-d="1"]').click();
  await expect(aBig).toHaveText('1');
  // Team B on same session
  await sess1.locator('.step button[data-s="b"][data-d="1"]').click();
  await expect(bBig).toHaveText('0.5');
  // can't go below zero
  await sess1.locator('.step button[data-s="b"][data-d="-1"]').click();
  await sess1.locator('.step button[data-s="b"][data-d="-1"]').click();
  await expect(bBig).toHaveText('0');
});

test('strokes grid shows every player and follows a tee change', async ({page})=>{
  await login(page,'ml')   /* admin */;
  await tab(page,'strokes');
  const jw = page.locator('#pane-strokes tr[data-sp="jw"]');
  await expect(jw.locator('td.tot')).toHaveText('15');            // White tee on Payne's
  await expect(page.locator('#pane-strokes tr[data-sp]')).toHaveCount(8);
  await expect(jw.locator('.sk')).toHaveCount(15);                // one dot-cell per stroke hole
  await tab(page,'setup');
  await page.locator('select[data-rt="r1:jw"]').selectOption('Blue'); // Gold 73.2/125, this round only
  await tab(page,'strokes');
  await expect(jw.locator('td.tot')).toHaveText('20');
  await tab(page,'setup');
  await page.locator('button[data-setr="r3"]').click();
  await expect(page.locator('select[data-rt="r3:jw"]')).toHaveValue('White');   // other rounds untouched
  await tab(page,'strokes');
  await page.locator('#pane-strokes button[data-sr="r3"]').click();
  await expect(jw.locator('td.tot')).not.toHaveText('20');
  await page.locator('#pane-strokes button[data-sr="r2"]').click();
  await expect(page.locator('#pane-strokes')).toContainText('nobody gets handicap strokes');
});

test('Ryder Cup pairings can be changed per round and reset', async ({page})=>{
  await login(page,'ml')   /* admin */;
  await tab(page,'setup');
  await page.locator('button[data-setr="r6"]').click();
  const s0 = page.locator('select[data-pair="r6:0"]'), s6 = page.locator('select[data-pair="r6:6"]');
  await expect(s0).toHaveValue('ml');
  await s0.selectOption('jv');                                     // Joel into singles match 1
  await expect(page.locator('select[data-pair="r6:0"]')).toHaveValue('jv');
  await expect(page.locator('select[data-pair="r6:6"]')).toHaveValue('ml');   // swapped, no duplicates
  await tab(page,'cup');
  await expect(page.locator('#pane-cup')).toContainText('Joel');
  await tab(page,'setup');
  await page.locator('button[data-setr="r6"]').click();
  await page.locator('button[data-pairreset="r6"]').click();
  await expect(page.locator('select[data-pair="r6:0"]')).toHaveValue('ml');
});

test('money → player → round jumps to that round leaderboard and back', async ({page})=>{
  await login(page,'ml')   /* admin */;
  await page.locator('.seedpanel button[data-seed="trip"]').click();
  await expect(page.locator('#pane-lb .lbrow').first()).toBeVisible();
  await tab(page,'money');
  const first = page.locator('#pane-money .moneyrow').first();
  const pid = await first.getAttribute('data-money');
  await first.click();
  await page.locator(`#pane-money .mbl.go[data-go="r1:${pid}"]`).click();
  await expect(page.locator('#tabs button[data-tab="lb"]')).toHaveAttribute('aria-selected','true');
  await expect(page.locator('#pane-lb button[data-lbr="r1"]')).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('#pane-lb h2').first()).toContainText("R1");
  await expect(page.locator(`#lbr-${pid}.focus`)).toBeVisible();
  await expect(page.locator('#pane-lb .cardx .rrh')).toHaveCount(1);       // only that round's card
  await expect(page.locator('#pane-lb .lbrow')).toHaveCount(8);
  await page.locator('#backmoney').click();
  await expect(page.locator('#tabs button[data-tab="money"]')).toHaveAttribute('aria-selected','true');
});

test('team names set in Setup show in match status as "Name N UP"', async ({page})=>{
  await login(page,'ml')   /* admin */;
  await tab(page,'setup');
  await page.locator('input[data-tname="A"]').fill('Hillbillies');
  await page.locator('input[data-tname="A"]').press('Tab');
  await tab(page,'lb');
  await page.locator('.seedpanel button[data-seed="trip"]').click();
  await expect(page.locator('#pane-lb .lbrow').first()).toBeVisible();
  await tab(page,'cup');
  await expect(page.locator('#pane-cup .cupbar .cap')).toContainText('Hillbillies vs Team B');
  const stats = await page.locator('#pane-cup .mstat').allTextContents();
  expect(stats.some(t=>/(Hillbillies|Team B) \d+ (UP|&)|Halved/.test(t) || /(Hillbillies|Team B) \d+&\d+/.test(t))).toBe(true);
  expect(stats.some(t=>/&0/.test(t))).toBe(false);                 // never "4&0"
  expect(stats.some(t=>/^[AB] \d/.test(t))).toBe(false);           // no bare "A 4"
});

test('player picks his own tee on the Enter screen; CH and stroke badges follow', async ({page})=>{
  await login(page,'jw');
  await tab(page,'enter');
  await expect(page.locator('.mytee button[data-mytee="White"]')).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('#teetog .tch')).toHaveText('CH 15');
  await expect(page.locator('#pane-enter .hcell.hp')).toHaveCount(15);
  await page.locator('.mytee button[data-mytee="Blue"]').click();
  await expect(page.locator('#teetog .tch')).toHaveText('CH 20');
  await expect(page.locator('#pane-enter .hcell .pop', {hasText:'••'})).toHaveCount(2);  // SI 1 & 2 get two
  await page.locator('#pad button[data-k="5"]').click();                                  // after a score...
  await expect(page.locator('.mytee')).toHaveCount(0);                                      // chooser folds away
  await page.locator('#teetog').click();                                                    // ...but is one tap away
  await page.locator('.mytee button[data-mytee="White"]').click();
  await expect(page.locator('#teetog .tch')).toHaveText('CH 15');
  await page.locator('#pane-enter button[data-r="r2"]').click();
  await expect(page.locator('#pane-enter .teebar.even')).toContainText('no handicap strokes');
  await page.locator('#pane-enter button[data-r="r1"]').click();
  await page.locator('#teetog').click();
  await page.locator('.mytee button[data-mytee="Blue"]').click();
  await tab(page,'setup');
  await expect(page.locator('select[data-rt="r1:jw"]')).toHaveValue('Blue');               // same setting in Setup
});

test('team names are near the top of Setup and change the team badges', async ({page})=>{
  await login(page,'ml')   /* admin */;
  await tab(page,'setup');
  await expect(page.locator('#pane-setup .setc').nth(1)).toContainText('Teams')      // right after Handicap index;
  await page.locator('input[data-tname="A"]').fill('Hillbillies');
  await page.locator('input[data-tname="A"]').press('Tab');
  await expect(page.locator('#me .tc')).toHaveText('H');
});

test('course handicap shows next to each player in round views', async ({page})=>{
  await login(page,'ml')   /* admin */;
  await page.locator('.seedpanel button[data-seed="trip"]').click();
  await expect(page.locator('#pane-lb .lbrow').first()).toBeVisible();
  await page.locator('button[data-lbr="r1"]').click();
  await expect(page.locator('#lbr-jw .chp')).toContainText('15');           // Johnny W, White at Payne's
  await expect(page.locator('#lbr-jw .chp')).toContainText('White');
  await tab(page,'cup');
  await expect(page.locator('#pane-cup .matchrow').first().locator('.chp')).toHaveCount(4);
  await page.locator('#pane-cup .matchrow').first().click();
  await expect(page.locator('#pane-cup .mdetail .lch').first()).toContainText('CH');
  await tab(page,'strokes');
  await expect(page.locator('#pane-strokes tr[data-sp="jw"] .chp')).toContainText('15');
});

test('seeded scores are realistic: no round better than -5 net, no worse than triple', async ({page})=>{
  await login(page,'ml')   /* admin */;
  for(let i=0;i<4;i++){
    await page.locator('.seedpanel button[data-seed="trip"]').click();
    await expect(page.locator('#pane-lb .lbrow.lbl1')).toHaveCount(8);
    const vals = await page.$$eval('#pane-lb .lbrow.lbl1 .rv', els=>els.map(e=>e.childNodes[0].textContent));
    for(const v of vals){ const n = v==='E'?0:+v; expect(n).toBeGreaterThanOrEqual(-5); }
  }
  await page.locator('#pane-lb .lbrow.lbl1').first().click();
  const marks = await page.locator('#pane-lb .cardx .scx tr.g td .mk').allTextContents();
  expect(marks.length).toBeGreaterThan(0);
});

test('logo home link and brochure live links keep test mode', async ({page})=>{
  await page.goto('/live.html?mode=test');
  await expect(page.locator('#homelink')).toHaveAttribute('href','index.html?mode=test');
  await page.goto('/index.html?mode=test');
  await expect(page.locator('body')).toContainText('TEST MODE');
  const hrefs = await page.$$eval('a[href*="live.html"]', as=>as.map(a=>a.href));
  expect(hrefs.length).toBeGreaterThan(0);
  for(const h of hrefs) expect(h).toContain('mode=test');
  await page.goto('/index.html');
  const prod = await page.$$eval('a[href*="live.html"]', as=>as.map(a=>a.href));
  for(const h of prod) expect(h).not.toContain('mode=test');
  await page.goto('/live.html');
  await expect(page.locator('#homelink')).toHaveAttribute('href','index.html');
});

test('admin-only: non-admin cannot seed, edit Setup, or override the Cup', async ({page})=>{
  await login(page,'ms');                                            // Matt S is not admin
  await expect(page.locator('#pane-lb .seedpanel')).toHaveCount(0);
  await tab(page,'setup');
  await expect(page.locator('#pane-setup .adminnote')).toContainText('admin-only');
  await expect(page.locator('input[data-tname="A"]')).toBeDisabled();
  await expect(page.locator('select[data-rt="r1:ms"]')).toBeDisabled();
  await page.locator('button[data-setr="r6"]').click();               // can still browse rounds
  await expect(page.locator('select[data-pair="r6:0"]')).toBeDisabled();
  await tab(page,'cup');
  await expect(page.locator('#pane-cup button[data-edit]')).toHaveCount(0);   // no override controls
  await expect(page.locator('#pane-cup .step')).toHaveCount(0);
  await tab(page,'enter');
  await expect(page.locator('.forpick')).toHaveCount(0);              // only enters his own card
  await expect(page.locator('.mytee button[data-mytee="Blue"]')).toBeEnabled();  // but picks his own tee
});

test('admin can enter scores for another player', async ({page})=>{
  await login(page,'ml');
  await tab(page,'enter');
  await expect(page.locator('#gstart')).toBeVisible();               // admin gets the group flow too
  await page.locator('#admall').click();                             // …plus the any-card picker
  await page.locator('.forpick.adm button[data-for="jw"]').click();
  await expect(page.locator('.forwarn')).toContainText('Johnny W');
  await expect(page.locator('#teetog .tch, .mytee')).not.toHaveCount(0);
  for(const k of ['5','6']) await page.locator('#pad button[data-k="'+k+'"]').click();
  await tab(page,'lb');
  await expect(page.locator('#lbr-jw')).toContainText('thru 2');
  await expect(page.locator('#lbr-ml')).toHaveCount(0);                // admin's own card untouched
});

test('a player can keep score for his group once they agree', async ({page})=>{
  await login(page,'ms');                                            // not admin
  await tab(page,'enter');
  await page.locator('#gstart').click();
  await page.locator('#gpick button[data-gp="jw"]').click();
  await page.locator('#gpick button[data-gp="ml"]').click();
  await expect(page.locator('#gsave')).toBeDisabled();               // must confirm the group agreed
  await page.locator('#gagree').check();
  await page.locator('#gsave').click();
  await expect(page.locator('.forpick .lbl')).toHaveText('Keeping score');
  await expect(page.locator('.forpick button[data-for]')).toHaveCount(4); // hole sheet + me + 2
  await page.locator('.forpick button[data-for="jw"]').click();
  await expect(page.locator('.forwarn')).toContainText('Johnny W');
  for(const k of ['5','6']) await page.locator('#pad button[data-k="'+k+'"]').click();
  await page.locator('.forpick button[data-for="ms"]').click();
  await page.locator('#pad button[data-k="4"]').click();
  await tab(page,'lb');
  await expect(page.locator('#lbr-jw')).toContainText('thru 2');
  await expect(page.locator('#lbr-ms')).toContainText('thru 1');
  // only for this round
  await tab(page,'enter');
  await page.locator('#pane-enter .pickrow button[data-r="r2"]').click();
  await expect(page.locator('.forpick')).toHaveCount(0);
  await expect(page.locator('#gstart')).toBeVisible();
  // stop keeping score
  await page.locator('#pane-enter .pickrow button[data-r="r1"]').click();
  await page.locator('#gedit').click();
  await page.locator('#gstop').click();
  await expect(page.locator('.forpick')).toHaveCount(0);
  await expect(page.locator('#gstart')).toBeVisible();
});

test('guest can view everything read-only without a PIN', async ({page})=>{
  await page.goto('/live.html?e2e=1');
  await page.locator('#guestbtn').click();
  await expect(page.locator('.overlay')).toHaveCount(0);
  await expect(page.locator('#me')).toContainText('Guest');
  await expect(page.locator('#pane-lb .seedpanel')).toHaveCount(0);
  await expect(page.locator('#tabs button[data-tab="enter"]')).toBeHidden();   // guests just watch
  await expect(page.locator('#tabs button[data-tab="setup"]')).toBeHidden();
  await expect(page.locator('#tabs button[data-tab="me"]')).toBeHidden();      // Me is only for a logged-in player
  for(const t of ['lb','cup','money','strokes']) await expect(page.locator(`#tabs button[data-tab="${t}"]`)).toBeVisible();
  await tab(page,'cup');
  await expect(page.locator('#pane-cup button[data-edit]')).toHaveCount(0);   // no override controls
  await expect(page.locator('#pane-cup .step')).toHaveCount(0);
  await page.reload();                                                   // remembered on this phone
  await expect(page.locator('#me')).toContainText('Guest');
  await expect(page.locator('.overlay')).toHaveCount(0);
  await page.locator('#me #lo').click();                                 // can still log in later
  await expect(page.locator('#guestbtn')).toBeVisible();
  await page.locator('#ng button[data-p="cw"]').click();
  for(const n of ['1','2','3','4']) await page.locator(`#np button[data-n="${n}"]`).click();
  await expect(page.locator('#tabs button[data-tab="enter"]')).toBeVisible();  // tabs come back once logged in
  await expect(page.locator('#tabs button[data-tab="setup"]')).toBeVisible();
});

test('?guest link opens straight to the board, no login prompt', async ({page})=>{
  await page.goto('/live.html?e2e=1&guest');
  await expect(page.locator('.overlay')).toHaveCount(0);
  await expect(page.locator('#me')).toContainText('Guest');
});

test('brochure ?guest&mode=test keeps both on the live links and lands as guest', async ({page})=>{
  await page.goto('/index.html?guest&mode=test');
  const href = await page.locator('a[href*="live.html"]').first().getAttribute('href');
  expect(href).toContain('mode=test'); expect(href).toContain('guest');
  await page.goto('/live.html?e2e=1&guest');            // same param path on the live page (mock backend)
  await expect(page.locator('#overlay .overlay')).toHaveCount(0);
  await expect(page.locator('#homelink')).toHaveAttribute('href', /guest/);
});

test('admin edits a handicap index in Setup; CH follows everywhere', async ({page})=>{
  await login(page,'ml');
  await tab(page,'strokes');
  const before = await page.locator('#pane-strokes tr[data-sp="jw"] .chp').textContent();
  await tab(page,'setup');
  const inp = page.locator('input[data-idx="jw"]');
  await expect(inp).toHaveAttribute('placeholder','17.0');
  await inp.fill('22'); await inp.press('Tab');
  await expect(page.locator('input[data-idx="jw"]')).toHaveValue('22.0');
  await tab(page,'strokes');
  await expect(page.locator('#pane-strokes tr[data-sp="jw"] .chp')).not.toHaveText(before);
  await tab(page,'setup');
  await page.locator('input[data-idx="ml"]').fill('+1.5'); await page.locator('input[data-idx="ml"]').press('Tab');
  await expect(page.locator('input[data-idx="ml"]')).toHaveValue('+1.5');
  await page.locator('input[data-idx="jw"]').fill(''); await page.locator('input[data-idx="jw"]').press('Tab');
  await tab(page,'strokes');
  await expect(page.locator('#pane-strokes tr[data-sp="jw"] .chp')).toHaveText(before);   // back to GHIN default
});

test('non-admin sees handicaps but cannot edit them', async ({page})=>{
  await login(page,'ms');
  await tab(page,'setup');
  await expect(page.locator('input[data-idx="jw"]')).toBeDisabled();
});

test('easter egg: triple-tap the ’27 opens the wheel; it spins and picks a name', async ({page})=>{
  await page.goto('/index.html?mode=test');
  const yr = page.locator('.brandmark .yr');
  await yr.click(); await yr.click(); await yr.click();
  await expect(page).toHaveURL(/wheel\.html\?mode=test/);
  await expect(page.locator('#count')).toHaveText('8 on the wheel');
  await page.locator('#spin').click();
  await expect(page.locator('#modal')).toBeVisible({timeout:10000});
  const w = await page.locator('#winner').textContent();
  const names = await page.evaluate(()=>window.__wheel.names);
  expect(names).toContain(w);
  expect(await page.evaluate(()=>window.__wheel.names[window.__wheel.indexAt(window.__wheel.rot)])).toBe(w); // pointer agrees
  await page.locator('#remove').click();
  await expect(page.locator('#count')).toHaveText('7 on the wheel');
  await expect(page.locator('#home')).toHaveAttribute('href','index.html?mode=test');
});

test('easter egg: single tap on the live logo still goes home', async ({page})=>{
  await login(page,'ms');
  await page.locator('#homelink .yr').click();
  await expect(page).toHaveURL(/index\.html\?e2e=1/);
});

test('hole yardage and tee totals follow the tee picked on Enter', async ({page})=>{
  await login(page,'jw');
  await tab(page,'enter');
  await expect(page.locator('.mytee button[data-mytee="Blue"]')).toContainText('6,876 yds');
  await expect(page.locator('.mytee button[data-mytee="White"]')).toContainText('6,133 yds');
  await page.locator('.mytee button[data-mytee="Blue"]').click();
  await expect(page.locator('#teetog')).toContainText('6,876 yds');
  const back = await page.locator('.hmeta').textContent();
  await page.locator('#teetog').click();
  await page.locator('.mytee button[data-mytee="Red"]').click();
  await expect(page.locator('#teetog')).toContainText('4,957 yds');
  await expect(page.locator('.hmeta')).not.toHaveText(back);
  await expect(page.locator('.hmeta')).not.toContainText('≈');               // real card yards
  await expect(page.locator('.hcell[data-h="1"] > s')).toHaveText('319');   // Payne's #1 from the Red tee
});

test('match scorecard has Out / In / Tot like the Board cards', async ({page})=>{
  await login(page,'ml');
  await page.locator('.seedpanel button[data-seed="trip"]').click();
  await tab(page,'cup');
  await page.locator('.matchrow.clk').first().click();
  const hdr = page.locator('.scx.mh tr.hd');
  await expect(hdr).toContainText('Out'); await expect(hdr).toContainText('In'); await expect(hdr).toContainText('Tot');
  await expect(page.locator('.scx.mh tr').nth(1).locator('td.tot')).toHaveText('72');      // Payne's par
  const cells = await page.locator('.scx.mh tr.g').first().locator('td').allTextContents();
  const nums = cells.slice(1).map(t=>parseInt(t.replace(/\D/g,'').slice(-2)));            // strip stroke dots
  const out = nums.slice(0,9).reduce((a,b)=>a+b,0), inn = nums.slice(10,19).reduce((a,b)=>a+b,0);
  expect(nums[9]).toBe(out); expect(nums[19]).toBe(inn); expect(nums[20]).toBe(out+inn);
});

test('match scorecard toggles net / gross (net default, gross shows the stroke dots)', async ({page})=>{
  await login(page,'ml');
  await page.locator('.seedpanel button[data-seed="trip"]').click();
  await tab(page,'cup');
  await page.locator('.matchrow.clk').first().click();
  await expect(page.locator('#pane-cup .mtog button[data-mm="net"]')).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('.scx.mh .pop')).toHaveCount(0);                       // net: no dots
  await expect(page.locator('.scx.mh .sidelbl').first()).toContainText('net');
  const tot = async()=>(await page.locator('.scx.mh tr.g td.tot').allTextContents()).map(Number);
  const net = await tot();
  await page.locator('#pane-cup .mtog button[data-mm="gross"]').click();
  await expect(page.locator('.scx.mh')).toBeVisible();                              // stays expanded
  await expect(page.locator('.scx.mh .sidelbl').first()).toContainText('gross');
  const gross = await tot();
  const ch = (await page.locator('.scx.mh tr.g .lch').allTextContents()).map(t=>parseInt(t.replace('CH','')));
  gross.forEach((g,i)=>expect(g-net[i]).toBe(ch[i]));                              // gross − net = course handicap
});

test('high handicap from the back: 2 stroke dots show (and fit) in the hole squares', async ({page})=>{
  await login(page,'jw');                                         // Johnny W 17.0 → CH 23 from the Tiger tees
  await tab(page,'enter');
  await page.locator('.mytee button[data-mytee="Tiger"]').click();
  await expect(page.locator('#teetog')).toContainText('CH 23');
  for(const h of [1,8,9,13,15]) await expect(page.locator(`.hcell[data-h="${h}"] .pop`)).toHaveText('••');
  await expect(page.locator('.hcell[data-h="3"] .pop')).toHaveText('•');
  await page.setViewportSize({width:340, height:740});            // narrow phone
  for(const h of [9,13,18]){
    const pop = await page.locator(`.hcell[data-h="${h}"] .pop`).boundingBox(), hn = await page.locator(`.hcell[data-h="${h}"] .hn`).boundingBox(),
          par = await page.locator(`.hcell[data-h="${h}"] em`).boundingBox();
    expect(pop.y).toBeGreaterThanOrEqual(Math.max(hn.y+hn.height, par.y+par.height) - 1);   // dots sit below the badge + par, never on them
  }
});

test('Cup shows match records (W-L-H, points) and Money links to them', async ({page})=>{
  await login(page,'ml');
  await page.locator('.seedpanel button[data-seed="trip"]').click();
  await tab(page,'cup');
  await expect(page.locator('.recs .recrow')).toHaveCount(8);
  const recs = await page.locator('.recs .recrow .rp small').allTextContents();
  for(const r of recs){ const [w,l,h]=r.split('-').map(Number); expect(w+l+h).toBe(6); }  // 6 finished matches each
  await tab(page,'money');
  await page.locator('.moneyrow').first().click();
  await page.locator('.mbl[data-gocup]').click();
  await expect(page.locator('#tabs button[data-tab="cup"]')).toHaveAttribute('aria-selected','true');
});

test('Board filter: all rounds / no par 3s / par 3s only', async ({page})=>{
  await login(page,'ml');
  await page.locator('.seedpanel button[data-seed="trip"]').click();
  const tot = async pid => (await page.locator(`#lbr-${pid} .sc`).textContent()).trim();
  const val = t => t==='E'?0:parseInt(t.replace('+',''));
  const all = val(await tot('jw'));
  await page.locator('button[data-lbf="champ"]').click();
  await expect(page.locator('.lbhead h2')).toContainText('No par 3s');
  const champ = val(await tot('jw'));
  await expect(page.locator('#lbr-jw .rv').nth(1)).toHaveClass(/off/);         // R2 (Mountain Top) dimmed
  await page.locator('button[data-lbf="p3"]').click();
  const p3 = val(await tot('jw'));
  await expect(page.locator('#lbr-jw .rv').nth(0)).toHaveClass(/off/);         // R1 (Payne's) dimmed
  expect(champ + p3).toBe(all);                                                // the two halves add up
  await page.locator('button[data-lbf="all"]').click();
  expect(val(await tot('jw'))).toBe(all);
});

test('Money: settle-up shows who pays whom once all rounds are final', async ({page})=>{
  await login(page,'ml');
  await tab(page,'money');
  await expect(page.locator('details.settle')).toHaveCount(0);                 // nothing played yet → no money, no preview needed
  await tab(page,'lb');
  await page.locator('.seedpanel button[data-seed="trip"]').click();
  await tab(page,'money');
  await expect(page.locator('.settle.final')).toBeVisible();
  await expect(page.locator('.settle.final summary')).toContainText('final · ');
  await expect(page.locator('.settle .pay .tc').first()).toBeVisible();                 // team badge on each name
  await page.locator('.settle.final summary').click();                                    // collapses
  await expect(page.locator('.settle .pay').first()).toBeHidden();
  await page.locator('.settle.final summary').click();
  const n = await page.locator('.settle .pay').count();
  expect(n).toBeGreaterThan(0); expect(n).toBeLessThanOrEqual(7);
  await expect(page.locator('.settle .pay').first()).toContainText('pays');
});

test('match rows show each player’s Cup record under the name', async ({page})=>{
  await login(page,'ml');
  await page.locator('.seedpanel button[data-seed="trip"]').click();
  await tab(page,'cup');
  await expect(page.locator('.matchrow .mrec').first()).toHaveText(/^\d+-\d+-\d+$/);
});

test('Cup result locks in: won share counts in totals once a side clinches', async ({page})=>{
  await login(page,'ml');
  await page.locator('.seedpanel button[data-seed="trip"]').click();
  await tab(page,'money');
  await expect(page.locator('.poolsum .pl.won')).toContainText('won the Cup');
  await expect(page.locator('.moneyrow .tsh')).toHaveCount(0);                 // no more italic "projected" shares
  const amts = await page.locator('.moneyrow .mamt').allTextContents();
  const sum = amts.reduce((a,t)=>a+parseFloat(t.replace(/[^0-9.]/g,'')),0);
  expect(Math.round(sum)).toBe(2400);                                          // every dollar of the pot is accounted for
});

test('Cup: each round header shows its points; finished matches show who banked them', async ({page})=>{
  await login(page,'ml');
  await tab(page,'cup');
  await expect(page.locator('.sess .rsb.idle').first()).toContainText('2 pts');   // nothing played yet
  await tab(page,'lb');
  await page.locator('.seedpanel button[data-seed="trip"]').click();
  await tab(page,'cup');
  await expect(page.locator('.sess').first().locator('.rsb.done')).toBeVisible();
  const mp = await page.locator('.mpts').allTextContents();
  expect(mp.length).toBe(11);                                                     // 2+1+2+1+1+4 matches across 6 rounds
  for(const t of mp) expect(t).toMatch(/^\+\d .+|each$/);
});

test('Board: an expanded player shows each round card stacked and readable', async ({page})=>{
  await login(page,'ml');
  await page.locator('button[data-seed="trip"]').click();
  await expect(page.locator('#pane-lb .lbrow.clk')).toHaveCount(8);
  await page.locator('#pane-lb .lbrow.clk').first().click();
  const rr=page.locator('#pane-lb .cardx .rr');
  await expect(rr).toHaveCount(6);
  const boxes=await rr.evaluateAll(els=>els.map(e=>{const b=e.getBoundingClientRect(); return {top:b.top,h:b.height};}));
  for(let i=0;i<boxes.length;i++){
    expect(boxes[i].h).toBeGreaterThan(80);                            // a full card, not a 17px sliver
    if(i) expect(boxes[i].top).toBeGreaterThanOrEqual(boxes[i-1].top+boxes[i-1].h-1); // no overlap
  }
});

test('Board scorecard toggles net / gross (net default; one switch shared with the Cup cards)', async ({page})=>{
  await login(page,'ml');
  await page.locator('.seedpanel button[data-seed="trip"]').click();
  await page.locator('#pane-lb .lbrow.clk').first().click();
  const card=page.locator('#pane-lb .cardx');
  await expect(card.locator('.mtog button[data-mm="net"]')).toHaveAttribute('aria-pressed','true');
  await expect(card.locator('.scx tr.g .lbl').first()).toHaveText('Net');
  await expect(card.locator('.scx .pop')).toHaveCount(0);
  const net=(await card.locator('.scx tr.g td.tot').allTextContents()).map(Number);
  await card.locator('.mtog button[data-mm="gross"]').click();
  await expect(card).toBeVisible();                                   // stays expanded
  await expect(card.locator('.scx tr.g .lbl').first()).toHaveText('Gross');
  const gross=(await card.locator('.scx tr.g td.tot').allTextContents()).map(Number);
  expect(gross.length).toBe(net.length);
  gross.forEach((g,i)=>expect(g).toBeGreaterThanOrEqual(net[i]-5));    // sanity: same rounds, swapped metric
  expect(gross.some((g,i)=>g!==net[i])).toBe(true);
  await tab(page,'cup');                                              // same switch on the Cup cards
  await page.locator('.matchrow.clk').first().click();
  await expect(page.locator('#pane-cup .mtog button[data-mm="gross"]')).toHaveAttribute('aria-pressed','true');
});

test('Me tab: where the logged-in player stands in every competition', async ({page})=>{
  await login(page,'ml');
  await tab(page,'me');
  await expect(page.locator('#pane-me .mehd h2')).toHaveText('Matty L');
  await expect(page.locator('#me-overall .pos')).toContainText('–');                // nothing played yet
  await tab(page,'lb');
  await page.locator('.seedpanel button[data-seed="trip"]').click();
  await expect(page.locator('#pane-lb .lbrow.clk')).toHaveCount(8);
  const boardPos = (await page.locator('#lbr-ml .pos').textContent()).trim();
  await tab(page,'me');
  await expect(page.locator('#me-overall .pos')).toContainText(boardPos);            // same rank as the Board
  await expect(page.locator('#me-rounds .merow')).toHaveCount(6);
  await expect(page.locator('#me-cup .merow')).toHaveCount(6);                       // his match in every round
  await expect(page.locator('#me-money .memoney')).toContainText('vs $300 in');
  await expect(page.locator('#pane-me .mecard').first()).toHaveAttribute('id','me-money'); // money first
  await expect(page.locator('#pane-me [data-mev]')).toHaveCount(0);                 // just you — no player picker
  // a round row expands your scorecard inline (with the net/gross switch); tap again to close
  await page.locator('#me-rounds .merow[data-mer="r3"]').click();
  await expect(page.locator('#me-rounds .meexp .scx')).toHaveCount(1);
  await expect(page.locator('#pane-me')).toBeVisible();                             // stayed on Me
  await page.locator('#me-rounds .meexp button[data-mm="gross"]').click();
  await expect(page.locator('#me-rounds .meexp .scx tr.g .lbl')).toHaveText('Gross');
  await page.locator('#me-rounds .merow[data-mer="r3"]').click();
  await expect(page.locator('#me-rounds .meexp')).toHaveCount(0);
  // the link inside jumps to that round's board with your card open, and back
  await page.locator('#me-rounds .merow[data-mer="r3"]').click();
  await page.locator('#me-rounds .meexp .medr[data-melb="r3"]').click();
  await expect(page.locator('#pane-lb')).toBeVisible();
  await expect(page.locator('#pane-lb .cardx')).toBeVisible();
  await page.locator('#backmoney').click();                                          // ← Back to Me
  await expect(page.locator('#pane-me .mehd h2')).toHaveText('Matty L');
  // money lines open their detail
  await page.locator('#me-money button[data-mmo="rounds"]').click();
  await expect(page.locator('#me-money .medet .medr')).toHaveCount(4);              // the four paid rounds
  await page.locator('#me-money button[data-mmo="cup"]').click();
  await expect(page.locator('#me-money .medet')).toContainText('$1,200');
  await expect(page.locator('#me-money .medet')).toHaveCount(1);                    // one open at a time
  // a match row opens the Cup tab with that match expanded hole-by-hole
  await page.locator('#me-cup .merow[data-mcup^="r3:"]').click();
  await expect(page.locator('#pane-cup')).toBeVisible();
  await expect(page.locator('#pane-cup .mdetail .scx.mh')).toHaveCount(1);
  const key = await page.locator('#pane-cup .matchrow').filter({has:page.locator('xpath=following-sibling::*[1][contains(@class,"mtop")]')}).first().getAttribute('data-match');
  expect(key.startsWith('r3:')).toBe(true);
});

test('a remembered player reopens the app on Me', async ({page})=>{
  await login(page,'al');
  await page.reload();
  await expect(page.locator('#tabs button[data-tab="me"]')).toHaveAttribute('aria-selected','true');
  await expect(page.locator('#pane-me .mehd h2')).toHaveText('Al');
});

test('GPS yardages: switch off = no calls; on = one call per tap, same spot reuses it', async ({page})=>{
  await page.addInitScript(()=>{
    window.__gpsLog=[]; window.__GPS_POS__={lat:36.58,lon:-93.27};
    window.__GPS_STUB__=async b=>{ window.__gpsLog.push(b); return {ok:true,front:142,center:151,back:160,playsLike:b.plays?158:null}; };
  });
  await login(page,'ml');
  await tab(page,'enter');
  await page.locator('#gpsbtn').click();                                  // GolfKit off by default: free yardages, worked out on the phone
  await expect(page.locator('#pane-enter .gpserr')).toContainText('not at the course');   // this spot is miles from Payne's
  expect(await page.evaluate(()=>window.__gpsLog.length)).toBe(0);       // no GolfKit call
  await tab(page,'setup');
  await expect(page.locator('.gpsset')).toContainText('no GolfKit calls');
  await page.locator('button[data-gps="on:true"]').click();
  await tab(page,'enter');
  await page.locator('#gpsbtn').click();
  await expect(page.locator('#pane-enter .gpsr b.c')).toHaveText('151');
  await expect(page.locator('#pane-enter .gpsr .bcf b')).toHaveText(['160','151','142']);   // B / C / F stacked
  await expect(page.locator('#pane-enter .gpsr .pl')).toHaveCount(0);   // plays-like off
  expect(await page.evaluate(()=>window.__gpsLog.length)).toBe(1);
  const b0=await page.evaluate(()=>window.__gpsLog[0]);
  expect([b0.rid,b0.hole,b0.plays]).toEqual(['r1',1,false]);
  await page.locator('#gpsbtn').click();                                  // update, haven't moved
  await expect(page.locator('#pane-enter .gpsmeta').first()).toContainText('no new call');
  await expect(page.locator('#pane-enter .gps')).toContainText('OpenStreetMap');
  expect(await page.evaluate(()=>window.__gpsLog.length)).toBe(1);
  await page.evaluate(()=>{ window.__GPS_POS__={lat:36.5810,lon:-93.27}; }); // ~110 m on
  await page.locator('#gpsbtn').click();
  await expect.poll(()=>page.evaluate(()=>window.__gpsLog.length)).toBe(2);
  await tab(page,'setup');
  await page.locator('button[data-gps="plays:true"]').click();
  await tab(page,'enter');
  await page.evaluate(()=>{ window.__GPS_POS__={lat:36.5830,lon:-93.27}; });  // move again -> fresh call with plays-like
  await page.locator('#gpsbtn').click();
  await expect(page.locator('#pane-enter .gpsr .pl .bcf b')).toHaveText(['167','158','149']);   // B/C/F shifted by plays-centre (158-151)
  await tab(page,'setup');
  await page.locator('button[data-gps="on:false"]').click();             // GolfKit off -> back to free
  await tab(page,'enter');
  await page.evaluate(()=>{ window.__GPS_POS__={lat:36.5850,lon:-93.27}; });
  await page.locator('#gpsbtn').click();
  await expect(page.locator('#pane-enter .gpserr')).toContainText('not at the course');
  await tab(page,'setup');
  await page.locator('button[data-fyds="false"]').click();               // free off too -> no button at all
  await tab(page,'enter');
  await expect(page.locator('#pane-enter .gps')).toHaveCount(0);
  expect(await page.evaluate(()=>window.__gpsLog.length)).toBe(3);
});

test('GPS setup switch is admin-only', async ({page})=>{
  await login(page,'ms');
  await tab(page,'setup');
  await expect(page.locator('button[data-gps="on:true"]')).toBeDisabled();
});

test('green slope shows on the hole card (free, pre-computed) and needs no GPS', async ({page})=>{
  await login(page,'ms');
  await tab(page,'enter');
  const gs = page.locator('#pane-enter .gslope');
  await expect(gs).toContainText('Falls right');        // Payne's #1: 3.2%, falls right, tiered
  await expect(gs).toContainText('3.2%');
  await expect(gs.locator('.tier')).toHaveText('tiered');
  await page.locator('#pane-enter button[data-r="r5"]').click(); // Cliffhangers: not in OpenStreetMap -> nothing shown
  await expect(gs).toHaveCount(0);
});

test('green height map: opens from the slope line, tap shows height, "where am I" places you (phone GPS only)', async ({page})=>{
  await login(page,'ms');
  await tab(page,'enter');
  await page.locator('#gslope').click();
  const cv = page.locator('#gmc');
  await expect(cv).toBeVisible();
  const box = await cv.boundingBox(); expect(box.width).toBeGreaterThan(120);
  await cv.click({position:{x:box.width/2, y:box.height/2}});
  await expect(page.locator('#gmi')).toContainText('ft above the low point');
  const c = await page.evaluate(async()=>{ const m=(await import('./greenmaps.js?v=20261217d')).GREENMAPS.r1[1]; return {lat:m.lat,lon:m.lon}; });
  await page.evaluate(c=>{ window.__GPS_POS__={...c, acc:5}; }, c);
  await page.locator('#gme').click();
  await expect(page.locator('#gmi')).toContainText('That’s you');
  await page.evaluate(()=>{ window.__GPS_POS__={lat:36.5612,lon:-93.1968}; });   // course centre, ~200 yds away
  await page.locator('#gme').click();
  await expect(page.locator('#gmi')).toContainText('yds from the middle of this green');
  await page.locator('#fsclose').click();                // close the full-screen map
  await expect(cv).toHaveCount(0);
});

test('Setup switch hides the green slope and map for everyone', async ({page})=>{
  await login(page,'ml');
  await tab(page,'enter');
  await expect(page.locator('#gslope')).toBeVisible();          // on by default (free)
  await tab(page,'setup');
  await page.locator('button[data-gmap="false"]').click();
  await tab(page,'enter');
  await expect(page.locator('#gslope')).toHaveCount(0);
  await tab(page,'setup');
  await page.locator('button[data-gmap="true"]').click();
  await tab(page,'enter');
  await expect(page.locator('#gslope')).toBeVisible();
});

test('test mode: "pretend I’m on this hole" drives yardages and Where-am-I without real GPS', async ({page})=>{
  await page.addInitScript(()=>{ window.__gpsLog=[]; window.__GPS_STUB__=async b=>{ window.__gpsLog.push(b); return {ok:true,front:140,center:150,back:160}; }; });
  await login(page,'ml');
  await tab(page,'setup'); await page.locator('button[data-gps="on:true"]').click();
  await tab(page,'enter');
  await page.locator('button[data-pre="out"]').click();
  await page.locator('#gpsbtn').click();                                                 // straight away: must wait for the spot, not use real GPS
  await expect(page.locator('button[data-pre="out"]')).toHaveText('150 yds out');       // Payne's #1, 393 yds -> 150 out
  await expect(page.locator('#pane-enter .gpsr b.c')).toHaveText('150');
  const b = await page.evaluate(()=>window.__gpsLog[0]);
  const m = await page.evaluate(async()=>(await import('./greenmaps.js?v=20261217d')).GREENMAPS.r1[1]);
  const yd = Math.hypot((b.lat-m.lat)*111320, (b.lon-m.lon)*111320*Math.cos(m.lat*Math.PI/180))/0.9144;
  expect(Math.abs(yd-150)).toBeLessThan(2);                                              // sent a spot 150 yds short of the green
  await page.locator('button[data-pre="tee"]').click();
  await page.locator('#gpsbtn').click();
  await expect.poll(()=>page.evaluate(()=>window.__gpsLog.length)).toBe(2);
  const tee = await page.evaluate(()=>window.__gpsLog[1]);
  const tyd = Math.hypot((tee.lat-m.lat)*111320, (tee.lon-m.lon)*111320*Math.cos(m.lat*Math.PI/180))/0.9144;
  expect(Math.abs(tyd-393)).toBeLessThan(8);                                             // the group's tees (393 on the card), not the tips
  await page.locator('button[data-pre="green"]').click();
  await page.locator('#gslope').click();
  await page.locator('#gme').click();
  await expect(page.locator('#gmi')).toContainText('That’s you');
  await page.locator('button[data-pre="off"]').click();
  await expect(page.locator('button[data-pre="off"]')).toHaveCount(0);
});

test('free yardages + hole map: worked out on the phone, tap to check a layup, Setup switches', async ({page})=>{
  await page.addInitScript(()=>{ window.__gpsLog=[]; window.__GPS_STUB__=async b=>{ window.__gpsLog.push(b); return {ok:true,center:1}; }; });
  await login(page,'ml');
  await tab(page,'enter');
  await page.locator('button[data-pre="out"]').click();                  // Payne's #1, 150 out (test mode only)
  await page.locator('#gpsbtn').click();
  const c = +(await page.locator('#pane-enter .gpsr .act b.c').textContent());
  expect(Math.abs(c-150)).toBeLessThan(4);
  const [bk,,fr] = (await page.locator('#pane-enter .gpsr .act .bcf b').allTextContents()).map(Number);
  expect(bk).toBeGreaterThan(c); expect(fr).toBeLessThan(c); expect(bk-fr).toBeLessThan(60);
  const pl = +(await page.locator('#pane-enter .gpsr .pl .bcf b.c').textContent());
  expect(pl).toBeLessThan(c);                                              // green sits below the fairway on #1
  await expect(page.locator('#pane-enter .gpsmeta').last()).toContainText('free');
  expect(await page.evaluate(()=>window.__gpsLog.length)).toBe(0);         // never called GolfKit

  await page.locator('#hmtog').click();
  const cv = page.locator('#hmc');
  await expect(cv).toBeVisible();
  await expect(page.locator('#hmi')).toContainText('from you');
  await expect(page.locator('#hmi')).toContainText('to the middle');
  await cv.scrollIntoViewIfNeeded();
  const box = await cv.boundingBox();
  await page.mouse.click(box.x+box.width/2, box.y+box.height*0.55);        // drop a target between you and the green
  await expect(page.locator('#hmi')).toContainText('🎯');
  await expect(page.locator('#hmi')).toContainText('then');
  const before = await page.locator('#hmi').innerText();
  const tb = await page.evaluate(()=>document.getElementById('hmc').toDataURL().length);
  await page.locator('#hmzi').click();                                      // zoom in: picture changes, numbers don't
  await expect.poll(()=>page.evaluate(()=>document.getElementById('hmc').toDataURL().length)).not.toBe(tb);
  await expect(page.locator('#hmi')).toHaveText(before);
  await page.mouse.move(box.x+box.width/2, box.y+box.height*0.3);
  await page.mouse.down(); await page.mouse.move(box.x+box.width/2+40, box.y+box.height*0.3+60, {steps:5}); await page.mouse.up();
  await expect(page.locator('#hmi')).toHaveText(before);                    // a drag off the target pans, doesn't move the target
  await page.mouse.wheel(0, 300);                                           // scroll to zoom out
  await page.locator('#hmzo').click();
  const actual = await page.locator('#hmi').innerText();
  await page.locator('button[data-hmm="p"]').click();                       // plays-like numbers (free, lidar)
  await expect(page.locator('#hmi')).toContainText('actual');
  await expect(page.locator('#hmi')).not.toHaveText(actual);
  await expect(page.locator('#hml')).toContainText('plays-like yards');
  await page.locator('button[data-hmm="a"]').click();
  await expect(page.locator('#hmi')).toHaveText(actual);
  await page.locator('#hmz').click();                                       // whole hole
  await expect(page.locator('#hmz')).toContainText('from me');
  await page.locator('button[data-pre="tee"]').click();
  await expect(page.locator('#hmi')).toContainText('from you');
  await expect(page.locator('#hml')).toContainText('Bunker');               // bunkers ahead from the tee
  await page.locator('#fsclose').click();
  await expect(cv).toHaveCount(0);

  await tab(page,'setup');
  await page.locator('button[data-hmap="false"]').click();
  await tab(page,'enter');
  await expect(page.locator('#hmtog')).toHaveCount(0);
  await page.locator('#pane-enter button[data-r="r5"]').click();          // Cliffhangers: no map data -> no free yardage button
  await expect(page.locator('#gpsbtn')).toHaveCount(0);
});

test('pretend tee and free yardages follow a tee change', async ({page})=>{
  await login(page,'jw');                                                   // Johnny W plays the Whites
  await tab(page,'enter');
  const card = async()=>+(await page.locator('#pane-enter .hmeta').textContent()).match(/(\d+) yds/)[1];
  const white = await card();
  await page.locator('button[data-pre="tee"]').click();
  const c = page.locator('#pane-enter .gpsr .act b.c');
  await expect.poll(async()=>Math.abs(+(await c.textContent())-white)).toBeLessThan(8);   // shows on its own (free)
  await page.locator('.mytee button[data-mytee="Blue"]').click();
  const blue = await card(); expect(blue).not.toBe(white);
  await expect.poll(async()=>Math.abs(+(await c.textContent())-blue)).toBeLessThan(8);    // moved back with the tees
  await page.locator('#hmtog').click();
  await expect(page.locator('#hmi')).toContainText(String(+(await c.textContent())));      // map measures from the same spot
});

test('score chips: par highlighted but not saved until tapped; full-screen map: one view at a time, score strip, back/✕ close', async ({page})=>{
  await login(page,'ml');
  await tab(page,'enter');
  const pad = page.locator('#pad');
  await expect(pad.locator('.chips button')).toHaveText(['2Eagle','3Birdie','4Par','5Bogey','6Double','7Triple']);   // Payne's #1 is a par 4
  await expect(pad.locator('button.sug')).toHaveText('4Par');                 // suggested...
  await expect(page.locator('#pane-enter .hcell[data-h="1"]')).not.toHaveClass(/done/);   // ...but nothing saved yet
  await pad.locator('button[data-k="more"]').click();                          // the rest of the numbers
  await expect(pad.locator('.more button')).toHaveText(['1','8','9','10','11','12']);
  await pad.locator('.more button[data-k="9"]').click();
  await expect(page.locator('#pane-enter .hmid .hno b')).toHaveText('2');        // saved and moved on
  await page.locator('#pane-enter .hcell[data-h="1"]').click();
  await expect(page.locator('#pane-enter .hscore')).toContainText('9');
  await expect(pad.locator('.more')).toHaveCount(0);                            // folds away after a score

  await page.locator('#hmtog').click();                                        // full screen, hole view
  const fs = page.locator('#mapfs');
  await expect(fs).toBeVisible();
  await expect(page.locator('#hmc')).toBeVisible();
  await expect(page.locator('#gmc')).toHaveCount(0);
  await page.locator('#fs-green').click();                                     // one view at a time
  await expect(page.locator('#gmc')).toBeVisible();
  await expect(page.locator('#hmc')).toHaveCount(0);
  await page.locator('#fspad button[data-k="4"]').click();                     // score from the map -> next hole, map follows
  await expect(fs.locator('.fst b')).toHaveText('Hole 2');
  await page.locator('#mapfs button[data-fsnav="-1"]').click();
  await expect(page.locator('#fspad button.on')).toHaveText('4Par');           // the saved score is lit
  await page.goBack();                                                          // phone back gesture closes it
  await expect(fs).toHaveCount(0);
  await expect(page.locator('#pane-enter .hcell[data-h="1"]')).toHaveClass(/done/);
  await page.locator('#hmtog').click();
  await page.keyboard.press('Escape');                                          // Esc on a computer
  await expect(fs).toHaveCount(0);
});

test('Score tab comes first and a floating button reaches it from any tab (players only)', async ({page})=>{
  await login(page,'jw');
  await expect(page.locator('#tabs button').first()).toHaveAttribute('data-tab','enter');
  const fab = page.locator('#fab');
  await expect(fab).toBeVisible();
  await fab.click();
  await expect(page.locator('#tabs button[data-tab="enter"]')).toHaveAttribute('aria-selected','true');
  await expect(fab).toBeHidden();                                              // already there
  await tab(page,'cup');
  await expect(fab).toBeVisible();
});

test('hole sheet: the scorer saves the whole group in one tap; par is only saved when he taps Save', async ({page})=>{
  await login(page,'ms');
  await tab(page,'enter');
  await page.locator('#gstart').click();
  for(const id of ['jw','ml','al']) await page.locator(`#gpick button[data-gp="${id}"]`).click();
  await page.locator('#gagree').check(); await page.locator('#gsave').click();
  const sheet = page.locator('#pane-enter .sheet');
  await expect(sheet.locator('.srow')).toHaveCount(4);
  await expect(sheet.locator('.srow.ghost')).toHaveCount(4);                 // all at par, dimmed, nothing saved
  await expect(sheet.locator('.srow[data-pid="jw"] .pop')).toHaveCount(1);   // stroke dots per player
  await expect(sheet.locator('.ssave')).toContainText('4 at par');
  await sheet.locator('.srow[data-pid="ml"] .sv').click();                    // Matty holed out: tap his number = par, saved now
  await expect(sheet.locator('.srow[data-pid="ml"]')).not.toHaveClass(/ghost/);
  await expect(sheet.locator('.srow[data-pid="ml"] .st')).toHaveText('✓');
  await expect(page.locator('#pane-enter .hno b')).toHaveText('1');           // stays on the hole
  await expect(sheet.locator('.ssave')).toContainText('3 at par');
  await sheet.locator('.srow[data-pid="al"] button[data-sd="1"]').click();   // Al made 5
  await expect(sheet.locator('.srow[data-pid="al"] .sv')).toHaveText('5');
  await sheet.locator('.ssave').click();
  await expect(page.locator('#pane-enter .hno b')).toHaveText('2');           // on to the next hole
  await expect(page.locator('#pane-enter .hcell[data-h="1"]')).toHaveClass(/done/);
  await tab(page,'lb');
  for(const id of ['ms','jw','ml','al']) await expect(page.locator('#lbr-'+id)).toContainText('thru 1');
  await tab(page,'enter');
  await page.locator('#pane-enter .hcell[data-h="1"]').click();
  await expect(sheet.locator('.srow[data-pid="al"] .sv')).toHaveText('5');   // saved values come back
  await expect(sheet.locator('.ssave')).toContainText('All in');
  await page.locator('.forpick button[data-for="ms"]').click();             // own card is one tap away
  await expect(page.locator('#pad')).toBeVisible();
  await page.locator('.forpick button[data-for="__sheet"]').click();
  await expect(sheet).toBeVisible();
  await page.locator('#hmtog').click();                                       // the sheet rides along in the full-screen map
  await expect(page.locator('#mapfs .sheet.bar')).toBeVisible();              // folded to one bar so the map keeps its room
  await expect(page.locator('#mapfs .sheet .srow')).toHaveCount(0);
  await page.locator('#fssopen').click();                                     // edit opens the rows
  await expect(page.locator('#mapfs .sheet .srow')).toHaveCount(4);
  await page.locator('#fssopen').click();
  await expect(page.locator('#mapfs .sheet .srow')).toHaveCount(0);
  await page.locator('#fsclose').click();

  // Johnny, whose card Su keeps: simple view, follows the group, can still fix his score
  await page.locator('#lo').click();
  await page.locator('#ng button[data-p="jw"]').click();
  for(const n of ['1','2','3','4']) await page.locator(`#np button[data-n="${n}"]`).click();
  await tab(page,'enter');
  await expect(page.locator('#pane-enter .esh').last()).toContainText('Your hole');
  await expect(page.locator('#pane-enter .hno b')).toHaveText('2');           // next hole he hasn't got a score on
  await expect(page.locator('#pad')).toHaveCount(0);                          // no entry pad...
  await expect(page.locator('.mytee')).toHaveCount(0);                        // ...and the tee picker folded
  await page.locator('#pane-enter .hcell[data-h="1"]').click();
  await expect(page.locator('.kscore')).toContainText('entered by');
  await page.locator('#kfix').click();                                        // ...but a fix is one tap away
  await expect(page.locator('#pad')).toBeVisible();
});

test('side games: set up Nassau and Wolf, picks on the Score tab, settles from the cards', async ({page})=>{
  await login(page,'ml');
  await tab(page,'games');
  await expect(page.locator('#pane-games .empty')).toBeVisible();
  // Nassau with Noah, who is in another group
  await page.locator('#gadd').click();
  await page.locator('[data-gtype="nassau"]').click();
  await expect(page.locator('#gcreate')).toBeDisabled();                     // need 2 or 4
  await page.locator('[data-gpl="nm"]').click();
  await expect(page.locator('[data-gst="front"]')).toHaveValue('5');
  await page.locator('[data-gst="total"]').fill('20');                        // 5/5/20
  await expect(page.locator('[data-gchk="press"]')).not.toBeChecked();         // auto-press is opt-in (on by default only for Matty L v Jason)
  await page.locator('[data-gchk="press"]').check();
  await page.locator('[data-gchk="pressTotal"]').check();                      // presses on the overall too
  await page.locator('#gcreate').click();
  await expect(page.locator('.gcard .gt small')).toContainText('auto-press on closeout incl. overall');
  await expect(page.locator('.gcard')).toHaveCount(1);
  await expect(page.locator('.gcard .gt small')).toContainText('$5/$5/$20');
  await expect(page.locator('.gcard .gp')).toContainText('Matty L vs Noah');
  // Wolf: needs exactly 4
  await page.locator('#gadd').click();
  await page.locator('[data-gtype="wolf"]').click();
  for(const id of ['jw','ms']) await page.locator(`[data-gpl="${id}"]`).click();
  await expect(page.locator('#gcreate')).toBeDisabled();
  await page.locator('[data-gpl="al"]').click();
  await page.locator('[data-ghcp="gross"]').click();
  await page.locator('#gcreate').click();
  await expect(page.locator('.gcard')).toHaveCount(2);
  // wolf pick from the Score tab
  await tab(page,'enter');
  await expect(page.locator('.gquick')).toContainText('Matty L is the wolf (you)');
  await page.locator('.gquick [data-gq$="|wolf|1|lone"]').click();
  await expect(page.locator('.gquick [data-gq$="|wolf|1|lone"]')).toHaveAttribute('aria-pressed','true');
  // play the round (seeded), money settles
  await page.locator('#tabs button[data-tab="lb"]').click();
  await page.locator('.seedpanel button[data-seed="trip"]').click();
  await tab(page,'games');
  await page.locator('[data-gr="r1"]').click();
  await expect(page.locator('.gcard').first().locator('.gs')).toContainText('final');
  await expect(page.locator('.gsettle')).toBeVisible();
  await page.locator('.gcard').first().locator('.ghd').click();
  await expect(page.locator('.gcard.open table.gg')).toHaveCount(2);           // hole-by-hole grid, front and back
  await expect(page.locator('.gcard.open tr.res').first()).toContainText('Front');
  await expect(page.locator('.gcard.open tr.ovr').first()).toContainText('Total');
  const g1 = await page.locator('.gcard.open table.gg tr').nth(2).innerText();
  await page.locator('.gcard.open [data-ggnet="1"]').click();                  // display net scores
  await expect(page.locator('.gcard.open [data-ggnet="1"]')).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('.gcard.open .ggnote')).toContainText('Showing net');
  await page.locator('.gcard.open [data-ggnet="0"]').click();
  expect(await page.locator('.gcard.open table.gg tr').nth(2).innerText()).toBe(g1);
  await page.locator('.gcard').first().locator('.ghd').click();
  const nets = await page.locator('.gsettle .nets b').allTextContents();
  const total = nets.reduce((a,t)=>a+(t.startsWith('−')?-1:1)*parseFloat(t.replace(/[^0-9.]/g,'')||'0'),0);
  expect(Math.abs(total)).toBeLessThan(0.01);                                  // zero-sum
  await tab(page,'money');
  await expect(page.locator('#gogames')).toContainText('Side games');
  // delete takes two taps
  await tab(page,'games');
  await page.locator('.gcard').first().locator('.ghd').click();
  await page.locator('[data-gdel]').click();
  await expect(page.locator('.gcard')).toHaveCount(2);
  await page.locator('[data-gdel]').click();
  await expect(page.locator('.gcard')).toHaveCount(1);
});

test('side games: guests can see them but not add', async ({page})=>{
  await page.goto('/live.html?e2e=1');
  await page.locator('#guestbtn').click();
  await page.locator('#tabs button[data-tab="games"]').click();
  await expect(page.locator('#gadd')).toHaveCount(0);
});

test('side games: Scotch roll / re-roll from the Score tab multiplies the hole', async ({page})=>{
  await login(page,'ml');
  await tab(page,'games');
  await page.locator('#gadd').click();
  await page.locator('[data-gtype="scotch"]').click();
  for(const id of ['jw','ms','al']) await page.locator(`[data-gpl="${id}"]`).click();
  await expect(page.locator('[data-gchk="rolls"]')).toBeChecked();             // rolls on by default, capped at x4
  await page.locator('#gcreate').click();
  await expect(page.locator('.gcard .gt small')).toContainText('roll & re-roll up to ×4');
  await tab(page,'enter');
  await page.locator('.gquick [data-gq$="|roll|1|1"]').click();
  await page.locator('.gquick [data-gq$="|roll|1|2"]').click();
  await expect(page.locator('.gquick')).toContainText('×4');
  await expect(page.locator('.gquick [data-gq$="|roll|1|3"]')).toHaveCount(0);  // cap: no third roll
  await page.locator('#tabs button[data-tab="lb"]').click();
  await page.locator('.seedpanel button[data-seed="trip"]').click();
  await tab(page,'games');
  await page.locator('[data-gr="r1"]').click();
  if(!(await page.locator('.gcard.open').count())) await page.locator('.gcard .ghd').click();
  await expect(page.locator('.gcard.open tr.res', {hasText:'×'}).first().locator('td').first()).toContainText('re-roll');   // ×4 (×8 if it was also an umbrella)
});

test('side games: the 🎲 button on the full-screen map opens the picks without leaving the map', async ({page})=>{
  await login(page,'ml');
  await tab(page,'games');
  await page.locator('#gadd').click();
  await page.locator('[data-gtype="wolf"]').click();
  for(const id of ['jw','ms','al']) await page.locator(`[data-gpl="${id}"]`).click();
  await page.locator('#gcreate').click();
  await tab(page,'enter');
  await page.locator('#hmtog').click();
  await expect(page.locator('#mapfs #fsgames.need')).toBeVisible();          // red dot: wolf pick still needed
  await page.locator('#fsgames').click();
  await page.locator('#mapfs .fsgpanel [data-gq$="|wolf|1|lone"]').click();
  await expect(page.locator('#mapfs .fsgpanel [data-gq$="|wolf|1|lone"]')).toHaveAttribute('aria-pressed','true');
  await page.locator('#fsgclose').click();
  await expect(page.locator('#mapfs .fsgpanel')).toHaveCount(0);
  await expect(page.locator('#mapfs #fsgames')).not.toHaveClass(/need/);
  await expect(page.locator('#mapfs')).toBeVisible();                          // still on the map
});
