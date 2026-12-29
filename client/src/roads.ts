import { CFG } from '../../shared/config.ts';
import { roadCells, roadCost, roadSite, yardAt, yardCost } from '../../shared/frontier.ts';
import type { P, Road, Snapshot, Order } from '../../shared/types.ts';
import { el } from './dom.ts';
import { tr } from './lang.ts';
import { Wayworks } from './world/frontier.ts';

const L=CFG.siege.logistics;
export class Roads extends Wayworks {
  active=false;
  private start?:P;
  private paved=false;
  private status=el('span');
  private actions=el('div');
  private bar=el('div',{class:'waybar panel'},this.status,this.actions,el('button',{type:'button',onclick:()=>this.stop(),'aria-label':tr('Zamknij')},'×'));
  private send:(o:Order)=>void;
  constructor(send:(o:Order)=>void){
    super();this.send=send;
  }
  begin(paved:boolean){
    if(this.active && this.paved===paved)return this.stop();
    this.stop();
    this.active=true;this.paved=paved;this.reset();document.body.append(this.bar);
  }
  get inspecting(){return !this.active && this.bar.isConnected;}
  stop(){this.active=false;this.start=undefined;this.ghost();this.bar.remove();}
  override dispose(){this.stop();super.dispose();}
  private reset(){
    this.actions.replaceChildren();
    this.status.classList.remove('poor');
    this.status.textContent=this.paved?tr('Droga kamienna · Przeciągnij prostokąt'):tr('Droga gruntowa · Przeciągnij prostokąt');
  }
  private plan(a:P,p:P,s:Snapshot){
    const road=yardAt(a,p,this.paved),old=s.roads??[],G=CFG.siege.cell;
    const count=((road.bx-road.x)/G+1)*((road.bz-road.z)/G+1);
    const long=count>L.yard, fits=!long && roadSite(road,s.side,s.hamlets);
    const {wood,stone}=fits?yardCost(road,old):{wood:0,stone:0};
    const paid=wood<=s.stock.wood && stone<=(s.stock.stone??0);
    return {road,wood,stone,long,fits,paid,count,ok:fits && paid && old.length<L.roads && wood+stone>0};
  }
  down(p:P|null){this.start=p??undefined;this.reset();}
  drag(p:P|null,s:Snapshot){
    if(!p)return this.ghost();
    const q=this.plan(this.start??p,p,s);
    this.ghost(q.long?[]:roadCells(q.road),q.ok || (q.count===1 && !!this.at(p,s)));
    if(!this.start)return;
    this.status.textContent=q.long?tr('Plac ma najwyżej {n} kratek',{n:L.yard}):!q.fits?tr('Poza zasięgiem lub na przeszkodzie')
      :this.paved?tr('Kratki: {m} · Drewno: {n} · Kamień: {k} · Transport +38%',{m:q.count,n:q.wood,k:q.stone}):tr('Kratki: {m} · Drewno: {n} · Transport +18%',{m:q.count,n:q.wood});
    this.status.classList.toggle('poor',!q.ok);
  }
  /** At crossings the visible stone layer takes priority. */
  private at(p:P,s:Snapshot){
    const {x,z}=yardAt(p,p);
    let dirt:Road|undefined;
    for(const r of s.roads??[]) {
      if(r.yard ? x<r.x || x>r.bx || z<r.z || z>r.bz : !roadCells(r).some(q=>q.x===x && q.z===z))continue;
      if(r.paved)return r;
      dirt=r;
    }
    return dirt;
  }
  inspect(p:P|null,s:Snapshot){
    const road=p && this.at(p,s);
    if(!road)return false;
    this.reset();
    this.select(road,s.roads!.indexOf(road),s);
    document.body.append(this.bar);
    return true;
  }
  up(p:P|null,s:Snapshot){
    if(!this.start)return;
    const a=this.start;this.ghost();this.start=undefined;this.reset();
    if(!p)return;
    const q=this.plan(a,p,s);
    if(q.count===1 && this.inspect(p,s))return;
    if(q.ok){this.send({t:'road',...q.road});return;}
    this.status.textContent=(s.roads?.length??0)>=L.roads?tr('Osiągnięto limit dróg'):!q.paid?tr('Za mało surowców'):tr('Sprawdź teren i długość drogi');
  }
  private select(r:Road,index:number,s:Snapshot) {
    const apply=(t:'unroad'|'pave')=>{
      this.send({t,index,x:r.x,z:r.z,bx:r.bx,bz:r.bz});
      if(this.active)this.reset();else this.stop();
    };
    this.status.textContent=r.paved?tr('Droga kamienna · Transport +38%'):tr('Droga gruntowa · Transport +18%');
    let armed=false;
    const remove=el('button',{type:'button',onclick:()=>{
      if(armed)return apply('unroad');
      armed=true;remove.textContent=tr('Potwierdź usunięcie');
    }},tr('Usuń'));
    if(!r.paved){
      const price=roadCost({...r,paved:true},s.roads);
      const pave=el('button',{type:'button',onclick:()=>apply('pave')},tr('Ulepsz na kamienną · {n} kamienia',{n:price}));
      pave.disabled=(s.stock.stone??0)<price;
      this.actions.append(pave);
    }
    this.actions.append(remove);
  }
}
