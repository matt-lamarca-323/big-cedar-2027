// Big Cedar 2027 — pure scoring logic (no DOM, no Firebase).
// Imported by live.html and unit-tested by test-scoring.mjs so the math
// is verified independently of the UI.

import { COURSE_DATA, LEVEL_TEE } from './courses.js';
export { COURSE_DATA, TEES, LEVEL_TEE, TEE_LEVELS } from './courses.js';

export const PLAYERS = [
  {id:'ml',name:'Matty L',index:-0.8,team:'A'},
  {id:'tr',name:'Trey',index:8.0,team:'A'},
  {id:'jg',name:'Jason',index:11.7,team:'A'},
  {id:'jv',name:'Joel',index:14.3,team:'A'},
  {id:'ms',name:'Matt S',index:0.1,team:'B'},
  {id:'cw',name:'Chris',index:5.9,team:'B'},
  {id:'nm',name:'Noah',index:10.2,team:'B'},
  {id:'jw',name:'Johnny W',index:17.0,team:'B'},
];
export const ROUNDS = [
  {id:'r1',day:'Thu AM',name:"Payne's Valley",holes:18,par:72,session:'fourball'},
  {id:'r2',day:'Thu PM',name:'Mountain Top',holes:13,par:39,session:'best2'},
  {id:'r3',day:'Fri AM',name:'Ozarks National',holes:18,par:71,session:'aggregate'},
  {id:'r4',day:'Fri PM',name:'Mountain Top',holes:13,par:39,session:'best2'},
  {id:'r5',day:'Sat AM',name:'Cliffhangers',holes:18,par:54,session:'best2'},
  {id:'r6',day:'Sat PM',name:'Buffalo Ridge',holes:18,par:71,session:'singles'},
];
export const SESSION_LABEL = {fourball:'Four-ball',aggregate:'2-man Aggregate',best2:'Best 2 of 4',singles:'Singles'};
export const SESSION_PTS = {fourball:2,aggregate:2,best2:2,singles:4};
export const CLINCH = 7.5, TOTAL_PTS = 14;
export const PAIRS = {
  team:[['ml','tr'],['jg','jv'],['ms','cw'],['nm','jw']],
  singles:[['ml','ms'],['tr','cw'],['jg','nm'],['jv','jw']],
};

export const idx = id => PLAYERS.find(p=>p.id===id);
export const fmtIdx = v => v<0 ? '+'+Math.abs(v).toFixed(1) : v.toFixed(1);
export const fmtPar = n => n===0 ? 'E' : (n>0?'+'+n:''+n);
export const round1 = n => Math.round(n*2)/2;

export function teamOf(pid, meta){
  return (meta && meta.teams && meta.teams[pid]) || idx(pid).team;
}

// USGA course handicap: round( index*slope/113 + (rating - par) ).
// Manual per-player override wins; else compute from rating/slope; else a
// rough default scaled by holes played (admin sets real ratings in Setup).
export function chFor(p, r, meta){
  const ov = meta && meta.ch && meta.ch[r.id] && meta.ch[r.id][p.id];
  if(ov!=null && ov!=='' && !isNaN(+ov)) return Math.round(+ov);
  const cd = COURSE_DATA[r.id];
  if(cd && cd.even) return 0;                               // par-3 courses play even
  const c = meta && meta.courses && meta.courses[r.id];     // admin course-wide override
  if(c && c.slope && c.rating!=null && c.rating!=='') return Math.round(p.index*(+c.slope)/113 + (+c.rating - r.par));
  const lvl = (meta && meta.playerTee && meta.playerTee[p.id]) || 'White';  // this player's tee
  const lt = LEVEL_TEE[r.id] && LEVEL_TEE[r.id][lvl];
  if(lt) return Math.round(p.index*lt.slope/113 + (lt.rating - r.par));
  if(cd && cd.defTee) return Math.round(p.index*cd.defTee.slope/113 + (cd.defTee.rating - r.par));
  return Math.round(p.index * r.holes/18);
}

export function holesOf(scores, rid, pid){
  const d = scores[rid+'__'+pid];
  return (d && d.holes) || {};
}

// Per-round stats for one player. `toPar` is the live net-to-par thru N holes:
// gross - par(thru) - handicap-strokes(thru). At N = all holes it equals
// net - par, so the running number converges to true net ranking.
export function roundStats(p, r, scores, meta){
  const h = holesOf(scores, r.id, p.id);
  let gross=0, n=0;
  for(let i=1;i<=r.holes;i++){ const v=h[i]; if(v!=null && v!==''){ gross+=+v; n++; } }
  const ch = chFor(p, r, meta);
  const parThru = Math.round(r.par * n/r.holes);
  const strThru = Math.round(ch * n/r.holes);
  return {gross, n, ch, complete:n===r.holes, net:gross-ch,
          toPar:gross-parThru-strThru, grossToPar:gross-parThru, parThru};
}

