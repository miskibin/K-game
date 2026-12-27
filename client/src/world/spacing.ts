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

  add(actor:Body, royal:boolean, fixed:boolean, fighting:boolean) {
    const i=this.count++;
    const p=this.people[i]??={actor,radius:0,weight:0,dx:0,dz:0};
    p.actor=actor;
    p.radius=royal?1.19:.86;
    p.weight=fixed?0:royal?.2:fighting?.42:1;
    p.dx=p.dz=0;
  }

  resolve(floor:(x:number,z:number)=>number) {
    const group=this.people;
    group.length=this.count;
    this.count=0;
    group.sort(byX);
    for(let i=0;i<group.length;i++){
      const p=group[i], a=p.actor;
      for(let j=i+1;j<group.length;j++){
        const q=group[j], b=q.actor;
        if(b.x-a.x>2.4)break;
        const total=p.weight+q.weight;
        if(!total || Math.abs(b.z-a.z)>2.4)continue;
        const x=b.x-a.x,z=b.z-a.z,r=p.radius+q.radius;
        const d2=x*x+z*z;
        if(d2>=r*r)continue;

        // On approach use the normal to the relative path. A radial push
        // alone swaps sides abruptly at the instant two walkers cross.
        const vx=b.wx-a.wx,vz=b.wz-a.wz,speed2=vx*vx+vz*vz;
        let dx:number,dz:number;
        if(speed2>1.44){
          const speed=Math.sqrt(speed2), nx=-vz/speed,nz=vx/speed;
          const across=nx*x+nz*z;
          const gap=Math.sqrt(r*r-d2+across*across)-Math.abs(across);
          const sign=Math.abs(across)<.01?1:Math.sign(across);
          dx=nx*gap*sign; dz=nz*gap*sign;
        }else if(d2>.0001){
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
      if(!p.dx&&!p.dz)continue;
      // Cap the displacement in a crush so the model stays near its pick
      // point. Keep any recoil already applied by the animator.
      const k=Math.min(1,1.04/Math.hypot(p.dx,p.dz));
      const a=p.actor,pos=a.fig.root.position;
      const dy=floor(a.x+p.dx*k,a.z+p.dz*k)-a.ground;
      if(Math.abs(dy)>.45)continue; // do not step off a bridge
      pos.x+=p.dx*k;pos.z+=p.dz*k;
      pos.y+=dy;
    }
  }
}
