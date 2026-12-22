// Side games: optional bets on top of the trip pot. Everything is worked out from the
// players' own hole-by-hole cards, so the players don't have to be in the same group.
// A game: {id, type, round, players:[pid...], stake, hcp:'full'|'low'|'gross', opts:{}, input:{}}
// compute(game, r, scores, meta) -> {money:{pid:$}, done, status, lines:[...], ...per-type detail}
// `money` is always zero-sum and only counts what is already decided.
import { idx, chFor, holeData, holesOf } from './scoring.js?v=20261216c';

export const HCP_LABEL = {full:'Full strokes', low:'Off the low man', gross:'Gross (no strokes)'};

export const GAMES = {
  nassau:     {name:'Nassau',            icon:'🎯', min:2, max:4, sizes:[2,4], teams:true,
               blurb:'Three bets in one: front 9, back 9 and the full round. Match play, low score wins the hole. 1 on 1, or 2 on 2 best ball.',
               stakeLabel:'$ per bet', stake:5},
  skins:      {name:'Skins',             icon:'💰', min:2, max:8,
               blurb:'Lowest score on a hole, alone, wins the skin. Tie and the skin carries to the next hole.',
               stakeLabel:'$ per skin', stake:2},
  scotch:     {name:'Six-point Scotch',  icon:'🥃', min:4, max:4, sizes:[4], teams:true,
               blurb:'2 on 2, six points a hole: low ball 2, low team total 2, birdie 2 (or birdie 1 + prox 1). After the tee shots a team can roll to double the hole and the other can re-roll to double it again. The losing team can also press: everything doubles from that hole to the end.',
               stakeLabel:'$ per point', stake:1},
  wolf:       {name:'Wolf',              icon:'🐺', min:4, max:4, sizes:[4], order:true,
               blurb:'Wolf rotates each hole. The wolf picks a partner after the tee shots, or goes it alone for double (blind for triple).',
               stakeLabel:'$ per point', stake:1},
  vegas:      {name:'Vegas',             icon:'🎲', min:4, max:4, sizes:[4], teams:true,
               blurb:'2 on 2. Put the team’s two scores together, low one first (4 and 5 = 45). Pay the difference. A birdie flips the other team’s number.',
               stakeLabel:'$ per point', stake:0.25},
  stableford: {name:'Stableford',        icon:'⭐', min:2, max:8,
               blurb:'Points for every hole: bogey 1, par 2, birdie 3, eagle 4. Most points wins.',
               stakeLabel:'$ per point', stake:1},
};

export const DEFAULT_OPTS = {
  nassau:{pressAt:'closeout', pressTotal:true}, skins:{carry:true, mode:'each'}, scotch:{prox:false, sweep:true, dblBird:true, rolls:true, rollCap:'4', presses:true},
  wolf:{lone:2, blind:3}, vegas:{flip:true}, stableford:{mode:'each'},
};
// Nassau auto-press is on by default only for Matty L vs Jason (opposite sides); anyone else turns it on in the setup.
export const AUTO_PRESS_PAIR = ['ml','jg'];
function pressDefault(g){ if(g.type!=='nassau'||!Array.isArray(g.players)) return {};
  if(!AUTO_PRESS_PAIR.every(p=>g.players.includes(p))) return {press:false};
  const [A,B]=teamsOf(g); return {press: A.includes('ml')!==A.includes('jg') && B.includes('ml')!==B.includes('jg')}; }
export const optsOf = g => ({...(DEFAULT_OPTS[g.type]||{}), ...pressDefault(g), ...(g.opts||{})});

const r2 = n => Math.round(n*100)/100;
const has = v => v!=null && v!=='';

// Strokes for each player on each hole, by stroke index, for this game's handicap setting.
function allocate(ch, hd){
  const n=hd.length, base=Math.floor(ch/n), rem=ch-base*n, m={};
  hd.forEach(h=>{ m[h.hole]=base+(h.si<=rem?1:0); }); return m;
}
export function gameStrokes(g, r, meta){
  const hd=holeData(r,meta), chs={};
  g.players.forEach(pid=>{ chs[pid]= g.hcp==='gross' ? 0 : chFor(idx(pid),r,meta); });
  if(g.hcp==='low'){ const lo=Math.min(...Object.values(chs)); for(const k in chs) chs[k]-=lo; }
  const out={}; g.players.forEach(pid=>{ out[pid]=allocate(chs[pid],hd); });
  return {ch:chs, pops:out};
}

