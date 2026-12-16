// UAT for the live-scoring logic. Run: node test-scoring.mjs
import {
  chFor, roundStats, computeLeaderboard, cupTotals, round1, fmtIdx, fmtPar, idx, PLAYERS, ROUNDS,
  holeData, popsFor, teamName, teeFor, teeInfo, pairsFor, defaultPairs, scoreMark, matchResult, roundMatches, cupStandings, playerCard, moneyBoard, matchHoles, parseIdx, applyIndexes, playerRecords, fmtRec, roundsIn, settleUp, cupDecided, playerDashboard, fmtPos,
} from './scoring.js';
import { seedCard } from './seed.js?v=20261216c';

let pass=0, fail=0;
const eq = (got, exp, msg) => {
  const g=JSON.stringify(got), e=JSON.stringify(exp);
  if(g===e){ pass++; }
  else { fail++; console.log(`  ✗ ${msg}\n      expected ${e}\n      got      ${g}`); }
};
const section = t => console.log('\n'+t);
const R = id => ROUNDS.find(r=>r.id===id);
function fill(scores, rid, pid, val){
  const r=R(rid), holes={};
  for(let i=1;i<=r.holes;i++) holes[i] = Array.isArray(val)?val[i-1]:val;
  scores[rid+'__'+pid]={round:rid,player:pid,holes};
  return scores;
}
const sum = o => Object.values(o).reduce((a,b)=>a+b,0);

// ---- formatting ----
section('Formatting');
eq(fmtIdx(-0.8), '+0.8', 'plus handicap shows +0.8');
eq(fmtIdx(10.2), '10.2', 'normal index');
eq([fmtPar(0),fmtPar(-3),fmtPar(4)], ['E','-3','+4'], 'to-par strings');

// ---- course handicap (White tees default; par-3 even) ----
section('Course handicap (chFor)');
eq(chFor(idx('ms'), R('r1'), {}), -2, 'Payne White: ms 0.1 → round(0.1*119/113 + 69.4-72) = -2');
eq(chFor(idx('jw'), R('r1'), {}), 15, 'Payne White: jw 17 → 15');
eq(chFor(idx('ml'), R('r1'), {}), -3, 'Payne White: ml +0.8 → -3');
eq(chFor(idx('jw'), R('r2'), {}), 0, 'Mountain Top is a par-3 course → plays even (0)');
eq(chFor(idx('jw'), R('r5'), {}), 0, 'Cliffhangers par-3 → even (0)');
eq(chFor(idx('nm'), R('r1'), {teeData:{r1:{White:{rating:73,slope:140}}}}), 14, 'edited White rating/slope: round(10.2*140/113 + 73-72)=14');
eq(chFor(idx('ms'), R('r1'), {roundTee:{r1:{ms:'Back'}}}), 1, 'tee is chosen per round');
eq(chFor(idx('ms'), R('r3'), {roundTee:{r1:{ms:'Back'}}}), chFor(idx('ms'), R('r3'), {}), 'a tee set for one round does not touch another round');
eq([teeFor('ms','r1',{}), teeInfo('ms',R('r1'),{}).name, teeInfo('ms',R('r2'),{})], ['White','White',null], 'tee defaults White; par-3 has no tee info');
eq(sum(popsFor(idx('nm'), R('r1'), {roundTee:{r1:{nm:'Back'}}})), chFor(idx('nm'), R('r1'), {roundTee:{r1:{nm:'Back'}}}), 'strokes follow the tee change');
eq(chFor(idx('nm'), R('r1'), {ch:{r1:{nm:'8'}}}), 8, 'manual per-player override wins');
eq(chFor(idx('ms'), R('r1'), {roundTee:{r1:{ms:'Back'}}}), 1, 'per-player tee: ms on Back (Gold 73.2/125) → ch 1');
eq(chFor(idx('ms'), R('r1'), {roundTee:{r1:{ms:'Forward'}}}), -8, 'per-player tee: ms on Forward (Red 64.0/102) → ch -8');

