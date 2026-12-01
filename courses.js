// Big Cedar 2027 — real scorecard data (pulled from published cards).
// Par & stroke index are tee-independent. Yardages are from the tee noted in
// `ydsTee` (every tee's hole yards are in TEE_YDS below). Handicaps default to the WHITE tee (defTee) for the championship
// courses; the two par-3 courses play EVEN (even:true → course handicap 0).
// All of this is overridable in the Setup tab.
const MT = [ // Mountain Top (13-hole par 3, back tees) — played even
  {par:3,yds:105},{par:3,yds:221},{par:3,yds:151},{par:3,yds:82},{par:3,yds:110},{par:3,yds:119},{par:3,yds:123},
  {par:3,yds:196},{par:3,yds:140},{par:3,yds:195},{par:3,yds:200},{par:3,yds:175},{par:3,yds:95},
];
export const COURSE_DATA = {
  r1:{par:72, even:false, defTee:{name:'White',rating:69.4,slope:119}, ydsTee:'Tiger', holes:[
    {par:4,si:3,yds:483},{par:3,si:7,yds:267},{par:4,si:17,yds:334},{par:5,si:11,yds:544},{par:3,si:9,yds:188},
    {par:4,si:13,yds:444},{par:4,si:15,yds:368},{par:5,si:5,yds:567},{par:4,si:1,yds:429},
    {par:3,si:16,yds:183},{par:4,si:12,yds:429},{par:4,si:18,yds:341},{par:5,si:2,yds:653},{par:4,si:10,yds:421},
    {par:4,si:4,yds:456},{par:3,si:14,yds:224},{par:4,si:8,yds:487},{par:5,si:6,yds:552} ]},
  r2:{par:39, even:true, defTee:null, ydsTee:'Back', holes:MT},
  r3:{par:71, even:false, defTee:{name:'White',rating:68.6,slope:118}, ydsTee:'Gold', holes:[
    {par:5,si:8,yds:495},{par:3,si:18,yds:157},{par:4,si:14,yds:322},{par:4,si:2,yds:433},{par:4,si:10,yds:306},
    {par:3,si:12,yds:186},{par:5,si:6,yds:513},{par:3,si:16,yds:153},{par:5,si:4,yds:549},
    {par:4,si:13,yds:399},{par:5,si:9,yds:516},{par:3,si:11,yds:213},{par:4,si:3,yds:462},{par:4,si:5,yds:440},
    {par:4,si:15,yds:379},{par:4,si:1,yds:428},{par:3,si:17,yds:134},{par:4,si:7,yds:425} ]},
  r4:{par:39, even:true, defTee:null, ydsTee:'Back', holes:MT},
  r5:{par:54, even:true, defTee:null, ydsTee:'Back', holes:[ // Cliffhangers (18-hole par 3) — played even
    {par:3,yds:65},{par:3,yds:83},{par:3,yds:115},{par:3,yds:157},{par:3,yds:77},{par:3,yds:94},{par:3,yds:97},
    {par:3,yds:117},{par:3,yds:116},{par:3,yds:102},{par:3,yds:72},{par:3,yds:142},{par:3,yds:136},{par:3,yds:155},
    {par:3,yds:125},{par:3,yds:90},{par:3,yds:91},{par:3,yds:76} ]},
  r6:{par:71, even:false, defTee:{name:'White',rating:68.1,slope:126}, ydsTee:'Buffalo', holes:[
    {par:5,si:5,yds:578},{par:4,si:1,yds:471},{par:4,si:9,yds:405},{par:3,si:17,yds:195},{par:4,si:7,yds:449},
    {par:4,si:13,yds:353},{par:3,si:11,yds:245},{par:5,si:3,yds:524},{par:3,si:15,yds:198},
    {par:4,si:12,yds:377},{par:3,si:18,yds:158},{par:4,si:4,yds:477},{par:4,si:8,yds:462},{par:5,si:2,yds:615},
    {par:4,si:14,yds:366},{par:4,si:10,yds:425},{par:3,si:16,yds:165},{par:5,si:6,yds:573} ]},
};
// Tee options for the championship courses (name, yards, rating, slope) — Setup reference.
export const TEES = {
  r1:[['Tiger',7370,75.6,132],['Gold',6876,73.2,125],['White',6133,69.4,119],['Red',4957,64.0,102]],
  r3:[['Ozarks',7036,73.9,131],['Gold',6510,71.3,126],['White',5903,68.6,118],['Red',5025,64.6,112]],
  r6:[['Buffalo',7036,74.0,134],['Blue',6616,72.0,132],['White',5881,68.1,126],['Red',5004,64.2,113]],
};
// Hole-by-hole yards for every tee (GolfPass scorecards, Dec 2026; each row sums to the
// card total above). GolfPass labels Payne's 6,876 and Ozarks 6,510 rows "Blue" — same tee as Gold.
export const TEE_YDS = {
  r1:{ Tiger:[483,267,334,544,188,444,368,567,429,183,429,341,653,421,456,224,487,552],
       Gold: [452,237,304,521,169,433,350,545,405,161,405,322,566,396,418,204,458,530],
       White:[393,197,278,484,142,405,315,455,372,140,374,282,493,353,376,171,424,479],
       Red:  [319,126,221,378,119,300,254,394,269, 99,342,237,448,300,318,101,350,382] },
  r3:{ Ozarks:[517,167,345,446,352,216,543,178,597,469,531,254,480,450,407,481,144,459],
       Gold:  [495,157,322,433,306,186,513,153,549,399,516,213,462,440,379,428,134,425],
       White: [449,129,286,388,248,166,442,134,516,391,501,175,442,410,331,380,114,401],
       Red:   [414,100,267,337,161,134,378, 87,453,369,422,133,330,388,275,326, 91,360] },
  r6:{ Buffalo:[578,471,405,195,449,353,245,524,198,377,158,477,462,615,366,425,165,573],
       Blue:   [547,458,385,177,418,328,224,505,179,356,148,454,435,576,348,379,151,548],
       White:  [497,390,333,139,369,294,195,456,143,318,122,418,401,537,309,326,124,510],
       Red:    [460,276,300,132,296,280,170,378,126,281,110,325,273,500,268,270,108,451] },
};
// A player picks one tee LEVEL; each championship course maps it to a real tee's
// rating/slope so each person's course handicap comes from the tee they play.
export const TEE_LEVELS = ['Back','White','Forward'];
export const LEVEL_TEE = {
  r1:{ Back:{name:'Gold',rating:73.2,slope:125},   White:{name:'White',rating:69.4,slope:119}, Forward:{name:'Red',rating:64.0,slope:102} },
  r3:{ Back:{name:'Ozarks',rating:73.9,slope:131}, White:{name:'White',rating:68.6,slope:118}, Forward:{name:'Red',rating:64.6,slope:112} },
  r6:{ Back:{name:'Buffalo',rating:74.0,slope:134},White:{name:'White',rating:68.1,slope:126}, Forward:{name:'Red',rating:64.2,slope:113} },
};