// Per-hole scores used by the game (net or gross) -> {pid:{hole:score}}, plus par by hole.
function gameScores(g, r, scores, meta){
  const hd=holeData(r,meta), {ch,pops}=gameStrokes(g,r,meta), sc={}, gross={};
  g.players.forEach(pid=>{ const h=holesOf(scores,r.id,pid); sc[pid]={}; gross[pid]={};
    hd.forEach(x=>{ if(has(h[x.hole])){ gross[pid][x.hole]=+h[x.hole]; sc[pid][x.hole]=(+h[x.hole])-(pops[pid][x.hole]||0); } }); });
  const par={}; hd.forEach(x=>par[x.hole]=x.par);
  return {hd, sc, gross, par, ch, pops};
}
const allIn = (sc,pids,h) => pids.every(p=>sc[p][h]!=null);
const zero = pids => Object.fromEntries(pids.map(p=>[p,0]));
const fnm = pid => idx(pid).name;
const sideName = ids => ids.map(fnm).join(' & ');
const initials = pid => idx(pid).name.split(' ').map(w=>w[0]).join('').slice(0,2).toUpperCase();
const shortSide = ids => ids.length>1 ? ids.map(initials).join('/') : fnm(ids[0]);   // 2 on 2: ML/JW

export function teamsOf(g){ return g.players.length===4 ? [g.players.slice(0,2), g.players.slice(2,4)] : [[g.players[0]],[g.players[1]]]; }

// ---------------- Nassau ----------------
// Nassau stakes can differ per bet, e.g. 10/10/20. A press is worth the bet it presses.
export function nassauStakes(g){ const o=g.opts||{}, d=+g.stake||0, v=x=>(x!=null&&x!==''&&+x>=0)?+x:d;
  return {front:v(o.front), back:v(o.back), total:v(o.total)}; }
function nassau(g, r, S){
  const st=nassauStakes(g), o=optsOf(g), [A,B]=teamsOf(g), money=zero(g.players), N=r.holes, half=Math.min(9,Math.ceil(N/2));
  const best = (ids,h) => Math.min(...ids.map(p=>S.sc[p][h]));
  const holeWin = {};                                            // +1 A, -1 B, 0 halve
  for(let h=1;h<=N;h++) if(allIn(S.sc,g.players,h)){ const a=best(A,h), b=best(B,h); holeWin[h]=a<b?1:b<a?-1:0; }
  const segs=[{key:'front',label:`Front (1–${half})`,s:1,e:half,press:true},
              {key:'back', label:`Back (${half+1}–${N})`,s:half+1,e:N,press:true},
              {key:'total',label:`Overall (1–${N})`,s:1,e:N,press:!!o.pressTotal}];
  const bets=[];
  segs.forEach(sg=>{
    const list=[{s:sg.s, label:sg.label, press:false}];
    for(let k=0;k<list.length;k++){                               // walk each bet; presses append to the list
      const b=list[k]; let up=0, played=0, spawned=false, last=b.s-1;
      for(let h=b.s;h<=sg.e;h++){ if(holeWin[h]==null) break; up+=holeWin[h]; played++; last=h;
        const trig = o.pressAt==='two' ? Math.abs(up)>=2 : Math.abs(up) > sg.e-h;   // default: closed out (down more than holes left)
        if(o.press && sg.press && !spawned && k===0 && trig && h<sg.e){          // one press per bet: front, back, overall
          list.push({s:h+1, label:`${sg.key==='total'?'Overall press':'Press'} from ${h+1}`, press:true}); spawned=true; }
        if(Math.abs(up) > sg.e-h) break; }                         // closed out
      const len=sg.e-b.s+1, rem=len-played, decided=Math.abs(up)>rem, final=rem===0||decided;
      Object.assign(b,{up, played, rem, final, seg:sg.key});
    }
    bets.push(...list);
  });
  bets.forEach(b=>{ b.status = b.played===0 ? 'not started'
      : b.final ? (b.up===0 ? 'halved' : `${sideName(b.up>0?A:B)} won ${Math.abs(b.up)>b.rem&&b.rem>0?`${Math.abs(b.up)}&${b.rem}`:`${Math.abs(b.up)} up`}`)
      : (b.up===0 ? `all square thru ${b.played}` : `${sideName(b.up>0?A:B)} ${Math.abs(b.up)} up thru ${b.played}`);
    if(b.final && b.up!==0){ const w=b.up>0?A:B, l=b.up>0?B:A; const amt=st[b.seg]; b.amt=amt; w.forEach(p=>money[p]+=amt); l.forEach(p=>money[p]-=amt); } else b.amt=st[b.seg]; });
  const done=bets.every(b=>b.final);
  const lead=bets.filter(b=>!b.press).map(b=>`${b.seg==='front'?'F':b.seg==='back'?'B':'18'}: ${b.played?(b.up===0?'AS':`${shortSide(b.up>0?A:B)} ${Math.abs(b.up)}`):'–'}`).join(' · ');
  return {money, done, bets, sides:[A,B], status:lead, holeWin};
}

