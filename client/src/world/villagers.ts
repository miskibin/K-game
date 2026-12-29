import type { Skin } from '../skins.ts';
import { Geo } from './geo.ts';

// Rings in the horizontal plane. The front is at angle zero. A bent brim,
// a band and its crown share their actual edge, even when the head turns.
type Row = number[][];
function loop(n: number, at: (angle: number) => number[]): Row {
  return Array.from({ length: n }, (_, i) => at(i * 2 * Math.PI / n));
}
function join(g: Geo, a: Row, b: Row, color: string, light = 1) {
  for (let i = 0; i < a.length; i++) {
    const j = (i + 1) % a.length;
    g.quad(a[i], a[j], b[j], b[i], color, light * (1 + .045 * Math.cos(i * 2.4)));
  }
}

function straw(g: Geo, s: Skin) {
  const rim = (r: number, y: number) => loop(18, a => {
    const curl = .055 * Math.sin(2*a + .45) - .03 * Math.cos(a) + .023 * Math.sin(3*a);
    return [r * Math.sin(a), y + curl * (r - .35) * 2, r * Math.cos(a) * .96 - .032];
  });
  const edge = rim(.75, .628), lip = rim(.759, .68), reed = rim(.71, .682);
  join(g, rim(.3, .61), edge, '#a76d37');
  join(g, edge, lip, '#b07d3f');
  join(g, lip, reed, '#f2d18a');
  join(g, reed, rim(.365, .69), '#dfb460');
  // Shallow dent on top, a broad ribbon and a tucked wheat ear.
  const bowl = (r: number, y: number) => loop(14, a => [Math.sin(a)*r, y, Math.cos(a)*r - .032]);
  const top = bowl(.266, .995), band = bowl(.388, .789);
  join(g, bowl(.402, .64), band, s.main);
  join(g, band, bowl(.356, .9), '#cb9b55');
  join(g, bowl(.356, .9), top, '#edc67c');
  join(g, top, bowl(.001, .929), '#bd8444');
  g.loft([[.26,.68,.26,.024],[.37,.81,.19,.044],[.416,.94,.13,.01]], 5, s.trim);
}

function felt(g: Geo, s: Skin) {
  // A soft cap with its weight on one side and a rolled edge.
  const cap = (x: number, y: number, r: number) => loop(14, a =>
    [x + r*Math.sin(a), y + .09*r*Math.sin(a+.6), -.035 + r*Math.cos(a)]);
  const fold = cap(0,.565,.413), welt = cap(0,.676,.424), base = cap(0,.702,.38);
  join(g, cap(0,.53,.32), fold, s.dark);
  join(g, fold, welt, s.main, 1.16);
  join(g, welt, base, s.main);
  const mid = cap(-.054,.862,.398), end = cap(-.157,1.027,.255);
  join(g, base, mid, s.dark, 1.22);
  join(g, mid, end, s.main, .82);
  join(g, end, cap(-.19,1.097,.001), s.main);
  g.ball(.057, s.trim, .242,.627,.313);
}

function kerchief(g: Geo, s: Skin, hair: string) {
  // Curved opening edged in braid. The cloth continues around the nape.
  const row = (width: number, height: number, z: number, depth: number) =>
    loop(18, a => [width*Math.sin(a), .35 + height*Math.cos(a), z + depth*Math.cos(a) + .018*Math.cos(3*a)]);
  const hem = row(.322,.343,.215,.11), fold = row(.381,.417,.108,.087);
  join(g, row(.264,.278,.192,.119), hem, s.trim);
  join(g, hem, fold, s.main, 1.12);
  // Side pleats converge at the knot, leaving a smooth panel on top.
  const back = row(.384,.478,-.105,.056);
  for (const [i,p] of back.entries()) {
    if (p[1] < .6) p[0] *= i%2 ? 1.063 : .966;
  }
  join(g, fold, back, s.main);
  join(g, back, row(.272,.356,-.344,.02), s.main, .92);
  join(g, row(.272,.356,-.344,.02), row(.002,.003,-.44,0), s.main, .84);
  // A knot and the ends of the cloth rest behind the collar.
  g.ball(.095, s.dark, 0,.092,-.356);
  for (const k of [-1,1]) {
    g.loft([[0,.12,-.34,.04],[k*.09,-.02,-.354,.081,.035],[k*.15,-.2,-.396,.022]],5,s.main);
  }
  g.loft([[.09,.615,.262,.064],[-.07,.59,.266,.058],[-.236,.49,.185,.021]],5,hair);
}

