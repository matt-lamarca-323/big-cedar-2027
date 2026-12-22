// UAT for side games. Run: node test-sides.mjs
import { ROUNDS, holeData, chFor, idx } from './scoring.js?v=20261216c';
import { computeGame, gameStrokes, vegasNum, stablefordPts, sideTotals, settlePayments, sizeOk, wolfOf, optsOf } from './sidegames.js';

let pass=0, fail=0;
const eq=(got,exp,msg)=>{ const g=JSON.stringify(got), e=JSON.stringify(exp); if(g===e) pass++; else { fail++; console.log(`  ✗ ${msg}\n      expected ${e}\n      got      ${g}`); } };
const section=t=>console.log('\n'+t);
const R=id=>ROUNDS.find(r=>r.id===id);
const r1=R('r1'), PAR=holeData(r1,{}).map(h=>h.par);
const sum=o=>Math.round(Object.values(o).reduce((a,b)=>a+b,0)*100)/100;
// card relative to par: diffs[i] added to par of hole i+1 (missing -> par); `upto` leaves later holes blank
function card(scores, pid, diffs={}, upto=18, rid='r1'){
  const r=R(rid), hd=holeData(r,{}), holes={};
  hd.forEach(h=>{ if(h.hole<=upto) holes[h.hole]=h.par+(diffs[h.hole]||0); });
  scores[rid+'__'+pid]={round:rid,player:pid,holes}; return scores;
}
const G=(type,players,extra={})=>({id:'t',type,round:'r1',players,stake:extra.stake??1,hcp:extra.hcp||'gross',opts:extra.opts||{},input:extra.input||{}});

section('Helpers');
eq(vegasNum(5,4,false), 45, 'vegas: low number first');
eq(vegasNum(5,4,true), 54, 'vegas: flipped puts high first');
eq(vegasNum(4,10,false), 410, 'vegas: double-digit score goes second');
eq([stablefordPts(6,4),stablefordPts(5,4),stablefordPts(4,4),stablefordPts(3,4),stablefordPts(2,4),stablefordPts(8,4)],[0,1,2,3,4,0],'stableford points');
eq([sizeOk('nassau',2),sizeOk('nassau',3),sizeOk('nassau',4),sizeOk('skins',8),sizeOk('wolf',3)],[true,false,true,true,false],'player counts');
eq([1,2,3,4,5].map(h=>wolfOf({players:['a','b','c','d']},h)),['a','b','c','d','a'],'wolf rotates in tee order');

section('Handicap settings');
{ const g=G('skins',['ml','jw'],{hcp:'full'}), s=gameStrokes(g,r1,{});
  eq(s.ch.ml, chFor(idx('ml'),r1,{}), 'full: own course handicap');
  const lo=gameStrokes({...g,hcp:'low'},r1,{});
  eq(Math.min(lo.ch.ml,lo.ch.jw), 0, 'off the low man: low man plays off 0');
  eq(lo.ch.jw-lo.ch.ml, s.ch.jw-s.ch.ml, 'off the low man keeps the difference');
  eq(Object.values(lo.pops.jw).reduce((a,b)=>a+b,0), lo.ch.jw, 'strokes add up to the handicap');
  eq(Object.values(gameStrokes({...g,hcp:'gross'},r1,{}).pops.jw).reduce((a,b)=>a+b,0), 0, 'gross: no strokes');
  const p3=gameStrokes({...g,round:'r2',hcp:'full'},R('r2'),{});
  eq(p3.ch.jw, 0, 'par-3 course: no strokes even on full'); }