// ---------------- Skins ----------------
function skins(g, r, S){
  const o=optsOf(g), P=g.players, money=zero(P), holes=[]; let carry=1, stopped=false, won={};
  P.forEach(p=>won[p]=0);
  for(let h=1;h<=r.holes;h++){
    if(stopped || !allIn(S.sc,P,h)){ stopped=true; holes.push({hole:h, pending:true, worth:carry}); continue; }
    const lo=Math.min(...P.map(p=>S.sc[p][h])), w=P.filter(p=>S.sc[p][h]===lo);
    if(w.length===1){ holes.push({hole:h, winner:w[0], worth:carry, score:lo}); won[w[0]]+=carry; carry=1; }
    else { holes.push({hole:h, tie:w, worth:carry}); carry = o.carry ? carry+1 : 1; }
  }
  const total=Object.values(won).reduce((a,b)=>a+b,0), n=P.length;
  if(o.mode==='pot'){                                             // everyone puts in the stake; pot split by skins won
    const pot=g.stake*n;
    P.forEach(p=>{ money[p] = total ? r2(pot*won[p]/total - g.stake) : 0; });
  } else {                                                        // every other player pays the winner the stake per skin
    P.forEach(p=>{ money[p] = r2(g.stake*(won[p]*n - total)); });
  }
  const done=!stopped, left=done && carry>1 && o.carry ? carry-1 : 0;
  const status = total ? P.filter(p=>won[p]).sort((a,b)=>won[b]-won[a]).map(p=>`${fnm(p)} ${won[p]}`).join(' · ') : 'no skins yet';
  return {money, done, holes, won, total, carryLeft:left, status: status + (carry>1&&!done?` · ${carry} riding`:'')};
}

// ---------------- Six-point Scotch ----------------
// Categories each hole: low ball 2, low team total 2, birdie 2 (or birdie 1 + prox 1). A tied category splits 1-1.
// Nobody birdies, or both teams do -> no birdie points. Umbrella: one team wins every category -> the hole doubles.
// Bonus when one team wins every point: an eagle -> x3, else both partners birdie -> x2 (on top of umbrella and presses).
// Roll / re-roll: called after the tee shots, automatic, doubles that hole only (x2, x4; more with no cap). input.roll[h].
// Press: the losing team doubles every hole from there to the end of the round; presses stack, 2 per nine max. input.press[h] = 1.
export const SCOTCH_CATS = [['low','Low ball'],['total','Low total'],['bird','Birdie'],['prox','Prox']];
export function rollCalls(g, h){ return Math.max(0, Math.floor(+((g.input&&g.input.roll&&g.input.roll[h])||0))); }
export function rollLevel(g, h){ const o=optsOf(g); if(!o.rolls) return 0;      // this hole only
  const n=rollCalls(g,h); return o.rollCap==='none' ? Math.min(n,6) : Math.min(n,2); }
export function pressCalled(g, h){ return !!(g.input&&g.input.press&&+g.input.press[h]); }
export const PRESS_MAX = 2;                                                         // per nine
export function pressesInNine(g, h){ const s=h<=9?1:10; let n=0; for(let k=s;k<=h;k++) if(pressCalled(g,k)) n++; return n; }
export function pressLevel(g, h){ if(!optsOf(g).presses) return 0;               // presses in force on hole h
  const f=pressesInNine(g, Math.min(h,9)), b=h>9?pressesInNine(g,h):0;
  return Math.min(f,PRESS_MAX)+Math.min(b,PRESS_MAX); }                          // 2 per nine, each runs to the end
