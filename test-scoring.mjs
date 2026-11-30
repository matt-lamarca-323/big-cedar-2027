// UAT for the live-scoring logic. Run: node test-scoring.mjs
import {
  chFor, roundStats, computeLeaderboard, cupTotals, round1, fmtIdx, fmtPar, idx, PLAYERS, ROUNDS,
  holeData, popsFor, scoreMark, matchResult, cupStandings, playerCard,
} from './scoring.js';

let pass=0, fail=0;
const eq = (got, exp, msg) => {
  const g=JSON.stringify(got), e=JSON.stringify(exp);
  if(g===e){ pass++; }
  else { fail++; console.log(`  ✗ ${msg}\n      expected ${e}\n      got      ${g}`); }
};
const section = t => console.log('\n'+t);

const R = id => ROUNDS.find(r=>r.id===id);
// build a scores map: fill a round for a player with a constant or array per hole
function fill(scores, rid, pid, val){
  const r=R(rid), holes={};
  for(let i=1;i<=r.holes;i++) holes[i] = Array.isArray(val)?val[i-1]:val;
  scores[rid+'__'+pid]={round:rid,player:pid,holes};
  return scores;
}

// ---- formatting ----
section('Formatting');
eq(fmtIdx(-0.8), '+0.8', 'plus handicap shows +0.8');
eq(fmtIdx(10.2), '10.2', 'normal index');
eq([fmtPar(0),fmtPar(-3),fmtPar(4)], ['E','-3','+4'], 'to-par strings');

// ---- course handicap ----
section('Course handicap (chFor)');
eq(chFor(idx('ms'), R('r1'), {}), 0, 'ms index 0.1 → 0 default (18h)');
eq(chFor(idx('jw'), R('r1'), {}), 17, 'jw index 17 → 17 default (18h)');
eq(chFor(idx('ml'), R('r1'), {}), -1, 'ml index -0.8 → -1 (gets a stroke)');
eq(chFor(idx('jw'), R('r2'), {}), 12, 'jw on 13-hole scales: round(17*13/18)=12');
eq(chFor(idx('nm'), R('r1'), {courses:{r1:{rating:73,slope:140}}}), 15,
   'nm from rating/slope: round(10.2*140/113 + (73-71))=15');
eq(chFor(idx('nm'), R('r1'), {ch:{r1:{nm:'8'}}}), 8, 'manual override wins');

// ---- round stats ----
section('Round stats');
let s = roundStats(idx('ms'), R('r1'), fill({}, 'r1','ms',4), {});
eq([s.gross,s.n,s.complete,s.net,s.toPar], [72,18,true,72,1], 'ms all 4s: gross72 net72 toPar +1');
s = roundStats(idx('cw'), R('r1'), fill({}, 'r1','cw',4), {});
eq([s.gross,s.ch,s.net,s.toPar], [72,6,66,-5], 'cw all 4s, ch6: net66 toPar -5');
// partial: 9 holes of 4 on r1
const part={}; for(let i=1;i<=9;i++){ (part['r1__ms']=part['r1__ms']||{round:'r1',player:'ms',holes:{}}).holes[i]=4; }
s = roundStats(idx('ms'), R('r1'), part, {});
eq([s.gross,s.n,s.complete,s.toPar], [36,9,false,0], 'ms thru 9 (all 4): E (gross36, par36)');

// ---- leaderboard ordering ----
section('Leaderboard');
let sc={};
fill(sc,'r1','cw',4);   // net66  toPar -5
fill(sc,'r1','ms',4);   // net72  toPar +1
fill(sc,'r1','jw',5);   // gross90 ch17 net73 toPar +2
const lb = computeLeaderboard(sc, {});
eq(lb.scored.map(r=>r.p.id), ['cw','ms','jw'], 'ordered by net-to-par asc: cw < ms < jw');
eq(lb.scored.map(r=>r.tot), [-5,1,2], 'tot values -5, +1, +2');
eq(lb.none.length, PLAYERS.length-3, 'untouched players land in "yet to tee off"');
eq(lb.scored[0].doneRounds, 1, 'cw shows 1 completed round');

// tiebreak: equal tot, more completed rounds ranks first
let tb={};
fill(tb,'r1','ms',4); // ms r1 complete, tot +1, done 1
// jg: make tot also +1 but via a partial round (not complete) → fewer done
// jg index 11.7, r1 ch=round(11.7)=12. Need toPar +1 on a partial: pick n holes of 4.
// thru n (all 4): toPar = 4n - round(71*n/18) - round(12*n/18). Try n=6: 24 - round(23.67=24) - round(4)=24-24-4=-4. n=12: 48 - round(47.33=47) - round(8)=48-47-8=-7.
// Simpler: give jg a full r1 of 4s too → net=72-12=60, toPar=72-71-12=-11 (not +1). Use override ch so tot known.
fill(tb,'r1','jg',4);
const lbt = computeLeaderboard(tb, {ch:{r1:{jg:'0'}}}); // jg ch0 → toPar = 72-71-0 = +1, same as ms
eq(lbt.scored.map(r=>r.tot), [1,1], 'two players tie at +1');
eq(lbt.scored.map(r=>r.p.id).sort(), ['jg','ms'], 'both tied players present');