section('Nassau 1 v 1');
{ const sc={}; card(sc,'ml',{1:-1,2:-1}); card(sc,'jw',{});
  const x=computeGame(G('nassau',['ml','jw'],{stake:5,opts:{press:false}}),r1,sc,{});
  eq(x.bets.map(b=>[b.seg,b.up,b.final]), [['front',2,true],['back',0,true],['total',2,true]], 'front won 2 up, back halved, overall won');
  eq(x.money, {ml:10, jw:-10}, 'two bets won at $5');
  eq(x.done, true, 'finished'); }
{ const sc={}; card(sc,'ml',{1:-1,2:-1,3:-1,4:-1,5:-1}); card(sc,'jw',{});
  const x=computeGame(G('nassau',['ml','jw'],{stake:5,opts:{press:false}}),r1,sc,{});
  eq(x.bets[0].status, 'Matty L won 5&4', 'closed out early shows 5&4'); }
{ const sc={}; card(sc,'ml',{1:-1,2:-1},4); card(sc,'jw',{},4);
  const x=computeGame(G('nassau',['ml','jw'],{stake:5,opts:{press:true,pressAt:'two',pressTotal:false}}),r1,sc,{});
  eq(x.money, {ml:0, jw:0}, 'nothing paid while bets are open');
  eq(x.bets.filter(b=>b.press).length, 1, 'auto-press starts when 2 down');
  eq(x.bets.find(b=>b.press).s, 3, 'press runs from the next hole');
  eq(x.done, false, 'not finished'); }
{ const sc={}; card(sc,'ml',{1:-1,2:-1}); card(sc,'jw',{});
  const x=computeGame(G('nassau',['ml','jw'],{stake:5,opts:{press:true,pressAt:'two'}}),r1,sc,{});
  eq(x.money, {ml:10, jw:-10}, 'press from 3 halved: still +10'); }

{ const sc={}; card(sc,'ml',{1:-1,2:-1}); card(sc,'jw',{10:-1});
  const x=computeGame(G('nassau',['ml','jw'],{stake:10,opts:{press:false,front:10,back:10,total:20}}),r1,sc,{});
  eq(x.money, {ml:20, jw:-20}, '10/10/20: front +10, back -10, overall +20');
  const y=computeGame(G('nassau',['ml','jw'],{stake:10,opts:{press:true,pressAt:'two',pressTotal:false,front:10,back:10,total:20}}),r1,sc,{});
  eq(y.bets.find(b=>b.press).amt, 10, 'a front-nine press is worth the front bet');
  eq(y.money, {ml:20, jw:-20}, 'press halved: same total'); }
{ const sc={}; card(sc,'ml',{1:-1,2:-1},4); card(sc,'jw',{},4);
  const x=computeGame(G('nassau',['ml','jw'],{stake:10,opts:{press:true,pressAt:'two',pressTotal:false,front:10,back:10,total:20}}),r1,sc,{});
  eq(x.bets.filter(b=>b.press&&b.seg==='total').length, 0, 'overall presses switched off: none');
  const y=computeGame(G('nassau',['ml','jw'],{stake:10,opts:{press:true,pressAt:'two',pressTotal:true,front:10,back:10,total:20}}),r1,sc,{});
  const op=y.bets.find(b=>b.press&&b.seg==='total');
  eq([op&&op.s, op&&op.label], [3,'Overall press from 3'], 'overall press starts at 2 down, runs from the next hole');
  eq(y.bets.filter(b=>b.press).length, 2, 'one front press + one overall press'); }
{ const sc={}; card(sc,'ml',{1:-1,2:-1}); card(sc,'jw',{});
  const y=computeGame(G('nassau',['ml','jw'],{stake:10,opts:{press:true,pressAt:'two',pressTotal:true,front:10,back:10,total:20}}),r1,sc,{});
  eq(y.money, {ml:30, jw:-30}, 'front +10, overall +20, presses (3-9 and 3-18) halved');
  eq(y.bets.find(b=>b.press&&b.seg==='total').final, true, 'overall press settles at the end'); }