function waves(g: Geo, s: Skin, hair: string, youth: boolean) {
  // Shape the hairline around the ears, leaving the forehead clear.
  const line = loop(16, a => {
    const front = Math.max(0, Math.cos(a));
    const r = .314 - front*.085;
    return [Math.sin(a)*r, .175 + .38*front + .04*Math.sin(5*a), Math.cos(a)*r - .052];
  });
  const roots = loop(16, a => [.36*Math.sin(a), .45 + .125*Math.cos(a), .353*Math.cos(a) - .043]);
  join(g, line, roots, hair, .68);
  const crown = loop(16, a => [.336*Math.sin(a), .652, .341*Math.cos(a) - .035]);
  join(g, roots, crown, hair);
  if (!youth) return;
  // Swept copper locks, wider at the temples and narrowing on the left.
  const ribbon = (y:number) => loop(16, a => [.365*Math.sin(a), y+.014*Math.sin(a+.7), .365*Math.cos(a)-.033]);
  join(g,ribbon(.526),ribbon(.626),s.main);
  const fringe = loop(24,a=>[.33*Math.sin(a),.61,.337*Math.cos(a)-.026]);
  const roll = loop(24, a => {
    const r = .416 + .025*Math.sin(5*a);
    return [Math.sin(a)*r, .706 + .035*Math.cos(4*a), Math.cos(a)*r - .023];
  });
  const crest = loop(24, a => [-.062+.359*Math.sin(a), .852 + .031*Math.sin(3*a), .323*Math.cos(a)]);
  join(g, fringe, roll, hair, .76);
  join(g, roll, crest, hair, 1.07);
  join(g, crest, loop(24, a => [-.104+.001*Math.sin(a),.985,.013+.001*Math.cos(a)]), '#d87332');
  // Smooth tapered strands swept across the brow.
  for(const [x, y, z] of [[-.236,.6,.293],[-.054,.633,.374],[.122,.673,.34]]) {
    g.loft([[x+.061,.855,z-.153,.083],[x+.033,.813,z-.018,.116,.087],[x-.027,y+.079,z+.019,.093,.069],[x-.114,y,z-.015,.018]],7,hair,undefined,.025);
  }
}

