import { charters } from '../../shared/frontier.ts';
import type { Kingdom } from '../../shared/types.ts';
import { el } from './dom.ts';
import { ICON } from './icons.ts';
import { tr } from './lang.ts';

export const houses = {
  march: {name:tr('Marchia'), shop:tr('Folwark'), soldier:tr('Pikinier')},
  forge: {name:tr('Żelazne Wzgórza'), shop:tr('Kuźnia rodowa'), soldier:tr('Gwardzista')},
  grove: {name:tr('Zielony Bór'), shop:tr('Leśniczówka'), soldier:tr('Łowca')},
};
export const keys = Object.keys(houses) as Kingdom[];
export class Charter {
  root=el('div',{class:'charter'});
  private current?:Kingdom;
  reset(){
    this.current=undefined;
    this.root.replaceChildren(el('button',{type:'button',onclick:()=>this.choose()},tr('Wybierz królestwo'),' ›'));
  }
  update(k:Kingdom|undefined){
    if(k===this.current)return;
    if(!k)return this.reset();
    this.current=k;
    this.root.replaceChildren(this.badge(k));
  }
  private badge(k:Kingdom){
    const h=houses[k];
    return el('span',{},el('i',{html:ICON[charters[k].soldier]}),el('span',{},el('strong',{},h.name),
      el('small',{},tr('{shop} +15% produkcji',{shop:h.shop})),el('small',{},tr('{soldier} +10% obrażeń',{soldier:h.soldier}))));
  }
  private choose(k?:Kingdom){
    this.root.replaceChildren(el('button',{type:'button',onclick:()=>this.reset()},tr('Wybór na całą partię'),' ×'),
      ...keys.map(q=>el('button',{type:'button','aria-pressed':k===q?'true':'false',onclick:()=>this.choose(q)},this.badge(q))));
    if(k)this.root.append(el('button',{type:'button',class:'seal',onclick:()=>this.send(k)},tr('Zatwierdź wybór · {name}',{name:houses[k].name})));
  }
  private send:(k:Kingdom)=>void;
  constructor(send:(k:Kingdom)=>void){this.send=send;this.reset();}
}