section('Nassau closeout presses (default)');
{ // ml wins 1-5: front closed out after hole 5 (5 up, 4 left) -> press 6-9
  const sc={}; card(sc,'ml',{1:-1,2:-1,3:-1,4:-1,5:-1}); card(sc,'jw',{});
  const x=computeGame(G('nassau',['ml','jw'],{opts:{press:true},stake:5}),r1,sc,{});
  const fp=x.bets.filter(b=>b.press&&b.seg==='front');
  eq(fp.map(b=>b.s), [6], 'press starts the hole after the front is closed out');
  eq(fp[0].status, 'halved', 'press 6-9 halved');
  eq(x.bets.filter(b=>b.press&&b.seg==='back').length, 0, 'back never closed out: no press'); }
{ const sc={}; card(sc,'ml',{1:-1,2:-1},4); card(sc,'jw',{},4);
  const x=computeGame(G('nassau',['ml','jw'],{opts:{press:true},stake:5}),r1,sc,{});
  eq(x.bets.filter(b=>b.press).length, 0, '2 up with 5 to play is not a closeout: no press'); }
{ // closed out at 3&2 after hole 7 -> press on 8-9; ml wins 8 and 9 too -> press won 2 up
  const sc={}; card(sc,'ml',{1:-1,2:-1,7:-1,8:-1,9:-1}); card(sc,'jw',{});
  const x=computeGame(G('nassau',['ml','jw'],{stake:5,opts:{press:true,pressTotal:false}}),r1,sc,{});
  const p=x.bets.find(b=>b.press&&b.seg==='front');
  eq([p.s, p.up, p.final], [8, 2, true], 'press 8-9 after a 3&2 closeout');
  eq(x.money.ml, 5+5+5, 'front + press + overall'); }

{ // default: overall closed out (ml wins 1-10 -> 10 up with 8 left) -> overall press from 11
  const sc={}; card(sc,'ml',{1:-1,2:-1,3:-1,4:-1,5:-1,6:-1,7:-1,8:-1,9:-1,10:-1}); card(sc,'jw',{});
  const x=computeGame(G('nassau',['ml','jw'],{opts:{press:true},stake:5}),r1,sc,{});
  eq(x.bets.filter(b=>b.press&&b.seg==='total').map(b=>b.s), [11], 'overall presses on by default: starts the hole after the closeout'); }

section('Nassau press defaults & limits');
{ const sc={}; card(sc,'ml',{1:-1,2:-1,3:-1,4:-1,5:-1}); card(sc,'jg',{}); card(sc,'jw',{});
  eq(optsOf(G('nassau',['ml','jg'],{})).press, true, 'Matty L vs Jason: auto-press on by default');
  eq(optsOf(G('nassau',['ml','jw'],{})).press, false, 'anyone else: off by default');
  eq(optsOf(G('nassau',['ml','jg','jw','ms'],{})).press, false, 'Matty L & Jason as partners: off');
  eq(optsOf(G('nassau',['ml','jw','jg','ms'],{})).press, true, 'Matty L vs Jason in a 2v2: on');
  eq(optsOf(G('nassau',['ml','jw'],{opts:{press:true}})).press, true, 'anyone can switch it on');
  eq(optsOf(G('nassau',['ml','jg'],{opts:{press:false}})).press, false, 'and Matty L / Jason can switch it off');
  const x=computeGame(G('nassau',['ml','jg'],{stake:5}),r1,sc,{});
  eq(x.bets.filter(b=>b.press).map(b=>b.s), [6,15], 'one press on the front (closed out after 5) and one on the overall (5 up, 4 left after 14)'); }
{ // ml wins 1,2 (2 up) with pressAt two, then jw wins 4-9: press from 3 goes 2 down too, but no press of the press
  const sc={}; card(sc,'ml',{1:-1,2:-1}); card(sc,'jw',{4:-1,5:-1,6:-1,7:-1,8:-1,9:-1});
  const x=computeGame(G('nassau',['ml','jw'],{stake:5,opts:{press:true,pressAt:'two',pressTotal:false}}),r1,sc,{});
  eq(x.bets.filter(b=>b.press&&b.seg==='front').length, 1, 'only one press per nine, presses are not pressed'); }

section('Nassau 2 v 2 best ball');
{ const sc={}; card(sc,'ml',{}); card(sc,'jw',{10:-1}); card(sc,'ms',{1:-1}); card(sc,'al',{});
  const x=computeGame(G('nassau',['ml','jw','ms','al'],{stake:2,opts:{press:false}}),r1,sc,{});
  eq(x.bets.map(b=>b.up), [-1,1,0], 'front to ms/al, back to ml/jw, overall halved');
  eq(x.money, {ml:0,jw:0,ms:0,al:0}, 'evens out');
  eq(sum(x.money), 0, 'zero-sum'); }