// ---- round stats ----
section('Round stats');
let s = roundStats(idx('ms'), R('r1'), fill({}, 'r1','ms',4), {});
eq([s.gross,s.n,s.complete,s.net,s.toPar], [72,18,true,74,2], 'ms all 4s on Payne (ch -2): net 74, +2');
s = roundStats(idx('cw'), R('r1'), fill({}, 'r1','cw',4), {});
eq([s.gross,s.ch,s.net,s.toPar], [72,4,68,-4], 'cw all 4s (ch 4): net 68, -4');
const part={}; for(let i=1;i<=9;i++){ (part['r1__ms']=part['r1__ms']||{round:'r1',player:'ms',holes:{}}).holes[i]=4; }
s = roundStats(idx('ms'), R('r1'), part, {});
eq([s.gross,s.n,s.complete,s.toPar], [36,9,false,1], 'ms thru 9 on Payne: +1');

// ---- leaderboard ordering + per-round data ----
section('Leaderboard');
let sc={};
fill(sc,'r1','cw',4);   // -4
fill(sc,'r1','ms',4);   // +2
fill(sc,'r1','jw',5);   // +3
const lb = computeLeaderboard(sc, {});
eq(lb.scored.map(r=>r.p.id), ['cw','ms','jw'], 'ordered by net-to-par: cw < ms < jw');
eq(lb.scored.map(r=>r.tot), [-4,2,3], 'tot values -4, +2, +3');
eq(lb.none.length, PLAYERS.length-3, 'untouched players land in "yet to tee off"');
eq(lb.scored[0].rounds.length, 6, 'each row carries per-round data (6 rounds)');
eq(lb.scored[0].rounds[0].val, -4, 'cw round-1 net-to-par shows on the strip');

let tb={};
fill(tb,'r1','ms',4);                                   // +2
fill(tb,'r1','jg',4);
const lbt = computeLeaderboard(tb, {ch:{r1:{jg:'-2'}}}); // jg forced ch -2 → also +2
eq(lbt.scored.map(r=>r.tot), [2,2], 'two players tie at +2');
eq(lbt.scored.map(r=>r.p.id).sort(), ['jg','ms'], 'both tied players present');

// ---- hole data (real scorecards) ----
section('Hole data');
const mt = holeData(R('r2'), {});
eq([mt.length, mt[0].par, mt[0].yds], [13,3,105], 'Mountain Top: 13 par-3 holes, hole 1 = 105y');
const pv = holeData(R('r1'), {});
eq([pv.length, pv.reduce((a,h)=>a+h.par,0)], [18,72], "Payne's: 18 holes, par 72");
eq([pv[0].si, pv[0].yds], [3,483], "Payne's hole 1: SI 3, 483y");
eq(pv[12].si, 2, "Payne's hole 13 is stroke index 2 (653y par 5)");
const custom = holeData(R('r1'), {holes:{r1:{'1':{par:5,yds:540,si:9}}}});
eq([custom[0].par,custom[0].yds,custom[0].si], [5,540,9], 'per-hole Setup override wins');

// ---- pops / stroke allocation ----
section('Pops (handicap strokes per hole)');
const popJW = popsFor(idx('jw'), R('r1'), {});   // ch 15
eq([popJW[1], popJW[12]], [1,0], 'ch15: a stroke on SI≤15 (hole1=SI3), none on SI18 (hole12)');
eq(sum(popJW), 15, 'pops sum to the course handicap (15)');
const popML = popsFor(idx('ml'), R('r1'), {});   // ch -3
eq([popML[1], popML[12]], [0,-1], 'plus handicap gives strokes back on the easiest holes');
eq(sum(popML), -3, 'plus pops sum to -3');
const popBig = popsFor(idx('jw'), R('r1'), {ch:{r1:{jw:'20'}}});
eq([popBig[9], popBig[13], popBig[1]], [2,2,1], 'ch20: two strokes on SI 1 & 2 (holes 9 & 13)');
eq(sum(popBig), 20, 'double-stroke pops still sum to 20');
const popEven = popsFor(idx('jw'), R('r2'), {});
eq(sum(popEven), 0, 'par-3 course: no pops (plays even)');

