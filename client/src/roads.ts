import { CFG } from '../../shared/config.ts';
import { roadCells, roadCost, roadLine, roadSite, yardAt, yardCost } from '../../shared/frontier.ts';
import { overbuilt } from '../../shared/siege.ts';
import type { P, Road, Snapshot, Order } from '../../shared/types.ts';
import { el } from './dom.ts';
import { tr } from './lang.ts';
import { Wayworks } from './world/frontier.ts';

const L=CFG.siege.logistics;
export class Roads extends Wayworks {
  active=false;
  private start?:P;
  private wide=false;
  private kinds=[tr('Trakt'),tr('Plac')].map((t,i)=>el('button',{type:'button',onclick:()=>this.mode(!!i),'aria-pressed':String(!i)},t));
  private status=el('span');
  private actions=el('div');
  private bar=el('div',{class:'waybar panel'},el('div',{class:'kinds'},...this.kinds),this.status,this.actions,el('button',{type:'button',onclick:()=>this.stop(),'aria-label':tr('Zamknij')},'×'));
  private send:(o:Order)=>void;
  constructor(send:(o:Order)=>void){
    super();this.send=send;
  }
  begin(){
    if(this.active)return this.stop();
    this.active=true;this.mode(false);document.body.append(this.bar);
  }
  stop(){this.active=false;this.start=undefined;this.ghost();this.bar.remove();}
  override dispose(){this.stop();super.dispose();}
  private plan(a:P,p:P,s:Snapshot){
    const legs=this.wide?[yardAt(a,p)]:roadLine(a,p),old=s.roads??[],taken=overbuilt(s.towers.filter(t=>t.side===s.side));
    const {wood,stone}=this.wide?yardCost(legs[0],old):{wood:legs.reduce((n,r)=>n+roadCost(r,old),0),stone:0};
    const long=legs.some(r=>roadCells(r).length>(this.wide?L.yard:L.max)),fits=legs.every(r=>roadSite(r,s.side,s.hamlets,taken)),paid=wood<=s.stock.wood && stone<=(s.stock.stone??0);
    return {legs,wood,stone,long,fits,paid,cells:legs.flatMap(roadCells),ok:fits && paid && old.length+legs.length<=L.roads};
  }
  /** A road of earth, or a paved yard. */
  private mode(wide:boolean){
    this.wide=wide;this.start=undefined;this.ghost();this.actions.replaceChildren();this.status.classList.remove('poor');this.status.textContent=this.hint();
    this.kinds.forEach((b,i)=>b.setAttribute('aria-pressed',String(wide===!!i)));
  }
  private hint(){return this.wide?tr('Przeciągnij prostokąt · Na placu można stawiać budynki'):tr('Kliknij kratkę lub przeciągnij · Kliknij drogę, aby ją ulepszyć lub usunąć');}
  down(p:P|null){this.start=p??undefined;this.actions.replaceChildren();this.status.textContent=this.hint();}
  /** Shows what would be laid, a single square while nothing is drawn yet. */
  drag(p:P|null,s:Snapshot){
    if(!p)return this.ghost();
    const q=this.plan(this.start??p,p,s);
    this.ghost(q.long?[]:q.cells,q.ok || (!q.wood && !q.stone && !!this.at(p,s)));
    if(!this.start || q.cells.length<2)return;
    this.status.textContent=q.long?(this.wide?tr('Plac ma najwyżej {n} kratek',{n:L.yard}):tr('Maksymalnie {n} kratek na odcinek',{n:L.max})):!q.fits?tr('Poza zasięgiem lub na przeszkodzie')
      :this.wide?tr('Kratki: {m} · Drewno: {n} · Kamień: {k} · Transport +38%',{m:q.cells.length,n:q.wood,k:q.stone}):tr('Kratki: {m} · Drewno: {n} · Transport +18%',{m:q.cells.length,n:q.wood});
    this.status.classList.toggle('poor',!q.ok);
  }
  /** The road on the square of this point. */
  private at(p:P,s:Snapshot){const [c]=roadCells(roadLine(p,p)[0]);return (s.roads??[]).find(r=>roadCells(r).some(q=>q.x===c.x && q.z===c.z));}
  up(p:P|null,s:Snapshot){
    const a=this.start;this.ghost();this.start=undefined;this.status.classList.remove('poor');this.status.textContent=this.hint();
    if(!a||!p)return;
    const q=this.plan(a,p,s),old=q.cells.length===1?this.at(p,s):undefined;
    if(old)return this.select(old,s.roads!.indexOf(old),s);
    if(q.ok){for(const r of q.legs)this.send({t:'road',x:r.x,z:r.z,bx:r.bx,bz:r.bz,...(r.yard?{yard:true as const}:{})});return;}
    this.status.textContent=(s.roads?.length??0)+q.legs.length>L.roads?tr('Osiągnięto limit dróg'):!q.paid?tr('Za mało surowców'):tr('Sprawdź teren i długość drogi');
  }
  private select(r:Road,index:number,s:Snapshot) {
    const apply=(t:'unroad'|'pave')=>{this.send({t,index,x:r.x,z:r.z,bx:r.bx,bz:r.bz});this.actions.replaceChildren();this.status.textContent=this.hint();};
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