section('Skins');
{ const sc={}; card(sc,'ml',{1:-1,3:-1}); card(sc,'jw',{2:-1}); card(sc,'ms',{2:-1,4:-1});
  const x=computeGame(G('skins',['ml','jw','ms'],{stake:2}),r1,sc,{});
  eq(x.won, {ml:3, jw:0, ms:1}, 'tie on 2 carries: ml wins 1 then 2 on hole 3, ms hole 4');
  eq(x.carryLeft, 14, '14 skins never won (tied in to the end)');
  eq(x.money, {ml:10, jw:-8, ms:-2}, 'each other player pays per skin');
  eq(sum(x.money), 0, 'zero-sum'); }
{ const sc={}; card(sc,'ml',{1:-1}); card(sc,'jw',{2:-1}); card(sc,'ms',{});
  const x=computeGame(G('skins',['ml','jw','ms'],{stake:10,opts:{mode:'pot',carry:false}}),r1,sc,{});
  eq(x.won, {ml:1, jw:1, ms:0}, 'no carry: one skin each');
  eq(x.money, {ml:5, jw:5, ms:-10}, 'pot $30 split over 2 skins'); }
{ const sc={}; card(sc,'ml',{1:-1},5); card(sc,'jw',{},3);
  const x=computeGame(G('skins',['ml','jw'],{stake:1}),r1,sc,{});
  eq(x.holes.filter(h=>!h.pending).length, 3, 'stops at the first hole someone hasn’t posted'); }
function r(n){ return Math.round(n*100)/100; }

section('Six-point Scotch');
{ const sc={}; card(sc,'ml',{1:-1},1); card(sc,'jw',{},1); card(sc,'ms',{},1); card(sc,'al',{1:1},1);
  const x=computeGame(G('scotch',['ml','jw','ms','al'],{stake:1}),r1,sc,{});
  eq([x.holes[0].a,x.holes[0].b,x.holes[0].sweep], [12,0,true], 'low ball + total + birdie = 6, swept doubles to 12');
  eq(x.money, {ml:12,jw:12,ms:-12,al:-12}, '$1 a point'); }
{ const sc={}; card(sc,'ml',{},1); card(sc,'jw',{},1); card(sc,'ms',{},1); card(sc,'al',{1:1},1);
  const x=computeGame(G('scotch',['ml','jw','ms','al'],{opts:{prox:true},input:{prox:{1:'B'}}}),r1,sc,{});
  eq([x.holes[0].a,x.holes[0].b], [3,2], 'tie low ball 1-1, total 2-0, prox to B 1');
  eq(x.pts, [3,2], 'running points'); }