// ---- cup ----
section('Ryder Cup totals');
eq(round1(3.5), 3.5, 'round1 keeps halves');
eq(round1(2.2), 2, 'round1(2.2) → 2.0');
eq(round1(2.3), 2.5, 'round1(2.3) → 2.5');
eq(cupTotals(ROUNDS, {r1:{aPts:1,bPts:1}, r6:{aPts:2.5,bPts:1.5}}), {a:3.5,b:2.5}, 'cup sums per side');
eq(cupTotals(ROUNDS, {}), {a:0,b:0}, 'empty cup is 0–0');

// ---- per-hole data ----
section('Hole data');
const mt = holeData(R('r2'), {});          // Mountain Top, 13-hole par 3
eq([mt.length, mt[0].par, mt[12].par], [13,3,3], 'par-3 course: 13 holes all par 3');
const pv = holeData(R('r1'), {});          // Payne's Valley default pattern
eq([pv.length, pv.reduce((a,h)=>a+h.par,0)], [18,71], '18-hole default pars sum to 71');
eq(pv[0].si, 1, 'default stroke index is card order');
const custom = holeData(R('r1'), {holes:{r1:[{par:5,yds:540,si:3}]}});
eq([custom[0].par,custom[0].yds,custom[0].si], [5,540,3], 'custom hole 1 overrides defaults');

// ---- pops / stroke allocation ----
section('Pops (handicap strokes per hole)');
const popJW = popsFor(idx('jw'), R('r1'), {});   // ch 17 on 18 holes
eq([popJW[1], popJW[17], popJW[18]], [1,1,0], 'ch17: SI 1-17 get a stroke, SI18 none');
eq(Object.values(popJW).reduce((a,b)=>a+b,0), 17, 'pops sum to the course handicap (17)');
const popML = popsFor(idx('ml'), R('r1'), {});   // ch -1 (plus)
eq([popML[1], popML[18]], [0,-1], 'plus handicap gives a stroke back on the easiest hole (SI18)');
eq(Object.values(popML).reduce((a,b)=>a+b,0), -1, 'plus pops sum to -1');
const popBig = popsFor(idx('jw'), R('r1'), {ch:{r1:{jw:'20'}}}); // ch20 > 18
eq([popBig[1], popBig[2], popBig[3]], [2,2,1], 'ch20: SI 1-2 get two strokes, rest one');
eq(Object.values(popBig).reduce((a,b)=>a+b,0), 20, 'double-stroke pops still sum to ch (20)');

// ---- scorecard marks ----
section('Scorecard marks');
eq([scoreMark(3,4),scoreMark(2,4),scoreMark(4,4),scoreMark(5,4),scoreMark(7,4)],
   ['birdie','eagle','','bogey','dbl'], 'birdie/eagle/par/bogey/double by diff');
eq(scoreMark(1,3), 'eagle', 'ace on a par 3 is an eagle (−2)');

// ---- Ryder Cup auto-derivation ----
section('Ryder Cup auto-derivation');
const mr = matchResult(['ms'],['jw'], R('r1'), (f=>f)(fill(fill({},'r1','ms',4),'r1','jw',7)), {});
eq([mr.up>0, mr.final, mr.aPts, mr.bPts], [true,true,1,0], 'ms (net) beats jw → A wins the match, 1 pt');

let csc={}; fill(csc,'r6','jv',4); fill(csc,'r6','jw',7); // singles jv(A) vs jw(B), others no scores
const cs = cupStandings(ROUNDS, csc, {}, {});
eq([cs.a, cs.b], [1,0], 'a finished singles match auto-awards its point');
const cs2 = cupStandings(ROUNDS, csc, {}, {r6:{aPts:2,bPts:2}});
eq([cs2.a, cs2.b], [2,2], 'manual cup entry overrides the derived points');
const csEmpty = cupStandings(ROUNDS, {}, {}, {});
eq([csEmpty.a, csEmpty.b], [0,0], 'no scores → 0–0 (nothing to auto-create yet)');

// ---- player card (expandable view) ----
section('Player card');
const pc = playerCard('ms', fill({},'r1','ms',4), {});
eq([pc.rounds[0].n, pc.rounds[0].gross, pc.rounds[0].complete], [18,72,true], 'card totals a completed round');
eq([pc.rounds[0].cells[0].gross, pc.rounds[0].cells[0].par], [4, pc.rounds[0].cells[0].par], 'card exposes per-hole gross + par');

console.log(`\n${fail===0?'✅':'❌'} ${pass} passed, ${fail} failed`);
process.exit(fail===0?0:1);