// ---- scorecard marks ----
section('Scorecard marks');
eq([scoreMark(3,4),scoreMark(2,4),scoreMark(4,4),scoreMark(5,4),scoreMark(7,4)],
   ['birdie','eagle','','bogey','dbl'], 'birdie/eagle/par/bogey/double');
eq(scoreMark(1,3), 'eagle', 'ace on a par 3 is an eagle');

// ---- Ryder Cup auto-derivation (all net, all own-ball) ----
section('Ryder Cup auto-derivation');
const mr = matchResult(['ms'],['jw'], R('r1'), fill(fill({},'r1','ms',4),'r1','jw',7), {}, 1);
eq([mr.up>0, mr.final, mr.aPts, mr.bPts], [true,true,1,0], 'singles: ms (net) beats jw → A wins');

// aggregate (count 2): both partners sum, on an even par-3 so net = gross
let agg={}; fill(agg,'r2','ml',3); fill(agg,'r2','al',3); fill(agg,'r2','ms',3); fill(agg,'r2','cw',5);
const ar = matchResult(['ml','al'],['ms','cw'], R('r2'), agg, {}, 2);
eq([ar.up>0, ar.final, ar.aPts], [true,true,1], 'aggregate: A (3+3=6) beats B (3+5=8) every hole');

// best-2-of-4 round (par-3 even) — worth 2 pts, auto
let b2={}; ['ml','al','jg','jv'].forEach(id=>fill(b2,'r2',id,2)); ['ms','cw','nm','jw'].forEach(id=>fill(b2,'r2',id,4));
const cb = cupStandings(ROUNDS, b2, {}, {});
eq([cb.a, cb.b], [2,0], 'best-2-of-4 par-3 round auto-awards its 2 points to the winner');

// singles round (r6) auto-scores one finished match
let si={}; fill(si,'r6','jv',4); fill(si,'r6','jw',7);
const cs = cupStandings(ROUNDS, si, {}, {});
eq([cs.a, cs.b], [1,0], 'a finished singles match auto-awards its point');
const cs2 = cupStandings(ROUNDS, si, {}, {r6:{aPts:2,bPts:2}});
eq([cs2.a, cs2.b], [2,2], 'manual cup entry overrides the derived points');
eq(cupStandings(ROUNDS, {}, {}, {}).a, 0, 'no scores → nothing auto-created yet');
// match status wording
const sA = matchResult(['ms'],['jw'], R('r1'), fill(fill({},'r1','ms',3),'r1','jw',5), {}, 1);
eq(sA.status.endsWith('UP') || sA.status.includes('&'), true, 'status uses UP / closeout wording');
let ev={}; fill(ev,'r2','ml',[2,3,3,3,3,3,3,3,3,3,3,3,3]); fill(ev,'r2','ms',[3,3,3,3,3,3,3,3,3,3,3,3,2]);
eq(matchResult(['ml'],['ms'], R('r2'), ev, {}, 1).status, 'Halved', 'level after all holes → Halved');
let w4={}; fill(w4,'r2','ml',[3,3,3,3,3,3,3,3,3,2,2,2,2]); fill(w4,'r2','ms',3);
eq(matchResult(['ml'],['ms'], R('r2'), w4, {}, 1).status, 'Team A 4 UP', 'won on the last holes → "Team A 4 UP" (never 4&0)');
eq(matchResult(['ml'],['ms'], R('r2'), w4, {teamNames:{A:'Hillbillies'}}, 1).status, 'Hillbillies 4 UP', 'custom team name in status');
let early={r2__ml:{holes:{}}, r2__ms:{holes:{}}}; for(let i=1;i<=7;i++){ early.r2__ml.holes[i]=2; early.r2__ms.holes[i]=3; } // 7 up thru 7, 6 left
eq(matchResult(['ml'],['ms'], R('r2'), early, {}, 1).status, 'Team A 7&6', 'closed out early → 7&6');
let mid={}; mid['r2__ml']={holes:{1:2,2:3}}; mid['r2__ms']={holes:{1:3,2:3}};
eq(matchResult(['ml'],['ms'], R('r2'), mid, {}, 1).status, 'Team A 1 UP · thru 2', 'in progress');
eq([teamName('B',{}), teamName('B',{teamNames:{B:'  '}})], ['Team B','Team B'], 'blank name falls back');
const mh = matchHoles(['ms'],['jw'], R('r1'), fill(fill({},'r1','ms',4),'r1','jw',7), {}, 1);
eq([mh[0].a, mh[0].b, mh[0].w, mh[0].up], [4,6,'a',1], 'match hole 1: ms net 4 beats jw net 6 → A, 1 up');

