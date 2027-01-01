import { CFG } from '../../shared/config.ts';
import { roadCells, roadSite, yardAt, yardCost } from '../../shared/frontier.ts';
import type { P, Road, Snapshot, Order } from '../../shared/types.ts';
import { el } from './dom.ts';
import { tr } from './lang.ts';
import { Wayworks } from './world/frontier.ts';

const L=CFG.siege.logistics;
// Snapshots replace road objects and removal shifts indices. Identify the actual surface.
export const roadKey = (r: Road) => `road/${r.x}/${r.z}/${r.bx}/${r.bz}/${!!r.yard}/${r.paved}`;

export function currentRoad(old: Road, roads?: Road[]) {
  return roads?.find(r => r.x === old.x && r.z === old.z && r.bx === old.bx && r.bz === old.bz &&
    r.yard === old.yard && r.paved === old.paved) ?? null;
}

/** At crossings the visible stone layer takes priority. */
export function roadAt(p: P | null, roads?: readonly Road[]) {
  if (!p) return;
  const {x,z}=yardAt(p,p);
  let dirt:Road|undefined;
  for(const r of roads ?? []) {
    if(r.yard ? x<r.x || x>r.bx || z<r.z || z>r.bz : !roadCells(r).some(q=>q.x===x && q.z===z))continue;
    if(r.paved)return r;
    dirt=r;
  }
  return dirt;
}

export class Roads extends Wayworks {
  active=false;
  private start?:P;
  private paved=false;
  private status=el('span');
  private bar=el('div',{class:'waybar panel'},this.status,el('button',{type:'button',onclick:()=>this.stop(),'aria-label':tr('Zamknij')},'×'));
  private send:(o:Order)=>void;
  constructor(send:(o:Order)=>void){
    super();this.send=send;
  }
  begin(paved: boolean, copy = false) {
    if(!copy && this.active && this.paved===paved)return this.stop();
    this.stop();
    this.active=true;this.paved=paved;this.reset();document.body.append(this.bar);
  }
  stop(){this.active=false;this.start=undefined;this.ghost();this.bar.remove();}
  override dispose(){this.stop();super.dispose();}
  private reset(){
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
    this.ghost(q.long?[]:roadCells(q.road),q.ok || (q.count===1 && !!roadAt(p,s.roads)));
    if(!this.start)return;
    this.status.textContent=q.long?tr('Plac ma najwyżej {n} kratek',{n:L.yard}):!q.fits?tr('Poza zasięgiem lub na przeszkodzie')
      :this.paved?tr('Kratki: {m} · Drewno: {n} · Kamień: {k} · Transport +38%',{m:q.count,n:q.wood,k:q.stone}):tr('Kratki: {m} · Drewno: {n} · Transport +18%',{m:q.count,n:q.wood});
    this.status.classList.toggle('poor',!q.ok);
  }
  up(p:P|null,s:Snapshot){
    if(!this.start)return;
    const a=this.start;this.ghost();this.start=undefined;this.reset();
    if(!p)return;
    const q=this.plan(a,p,s);
    const existing = q.count === 1 && roadAt(p,s.roads);
    if (existing) { this.stop(); return existing; }
    if(q.ok){this.send({t:'road',...q.road});return;}
    this.status.textContent=(s.roads?.length??0)>=L.roads?tr('Osiągnięto limit dróg'):!q.paid?tr('Za mało surowców'):tr('Sprawdź teren i długość drogi');
  }
}