{ // roll / re-roll multiply the hole
  const sc={}; card(sc,'ml',{1:-1},2); card(sc,'jw',{},2); card(sc,'ms',{},2); card(sc,'al',{1:1,2:-1},2);
  const P4=['ml','jw','ms','al'];
  const base=computeGame(G('scotch',P4,{opts:{sweep:false}}),r1,sc,{});
  eq([base.holes[0].a, base.holes[0].b], [6,0], 'hole 1 unrolled: A wins all 6');
  const x=computeGame(G('scotch',P4,{opts:{sweep:false},input:{roll:{1:1,2:2}}}),r1,sc,{});
  eq([x.holes[0].a, x.holes[0].mult], [12,2], 'roll doubles: 12');
  eq([x.holes[1].mult, x.holes[1].b], [4, base.holes[1].b*4], 're-roll: x4');
  const y=computeGame(G('scotch',P4,{opts:{sweep:true},input:{roll:{1:2}}}),r1,sc,{});
  eq(y.holes[0].a, 6*2*4, 'umbrella doubles, then x4 roll = 48');
  const z=computeGame(G('scotch',P4,{opts:{sweep:false},input:{roll:{1:3}}}),r1,sc,{});
  eq(z.holes[0].mult, 4, 'capped at x4 by default');
  const u=computeGame(G('scotch',P4,{opts:{sweep:false,rollCap:'none'},input:{roll:{1:3}}}),r1,sc,{});
  eq(u.holes[0].mult, 8, 'no cap: a third roll makes x8');
  const one=computeGame(G('scotch',P4,{opts:{sweep:false},input:{roll:{3:1}}}),r1,sc,{});
  eq([2,3,4,18].map(k=>one.holes[k-1].mult), [1,2,1,1], 'a roll is this hole only');
  const f=computeGame(G('scotch',P4,{opts:{sweep:false},input:{press:{3:1}}}),r1,sc,{});
  eq([1,2,3,4,18].map(k=>f.holes[k-1].mult), [1,1,2,2,2], 'a press on 3 doubles 3 through 18');
  const f2=computeGame(G('scotch',P4,{opts:{sweep:false},input:{press:{3:1,10:1,12:1},roll:{11:1}}}),r1,sc,{});
  eq([3,9,10,11,12,18].map(k=>f2.holes[k-1].mult), [2,2,4,8,8,8], 'press on 3, then two on the back (10, 12) each double onward; a roll on top for one hole');
  const f4=computeGame(G('scotch',P4,{opts:{sweep:false},input:{press:{2:1,4:1,6:1,11:1,13:1,15:1}}}),r1,sc,{});
  eq([2,4,6,9,11,13,15,18].map(k=>f4.holes[k-1].mult), [2,4,4,4,8,16,16,16], '2 per nine: third press on each nine does not count; front presses carry to the back');
  const np=computeGame(G('scotch',P4,{opts:{sweep:false,presses:false},input:{press:{3:1}}}),r1,sc,{});
  eq(np.holes[17].mult, 1, 'presses switched off are ignored');
  const off=computeGame(G('scotch',P4,{opts:{sweep:false,rolls:false},input:{roll:{1:2}}}),r1,sc,{});
  eq(off.holes[0].mult, 1, 'rolls switched off are ignored'); }
{ const sc={}; card(sc,'ml',{},1); card(sc,'jw',{1:1},1); card(sc,'ms',{},1); card(sc,'al',{},1);
  const x=computeGame(G('scotch',['ml','jw','ms','al'],{opts:{sweep:false}}),r1,sc,{});
  eq([x.holes[0].cats.low.split, x.holes[0].a, x.holes[0].b], [true,1,3], 'tied low ball splits 1-1; B wins low total'); }
{ const sc={}; card(sc,'ml',{1:-1},1); card(sc,'jw',{},1); card(sc,'ms',{1:-1},1); card(sc,'al',{},1);
  const x=computeGame(G('scotch',['ml','jw','ms','al'],{opts:{sweep:false,prox:true}}),r1,sc,{});
  eq([x.holes[0].cats.bird.both, x.holes[0].a, x.holes[0].b], [true,2,2], 'both birdie: cancels (no half points)'); }

{ const P4=['ml','jw','ms','al'], sc={}; card(sc,'ml',{1:-1},1); card(sc,'jw',{1:-1},1); card(sc,'ms',{},1); card(sc,'al',{},1);
  const x=computeGame(G('scotch',P4,{}),r1,sc,{});
  eq([x.holes[0].dbl, x.holes[0].a], [true, 6*2*2], 'double birdie + umbrella: 6 x2 x2 = 24');
  const y=computeGame(G('scotch',P4,{input:{roll:{1:2}}}),r1,sc,{});
  eq(y.holes[0].a, 6*2*2*4, '...and a re-roll on top = 96');
  const z=computeGame(G('scotch',P4,{opts:{dblBird:false}}),r1,sc,{});
  eq(z.holes[0].a, 12, 'double birdie switched off: umbrella only');
  const sc2={}; card(sc2,'ml',{1:-1},1); card(sc2,'jw',{},1); card(sc2,'ms',{},1); card(sc2,'al',{},1);
  eq(computeGame(G('scotch',P4,{}),r1,sc2,{}).holes[0].dbl, false, 'one birdie is not a double birdie'); }
{ const P4=['ml','jw','ms','al'], sc={}; card(sc,'ml',{1:-2},1); card(sc,'jw',{},1); card(sc,'ms',{},1); card(sc,'al',{},1);
  const x=computeGame(G('scotch',P4,{}),r1,sc,{});
  eq([x.holes[0].eagle, x.holes[0].a], [true, 6*2*3], 'eagle + umbrella: 6 x2 x3 = 36');
  const sc2={}; card(sc2,'ml',{1:-2},1); card(sc2,'jw',{1:-1},1); card(sc2,'ms',{},1); card(sc2,'al',{},1);
  eq(computeGame(G('scotch',P4,{}),r1,sc2,{}).holes[0].a, 36, 'eagle + partner birdie: x3, not stacked with x2'); }