// Overall leaderboard across all six rounds, by net-to-par (default) or gross-to-par.
export function computeLeaderboard(scores, meta, metric='net'){
  const rows = PLAYERS.map(p=>{
    const per = ROUNDS.map(r=>({r, s:roundStats(p,r,scores,meta)}));
    let net=0, gross=0, grossStrokes=0, any=false, cr=null, cthru=0, doneRounds=0;
    per.forEach(({r,s})=>{ if(s.n>0){ any=true; net+=s.toPar; gross+=s.grossToPar; grossStrokes+=s.gross; }
      if(s.complete) doneRounds++; if(s.n>0 && s.n<r.holes){ cr=r; cthru=s.n; } });
    const rounds = per.map(({r,s})=>({rid:r.id, n:s.n, holes:r.holes, complete:s.complete,
      toPar:s.toPar, grossToPar:s.grossToPar, val: metric==='gross'?s.grossToPar:s.toPar }));
    return {p, net, gross, grossStrokes, tot: metric==='gross'?gross:net, any, doneRounds, cr, cthru, rounds};
  });
  const scored = rows.filter(r=>r.any).sort((a,b)=> a.tot-b.tot || b.doneRounds-a.doneRounds);
  const none = rows.filter(r=>!r.any);
  return {scored, none};
}

// Full per-round scorecard for one player (for the expandable leaderboard view).
export function playerCard(pid, scores, meta){
  const p = idx(pid);
  const rounds = ROUNDS.map(r=>{
    const holes = holesOf(scores, r.id, pid), hd = holeData(r, meta), pops = popsFor(p, r, meta);
    const cells = hd.map(h=>{ const g=holes[h.hole], has=(g!=null&&g!==''); const pop=pops[h.hole]||0;
      return {hole:h.hole, par:h.par, si:h.si, pop, gross:has?+g:null, net:has?(+g-pop):null}; });
    const n = cells.filter(c=>c.gross!=null).length;
    const gross = cells.reduce((a,c)=>a+(c.gross||0),0);
    return {round:r, cells, n, gross, ch:chFor(p,r,meta), net:gross-chFor(p,r,meta), complete:n===r.holes};
  });
  return {p, rounds};
}

export function cupTotals(rounds, cup){
  let a=0, b=0;
  rounds.forEach(r=>{ const c=cup[r.id]||{}; a+=+c.aPts||0; b+=+c.bPts||0; });
  return {a:round1(a), b:round1(b)};
}

// Scorecard mark vs par: eagle+ = double circle, birdie = circle,
// bogey = square, double+ = double square, par = none.
export function scoreMark(gross, par){
  if(gross==null || par==null) return '';
  const d = gross - par;
  if(d <= -2) return 'eagle';
  if(d === -1) return 'birdie';
  if(d === 1) return 'bogey';
  if(d >= 2) return 'dbl';
  return '';
}

// ---- Ryder Cup auto-derivation from hole scores ----
// Net strokes per hole for a player (gross minus pops).
export function netHoles(p, r, scores, meta){
  const holes=holesOf(scores,r.id,p.id), pops=popsFor(p,r,meta), net={};
  holeData(r,meta).forEach(h=>{ const g=holes[h.hole]; if(g!=null&&g!=='') net[h.hole]=(+g)-(pops[h.hole]||0); });
  return net;
}
const teamIds = (meta,t) => PLAYERS.filter(p=>teamOf(p.id,meta)===t).map(p=>p.id);
// Sum of the `count` lowest nets on a side for one hole; null if too few in yet.
const sideValue = (nets,h,count) => { const v=nets.map(nm=>nm[h]).filter(x=>x!=null).sort((a,b)=>a-b);
  if(v.length<count) return null; let s=0; for(let i=0;i<count;i++) s+=v[i]; return s; };

