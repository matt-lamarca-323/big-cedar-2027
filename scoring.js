// Big Cedar 2027 — pure scoring logic (no DOM, no Firebase).
// Imported by live.html and unit-tested by test-scoring.mjs so the math
// is verified independently of the UI.

import { COURSE_DATA, TEE_SETS, DEFAULT_TEE, LEGACY_TEE } from './courses.js?v=20261216b';
export { COURSE_DATA, TEE_SETS, DEFAULT_TEE } from './courses.js?v=20261216b';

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

export const idx = id => PLAYERS.find(p=>p.id===id);
export const fmtIdx = v => v<0 ? '+'+Math.abs(v).toFixed(1) : v.toFixed(1);

// Handicap index as written on GHIN: "+0.8" is a plus (better than scratch) = -0.8 here.
// "-0.8" is read the same way. Returns null for blank/garbage.
export function parseIdx(v){
  if(v==null) return null; const t=String(v).trim().replace(/^−/,'-'); if(t==='') return null;
  const plus=/^[+-]/.test(t), n=parseFloat(t.replace(/^[+-]/,''));
  if(!isFinite(n) || n<0 || n>54) return null;
  return Math.round((plus?-n:n)*10)/10;
}
// Apply the Setup overrides (meta.indexes = {pid: "12.4"}) onto PLAYERS so every CH/stroke calc follows.
// The built-in GHIN numbers are kept as p.base so clearing an override restores them.
export function applyIndexes(meta){
  PLAYERS.forEach(p=>{ if(p.base==null) p.base=p.index;
    const v=parseIdx(meta&&meta.indexes&&meta.indexes[p.id]); p.index = v!=null ? v : p.base; });
}
export const fmtPar = n => n===0 ? 'E' : (n>0?'+'+n:''+n);
export const round1 = n => Math.round(n*2)/2;

// Display name for a side ('A'/'B'): Setup → Teams name, else "Team A".
export function teamName(t, meta){
  const n = meta && meta.teamNames && meta.teamNames[t];
  return (n && String(n).trim()) || ('Team '+t);
}
export function teamOf(pid, meta){
  return (meta && meta.teams && meta.teams[pid]) || idx(pid).team;
}

// USGA course handicap: round( index*slope/113 + (rating - par) ).
// Manual per-player override wins; else compute from rating/slope; else a
// rough default scaled by holes played (admin sets real ratings in Setup).
// The tee a player plays in a given round (set per round in Setup); default White.
export const teesFor = rid => TEE_SETS[rid] || [];
const canonTee = (rid, name) => { const set=teesFor(rid); if(!set.length) return name;
  const n=(LEGACY_TEE[rid]&&LEGACY_TEE[rid][name])||name; return set.some(t=>t.name===n) ? n : DEFAULT_TEE; };
export function teeFor(pid, rid, meta){
  const rt = meta && meta.roundTee && meta.roundTee[rid] && meta.roundTee[rid][pid];
  return canonTee(rid, rt || DEFAULT_TEE);
}
// Rating/slope for a tee level on a round (Setup edits in meta.teeData win). null on par-3 (even).
export function teeInfo(pid, r, meta){
  const cd = COURSE_DATA[r.id];
  if(cd && cd.even) return null;
  const name = teeFor(pid, r.id, meta);
  const base = teesFor(r.id).find(t=>t.name===name) || (cd && cd.defTee) || null;
  if(!base) return null;
  const ov = (meta && meta.teeData && meta.teeData[r.id] && meta.teeData[r.id][name]) || {};   // Setup rating/slope edits, keyed by tee name
  const num = (v,d) => (v!=null && v!=='' && !isNaN(+v)) ? +v : d;
  return {level:name, name, rating: num(ov.rating, base.rating), slope: num(ov.slope, base.slope), total: base.total};
}