section('Wolf');
{ const P=['ml','jw','ms','al'], sc={}; card(sc,'ml',{1:-1,2:-1},3); card(sc,'jw',{},3); card(sc,'ms',{},3); card(sc,'al',{3:-1},3);
  const x=computeGame(G('wolf',P,{stake:1,input:{wolf:{1:'jw',2:'lone',3:'blind'}}}),r1,sc,{});
  // h1 wolf ml + jw win: ml,jw +1, ms,al -1. h2 wolf jw lone: loses to ml's birdie: jw -6, others +2.
  // h3 wolf ms blind: al birdies, ms loses: ms -9, others +3.
  eq(x.pts, {ml:1+2+3, jw:1-6+3, ms:-1+2-9, al:-1+2+3}, 'partner, lone (x2) and blind (x3)');
  eq(sum(x.money), 0, 'zero-sum');
  eq(x.holes[3].pending, true, 'no pick yet = not scored'); }

section('Vegas');
{ const sc={}; card(sc,'ml',{1:1},1); card(sc,'jw',{},1); card(sc,'ms',{1:1},1); card(sc,'al',{1:2},1);
  const p=PAR[0], x=computeGame(G('vegas',['ml','jw','ms','al'],{stake:0.5}),r1,sc,{});
  eq([x.holes[0].a,x.holes[0].b], [vegasNum(p+1,p), vegasNum(p+1,p+2)], 'team numbers');
  eq(x.money.ml, r((vegasNum(p+1,p+2)-vegasNum(p+1,p))*0.5), 'difference x stake'); }
{ const sc={}; card(sc,'ml',{1:-1},1); card(sc,'jw',{1:1},1); card(sc,'ms',{},1); card(sc,'al',{1:1},1);
  const p=PAR[0], x=computeGame(G('vegas',['ml','jw','ms','al']),r1,sc,{});
  eq(x.holes[0].b, vegasNum(p,p+1,true), 'birdie flips the other team');
  const y=computeGame(G('vegas',['ml','jw','ms','al'],{opts:{flip:false}}),r1,sc,{});
  eq(y.holes[0].b, vegasNum(p,p+1,false), 'flip can be switched off'); }

section('Stableford');
{ const sc={}; card(sc,'ml',{1:-1}); card(sc,'jw',{}); card(sc,'ms',{1:1});
  const x=computeGame(G('stableford',['ml','jw','ms'],{stake:1}),r1,sc,{});
  eq(x.pts, {ml:37, jw:36, ms:35}, 'points');
  eq(x.money, {ml:3, jw:0, ms:-3}, 'pay the point difference');
  const y=computeGame(G('stableford',['ml','jw','ms'],{stake:10,opts:{mode:'pot'}}),r1,sc,{});
  eq(y.money, {ml:20, jw:-10, ms:-10}, 'pot: winner takes it'); }
{ const sc={}; card(sc,'ml',{},9); card(sc,'jw',{});
  eq(computeGame(G('stableford',['ml','jw']),r1,sc,{}).money, {ml:0,jw:0}, 'nothing paid until everyone finishes'); }

section('Net strokes');
{ const sc={}; card(sc,'ml',{}); card(sc,'jw',{});
  const x=computeGame(G('skins',['ml','jw'],{hcp:'low',opts:{carry:false}}),r1,sc,{}), s=gameStrokes(G('skins',['ml','jw'],{hcp:'low'}),r1,{});
  const strokeHoles=Object.values(s.pops.jw).filter(v=>v>0).length;
  eq(x.won.jw, strokeHoles, 'even gross cards: the higher handicap wins every hole he gets a stroke'); }

section('Settle-up');
{ const t=sideTotals([{money:{ml:10,jw:-10}},{money:{ml:-4,ms:4}}]);
  eq(t, {ml:6,jw:-10,ms:4}, 'totals across games');
  eq(settlePayments(t), [{from:'jw',to:'ml',amt:6},{from:'jw',to:'ms',amt:4}], 'fewest payments'); }

console.log(`\n${fail? '❌':'✅'} ${pass} passed, ${fail} failed`);
process.exit(fail?1:0);
