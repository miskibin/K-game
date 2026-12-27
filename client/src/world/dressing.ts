import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { el } from '../dom.ts';
import { tr } from '../lang.ts';
import { dress } from '../skins.ts';
import type { Look } from '../../../shared/types.ts';
import { mannequin, type PreviewRole } from './figure.ts';

/** The wardrobe renders a single model on demand. No battlefield, baked
 * portraits, pick buffers or game post processing are needed here. */
export class Dressing {
  private view = el('canvas', { 'aria-label': tr('Podgląd postaci') });
  private scene = new THREE.Scene();
  private person = new THREE.Group();
  private camera = new THREE.OrthographicCamera(-1.7,1.7,2.13,-2.13,.1,30);
  private cloth = new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide});
  private renderer = new THREE.WebGLRenderer({canvas:this.view, alpha:true, antialias:true});
  private observer = new ResizeObserver(() => this.resize());
  private roles = el('div', {class:'fittings'});
  private role: PreviewRole = 'king';
  private key = '';
  private pending?: Look;
  private dirty = true;
  private siege = true;
  private left = this.turnButton(-1);
  private right = this.turnButton(1);
  readonly root = el('div',{class:'fitting'},
    el('div',{class:'turntable'},this.view,this.left,this.right),this.roles);

  constructor(){
    const light = (col:string,power:number,x:number,y:number,z:number)=>{
      const sun = new THREE.DirectionalLight(col,power);
      sun.position.set(x,y,z);
      this.scene.add(sun);
    };
    this.scene.add(new THREE.HemisphereLight('#fff8eb','#ceadc0',1.55),this.person);
    light('#ffead3',2.45,-4,5,4);
    light('#a7d8ff',2.5,2,3,-4);
    light('#ffe6af',1.1,4,0,1);
    this.camera.position.set(0,3.12,10);
    this.camera.lookAt(0,1.62,0);
    const base = (r:number,h:number,y:number,color:string) => {
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(r,r+.015,h,56),
        new THREE.MeshStandardMaterial({color,roughness:.74}));
      disc.position.y=y;this.scene.add(disc);
    };
    base(1.43,.17,-.155,'#333348');
    base(1.445,.029,-.081,'#c9954c');
    base(1.406,.066,-.034,'#6e6470');
    // Contact shade rotates with the feet.
    const shade = el('canvas',{width:64,height:64}), ctx=shade.getContext('2d')!;
    const fade=ctx.createRadialGradient(32,32,1,32,32,32);
    fade.addColorStop(0,'#1b112bee');fade.addColorStop(1,'#1b112b00');
    ctx.fillStyle=fade;ctx.fillRect(0,0,64,64);
    const shadow=new THREE.Mesh(new THREE.PlaneGeometry(2.42,1.82),new THREE.MeshBasicMaterial({
      map:new THREE.CanvasTexture(shade),transparent:true,depthWrite:false
    }));
    shadow.rotation.x=-Math.PI/2;shadow.position.y=.006;this.scene.add(shadow);
    let x=0;
    this.view.onpointerdown=e=>{this.view.setPointerCapture(e.pointerId);x=e.clientX};
    this.view.onpointermove=e=>{
      if(!this.view.hasPointerCapture(e.pointerId))return;
      this.turn((e.clientX-x)*.014); x=e.clientX;
    };
    this.view.addEventListener('webglcontextrestored',()=>{this.dirty=true});
  }

  private turnButton(k:number){
    return el('button',{type:'button','aria-label':k<0?tr('Obróć w lewo'):tr('Obróć w prawo'),
      onclick:()=>this.turn(k*Math.PI/6)},k<0?'‹':'›');
  }
  private turn(rad:number){this.person.rotation.y+=rad;this.dirty=true}
  private resize(){
    const w=this.view.clientWidth,h=this.view.clientHeight;
    if(!w||!h)return;
    const ratio=Math.min(devicePixelRatio,2,1100/Math.max(w,h));
    this.renderer.setSize(Math.round(w*ratio),Math.round(h*ratio),false);
    this.camera.right=2.13*w/h;this.camera.left=-this.camera.right;
    this.camera.updateProjectionMatrix();this.dirty=true;
  }
  open(look: Look, siege:boolean){
    this.siege=siege;this.role='king';this.person.rotation.y=-.32;
    this.observer.observe(this.view);
    this.resize();this.change(look);
  }
  close(){this.observer.disconnect()}
  change(look: Look, monarch=false){
    if(monarch)this.role='king';
    this.pending=look;
  }
  private fit(look: Look){
    const choices: [PreviewRole,string][] = [['king',look.queen?tr('Królowa'):tr('Król')],
      ['knight',tr('Rycerz')],['peasant',tr('Chłop')],['thief',tr('Szpieg')]];
    if(this.siege) choices.push(['templar',tr('Templariusz')]);
    else choices.push(['witch',tr('Wiedźma')],[null,tr('Kaptur')]);
    this.roles.replaceChildren(...choices.map(([role,name])=>el('button',{
      type:'button','aria-pressed':String(this.role===role),onclick:()=>{
        if(role!==this.role){this.role=role;this.change(look)}
      }
    },name)));
    const skin=dress(look), key=skin.name+'/'+this.role+'/'+this.siege;
    if(key===this.key)return;
    this.key=key;
    for(const mesh of this.person.children) (mesh as THREE.Mesh).geometry.dispose();
    this.person.clear();
    for(const geometry of mannequin(skin,this.role,this.siege)){
      if(this.siege)toCreasedNormals(geometry,Math.PI*.34);
      this.person.add(new THREE.Mesh(geometry,this.cloth));
    }
    this.dirty=true;
  }
  draw(){
    if(this.pending){this.fit(this.pending);this.pending=undefined}
    if(!this.dirty)return;
    this.renderer.render(this.scene,this.camera);
    this.dirty=false;
  }
}