/** Faces without boxes floating above the cheeks. Patches follow the cheek slope. */
export function features(g: Geo, skin: string, hair: string, masked=false) {
  const neck = g.pos.length;
  g.loft([[0,-.116,0,.174],[0,.16,0,.178]],8,'#bf8361');
  const chin = g.pos[neck+1] + .116;
  const start = g.pos.length;
  g.loft([[0,.032,.069,.104,.126],[0,.103,.057,.216,.224],[0,.235,.021,.291,.309],
    [0,.406,0,.315,.338],[0,.54,-.007,.304,.305],[0,.694,-.023,.196,.181]],14,skin,undefined,.018);
  // Blush sits under the eyes. Tint the existing vertices so it stays
  // attached to the curved cheeks and fades away under the chin.
  for (let i=start; i<g.pos.length; i+=3) {
    const x = Math.abs(g.pos[i]), y = g.pos[i+1] - chin, z = g.pos[i+2];
    const flush = Math.max(0, 1 - Math.abs(y-.247)*6 - Math.abs(x-.16)*4) * Math.max(0,z*4);
    g.col[i] *= 1 + .21*flush;
    g.col[i+1] *= 1 - .34*flush;
    g.col[i+2] *= 1 - .16*flush;
  }
  g.loft([[0,.412,.306,.027],[0,.319,.365,.044,.036],[0,.273,.352,.055,.034],[0,.252,.308,.023]],6,skin);
  for (const k of [-1,1]) {
    g.ball(.074, skin, k*.297,.338,.037,0,1.33);
    const patch = (x: number, y: number, z: number, w: number, h: number, color: string, tilt = 0) => {
      const corners = loop(h > .04 ? 10 : 6,a => {
        const u = w*Math.cos(a);
        return [k*x+u, y + h*Math.sin(a) + k*tilt*u, z - k*u*.447];
      });
      for(let j=1;j<corners.length-1;j++) g.tri(corners[0], corners[j], corners[j+1], color);
    };
    if(masked){
      const mask = [[0,.354],[.121,.324],[.211,.269],[.286,.166],[.318,.067]];
      for(let j=1;j<mask.length;j++){
        const point=(i:number,side:number)=>[k*mask[i][0],.393+side*(i<3?.075:.044),mask[i][1]];
        g.quad(point(j-1,-1),point(j,-1),point(j,1),point(j-1,1),'#271d2d');
      }
    }
    const lift=masked?.02:0;
    patch(.124,.394,.314+lift,.063,.050,'#f3e3ce');
    patch(.118,.396,.324+lift,.042,.044,'#39231e');
    patch(.108,.412,.331+lift,.012,.013,'#fffdeb');
    patch(.13,.485,.305,.072,.016,hair,-.1);
  }
  const mouth = (y: number) => [-1,0,1].map(k => [k*.086,y+Math.abs(k)*.018,.318-Math.abs(k)*.014]);
  const a = mouth(.158), b = mouth(.18);
  for (const i of [0,1]) g.quad(a[i],a[i+1],b[i+1],b[i],'#924835');
}

export function villagerHead(g: Geo, s: Skin, v: number, skin: string, hair: string) {
  const face = g.pos.length;
  features(g,skin,hair);
  // A soft trace of the brim even when shadow maps are disabled. Keep
  // the cheeks warm and the forehead tucked under the hat.
  if (v === 0) {
    const base = g.pos[face+1] + .116;
    for (let i = face; i < g.pos.length; i += 3) {
      const shade = Math.min(1, Math.max(0, (g.pos[i+1] - base - .32) / .23));
      g.col[i] *= 1 - .25 * shade;
      g.col[i+1] *= 1 - .33 * shade;
      g.col[i+2] *= 1 - .37 * shade;
    }
  }
  if (v === 1) return kerchief(g,s,hair);
  waves(g,s,hair,v===3);
  if (v === 3) return;
  if (v === 2) {
    felt(g,s);
    for(const k of [-1,1]) g.loft([[0,.209,.344,.038],[k*.113,.183,.344,.055],[k*.197,.174,.296,.038],[k*.243,.216,.252,.009]],6,hair);
    g.loft([[0,.109,.239,.088,.054],[0,-.023,.211,.045,.04]],6,'#a69886');
  } else {
    straw(g,s);
    g.loft([[0,.191,.157,.227,.144],[0,.118,.165,.218,.173],[0,.012,.16,.159,.143],[0,-.027,.149,.063,.072]],9,'#865530');
    for (const k of [-1,1]) g.loft([[0,.228,.319,.035],[k*.114,.201,.304,.047],[k*.19,.173,.247,.015]],5,hair);
  }
}

const waistSize = [.461,.379,.442,.384];
const row = (y: number, x: number, z: number, fold = 0) => loop(16, a => {
  const r = 1 + fold*Math.cos(8*a);
  return [x*r*Math.sin(a), y, z*r*Math.cos(a)];
});