// USGA course handicap: round( index*slope/113 + (rating - par) ), from the tee
// the player is on that round. Manual per-player override wins; par-3s play even.
export function chFor(p, r, meta){
  const ov = meta && meta.ch && meta.ch[r.id] && meta.ch[r.id][p.id];
  if(ov!=null && ov!=='' && !isNaN(+ov)) return Math.round(+ov);
  const cd = COURSE_DATA[r.id];
  if(cd && cd.even) return 0;                               // par-3 courses play even
  const t = teeInfo(p.id, r, meta);
  if(t) return Math.round(p.index*t.slope/113 + (t.rating - r.par));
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

// Board filter: which rounds count. 'all' | 'champ' (no par-3 courses) | 'p3' (par-3s only).
export const isPar3Round = rid => !!(COURSE_DATA[rid] && COURSE_DATA[rid].even);
export const roundsIn = filter => ROUNDS.filter(r => filter==='champ' ? !isPar3Round(r.id) : filter==='p3' ? isPar3Round(r.id) : true).map(r=>r.id);

// Overall leaderboard across all six rounds (or the `filter` subset), by net-to-par (default) or gross-to-par.
export function computeLeaderboard(scores, meta, metric='net', filter='all'){
  const inc = new Set(roundsIn(filter));
  const rows = PLAYERS.map(p=>{
    const per = ROUNDS.map(r=>({r, s:roundStats(p,r,scores,meta)}));
    let net=0, gross=0, grossStrokes=0, any=false, cr=null, cthru=0, doneRounds=0;
    per.forEach(({r,s})=>{ if(!inc.has(r.id)) return; if(s.n>0){ any=true; net+=s.toPar; gross+=s.grossToPar; grossStrokes+=s.gross; }
      if(s.complete) doneRounds++; if(s.n>0 && s.n<r.holes){ cr=r; cthru=s.n; } });
    const rounds = per.map(({r,s})=>({rid:r.id, inc:inc.has(r.id), n:s.n, holes:r.holes, complete:s.complete,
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
export const teamIds = (meta,t) => PLAYERS.filter(p=>teamOf(p.id,meta)===t).map(p=>p.id);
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
  const lead = teamName(up>0?'A':'B', meta), n=Math.abs(up);
  if(played===0) status='—';
  else if(played===r.holes) status = up===0 ? 'Halved' : `${lead} ${n} UP`;          // went the distance
  else if(decided) status=`${lead} ${n}&${remaining}`;                               // closed out early
  else if(up===0) status=`All square · thru ${played}`;
  else status = `${lead} ${n} UP · thru ${played}`;
  return {up, played, remaining, final, status, aPts: up>0?1:(up<0?0:0.5), bPts: up<0?1:(up>0?0:0.5)};
}

// ---- Ryder Cup pairings ----
// meta.pairs[rid] is a flat list of 8 player ids in slot order:
//   team formats: [A1a,A1b, B1a,B1b, A2a,A2b, B2a,B2b]   (2 matches)
//   singles:      [A1,B1, A2,B2, A3,B3, A4,B4]            (4 matches)
// Default (and fallback if a saved list no longer fits the teams): each team
// sorted by index; team formats pair 1-2 and 3-4, singles go 1v1, 2v2, ...
export const sessionOf = (r, meta) => (meta && meta.sessions && meta.sessions[r.id]) || r.session;
const byIndex = ids => ids.slice().sort((a,b)=>idx(a).index-idx(b).index);
export function defaultPairs(sess, meta){
  const A=byIndex(teamIds(meta,'A')), B=byIndex(teamIds(meta,'B'));
  if(sess==='singles') return [0,1,2,3].flatMap(i=>[A[i],B[i]]);
  return [A[0],A[1],B[0],B[1],A[2],A[3],B[2],B[3]];
}
export function pairsValid(sess, list, meta){
  if(!Array.isArray(list) || list.length!==8 || new Set(list).size!==8) return false;
  return list.every((id,i)=>{ if(!idx(id)) return false;
    const want = sess==='singles' ? (i%2===0?'A':'B') : (i%4<2?'A':'B');
    return teamOf(id,meta)===want; });
}
// Effective pairing list for a round + whether it is the saved one (custom) or default.
export function pairsFor(r, meta){
  const sess=sessionOf(r,meta), saved=meta && meta.pairs && meta.pairs[r.id];
  if(saved && pairsValid(sess, saved, meta)) return {list:saved.slice(), custom:true, sess};
  return {list:defaultPairs(sess,meta), custom:false, invalid:!!saved, sess};
}

// Matches for a round from its format + pairings. `w` = points per match win.
export function roundMatches(r, scores, meta){
  const sess=sessionOf(r,meta);
  if(sess==='best2'){ const A=teamIds(meta,'A'), B=teamIds(meta,'B');
    return [{type:'best2',a:A,b:B,w:SESSION_PTS.best2,count:2,...matchResult(A,B,r,scores,meta,2)}]; }
  const L=pairsFor(r,meta).list;
  if(sess==='singles') return [0,1,2,3].map(i=>{ const a=[L[2*i]], b=[L[2*i+1]];
    return {type:'singles',a,b,w:1,count:1,...matchResult(a,b,r,scores,meta,1)}; });
  const count = sess==='aggregate' ? 2 : 1; // four-ball = best ball, aggregate = both balls summed
  return [0,1].map(i=>{ const a=L.slice(4*i,4*i+2), b=L.slice(4*i+2,4*i+4);
    return {type:sess,a,b,w:1,count,...matchResult(a,b,r,scores,meta,count)}; });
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

// Ryder Cup record per player across every finished match: wins / losses / halves and the
// points he helped win (match weight: four-ball & aggregate 1, best-2-of-4 2, singles 1).
// Unfinished matches with holes played are listed as `live`. Auto results only (a manual
// round override in the Cup tab changes team points, not individual records).
export function playerRecords(rounds, scores, meta){
  const rec={}; PLAYERS.forEach(p=>rec[p.id]={w:0,l:0,h:0,pts:0,n:0,live:[],log:[]});
  rounds.forEach(r=>roundMatches(r,scores,meta).forEach(m=>{
    if(!m.played) return;
    const side=(ids,sign)=>ids.forEach(id=>{ const R=rec[id]; if(!R) return; const u=m.up*sign;
      if(!m.final){ R.live.push({rid:r.id, up:u, played:m.played}); return; }
      R.n++; const res=u>0?'W':u<0?'L':'H';
      if(res==='W'){ R.w++; R.pts+=m.w; } else if(res==='L') R.l++; else { R.h++; R.pts+=m.w/2; }
      R.log.push({rid:r.id, res, type:m.type, w:m.w}); });
    side(m.a,1); side(m.b,-1);
  }));
  Object.values(rec).forEach(R=>R.pts=round1(R.pts));
  return rec;
}
export const fmtRec = R => `${R.w}-${R.l}-${R.h}`;

export const cupDecided = cs => cs.a>=CLINCH || cs.b>=CLINCH || round1(cs.a+cs.b)>=TOTAL_PTS;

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
// Yards for the tee a player plays. Real hole-by-hole yards come from TEE_YDS; if a tee has
// none (e.g. renamed in Setup) the base yards are scaled by total/total and flagged ≈.
// Returns {f, approx, tee, total, exact:[18 yards]|null}.
export function teeYardScale(r, meta, pid){
  const cd=COURSE_DATA[r.id], set=teesFor(r.id);
  if(!pid || !cd || cd.even || !set.length) return {f:1, approx:false};
  const mine=set.find(t=>t.name===teeFor(pid, r.id, meta));
  if(!mine) return {f:1, approx:false};
  return {f:1, approx:false, tee:mine.name, total:mine.total, exact:mine.yds};
}
export function holeData(r, meta, pid){
  const sc = teeYardScale(r, meta, pid);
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
    const own = c.yds!=null && c.yds!=='';
    const yds = own ? +c.yds : (sc.exact && sc.exact[i]!=null) ? sc.exact[i] : (b.yds!=null ? Math.round(b.yds*sc.f) : null);
    out.push({hole:i+1, par, si, yds, ydsApprox: !own && sc.approx});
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
  round:   {1:100, 2:50},     // per paying round, 4 x $150 = $600
  ryderSideTotal: 1200,       // split among the winning side
  buyIn: 300,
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
  // The Cup is final once a side clinches (7.5 of 14 — the other side can't catch up) or all
  // 14 points are decided. Then the share is WON (counts in totals); before that it's projected.
  const cupFinal = cupDecided(cs);
  if(leader){
    const team=PLAYERS.filter(p=>teamOf(p.id,meta)===leader);
    const share=PAYOUTS.ryderSideTotal/team.length;
    team.forEach(p=>{ per[p.id].teamShare=share; per[p.id].teamLeading=true; per[p.id].teamWon=cupFinal; });
  } else if(cupFinal){                                       // 7–7: everyone gets $150 back
    PLAYERS.forEach(p=>{ per[p.id].cupRefund=PAYOUTS.ryderSideTotal/PLAYERS.length; });
  }
  PLAYERS.forEach(p=>{ const m=per[p.id]; m.total=m.round+m.overall;
    m.grand = m.total + (m.teamWon ? m.teamShare : 0) + (m.cupRefund||0); });
  const overallFinal = ROUNDS.every(r=>PLAYERS.every(p=>roundStats(p,r,scores,meta).complete));
  return {per, cup:cs, leader, rounds, overallFinal, cupFinal, cupTied: cupFinal && !leader};
}

// Settle up: each man's winnings minus his $300 buy-in, then the fewest payments that
// square everyone (largest debtor pays largest winner first). Assumes nobody collected the
// pot up front. A tied Cup (7–7) hands the $1,200 back evenly ($150 each).
export function settleUp(mb){
  const cupTied = !mb.leader;
  const rows = PLAYERS.map(p=>{ const m=mb.per[p.id];
    const won = m.round + m.overall + (m.teamShare||0) + (cupTied ? PAYOUTS.ryderSideTotal/PLAYERS.length : 0);
    return {pid:p.id, won, net: Math.round((won-PAYOUTS.buyIn)*100)/100}; });
  const cred = rows.filter(r=>r.net>0.004).map(r=>({...r, left:r.net})).sort((a,b)=>b.left-a.left);
  const debt = rows.filter(r=>r.net<-0.004).map(r=>({...r, left:-r.net})).sort((a,b)=>b.left-a.left);
  const pays=[]; let i=0, j=0;
  while(i<debt.length && j<cred.length){
    const amt=Math.round(Math.min(debt[i].left, cred[j].left)*100)/100;
    if(amt>0.004) pays.push({from:debt[i].pid, to:cred[j].pid, amt});
    debt[i].left=Math.round((debt[i].left-amt)*100)/100; cred[j].left=Math.round((cred[j].left-amt)*100)/100;
    if(debt[i].left<=0.004) i++; if(cred[j].left<=0.004) j++;
  }
  const paidOut = rows.reduce((a,r)=>a+r.won,0);
  return {rows, pays, cupTied, paidOut: Math.round(paidOut*100)/100, pot: PAYOUTS.buyIn*PLAYERS.length};
}

// ---- "Me" dashboard: where one player stands in every competition ----
// Rank among `rows` ([{id,val}], lower is better): position = 1 + number strictly better; T when shared.
function rankOf(rows, id){
  const me=rows.find(r=>r.id===id); if(!me) return null;
  const better=rows.filter(r=>r.val<me.val).length, tied=rows.filter(r=>r.val===me.val).length;
  const sorted=rows.map(r=>r.val).sort((a,b)=>a-b);
  // toFirst: strokes behind the leader (0 when leading); toSecond: vs the 2nd-best score (the money line)
  return {pos:better+1, tied:tied>1, of:rows.length, val:me.val, toFirst:me.val-sorted[0],
          toSecond: sorted.length>1 ? me.val-sorted[1] : null, nextBest: better ? null : (sorted.find(v=>v>me.val) ?? null)};
}
export const fmtPos = rk => !rk ? '–' : (rk.tied?'T':'')+rk.pos;

export function playerDashboard(pid, scores, meta, cup){
  const p=idx(pid), team=teamOf(pid,meta), opp=team==='A'?'B':'A';
  // overall (net + gross) and the par-3 / championship splits, net
  const board=(metric,filter)=>{ const lb=computeLeaderboard(scores,meta,metric,filter).scored;
    return rankOf(lb.map(r=>({id:r.p.id,val:r.tot})), pid); };
  const overall={net:board('net','all'), gross:board('gross','all'), champ:board('net','champ'), p3:board('net','p3')};
  // each round: running net-to-par rank among those who have started it
  const mb=moneyBoard(scores,meta,cup);
  const rounds=ROUNDS.map(r=>{
    const rows=PLAYERS.map(q=>({id:q.id, s:roundStats(q,r,scores,meta)})).filter(x=>x.s.n>0).map(x=>({id:x.id,val:x.s.toPar}));
    const s=roundStats(p,r,scores,meta), paid=PAID_ROUNDS.includes(r.id);
    const allDone=PLAYERS.every(q=>roundStats(q,r,scores,meta).complete);
    return {rid:r.id, r, n:s.n, holes:r.holes, complete:s.complete, toPar:s.toPar, rank:s.n?rankOf(rows,pid):null,
            started:rows.length, paid, prize:(mb.per[pid].byRound[r.id]||0), allDone};
  });
  // Ryder Cup: team score, my record, my match in each round
  const cs=mb.cup, rec=playerRecords(ROUNDS,scores,meta)[pid];
  const matches=ROUNDS.map(r=>{ const ms=cs.per[r.id].matches, mi=ms.findIndex(x=>x.a.includes(pid)||x.b.includes(pid)); if(mi<0) return null;
    const m=ms[mi];
    const mine=m.a.includes(pid)?'a':'b', sign=mine==='a'?1:-1;
    return {rid:r.id, r, type:m.type, w:m.w, partners:(mine==='a'?m.a:m.b).filter(x=>x!==pid), opps:mine==='a'?m.b:m.a,
            up:m.up*sign, played:m.played, final:m.final, status:m.status, mi}; }).filter(Boolean);
  const mineP=team==='A'?cs.a:cs.b, oppP=team==='A'?cs.b:cs.a;
  const cupInfo={team, opp, mine:mineP, theirs:oppP, needed:Math.max(0,round1(CLINCH-mineP)), decided:mb.cupFinal,
                 won:mb.cupFinal&&mineP>oppP, lost:mb.cupFinal&&mineP<oppP, tied:mb.cupTied, rec, matches};
  // money: banked vs projected, and net against the buy-in
  const m=mb.per[pid];
  const cupMoney = m.teamWon ? m.teamShare : (m.cupRefund||0);
  const projCup = (!mb.cupFinal && m.teamLeading) ? m.teamShare : 0;
  const money={rounds:m.round, overall:m.overall, overallFinal:mb.overallFinal, cup:cupMoney, cupProjected:projCup,
               banked: m.round + (mb.overallFinal?m.overall:0) + cupMoney,
               projected: m.round + m.overall + cupMoney + projCup, buyIn:PAYOUTS.buyIn};
  money.net = Math.round((money.projected-PAYOUTS.buyIn)*100)/100;
  return {p, overall, rounds, cup:cupInfo, money};
}