// Match play (NET) between side A and side B, counting the `count` best balls
// per hole: 1 = best ball / singles, 2 = aggregate (both) / best-2-of-4.
// Positive `up` = A ahead. Points awarded once the match is final / closed out.
export function matchResult(aIds, bIds, r, scores, meta, count=1){
  const aN=aIds.map(id=>netHoles(idx(id),r,scores,meta)), bN=bIds.map(id=>netHoles(idx(id),r,scores,meta));
  let up=0, played=0;
  for(let h=1;h<=r.holes;h++){ const a=sideValue(aN,h,count), b=sideValue(bN,h,count); if(a==null||b==null) continue; played++; if(a<b) up++; else if(b<a) up--; }
  const remaining=r.holes-played, decided=Math.abs(up)>remaining, final=(played===r.holes||decided);
  let status;
  if(played===0) status='—';
  else if(decided) status=`${up>0?'A':'B'} ${Math.abs(up)}&${remaining}`;
  else if(up===0) status = played===r.holes ? 'Halved' : `AS · thru ${played}`;
  else status = `${up>0?'A':'B'} ${Math.abs(up)} up${final?'':` · thru ${played}`}`;
  return {up, played, remaining, final, status, aPts: up>0?1:(up<0?0:0.5), bPts: up<0?1:(up>0?0:0.5)};
}

// Matches for a round from its format + pairings. `w` = points per match win.
export function roundMatches(r, scores, meta){
  const sess=(meta.sessions&&meta.sessions[r.id])||r.session;
  if(sess==='singles') return PAIRS.singles.map(m=>({type:'singles',a:[m[0]],b:[m[1]],w:1,count:1,...matchResult([m[0]],[m[1]],r,scores,meta,1)}));
  if(sess==='best2'){ const A=teamIds(meta,'A'), B=teamIds(meta,'B');
    return [{type:'best2',a:A,b:B,w:SESSION_PTS.best2,count:2,...matchResult(A,B,r,scores,meta,2)}]; }
  const count = sess==='aggregate' ? 2 : 1; // four-ball = best ball, aggregate = both balls summed
  const pairs=[[PAIRS.team[0],PAIRS.team[2]],[PAIRS.team[1],PAIRS.team[3]]];
  return pairs.map(([ap,bp])=>({type:sess,a:ap,b:bp,w:1,count,...matchResult(ap,bp,r,scores,meta,count)}));
}

// Per-hole detail for one match (for the expandable match view). Each hole:
// side A value, side B value (net; summed when count=2), winner, running up.
export function matchHoles(aIds, bIds, r, scores, meta, count=1){
  const aN=aIds.map(id=>netHoles(idx(id),r,scores,meta)), bN=bIds.map(id=>netHoles(idx(id),r,scores,meta));
  const out=[]; let up=0;
  holeData(r,meta).forEach(h=>{ const a=sideValue(aN,h.hole,count), b=sideValue(bN,h.hole,count);
    let w=''; if(a!=null&&b!=null){ if(a<b){w='a';up++;} else if(b<a){w='b';up--;} else w='h'; }
    out.push({hole:h.hole, par:h.par, a, b, w, up}); });
  return out;
}

// Cup standings: points auto-derived from each round's matches (match win ×
// its weight once final), or the manual cup doc when set (override).
export function cupStandings(rounds, scores, meta, cup){
  let a=0, b=0; const per={};
  rounds.forEach(r=>{
    const ms=roundMatches(r,scores,meta), c=cup[r.id], manual=!!(c&&(c.aPts!=null||c.bPts!=null));
    let ra=0, rb=0;
    if(manual){ ra=+c.aPts||0; rb=+c.bPts||0; }
    else ms.forEach(m=>{ if(m.final){ ra+=m.aPts*m.w; rb+=m.bPts*m.w; } });
    per[r.id]={ra,rb,matches:ms,manual,sess:(meta.sessions&&meta.sessions[r.id])||r.session};
    a+=ra; b+=rb;
  });
  return {a:round1(a), b:round1(b), per};
}

// Per-hole course data: par, yardage, stroke index. Pulls from
// meta.holes[rid] = [{par,yds,si}, ...] when set, else sensible defaults
// (par-3 courses -> all 3s; others -> a placeholder par pattern; SI in card
// order). All editable in the Setup tab.
export function holeData(r, meta){
  const custom = (meta && meta.holes && meta.holes[r.id]) || {};
  // custom may be an array (index i) or an object keyed by hole number (i+1)
  const get = i => Array.isArray(custom) ? (custom[i]||{}) : (custom[String(i+1)]||custom[i+1]||{});
  const base = (COURSE_DATA[r.id] && COURSE_DATA[r.id].holes) || [];
  const isPar3 = r.par / r.holes < 3.34;
  const out=[];
  for(let i=0;i<r.holes;i++){
    const c = get(i), b = base[i] || {};
    const par = (c.par!=null && c.par!=='') ? +c.par : (b.par!=null ? b.par : (isPar3 ? 3 : 4));
    const si  = (c.si!=null  && c.si!=='')  ? +c.si  : (b.si!=null  ? b.si  : (i+1));
    const yds = (c.yds!=null && c.yds!=='') ? +c.yds : (b.yds!=null ? b.yds : null);
    out.push({hole:i+1, par, si, yds});
  }
  return out;
}