// ---- pairings ----
section('Ryder Cup pairings');
eq(defaultPairs('fourball',{}), ['ml','jg','ms','cw','al','jv','nm','jw'], 'default team pairs by index');
eq(defaultPairs('singles',{}), ['ml','ms','jg','cw','al','nm','jv','jw'], 'default singles 1v1, 2v2...');
const cp=['ml','jv','ms','jw','al','jg','cw','nm'];
let pf=pairsFor(R('r1'),{pairs:{r1:cp}});
eq([pf.custom, pf.list], [true, cp], 'saved pairing is used');
const rm=roundMatches(R('r1'), {}, {pairs:{r1:cp}});
eq([rm[0].a, rm[0].b, rm[1].a, rm[1].b], [['ml','jv'],['ms','jw'],['al','jg'],['cw','nm']], 'matches built from saved pairing');
pf=pairsFor(R('r1'),{pairs:{r1:['ml','ml','ms','jw','al','jg','cw','nm']}});
eq([pf.custom, pf.invalid], [false, true], 'duplicate player → falls back to default');
pf=pairsFor(R('r1'),{pairs:{r1:cp}, teams:{ml:'B',ms:'A'}});
eq(pf.custom, false, 'team change that breaks a pairing → falls back to default');
const sp=['jv','ms','ml','jw','al','nm','jg','cw'];
const rs=roundMatches(R('r6'), {}, {pairs:{r6:sp}});
eq(rs.map(m=>m.a[0]+'-'+m.b[0]), ['jv-ms','ml-jw','al-nm','jg-cw'], 'custom singles matchups');
eq(roundMatches(R('r1'), {}, {pairs:{r6:sp}})[0].a, ['ml','jg'], 'pairs are per round');

// ---- player card ----
section('Player card');
const pc = playerCard('ms', fill({},'r1','ms',4), {});
eq([pc.rounds[0].n, pc.rounds[0].gross, pc.rounds[0].complete], [18,72,true], 'card totals a completed round');
eq([pc.rounds[0].cells[0].gross, pc.rounds[0].cells[0].par], [4,4], 'card exposes per-hole gross + par');

// ---- money tracker ----
section('Money tracker');
let msc={}; fill(msc,'r1','cw',4); fill(msc,'r1','ms',4); // cw net 68, ms net 74
const mb = moneyBoard(msc, {}, {});
eq([mb.per['cw'].round, mb.per['ms'].round], [100,50], 'round prize: low net cw $100, 2nd ms $50');
eq([mb.per['cw'].overall, mb.per['ms'].overall], [450,150], 'overall projected: cw $450, ms $150');
eq(mb.per['cw'].total, 550, 'total = round + overall');
const mbt = moneyBoard(msc, {ch:{r1:{ms:'4'}}}, {}); // ms forced ch4 → net 68, ties cw
eq(mbt.per['ms'].round, 75, 'tie for the round splits (100+50)/2 = $75');
const mbr = moneyBoard(msc, {}, {r1:{aPts:2,bPts:0}}); // cup leader = team A
eq([mbr.leader, mbr.per['ml'].teamShare, mbr.per['ms'].teamShare], ['A',300,null],
   'leading side shows $300/man share in the tracker; trailing side shows none');
