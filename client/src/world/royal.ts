import type { Skin } from '../skins.ts';
import { Geo, C } from './geo.ts';

// Stitch contrasting panels into a single surface. The underskirt and the
// gold edge follow the same folds as the blue fabric, even on a turn.
const tau = Math.PI * 2;
const ring = (y:number,w:number,d:number,fold=0) => Array.from({length:24},(_,i)=>{
  const t = i*tau/24, k = 1 + fold*Math.cos(8*t);
  return [Math.sin(t)*w*k,y,Math.cos(t)*d*k];
});
type Ring = ReturnType<typeof ring>;
function band(g: Geo, a: Ring, b: Ring, shade: (i:number)=>string, light=1) {
  for (let i=0;i<24;i++) {
    const j=(i+1)%24;
    g.quad(a[i],a[j],b[j],b[i],shade(Math.min(i,23-i)),light*(i%3===1?.92:1));
  }
}

function mantle(g: Geo, s: Skin) {
  const edges = [[.134,1.08],[.26,1.05],[.91,.833],[1.49,.674],[1.725,.534],[1.84,.45],[2,.267]];
  const rows = edges.map(([y,r])=>Array.from({length:17},(_,i)=>{
    const a = Math.PI+(i-8)*.183, k = r*(1+.072*Math.cos(i*2.35));
    return [Math.sin(a)*k,y,-.066+Math.cos(a)*k];
  }));
  for (let i=1;i<rows.length;i++) {
    const a=rows[i-1],b=rows[i];
    for(let j=0;j<16;j++){
      const coat = i===1 ? '#f3e5cb' : j===0||j===15 ? s.trim : s.dark;
      g.quad(a[j],a[j+1],b[j+1],b[j],coat,1+.18*Math.cos(j*2.35));
    }
  }
}

export function royalCoat(g: Geo,s: Skin) {
  const queen=!!s.queen, scarf=s.extra===4;
  if (!queen) mantle(g,s);
  const skirt = queen ? [ring(.034,1,.958,.052),ring(.122,.98,.939,.052),
    ring(.534,.795,.755,.05),ring(.965,.506,.483,.033),ring(1.194,.363,.338)]
    : [ring(.282,.661,.618,.046),ring(.38,.642,.605,.05),
      ring(.824,.53,.49,.038),ring(1.115,.453,.414)];
  for(let i=1;i<skirt.length;i++){
    band(g,skirt[i-1],skirt[i],j=>i===1 ? s.trim : queen && j<2 ? '#f9e9cc'
      : !queen && j===0 ? s.dark : s.main, i===skirt.length-1 ? .81 : 1);
    // Gold embroidery runs directly along the seams.
    const bottom=skirt[i-1],top=skirt[i];
    for(const side of [-1,1]){
      const seam=(24+side*(queen?2:1))%24;
      const p=(r:Ring,k:number)=>[r[seam][0]+k*.016,r[seam][1],r[seam][2]+.014];
      g.quad(p(bottom,-1),p(bottom,1),p(top,1),p(top,-1),s.trim);
    }
  }
  const waist=skirt[skirt.length-1];
  const belt=ring(queen?1.29:1.236,queen?.351:.448,queen?.327:.41);
  band(g,waist,belt,()=>queen?s.trim:'#63392a');
  const jewel=(y:number,z:number,r:number)=>{
    g.cyl(r,r,.046,8,C.gold,0,y,z,[Math.PI/2,0,0]);
    g.ball(r*.76,'#ad3142',0,y,z+.03);
  };
  jewel(queen?1.245:1.18,belt[0][2]+.012,.094);
  const chest=ring(1.56,queen?.432:.506,queen?.377:.413);
  const top=ring(1.81,.499,.361);
  band(g,belt,chest,()=>s.main,.9);
  band(g,chest,top,()=>s.main);
  if(queen){
    for(let i=0;i<3;i++)for(const k of [-1,1]){
      g.box(.175,.021,.022,s.trim,0,1.362+i*.109,.354+.019*Math.min(i,1),[-.11,0,k*.55]);
    }
    const edge=ring(1.89,.396,.314);
    band(g,top,edge,()=>scarf?s.trim:'#faedd8');
    band(g,edge,ring(2.06,.182,.171),()=>scarf?s.main:C.skin);
    jewel(1.867,.326,.065);
  }else{
    // Fur and its spots sit on a flared collar, above a curved gold chain.
    const hem=ring(1.726,.674,.552,.018),mid=ring(1.917,.583,.494);
    // Clear the gathered cape at the nape, all the way around the back.
    for(const row of [hem,mid])for(const point of row) if(point[2]<0)point[2]*=1.28;
    band(g,hem,mid,()=>scarf?s.trim:'#e9dfca');
    band(g,mid,ring(2.135,.268,.256),()=>scarf?s.main:'#f9f2df');
    if(!scarf) for(let i=0;i<24;i+=2){
      const a=hem[i],b=mid[i],p=(t:number,k:number)=>{
        const x=a[0]+(b[0]-a[0])*t,z=a[2]+(b[2]-a[2])*t;
        return [x*1.022+z*k,1.726+.191*t,z*1.022-x*k];
      };
      g.quad(p(.25,-.035),p(.25,.035),p(.8,.016),p(.8,-.016),'#36232b');
    }
    if(!scarf) for(let i=-5;i<=5;i++){
      const a=i*.183;
      g.ball(.048,s.trim,Math.sin(a)*.568,1.713-.14*Math.cos(a*1.6),.44*Math.cos(a));
    }
    if(!scarf) jewel(1.542,.443,.103);
  }
  if(scarf){
    const knot: [number,number,number] = queen ? [.19,1.876,.31] : [.21,1.786,.512];
    const end = queen ? [.214,1.386,.354] : [.254,1.317,.412];
    g.loft([[...knot,.076,.044],[.237,1.71,queen?.377:.54,.092,.032],
      [.246,1.526,queen?.372:.478,.09,.03],[...end,.088,.024]],8,s.cloak);
    g.ball(.092,s.cloak,...knot);
    g.loft([[...end,.089,.025],[end[0],end[1]-.042,end[2]-.01,.089,.024]],8,s.trim);
  }
}

