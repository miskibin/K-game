import { CFG } from '../../shared/config.ts';
import { distanceToRoad, roadCost, roadLength, roadSite } from '../../shared/frontier.ts';
import type { P, Road, Snapshot, Order } from '../../shared/types.ts';
import { el } from './dom.ts';
import { tr } from './lang.ts';
import { Wayworks } from './world/frontier.ts';

const L=CFG.siege.logistics;
const hint=()=>tr('Przeciągnij drogę · Kliknij odcinek, aby go ulepszyć lub usunąć');
export class Roads extends Wayworks {
  active=false;
  private start?:P;
  private status=el('span');
  private actions=el('div');
  private bar=el('div',{class:'waybar panel'},this.status,this.actions,el('button',{type:'button',onclick:()=>this.stop(),'aria-label':tr('Zamknij')},'×'));
  private send:(o:Order)=>void;
  constructor(send:(o:Order)=>void){
    super();this.send=send;
  }
  begin(){
    if(this.active)return this.stop();
    this.active=true;this.status.classList.remove("poor");this.status.textContent=hint();this.actions.replaceChildren();document.body.append(this.bar);
  }
  stop(){this.active=false;this.start=undefined;this.ghost();this.bar.remove();}
  override dispose(){this.stop();super.dispose();}
  down(p:P|null){this.start=p??undefined;this.actions.replaceChildren();this.status.textContent=hint();}
  drag(p:P|null,s:Snapshot){
    const a=this.start;if(!a||!p)return;
    const r={x:a.x,z:a.z,bx:p.x,bz:p.z,paved:false},cost=roadCost(r),valid=roadSite(r,s.side,s.hamlets);
    const ok=valid && cost<=s.stock.wood && (s.roads?.length??0)<L.roads;
    this.ghost(r,ok);
    this.status.textContent=roadLength(r)<L.min?hint():roadLength(r)>L.max?tr('Maksymalnie 72 m na odcinek'):!valid?tr('Poza zasięgiem lub na przeszkodzie'):tr('{m} m · Drewno {n} · Transport +18%',{m:Math.round(roadLength(r)),n:cost});
    this.status.classList.toggle('poor',!ok);
    return {r,ok};
  }
  up(p:P|null,s:Snapshot){
    const a=this.start,proposal=this.drag(p,s);
    this.ghost();this.start=undefined;this.status.classList.remove('poor');this.status.textContent=hint();
    if(!a||!p||!proposal)return;
    if(roadLength(proposal.r)>=L.min){
      if(proposal.ok)this.send({t:'road',x:a.x,z:a.z,bx:p.x,bz:p.z});
      else this.status.textContent=(s.roads?.length??0)>=L.roads?tr('Osiągnięto limit dróg'):roadCost(proposal.r)>s.stock.wood?tr('Za mało drewna'):tr('Sprawdź teren i długość drogi');
      return;
    }
    const all=s.roads??[],r=all.filter(q=>distanceToRoad(p,q)<L.width).sort((a,b)=>distanceToRoad(p,a)-distanceToRoad(p,b))[0];
    if(!r)return;
    this.select(r,all.indexOf(r),s);
  }
  private select(r:Road,index:number,s:Snapshot) {
    const apply=(t:'unroad'|'pave')=>{this.send({t,index,x:r.x,z:r.z,bx:r.bx,bz:r.bz});this.actions.replaceChildren();this.status.textContent=hint();};
    const price=roadCost({...r,paved:true});
    this.status.textContent=r.paved?tr('Bruk · Transport +38%'):tr('Droga gruntowa · Transport +18%');
    let armed=false;
    const remove=el('button',{type:'button',onclick:()=>{
      if(armed)return apply('unroad');
      armed=true;remove.textContent=tr('Potwierdź usunięcie');
    }},tr('Usuń'));
    if(!r.paved){
      const pave=el('button',{type:'button',onclick:()=>apply('pave')},tr('Bruk +38% · {n} kamienia',{n:price}));
      pave.disabled=(s.stock.stone??0)<price;
      this.actions.append(pave);
    }
    this.actions.append(remove);
  }
}