const mtr = moneyBoard(fill({},'r2','cw',3), {}, {});
eq(mtr.per['cw'].round, 0, 'Mountain Top (13-hole par 3) pays no round prize');
const cliff = moneyBoard(fill({},'r5','cw',3), {}, {});
eq(cliff.per['cw'].round, 100, 'Cliffhangers (18-hole par 3) does pay a round prize');

// ---- sandbox seed realism ----
section('Seed data realism');
{
  const N=400, r=R('r1'), hd=holeData(r,{});
  const stat=pid=>{ const p=idx(pid), ch=chFor(p,r,{}); let g=0, bird=0, best=99, worst=0;
    for(let i=0;i<N;i++){ const sc=seedCard(p,r,{}); let t=0; hd.forEach(h=>{ const o=sc[h.hole]-h.par; t+=sc[h.hole]; if(o<0) bird++; worst=Math.max(worst,o); }); g+=t; best=Math.min(best,t-72-ch); }
    return {avg:g/N, bird:bird/N, best, worst, net:g/N-72-ch}; };
  const ml=stat('ml'), jw=stat('jw'), cw=stat('cw');
  eq(ml.avg>70.5 && ml.avg<74.5, true, `scratch-ish Matty L averages 70.5-74.5 gross (got ${ml.avg.toFixed(1)})`);
  eq(jw.avg>86 && jw.avg<93, true, `17-index Johnny W averages 86-93 gross (got ${jw.avg.toFixed(1)})`);
  eq(cw.avg>76 && cw.avg<81, true, `6-index Chris averages 76-81 gross (got ${cw.avg.toFixed(1)})`);
  eq(ml.bird>2 && ml.bird<5 && jw.bird<1.2, true, `birdies: scratch 2-5/round, 17-cap under 1.2 (got ${ml.bird.toFixed(1)} / ${jw.bird.toFixed(1)})`);
  eq([ml.best>=-5, jw.best>=-5, cw.best>=-5], [true,true,true], 'no seeded round better than -5 net');
  eq(Math.max(ml.worst,jw.worst,cw.worst)<=3, true, 'nothing worse than a triple bogey');
  eq(jw.net>1 && jw.net<4.5 && ml.net>1 && ml.net<4.5, true, `average net is about +2 to +4 for every handicap (got ${ml.net.toFixed(1)} / ${jw.net.toFixed(1)})`);
  eq(Object.keys(seedCard(idx('jw'), R('r2'), {})).length, 13, 'Mountain Top seed has 13 holes');
}

// ---- editable handicap index (Setup) ----
{
  const R=id=>ROUNDS.find(r=>r.id===id);
  eq(parseIdx('12.4'), 12.4, 'index: plain number');
  eq(parseIdx('+0.8'), -0.8, 'index: GHIN plus');
  eq(parseIdx('-0.8'), -0.8, 'index: minus read as plus');
  eq(parseIdx(''), null, 'index: blank = no override');
  eq(parseIdx('abc'), null, 'index: garbage rejected');
  eq(parseIdx('60'), null, 'index: over 54 rejected');
  const before=chFor(idx('jw'), R('r1'), {});
  applyIndexes({indexes:{jw:'20'}});
  eq(idx('jw').index, 20, 'override applied to player');
  eq(chFor(idx('jw'), R('r1'), {}) > before, true, 'higher index → more strokes');
  applyIndexes({indexes:{jw:''}});
  eq(idx('jw').index, 17, 'clearing override restores GHIN default');
  eq(chFor(idx('jw'), R('r1'), {}), before, 'CH back to default');
  applyIndexes({});
}