/** The long skirt hangs from the hips independently of the upper body. */
export function villagerHem(g: Geo, s: Skin, v: number) {
  const waist = waistSize[v];
  const hem = [.685,.21,.724,.792][v], flare = [.529,.702,.507,.462][v];
  const linen = ['#d3ba90','#a17757',s.cloak,'#d7c6a9'][v];
  const skirt = row(hem+.065,flare,flare*.93,.059);
  const hip = row(.91,waist+.047,waist*.95,.034);
  const low = row(1.088,waist,.39);
  join(g,row(hem,flare*.996,flare*.92,.062),skirt,v===1||v===2?s.trim:linen,.82);
  if (v === 1) {
    // Leave room under the apron for a forward knee in the low working stance.
    const knee = row(.557,.631,.62,.034);
    for (const p of knee) p[2] += .11;
    join(g,skirt,knee,linen);
    join(g,knee,hip,linen);
  } else join(g,skirt,hip,linen);
  join(g,hip,low,linen,.8);
  if (v===1) join(g,low,row(1.29,.29,.26),linen,.65);
  // The field hand wears a hide apron. A longer linen one follows the
  // working skirt, including its forward sweep over the knee.
  if (v===0 || v===1) {
    const long = v===1;
    const panel=(y:number,x:number,z:number) => [-1,-.54,0,.54,1].map(k=>
      [k*x,y+.037*k*k,z-.093*k*k + (k===0 ? 0 : .018)]);
    const bottom = long ? .349 : .623, z = long ? .804 : .574;
    const apron = [panel(bottom,.325,z),panel(bottom+.052,.343,z),
      panel(long?.61:.903,.321,long?.762:.542),panel(1.09,.207,.421)];
    const cloth = long ? '#e9d8b8' : '#a66b42';
    for(let i=1;i<apron.length;i++) for(let j=0;j<4;j++) {
      const a=apron[i-1],b=apron[i];
      g.quad(a[j],a[j+1],b[j+1],b[j],i===1?'#d5a356':cloth,[.77,1.03,.86,1][j]);
    }
  } else {
    // A leather pouch slung off centre, with a folded flap and brass stud.
    g.at(.298,1.044,.269,.722,() => {
      g.loft([[0,-.157,0,.09,.062],[0,-.073,0,.161,.093],[0,.077,0,.136,.065]],6,'#72452e');
      g.quad([-.128,.08,.063],[-.086,-.041,.106],[.086,-.041,.106],[.128,.08,.063],'#a96a3b');
      g.tri([-.034,-.012,.108],[.034,-.012,.108],[0,.034,.102],s.trim);
    });
  }
}

/** One continuous shirt and vest. Sharing the seam prevents linen poking
 * through the coat when the worker bends over a bench. */