// "Pops" — handicap strokes a player receives on each hole, allocated by
// stroke index off their course handicap. Sums to the course handicap.
// Handles plus handicaps (negative ch gives strokes back on the easiest holes).
export function popsFor(p, r, meta){
  const ch = chFor(p, r, meta), n = r.holes;
  const base = Math.floor(ch / n);
  const rem = ch - base*n;              // 0..n-1
  const map = {};
  holeData(r, meta).forEach(h => { map[h.hole] = base + (h.si <= rem ? 1 : 0); });
  return map;                           // { hole: strokes }
}

// ---- Money ----
// Individual pool: overall-trip net (1st/2nd) + each non-par-3 round net (1st/2nd).
// Team pool: the winning Ryder Cup side splits a share (shown while leading).
export const PAYOUTS = {
  overall: {1:450, 2:150},   // $600 overall pool
  round:   {1:112.5, 2:37.5}, // per paying round, 4 x $150 = $600
  ryderSideTotal: 1200,       // split among the winning side
};
// Rounds that pay an individual low-net prize: the 18-hole rounds (Mountain Top's 13-hole par 3s don't).
export const PAID_ROUNDS = ['r1','r3','r5','r6'];   // Payne's, Ozarks, Cliffhangers, Buffalo

// Split prizes down a ranked list, sharing evenly on ties.
function distributePrizes(ranked, prizes){   // ranked: [{id,score}] ascending
  const res={}; let i=0, pos=0;
  while(i<ranked.length && pos<prizes.length){
    let j=i; while(j<ranked.length && ranked[j].score===ranked[i].score) j++;
    const count=j-i; let potSum=0;
    for(let k=0;k<count && pos+k<prizes.length;k++) potSum+=prizes[pos+k];
    const share=potSum/count;
    for(let k=i;k<j;k++) res[ranked[k].id]=(res[ranked[k].id]||0)+share;
    pos+=count; i=j;
  }
  return res;
}

// Per-person money, updated as rounds finish. `round` = round prizes banked,
// `overall` = projected overall-net prize, `teamShare` = projected Ryder share
// when their side is currently leading (null otherwise).
export function moneyBoard(scores, meta, cup){
  const per={}; PLAYERS.forEach(p=>per[p.id]={pid:p.id, round:0, overall:0, total:0, teamShare:null, teamLeading:false, byRound:{}});
  const rounds={};
  PAID_ROUNDS.forEach(rid=>{
    const r=ROUNDS.find(x=>x.id===rid);
    const done=PLAYERS.filter(p=>roundStats(p,r,scores,meta).complete);
    rounds[rid]={done:done.length, winners:[]};
    if(!done.length) return;
    const ranked=done.map(p=>({id:p.id, score:roundStats(p,r,scores,meta).net})).sort((a,b)=>a.score-b.score);
    const prizes=distributePrizes(ranked, [PAYOUTS.round[1], PAYOUTS.round[2]]);
    Object.entries(prizes).forEach(([pid,amt])=>{ per[pid].round+=amt; per[pid].byRound[rid]=amt; rounds[rid].winners.push({pid,amt}); });
  });
  const lb=computeLeaderboard(scores,meta,'net').scored;
  if(lb.length){
    const ranked=lb.map(r=>({id:r.p.id, score:r.net}));
    const prizes=distributePrizes(ranked, [PAYOUTS.overall[1], PAYOUTS.overall[2]]);
    Object.entries(prizes).forEach(([pid,amt])=>per[pid].overall+=amt);
  }
  const cs=cupStandings(ROUNDS,scores,meta,cup);
  const leader = cs.a>cs.b?'A':(cs.b>cs.a?'B':null);
  if(leader){
    const team=PLAYERS.filter(p=>teamOf(p.id,meta)===leader);
    const share=PAYOUTS.ryderSideTotal/team.length;
    team.forEach(p=>{ per[p.id].teamShare=share; per[p.id].teamLeading=true; });
  }
  PLAYERS.forEach(p=>{ per[p.id].total=per[p.id].round+per[p.id].overall; });
  const overallFinal = ROUNDS.every(r=>PLAYERS.every(p=>roundStats(p,r,scores,meta).complete));
  return {per, cup:cs, leader, rounds, overallFinal};
}