export function royalHair(g: Geo, s: Skin, hair: string) {
  const lady = !!s.queen;
  const back = [[0,.183,-.143,.236,.196],[0,.417,-.11,.339,.274],
    [0,.595,-.07,.339,.332],[0,.73,-.052,.239,.272]];
  g.loft(back,14,hair,undefined,.025);
  for (const k of [-1,1]) {
    const locks = lady ? [[k*.182,.639,.161,.118],[k*.307,.442,.128,.097],
      [k*.346,.225,.151,.078],[k*.313,.067,.218,.088],
      [k*.331,-.114,.263,.073],[k*.302,-.256,.349,.029]]
      : [[k*.24,.594,.159,.095],[k*.285,.427,.128,.073],[k*.26,.236,.132,.061],[k*.193,.123,.216,.035]];
    g.loft(locks,8,hair,undefined,.028);
    if(lady){
      g.loft([[k*.018,.652,.227,.072],[k*.159,.59,.276,.067],[k*.272,.474,.201,.032]],7,hair);
      g.ball(.034,s.trim,k*.33,.244,.232);
    }else{
      g.loft([[0,.211,.356,.037],[k*.105,.195,.351,.044],[k*.177,.163,.308,.027],[k*.222,.193,.279,.009]],6,hair);
    }
  }
  if(lady){
    for(const k of [-1,0,1])g.loft([[k*.157,.458,-.227,.169,.116],[k*.18,.097,-.287,.162,.137],
      [k*.155,-.294,-.361,.138,.117],[k*.109,-.623,-.443,.105,.08],
      [k*.142,-.849+.094*Math.abs(k),-.455,.031]],8,hair,undefined,.03);
  }else{
    g.loft([[0,.157,.171,.221,.153],[0,.047,.193,.206,.177],
      [0,-.076,.267,.162,.142],[0,-.168,.367,.066,.059]],11,hair,undefined,.03);
  }
  // Velvet cap and a continuous circlet with raised points and inset gems.
  const y=lady?.693:.61, r=lady?.316:.364;
  if(!lady){
    g.loft([[0,y+.08,-.02,.332],[0,.857,-.02,.258],[0,.969,-.02,.076]],12,s.main);
    g.box(.047,.149,.046,C.gold,0,1.026,-.02);
    g.box(.133,.046,.046,C.gold,0,1.05,-.02);
  }
  const gold=()=>C.gold;
  const low=ring(y,r,r), rim=ring(y+.042,r+.011,r+.011), high=ring(y+.151,r,r);
  band(g,low,rim,()=>'#f7cd73');band(g,rim,high,gold);
  for(let i=0;i<24;i+=3){
    const a=tau*i/24,tall=lady?(i===0?.285:.192):.147;
    const tip=[(r+.019)*Math.sin(a),y+.151+tall,(r+.019)*Math.cos(a)];
    g.tri(high[(i+23)%24],high[(i+1)%24],tip,'#ecb653');
    g.ball(.033,'#fff2c5',tip[0],tip[1],tip[2]);
    g.ball(.042,i%6===0?'#ab2c39':s.main,r*Math.sin(a),y+.093,r*Math.cos(a));
  }
}