export function villagerCoat(g: Geo, s: Skin, v: number, full: boolean) {
  const waist = waistSize[v], chest = [.556,.492,.526,.49][v];
  if (full || v !== 1) villagerHem(g, s, v);
  const low = row(1.088,waist,.39), high = row(1.216,waist+.006,.396);
  const belt = '#70442f';
  join(g,low,high,belt);
  const coat = [high,row(1.47,chest-.024,v===0?.465:.41,.024),row(1.735,chest,.409,.016),row(1.934,.481,.356)];
  // Cut the scarf and the coat on the same seam. The tapered point
  // covers the placket, even as the whole torso pivots over the belt.
  for (const [i,p] of coat[3].entries()) {
    p[1] -= i===0 ? .127 : i===1||i===15 ? .043 : .019;
    p[2] *= i===0 ? 1.207 : 1.064;
  }
  // Set the opening on the actual vest vertices. The braid, buttons
  // and lacing then follow the same profile through every bend.
  const opening = [[.141,.163,.189,.236],[.093,.111,.169,.242],[.16,.19,.207,.222],[.113,.123,.16,.224]][v];
  for (const [i,r] of coat.entries()) for (const k of [-1,1]) r[k===1?1:15][0] = k*opening[i];
  for(let i=1;i<coat.length;i++) {
    const a=coat[i-1], b=coat[i];
    for(let j=0;j<16;j++) {
      const k=(j+1)%16, shade=[0,.61,.90,.96][i] * (j%2 ? .95 : 1);
      const shirt = v===1 && i<3 ? '#77412e' : '#f0dfc0';
      g.quad(a[j],a[k],b[k],b[j],j===0||k===0?shirt:s.main,shade);
    }
    for(const j of [1,15]) {
      const p=(r: Row,u:number) => [r[j][0]*u,r[j][1],r[j][2]+.012];
      g.quad(p(a,.91),p(a,1.095),p(b,1.095),p(b,.91),v===3?s.dark:s.trim);
    }
  }
  if (v===1 || v===3) {
    for (let i=0;i<2;i++) for (const k of [-1,1]) {
      const foot = coat[i][0], top = coat[i+1][0], x = k*opening[i]*.93, u = -k*opening[i+1]*.93;
      g.quad([x,foot[1]+.027,foot[2]+.01],[x,foot[1]+.059,foot[2]+.01],
        [u,top[1],top[2]+.011],[u,top[1]-.032,top[2]+.011],v===1?'#ebc988':'#815132');
    }
  } else {
    for (const [i,level] of [.47,.33,.06].entries()) {
      const [,y,z]=coat[i][0], [,ty,tz]=coat[i+1][0];
      g.cone(.041,.032,6,'#85532f',0,y+(ty-y)*level,z+(tz-z)*level+.012,[Math.PI/2,0,0]);
    }
  }
  // Follow the same four rows as the vest, including the bulge of the belly.
  const stops = [6.45,7.53,8.85,9.69];
  const strap = (i:number, t:number, side:number) => {
    const u=stops[i-1]+(stops[i]-stops[i-1])*t+.29*side, j=Math.floor(u);
    const point = (r:Row, axis:number)=>r[j][axis]+(r[j+1][axis]-r[j][axis])*(u-j);
    return [0,1,2].map(axis=>(axis===1 ? 1 : 1.046)*
      ((1-t)*point(coat[i-1],axis)+t*point(coat[i],axis)));
  };
  for(let i=1;i<coat.length;i++)for(let j=0;j<3;j++){
    const a=j/3,b=(j+1)/3;
    g.quad(strap(i,a,-1),strap(i,a,1),strap(i,b,1),strap(i,b,-1),'#8f5b39');
  }
  g.box(.168,.116,.048,'#dcac5c',0,1.15,.403);
  g.quad([-.047,1.124,.43],[.047,1.124,.43],[.047,1.176,.43],[-.047,1.176,.43],belt);
  const neck = row(2.066,.322,.308,.038);
  const collar = v === 0 ? '#a26940' : s.trim;
  join(g,coat[3],neck,collar);
  join(g,neck,row(2.126,.21,.206),v === 0 ? '#decbb1' : s.trim,.69);
  g.cone(.044,.033,6,s.dark,0,1.927,.385,[Math.PI/2,0,0]);
}

/** Puffed linen gathered into a turned cuff. Both edges share their rings
 * with the sleeve, so no open cylinder cuts into the elbow as it bends. */
export function workSleeve(g: Geo, k: number) {
  const shape = (y:number, offset:number, r:number, fold:number) => loop(8,a=>{
    const d = r*(1 + fold*Math.cos(4*a));
    return [k*offset+d*Math.sin(a),y+k*d*.19*Math.sin(a),d*Math.cos(a)+.008];
  });
  const shoulder = shape(.114,-.102,.098,.022), puff = shape(-.027,-.039,.195,.061);
  const gathered = shape(-.278,.036,.172,.074), cuff = shape(-.324,.062,.157,0);
  const edge = shape(-.415,.082,.161,0);
  for (let i=0; i<shoulder.length; i++) {
    g.tri([-k*.113,.145,0],shoulder[i],shoulder[(i+1)%shoulder.length],'#efe5cf');
  }
  join(g,shoulder,puff,'#f5ead3');
  join(g,puff,gathered,'#deceb4');
  join(g,gathered,cuff,'#b59d81');
  join(g,cuff,edge,'#ead6b6');
  join(g,edge,shape(-.42,.087,.104,0),'#947458');
}
