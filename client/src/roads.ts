import { CFG } from '../../shared/config.ts';
import { roadCells, roadCost, roadLine, roadSite } from '../../shared/frontier.ts';
import { overbuilt } from '../../shared/siege.ts';
import type { P, Road, Snapshot, Order } from '../../shared/types.ts';
import { el } from './dom.ts';
import { tr } from './lang.ts';
import { Wayworks } from './world/frontier.ts';

const L=CFG.siege.logistics;
const hint=()=>tr('Kliknij kratkę lub przeciągnij · Kliknij drogę, aby ją ulepszyć lub usunąć');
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
  private plan(a:P,p:P,s:Snapshot){
    const legs=roadLine(a,p),old=s.roads??[],taken=overbuilt(s.towers.filter(t=>t.side===s.side)),cost=legs.reduce((n,r)=>n+roadCost(r,old),0);
    const fits=legs.every(r=>roadSite(r,s.side,s.hamlets,taken));
    return {legs,cost,fits,cells:legs.flatMap(roadCells),ok:fits && cost<=s.stock.wood && old.length+legs.length<=L.roads};
  }
  down(p:P|null){this.start=p??undefined;this.actions.replaceChildren();this.status.textContent=hint();}
  /** Shows what would be laid, a single square while nothing is drawn yet. */
  drag(p:P|null,s:Snapshot){
    if(!p)return this.ghost();
    const q=this.plan(this.start??p,p,s);
    this.ghost(q.cells,q.ok || (!q.cost && !!this.at(p,s)));
    if(!this.start || q.cells.length<2)return;
    this.status.textContent=q.legs.some(r=>roadCells(r).length>L.max)?tr('Maksymalnie {n} kratek na odcinek',{n:L.max}):!q.fits?tr('Poza zasięgiem lub na przeszkodzie'):tr('Kratki: {m} · Drewno: {n} · Transport +18%',{m:q.cells.length,n:q.cost});
    this.status.classList.toggle('poor',!q.ok);
  }
  /** The road on the square of this point. */
  private at(p:P,s:Snapshot){const [c]=roadCells(roadLine(p,p)[0]);return (s.roads??[]).find(r=>roadCells(r).some(q=>q.x===c.x && q.z===c.z));}
  up(p:P|null,s:Snapshot){
    const a=this.start;this.ghost();this.start=undefined;this.status.classList.remove('poor');this.status.textContent=hint();
    if(!a||!p)return;
    const q=this.plan(a,p,s),old=q.cells.length===1?this.at(p,s):undefined;
    if(old)return this.select(old,s.roads!.indexOf(old),s);
    if(q.ok){for(const r of q.legs)this.send({t:'road',x:r.x,z:r.z,bx:r.bx,bz:r.bz});return;}
    this.status.textContent=(s.roads?.length??0)+q.legs.length>L.roads?tr('Osiągnięto limit dróg'):q.cost>s.stock.wood?tr('Za mało drewna'):tr('Sprawdź teren i długość drogi');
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