// ---- yardages follow the player's tee ----
{
  const R=id=>ROUNDS.find(r=>r.id===id);
  const yd=(rid,lvl,h)=>holeData(R(rid), {roundTee:{[rid]:{jw:lvl}}}, 'jw')[h-1];
  eq(yd('r1','White',1).yds < yd('r1','Back',1).yds, true, 'Payne’s: White hole 1 shorter than Back');
  eq(yd('r1','Forward',1).yds < yd('r1','White',1).yds, true, 'Payne’s: Red shorter than White');
  const tot=lvl=>holeData(R('r1'), {roundTee:{r1:{jw:lvl}}}, 'jw').reduce((a,h)=>a+h.yds,0);
  eq(tot('White'), 6133, 'Payne’s White hole yards add up to 6,133');
  eq(tot('Back'), 6876, 'Payne’s Back (Gold) adds up to 6,876');
  eq([yd('r1','Back',1).yds, yd('r1','White',1).yds, yd('r1','Forward',1).yds], [452,393,319], 'Payne’s hole 1: real Gold/White/Red yards')
  eq([yd('r3','Back',9).yds, yd('r3','White',9).yds, yd('r3','Forward',2).yds], [597,516,100], 'Ozarks: real Ozarks/White/Red yards')
  eq([yd('r6','White',1).yds, yd('r6','Forward',18).yds], [497,451], 'Buffalo: real White/Red yards');
  eq(holeData(R('r3'), {roundTee:{r3:{jw:'White'}}}, 'jw').some(h=>h.ydsApprox), false, 'real yards are not flagged ≈');
  // Ozarks yardages are from the Gold tee, which is no player's level, so all are ≈ ; Buffalo Back = exact
  eq(holeData(R('r6'), {roundTee:{r6:{jw:'Back'}}}, 'jw')[0].yds, 578, 'Buffalo Back = published hole yards');
  eq(holeData(R('r6'), {roundTee:{r6:{jw:'Back'}}}, 'jw')[0].ydsApprox, false, 'exact tee not flagged');
  eq(holeData(R('r2'), {}, 'jw')[1].yds, 221, 'par-3 course unchanged');
  eq(holeData(R('r1'), {holes:{r1:{'1':{yds:'400'}}}}, 'jw')[0].yds, 400, 'Setup yardage override still wins');
}

// ---- all 6 tees per championship course ----
{
  const R=id=>ROUNDS.find(r=>r.id===id);
  const m=(rid,t)=>({roundTee:{[rid]:{ms:t}}});
  eq(['r1','r3','r6'].map(rid=>holeData(R(rid),m(rid,'White'),'ms').length), [18,18,18], 'tee sets cover 18 holes');
  eq(teeInfo('ms',R('r1'),m('r1','Blue/White')), {level:'Blue/White',name:'Blue/White',rating:71.3,slope:125,total:6505}, 'Payne’s combo tee Blue/White 71.3/125');
  eq(teeInfo('ms',R('r6'),m('r6','White/Red')).total, 5367, 'Buffalo White/Red 5,367');
  eq(holeData(R('r1'),m('r1','White/Red'),'ms').reduce((a,h)=>a+h.yds,0), 5414, 'Payne’s White/Red holes add to 5,414');
  eq(teeFor('ms','r1',m('r1','Back')), 'Blue', 'old "Back" choice maps to Blue at Payne’s');
  eq(teeFor('ms','r3',m('r3','Gold')), 'Blue', 'old "Gold" name maps to Blue at Ozarks');
  eq(teeFor('ms','r6',m('r6','Forward')), 'Red', 'old "Forward" maps to Red');
  eq(teeFor('ms','r1',m('r1','Nonsense')), 'White', 'unknown tee falls back to White');
  eq(chFor(idx('jw'),R('r3'),m('r3','White')), Math.round(17*120/113+(68.5-71)), 'Ozarks White uses 68.5/120 (theGrint)');
  eq(chFor(idx('jw'),R('r1'),{roundTee:{r1:{jw:'Blue/White'}}, teeData:{r1:{'Blue/White':{slope:'130'}}}}), Math.round(17*130/113+(71.3-72)), 'Setup slope edit keyed by tee name');
}

