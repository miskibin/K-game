/** Separate the rendered silhouettes after interpolation and station offsets.
 * Never feed the correction back into movement, orders or combat. */
interface Body {
  x:number; z:number; wx:number; wz:number; key:string; ground:number;
  fig: { root: {position:{x:number;y:number;z:number}} };
}
interface Disc {
  actor:Body; radius:number; weight:number; dx:number; dz:number;
}
const byX = (a:Disc,b:Disc)=>a.actor.x-b.actor.x;
export class Spacing {
  private people:Disc[]=[];
  private count=0;
  private offsets = new WeakMap<Body,{x:number;z:number}>();
  private bodies = new WeakMap<object,Body>();

  // Ambient walkers yield to each other as well as to animals.
  obstacle(pos:Body['fig']['root']['position'],radius:number,wx=0,wz=0,walker=false) {
    let a=this.bodies.get(pos);
    if(!a) {
      a={x:0,z:0,key:walker?'walker':'',ground:0,wx:0,wz:0,fig:{root:{position:pos}}};
      this.bodies.set(pos,a);
    }
    a.x=pos.x; a.z=pos.z; a.ground=pos.y; a.wx=wx; a.wz=wz;
    this.add(a,false,!walker,false);
    this.people[this.count-1].radius=Math.min(1.7,radius);
  }

  add(actor:Body, royal:boolean, fixed:boolean, fighting:boolean) {
    const i=this.count++;
    const p=this.people[i]??={actor,radius:0,weight:0,dx:0,dz:0};
    p.actor=actor;
    p.radius=royal?1.19:.86;
    p.weight=fixed?0:royal?.2:fighting?.42:1;
    p.dx=p.dz=0;
  }

  resolve(floor:(x:number,z:number)=>number,dt=1) {
    const group=this.people;
    group.length=this.count;
    this.count=0;
    group.sort(byX);
    for(let i=0;i<group.length;i++){
      const p=group[i], a=p.actor;
      for(let j=i+1;j<group.length;j++){
        const q=group[j], b=q.actor;
        if(b.x-a.x>5)break;
        const total=p.weight+q.weight;
        if(!total || Math.abs(b.z-a.z)>5 || Math.abs(a.ground-b.ground)>1.25)continue;
        const x=b.x-a.x,z=b.z-a.z,r=p.radius+q.radius;
        const d2=x*x+z*z;
        // Open a lane before contact and close it gradually after passing.
        const walker = a.key.startsWith('w') || b.key.startsWith('w') || !p.weight || !q.weight;
        if(d2>=(r+(walker?1.9:0))**2)continue;

        // On approach use the normal to the relative path. A radial push
        // alone swaps sides abruptly at the instant two walkers cross.
        const vx=b.wx-a.wx,vz=b.wz-a.wz,speed2=vx*vx+vz*vz;
        let dx:number,dz:number;
        if(speed2>1.44){
          const speed=Math.sqrt(speed2), nx=-vz/speed,nz=vx/speed;
          const across=nx*x+nz*z;
          const along=Math.abs((vx*x+vz*z)/speed);
          const reach=r+(walker?Math.min(1.9,speed*.3):0);
          const k=Math.max(0,Math.min(1,(reach-along)/1.9));
          const gap=Math.max(Math.sqrt(Math.max(0,r*r-along*along))-Math.abs(across),
            walker ? (r-Math.abs(across))*k*k*(3-2*k) : 0);
          if(gap<=0)continue;
          const sign=Math.abs(across)<.08?1:Math.sign(across);
          dx=nx*gap*sign; dz=nz*gap*sign;
        }else if(d2>=r*r)continue;
        else if(d2>.0001){
          const k=r/Math.sqrt(d2)-1;
          dx=x*k;dz=z*k;
        }else{
          dx=a.key<b.key?r:-r;dz=0;
        }
        p.dx-=dx*p.weight/total;p.dz-=dz*p.weight/total;
        q.dx+=dx*q.weight/total;q.dz+=dz*q.weight/total;
      }
    }
    for(const p of group){
      const a=p.actor,pos=a.fig.root.position;
      let off=this.offsets.get(a);
      if(!p.weight) { if(off)this.offsets.delete(a); continue; }
      if(!p.dx&&!p.dz&&!off)continue;
      if(!off) { off={x:0,z:0}; this.offsets.set(a,off); }
      const limit=a.key.startsWith('w')?2.45:1.04;
      const k=Math.min(1,limit/Math.hypot(p.dx,p.dz));
      const x=p.dx*k-off.x,z=p.dz*k-off.z;
      const ease=Math.min(1,dt*15,dt*9/(Math.hypot(x,z)||1));
      off.x+=x*ease; off.z+=z*ease;
      if(!p.dx&&!p.dz&&Math.abs(off.x)+Math.abs(off.z)<.01){this.offsets.delete(a);continue;}
      const dy=floor(a.x+off.x,a.z+off.z)-a.ground;
      if(Math.abs(dy)>.45)continue; // do not step off a bridge
      pos.x+=off.x;pos.z+=off.z;
      pos.y+=dy;
    }
  }
}
