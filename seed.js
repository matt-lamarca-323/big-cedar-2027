// Realistic test scores for the sandbox (?mode=test / ?e2e=1). Pure; unit-checked in test-scoring.mjs.
//
// Each hole is drawn from real amateur scoring rates for the player's course handicap
// (per-18 counts of birdies / pars / bogeys / doubles / triples, roughly Arccos/Shot Scope
// averages), tilted by the hole: harder stroke-index holes and par 3s play tougher, par 5s
// give up more birdies. A per-round "form" factor makes good and bad days. Rounds better
// than 5 under net are re-drawn, and nothing is worse than a triple.
import { chFor, holeData, COURSE_DATA } from './scoring.js?v=20261201d';

// per-18-hole counts by course handicap: [birdie+, par, bogey, double, triple]
const TABLE = [
  [-3, [3.4, 11.2, 3.0, 0.35, 0.05]],
  [ 0, [2.8, 10.5, 4.0, 0.6,  0.1 ]],
  [ 5, [1.8,  8.8, 5.8, 1.4,  0.2 ]],
  [10, [1.0,  6.8, 7.2, 2.5,  0.5 ]],
  [15, [0.6,  5.0, 7.8, 3.6,  1.0 ]],
  [20, [0.35, 3.6, 7.8, 4.8,  1.45]],
  [28, [0.15, 2.2, 7.0, 6.0,  2.65]],
];
export function rates(h){
  if(h<=TABLE[0][0]) return TABLE[0][1].map(x=>x/18);
  for(let i=1;i<TABLE.length;i++){
    const [h1,a]=TABLE[i-1], [h2,b]=TABLE[i];
    if(h<=h2){ const t=(h-h1)/(h2-h1); return a.map((x,k)=>(x+(b[k]-x)*t)/18); }
  }
  return TABLE[TABLE.length-1][1].map(x=>x/18);
}

const gauss = rnd => { let u=0,v=0; while(!u)u=rnd(); while(!v)v=rnd(); return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v); };

// One hole: returns strokes relative to par (-1..+3). Eagles are rare enough to fold into birdie.
function holeOver(base, h, nHoles, form, rnd){
  // difficulty tilt: SI 1 → +, SI n → − ; par 3 tougher, par 5 easier
  const k = ((nHoles+1)/2 - h.si)/nHoles * 0.7 + (h.par===3?0.12:h.par===5?-0.18:0) + form;
  const w = [ base[0]*Math.exp(-1.6*k), base[1]*Math.exp(-0.4*k), base[2]*Math.exp(0.5*k), base[3]*Math.exp(1.0*k), base[4]*Math.exp(1.3*k) ];
  if(h.par===5) w[0]*=1.7; if(h.par===3) w[0]*=0.7;
  let t=rnd()*w.reduce((a,b)=>a+b,0);
  for(let i=0;i<5;i++){ t-=w[i]; if(t<=0) return i-1; }
  return 3;
}

// Effective handicap used for scoring rates. Championship rounds: the real course handicap.
// Par-3 courses (played even, short): about half the index, since there's no long game.
export function seedHandicap(p, r, meta){
  const cd=COURSE_DATA[r.id];
  return cd && cd.even ? p.index*0.55 - 1 : chFor(p, r, meta);
}

export function seedCard(p, r, meta, rnd=Math.random){
  const hd=holeData(r, meta), cd=COURSE_DATA[r.id], even=!!(cd&&cd.even);
  const strokes = even ? 0 : chFor(p, r, meta);
  const base = rates(seedHandicap(p, r, meta));
  for(let tries=0; tries<50; tries++){
    const form = gauss(rnd)*0.22;                      // good day / bad day
    const sc={}; let gross=0, par=0;
    hd.forEach(h=>{ const o=holeOver(base,h,r.holes,form,rnd); sc[h.hole]=Math.max(1,h.par+o); gross+=sc[h.hole]; par+=h.par; });
    if(gross - par - strokes >= -5) return sc;         // net never better than -5
  }
  const sc={}; hd.forEach(h=>sc[h.hole]=h.par); return sc;  // fallback: all pars
}