// ---- Ryder Cup player records ----
{
  const R=id=>ROUNDS.find(r=>r.id===id);
  let sc={}; for(const p of PLAYERS) fill(sc,'r6',p.id, p.team==='A'?4:5);   // singles: A side all 4s, B all 5s
  const rec=playerRecords(ROUNDS, sc, {});
  eq(fmtRec(rec.ml), '1-0-0', 'singles win → 1-0-0');
  eq(fmtRec(rec.ms), '0-1-0', 'singles loss → 0-1-0');
  eq(rec.ml.pts, 1, 'singles win = 1 point');
  let sc2={}; for(const p of PLAYERS) fill(sc2,'r2',p.id,3);                  // Mountain Top best-2-of-4, everyone par
  const r2=playerRecords(ROUNDS, sc2, {});
  eq([fmtRec(r2.jv), r2.jv.pts], ['0-0-1', 1], 'best-2 halve: 0-0-1, half of 2 pts');
  let sc3={}; sc3['r1__ml']={holes:{1:3}}; sc3['r1__ms']={holes:{1:4}};
  const r3=playerRecords(ROUNDS, sc3, {});
  eq([r3.ml.n, r3.ml.live.length], [0, 1], 'unfinished match is live, not counted');
}

// ---- Board filter: par 3s vs championship ----
{
  eq(roundsIn('p3'), ['r2','r4','r5'], 'par-3 rounds: both Mountain Tops + Cliffhangers');
  eq(roundsIn('champ'), ['r1','r3','r6'], 'no-par-3 rounds: Payne’s, Ozarks, Buffalo');
  let sc={}; fill(sc,'r1','ml',5); fill(sc,'r2','ml',3);                   // ml: +18 gross at Payne's, even at Mountain Top
  const all=computeLeaderboard(sc,{},'gross','all').scored.find(r=>r.p.id==='ml').tot;
  const ch=computeLeaderboard(sc,{},'gross','champ').scored.find(r=>r.p.id==='ml').tot;
  const p3=computeLeaderboard(sc,{},'gross','p3').scored.find(r=>r.p.id==='ml').tot;
  eq([all,ch,p3], [18,18,0], 'filter totals only the chosen rounds');
  eq(computeLeaderboard({['r1__ms']:{holes:{1:4}}},{},'net','p3').scored.length, 0, 'player with only Payne’s scores is off the par-3 board');
}

// ---- Settle up ----
{
  let sc={}; for(const r of ROUNDS) for(const p of PLAYERS) fill(sc,r.id,p.id, p.team==='A'?(r.par/r.holes>3.3?4:3):(r.par/r.holes>3.3?5:4));
  const mb=moneyBoard(sc,{},{}); const st=settleUp(mb);
  eq(st.paidOut, 2400, 'complete trip pays out the whole $2,400 pot');
  const bal={}; PLAYERS.forEach(p=>bal[p.id]=st.rows.find(r=>r.pid===p.id).net);
  st.pays.forEach(x=>{ bal[x.from]+=x.amt; bal[x.to]-=x.amt; });
  eq(Object.values(bal).every(v=>Math.abs(v)<0.01), true, 'payments square everyone to $0');
  eq(st.pays.length <= PLAYERS.length-1, true, 'at most 7 payments');
  eq(st.rows.reduce((a,r)=>a+r.net,0), 0, 'nets sum to zero');
  const tied=settleUp({...mb, leader:null, per:Object.fromEntries(PLAYERS.map(p=>[p.id,{...mb.per[p.id], teamShare:null}]))});
  eq(tied.paidOut, 2400, 'tied Cup still pays out the full pot ($150 back each)');
}