function scotch(g, r, S){
  const o=optsOf(g), [A,B]=teamsOf(g), money=zero(g.players), holes=[]; let a=0,b=0;
  const prox=(g.input&&g.input.prox)||{}, base={low:2,total:2,bird:o.prox?1:2,prox:1};
  const cats=SCOTCH_CATS.map(c=>c[0]).filter(k=>k!=='prox'||o.prox);
  for(let h=1;h<=r.holes;h++){
    const lvl=rollLevel(g,h), prs=pressLevel(g,h), mult=2**(lvl+prs);
    if(!allIn(S.sc,g.players,h)){ holes.push({hole:h, pending:true, roll:lvl, press:prs, mult}); continue; }
    const sa=A.map(p=>S.sc[p][h]), sb=B.map(p=>S.sc[p][h]), par=S.par[h], la=Math.min(...sa), lb=Math.min(...sb);
    const who = {
      low:   la<lb?'A':lb<la?'B':'tie',
      total: (sa[0]+sa[1])<(sb[0]+sb[1])?'A':(sb[0]+sb[1])<(sa[0]+sa[1])?'B':'tie',
      bird:  (()=>{ const ba=sa.some(x=>x<par), bb=sb.some(x=>x<par); return ba&&!bb?'A':bb&&!ba?'B':ba&&bb?'tie':'none'; })(),
      prox:  prox[h]==='A'?'A':prox[h]==='B'?'B':'none',
    };
    let pa=0,pb=0; const cell={};
    cats.forEach(k=>{ const w=who[k], v=base[k];
      if(w==='A'){ pa+=v; cell[k]={w, pts:v}; } else if(w==='B'){ pb+=v; cell[k]={w, pts:v}; }
      else if(w==='tie' && k==='bird') cell[k]={none:true, both:true};             // both teams birdie: cancels
      else if(w==='tie'){ pa+=v/2; pb+=v/2; cell[k]={split:true, pts:v/2}; }
      else cell[k]={none:true}; });
    const won=cats.map(k=>cell[k].w), sw = won.every(w=>w==='A') ? 'A' : won.every(w=>w==='B') ? 'B' : null, sweep = o.sweep && !!sw;
    // bonus for the team that wins every point: an eagle x3, or both partners birdie x2 (the bigger one, not both)
    const ts = sw ? (sw==='A'?sa:sb) : [], eagle = !!sw && o.dblBird && ts.some(x=>x<=par-2), dbl = !eagle && !!sw && o.dblBird && ts.every(x=>x<par);
    const bonus = eagle ? 3 : dbl ? 2 : 1, raw=[pa,pb];
    if(sweep){ pa*=2; pb*=2; }
    pa*=bonus; pb*=bonus;
    pa*=mult; pb*=mult;
    a+=pa; b+=pb; holes.push({hole:h, a:pa, b:pb, raw, sweep, dbl, eagle, bonus, roll:lvl, press:prs, mult, prox:who.prox==='none'?null:who.prox, cats:cell});
  }
  const diff=a-b; A.forEach(p=>money[p]=r2(diff*g.stake)); B.forEach(p=>money[p]=r2(-diff*g.stake));
  const done=holes.every(x=>!x.pending);
  return {money, done, holes, sides:[A,B], pts:[a,b], cats, status:`${shortSide(A)} ${a} – ${b} ${shortSide(B)}`};
}

// ---------------- Wolf ----------------
export const wolfOf = (g,h) => g.players[(h-1)%g.players.length];
function wolf(g, r, S){
  const o=optsOf(g), P=g.players, pts=zero(P), holes=[], pick=(g.input&&g.input.wolf)||{};
  for(let h=1;h<=r.holes;h++){
    const w=wolfOf(g,h), c=pick[h];
    const okPick = c==='lone'||c==='blind'||(P.includes(c)&&c!==w);
    if(!has(c) || !okPick || !allIn(S.sc,P,h)){ holes.push({hole:h, wolf:w, choice:c||null, pending:true}); continue; }
    const best=ids=>Math.min(...ids.map(p=>S.sc[p][h]));
    let side, others, mult=1;
    if(c==='lone'||c==='blind'){ side=[w]; others=P.filter(p=>p!==w); mult = c==='blind' ? +o.blind : +o.lone; }
    else { side=[w,c]; others=P.filter(p=>p!==w&&p!==c); }
    const s=best(side), t=best(others), res = s<t?1:t<s?-1:0;
    if(res){ const win=res>0?side:others, lose=res>0?others:side;
      if(side.length===1){ const each=mult; if(res>0){ pts[w]+=each*3; others.forEach(p=>pts[p]-=each); } else { pts[w]-=each*3; others.forEach(p=>pts[p]+=each); } }
      else { win.forEach(p=>pts[p]+=1); lose.forEach(p=>pts[p]-=1); } }
    holes.push({hole:h, wolf:w, choice:c, side, res, mult});
  }
  const money={}; P.forEach(p=>money[p]=r2(pts[p]*g.stake));
  const done=holes.every(x=>!x.pending);
  return {money, done, holes, pts, status:P.map(p=>`${fnm(p)} ${pts[p]>0?'+':''}${pts[p]}`).join(' · ')};
}

