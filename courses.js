// Big Cedar 2027 — real scorecard data (pulled from published cards).
// Par & stroke index are tee-independent. Yardages are from the tee noted in
// `ydsTee` (every tee's own hole yards are in TEE_SETS below). Handicaps default to the WHITE tee (defTee) for the championship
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
  r3:{par:71, even:false, defTee:{name:'White',rating:68.5,slope:120}, ydsTee:'Gold', holes:[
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
// Every men's tee on the three championship courses, back to front: name, rating/slope, and
// hole-by-hole yards (theGrint, Dec 2026; each row sums to the card total). Combo tees
// (Blue/White, White/Red) mix two tee boxes and carry their own rating/slope.
const T=(name,rating,slope,yds)=>({name,rating,slope,yds,total:yds.reduce((a,b)=>a+b,0)});
export const TEE_SETS = {
  r1:[ T('Tiger',     75.6,132,[483,267,334,544,188,444,368,567,429,183,429,341,653,421,456,224,487,552]),
       T('Blue',      73.2,125,[452,237,304,521,169,433,350,545,405,161,405,322,566,396,418,204,458,530]),
       T('Blue/White',71.3,125,[393,197,304,484,142,405,350,545,405,161,374,322,493,353,418,171,458,530]),
       T('White',     69.4,119,[393,197,278,484,142,405,315,455,372,140,374,282,493,353,376,171,424,479]),
       T('White/Red', 66.2,111,[319,126,278,378,119,300,254,455,372,140,342,282,448,353,318,101,350,479]),
       T('Red',       64.0,102,[319,126,221,378,119,300,254,394,269, 99,342,237,448,300,318,101,350,382]) ],
  r3:[ T('Ozarks',    74.1,135,[517,167,345,446,352,216,543,178,597,469,531,254,480,450,407,481,144,459]),
       T('Blue',      71.7,128,[495,157,322,433,306,186,513,153,549,399,516,213,462,440,379,428,134,425]),
       T('Blue/White',70.2,128,[495,129,322,388,306,166,513,153,516,391,516,175,442,410,379,428,134,401]),
       T('White',     68.5,120,[449,129,286,388,248,166,442,134,516,391,501,175,442,410,331,380,114,401]),
       T('White/Red', 66.3,116,[449,129,286,337,248,166,378,134,453,369,422,133,330,388,331,380,114,360]),
       T('Red',       64.4,114,[414,100,267,337,161,134,378, 87,453,369,422,133,330,388,275,326, 91,360]) ],
  r6:[ T('Buffalo',   74.0,134,[578,471,405,195,449,353,245,524,198,377,158,477,462,615,366,425,165,573]),
       T('Blue',      72.0,132,[547,458,385,177,418,328,224,505,179,356,148,454,435,576,348,379,151,548]),
       T('Blue/White',69.6,131,[547,390,385,139,369,328,195,456,179,356,148,418,401,537,348,326,151,510]),
       T('White',     68.1,126,[497,390,333,139,369,294,195,456,143,318,122,418,401,537,309,326,124,510]),
       T('White/Red', 66.2,122,[497,390,333,132,296,280,170,378,143,318,122,325,273,500,309,326,124,451]),
       T('Red',       64.2,113,[460,276,300,132,296,280,170,378,126,281,110,325,273,500,268,270,108,451]) ],
};
export const DEFAULT_TEE = 'White';
// Saved choices from the old 3-level picker (Back / White / Forward) and the old "Gold" name.
export const LEGACY_TEE = {
  r1:{Back:'Blue', Forward:'Red', Gold:'Blue'},
  r3:{Back:'Ozarks', Forward:'Red', Gold:'Blue'},
  r6:{Back:'Buffalo', Forward:'Red'},
};