// ---- Cup finalizes when clinched / all points in ----
{
  eq([cupDecided({a:7.5,b:2}), cupDecided({a:7,b:6.5}), cupDecided({a:7,b:7}), cupDecided({a:3,b:7.5})], [true,false,true,true], 'Cup final at 7.5 or 14 points decided');
  let sc={}; for(const r of ROUNDS) for(const p of PLAYERS) fill(sc,r.id,p.id, p.team==='A'?(r.par/r.holes>3.3?4:3):(r.par/r.holes>3.3?5:4));
  const mb=moneyBoard(sc,{},{});
  eq([mb.cupFinal, mb.leader, mb.per.ml.teamWon], [true,'A',true], 'A sweeps: Cup final, share won');
  eq(mb.per.ml.grand, mb.per.ml.total + 300, 'won share counts in the grand total');
  eq(PLAYERS.reduce((a,p)=>a+mb.per[p.id].grand,0), 2400, 'grand totals add to the $2,400 pot');
  let sc2={}; fill(sc2,'r1','ml',3); fill(sc2,'r1','al',3); fill(sc2,'r1','ms',5); fill(sc2,'r1','cw',5);   // A up 1 match, nothing else
  const mb2=moneyBoard(sc2,{},{});
  eq([mb2.cupFinal, !!mb2.per.ml.teamWon, mb2.per.ml.teamShare], [false,false,300], 'leading but not clinched: projected, not won');
}

// ---- "Me" dashboard ----
section('Me dashboard');
{
  const d0 = playerDashboard('ml', {}, {}, {});
  eq([d0.overall.net, d0.rounds[0].rank, d0.money.projected, d0.cup.rec.n], [null,null,0,0], 'no scores: nothing ranked, no money');
  eq(fmtPos(null), '–', 'unranked shows a dash');
  // everyone shoots the same gross on Payne's: lowest course handicap → highest net → last place
  const sc={}; PLAYERS.forEach(p=>fill(sc,'r1',p.id,5));
  const lb=computeLeaderboard(sc,{},'net').scored;
  const ok=PLAYERS.every(p=>{ const d=playerDashboard(p.id,sc,{},{}); const first=lb.findIndex(r=>r.tot===d.overall.net.val);
    return d.overall.net.pos===first+1 && d.rounds[0].rank.pos===d.overall.net.pos; });
  eq(ok, true, 'overall + round rank match the leaderboard position (ties share the best spot)');
  const top=playerDashboard(lb[0].p.id,sc,{},{}), last=playerDashboard(lb[lb.length-1].p.id,sc,{},{});
  eq([top.overall.net.pos, top.overall.net.toFirst], [1,0], 'leader: 1st, 0 back');
  eq(last.overall.net.toFirst, lb[lb.length-1].tot-lb[0].tot, 'last: strokes back of the leader');
  eq(top.overall.net.nextBest!=null && top.overall.net.nextBest>top.overall.net.val, true, 'leader knows the next-best score (lead size)');
  const mb=moneyBoard(sc,{},{});
  eq(PLAYERS.every(p=>playerDashboard(p.id,sc,{},{}).money.rounds===mb.per[p.id].round), true, 'round money matches the Money board');
  eq(top.rounds[0].prize, 100, 'outright low net on Payne\'s banks $100');
  eq(top.overall.p3, null, 'no par-3 rounds played → no par-3 rank');
  eq(top.overall.champ.pos, 1, 'championship-courses rank');
  // Cup: the player's match in R1 (four-ball) has one partner and two opponents
  const m1=top.cup.matches.find(m=>m.rid==='r1');
  eq([m1.partners.length, m1.opps.length, m1.final], [1,2,true], 'R1 match: partner + 2 opponents, final');
  eq(top.cup.matches.find(m=>m.rid==='r6').opps.length, 1, 'singles: one opponent');
  eq(top.cup.matches.find(m=>m.rid==='r2').type, 'best2', 'best-2-of-4: whole team');
  const d=playerDashboard('ml',sc,{},{});
  eq(d.cup.mine+d.cup.theirs, cupStandings(ROUNDS,sc,{},{}).a+cupStandings(ROUNDS,sc,{},{}).b, 'cup score is the team totals');
  eq(d.money.net, d.money.projected-300, 'net is projected winnings minus the $300 buy-in');
}

console.log(`\n${fail===0?'✅':'❌'} ${pass} passed, ${fail} failed`);
process.exit(fail===0?0:1);