// ---------------- Vegas ----------------
export function vegasNum(x, y, flip){
  const lo=Math.min(x,y), hi=Math.max(x,y), [f,s] = flip ? [hi,lo] : [lo,hi];
  return +(`${f}${s}`);
}
function vegas(g, r, S){
  const o=optsOf(g), [A,B]=teamsOf(g), money=zero(g.players), holes=[]; let net=0;
  for(let h=1;h<=r.holes;h++){
    if(!allIn(S.sc,g.players,h)){ holes.push({hole:h, pending:true}); continue; }
    const par=S.par[h], sa=A.map(p=>Math.max(1,S.sc[p][h])), sb=B.map(p=>Math.max(1,S.sc[p][h]));
    const ba=o.flip && sa.some(x=>x<par), bb=o.flip && sb.some(x=>x<par);
    const na=vegasNum(sa[0],sa[1], bb&&!ba), nb=vegasNum(sb[0],sb[1], ba&&!bb);
    net += nb-na; holes.push({hole:h, a:na, b:nb});
  }
  A.forEach(p=>money[p]=r2(net*g.stake)); B.forEach(p=>money[p]=r2(-net*g.stake));
  const done=holes.every(x=>!x.pending);
  return {money, done, holes, sides:[A,B], diff:net,
    status: net===0 ? 'all square' : `${shortSide(net>0?A:B)} up ${Math.abs(net)}`};
}

// ---------------- Stableford ----------------
export const stablefordPts = (score, par) => Math.max(0, 2 + par - score);
function stableford(g, r, S){
  const o=optsOf(g), P=g.players, pts=zero(P), thru=zero(P), money=zero(P);
  P.forEach(p=>{ for(let h=1;h<=r.holes;h++) if(S.sc[p][h]!=null){ pts[p]+=stablefordPts(S.sc[p][h],S.par[h]); thru[p]++; } });
  const done=P.every(p=>thru[p]===r.holes), n=P.length, tot=P.reduce((a,p)=>a+pts[p],0);
  if(o.mode==='pot'){
    if(done){ const hi=Math.max(...P.map(p=>pts[p])), w=P.filter(p=>pts[p]===hi);
      P.forEach(p=>money[p]=r2((w.includes(p)?g.stake*n/w.length:0)-g.stake)); }
  } else if(done) P.forEach(p=>money[p]=r2(g.stake*(pts[p]*n-tot)));
  return {money, done, pts, thru,
    status:[...P].sort((a,b)=>pts[b]-pts[a]).map(p=>`${fnm(p)} ${pts[p]}${thru[p]<r.holes?` (${thru[p]})`:''}`).join(' · ')};
}

const IMPL={nassau, skins, scotch, wolf, vegas, stableford};
export function computeGame(g, r, scores, meta){
  const S=gameScores(g,r,scores,meta), res=IMPL[g.type](g,r,S);
  res.ch=S.ch; res.pops=S.pops; return res;
}

// Who can play: size rules per game.
export function sizeOk(type, n){ const G=GAMES[type]; return G.sizes ? G.sizes.includes(n) : (n>=G.min && n<=G.max); }

// Totals across games -> {pid:$} and the fewest payments to settle.
export function sideTotals(results){
  const t={}; results.forEach(x=>{ for(const p in x.money){ t[p]=r2((t[p]||0)+x.money[p]); } }); return t;
}
export function settlePayments(totals){
  const cred=Object.entries(totals).filter(([,v])=>v>0.004).map(([p,v])=>({p,left:v})).sort((a,b)=>b.left-a.left);
  const debt=Object.entries(totals).filter(([,v])=>v<-0.004).map(([p,v])=>({p,left:-v})).sort((a,b)=>b.left-a.left);
  const pays=[]; let i=0,j=0;
  while(i<debt.length&&j<cred.length){ const amt=r2(Math.min(debt[i].left,cred[j].left));
    if(amt>0.004) pays.push({from:debt[i].p,to:cred[j].p,amt});
    debt[i].left=r2(debt[i].left-amt); cred[j].left=r2(cred[j].left-amt);
    if(debt[i].left<=0.004) i++; if(cred[j].left<=0.004) j++; }
  return pays;
}
