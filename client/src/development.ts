import { CFG } from '../../shared/config.ts';
import { HAMLETS, dist } from '../../shared/map.ts';
import { shortfall, VILLAGE_WORKS, type Snapshot, type VillageWork } from '../../shared/types.ts';
import { el } from './dom.ts';
import { deficitRow, price, showDeficit } from './forge.ts';
import type { Game } from './game.ts';
import { ICON } from './icons.ts';
import { tr, table } from './lang.ts';
import { availableSoldier } from './recruitment.ts';
import { hamlet } from './text.ts';

const S = CFG.siege, V = S.village;
const names = table({ granary:'Spichlerz', sawmill:'Tartak', stable:'Stajnia', fair:'Targ wiejski', watch:'Strażnica', post:'Posterunek' });
const icons = { granary:ICON.farm, sawmill:ICON.hut, stable:ICON.rider, fair:ICON.market, watch:ICON.tower, post:ICON.shield };
const benefits = {
  granary: tr('+{n} zboża za dostawę', {n:V.grain}),
  sawmill: tr('+{n} drewna za dostawę', {n:V.timber}),
  fair: tr('+{n} złota za dostawę', {n:V.gold}),
  stable: tr('Transport szybszy o {n}%', {n:Math.round((V.transport-1)*100)}),
  watch: tr('Ostrzeliwuje wrogów do {n} m', {n:V.reach}),
  post: tr('Obrońcy przy fladze tracą o {n}% mniej zdrowia', {n:Math.round((1-V.shelter)*100)}),
};
export const upgrades: Record<string,string> = {
  bowyer: tr('Płonące strzały. Łucznicy podpalają budynki przy suchej pogodzie.'),
  mill: tr('Drugie żarna. +{n} mąki z porcji zboża', {n:S.extraFlour}),
  cottage: tr('Dodatkowe piętro. +{n} miejsc', {n:S.extraBeds}),
  bakery: tr('Drugi piec i dodatkowy piekarz'),
  smithy: tr('Hartowanie. Nowi rycerze, templariusze i husarze zadają o {n}% więcej obrażeń jednostkom', {n:Math.round((S.tempered-1)*100)}),
  barracks: tr('Plac ćwiczeń. Szkolenie dwóch jednostek jednocześnie'),
};

export class VillagePanel {
  root = el('section', {class:'manor',hidden:true});
  private index = -1;
  private rows = new Map<VillageWork, HTMLButtonElement>();
  private title = el('strong');
  private count = el('b');
  private hint = el('small');
  private summon: HTMLButtonElement;
  private game: Game | null = null;
  constructor() {
    this.root.append(el('header',{},el('i',{html:ICON.pennant}),this.title,this.count,
      el('button',{'aria-label':tr('Zamknij'),onclick:()=>this.close()},'×')));
    const list = el('div',{class:'plots'});
    for (const work of VILLAGE_WORKS) {
      const row = el('button',{type:'button',onclick:()=>{ if (this.game && !this.game.short(V.costs[work])) this.game.send({t:'develop',hamlet:this.index,work}); }},
        el('i',{html:icons[work]}),el('span',{},el('strong',{},names[work]),el('small',{},benefits[work])),
        el('div',{class:'plot-cost'},price(V.costs[work]), deficitRow()),el('b'));
      this.rows.set(work,row);
      list.append(row);
    }
    this.summon = el('button',{class:'send-watch',onclick:()=>this.guard()},tr('Wyślij garnizon'));
    this.root.append(list,this.hint,this.summon);
  }
  private guards(s: Snapshot) {
    const p = HAMLETS[this.index];
    return s.units.filter(u=>['spear','archer','knight','templar'].includes(u.role) && availableSoldier(u) && dist(u,p)>CFG.captureRadius)
      .sort((a,b)=>dist(a,p)-dist(b,p)).slice(0,V.defenders);
  }
  private guard() {
    const g = this.game;
    if (!g?.snap || this.index < 0) return;
    const ids = this.guards(g.snap).map(u=>u.id);
    if (!ids.length || g.rooted()) return;
    g.send({t:'move',ids,...HAMLETS[this.index]});
    g.send({t:'stance',ids,stance:'hold'});
  }
  close() {
    const open = this.index >= 0;
    this.index = -1;
    this.root.hidden = true;
    return open;
  }
  open(g: Game, i: number) {
    if (!g.siege || g.snap?.hamlets[i]?.owner !== g.me) return;
    this.game = g;
    this.index = i;
    this.title.textContent = hamlet(i);
    this.root.hidden = false;
    this.update(g.snap);
  }
  cycle(g:Game) {
    if (!g.snap) return;
    const n = HAMLETS.length;
    for (let k=1;k<=n;k++) {
      const i = (this.index+k)%n;
      if (g.snap.hamlets[i].owner!==g.me) continue;
      this.open(g,i);
      g.lookAt(HAMLETS[i].x,HAMLETS[i].z);
      return;
    }
  }
  update(s: Snapshot) {
    if (this.index<0) return;
    const h = s.hamlets[this.index];
    if (h?.owner!==s.side) { this.close(); return; }
    const list=h.works ?? [], active=list.find(q=>q.left>0);
    this.count.textContent = list.length+' / '+V.slots;
    for (const [k,row] of this.rows) {
      const q = list.find(q=>q.kind===k), cost = V.costs[k];
      row.disabled = !!(q || h.flag || active || list.length>=V.slots);
      const missing = row.disabled ? null : shortfall(s.stock, cost);
      row.classList.toggle('poor', !!missing);
      showDeficit(row.querySelector<HTMLElement>('.deficit')!, missing);
      row.classList.toggle('owned',!!q);
      row.lastElementChild!.textContent = q ? q.left ? q.left+' s' : '✓' : '';
    }
    this.hint.textContent = h.flag ? tr('Atak na wieś. Budowa wstrzymana.') : tr('Budowa trwa {n} s. Zdobywca przejmuje budynki.',{n:V.seconds});
    this.summon.hidden = !list.some(q=>q.kind==='post' && !q.left);
    if (!this.summon.hidden) {
      const n = this.guards(s).length;
      this.summon.disabled = !n;
      this.summon.textContent = n ? tr('Wyślij garnizon')+' · '+n : tr('Brak wolnych żołnierzy');
    }
  }
}
