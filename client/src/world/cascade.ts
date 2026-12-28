import * as THREE from 'three';
import { Geo, U, rng, solidMat } from './geo.ts';

/** Local +z runs out from the spring, over the lip and into the tarn. */
export function cascade(){
  const group=new THREE.Group(), stone=new Geo(457), r=rng(754);
  const lip=61, top=22.36;
  for(const k of [-1,1]){
    for(let i=0;i<13;i++){
      const d=i*.85;
      stone.lump(.7+r()*1.25,i%2?'#60696c':'#77776f',k*(3.25+r()*.9),21.66-Math.max(0,d-6)**2*.36,55+d,.35,1,1+r());
    }
    for(let i=0;i<13;i++)stone.lump(.7+r()*1.6,'#626463',k*(4+r()*2),-.18,68+i*.86,.31,1,.6+r());
  }
  for(let i=0;i<6;i++)stone.lump(1+r(),i%2?'#828478':'#5d655b',i*1.35-3.4,21.95,54+r(),.32,1,1.3);
  const outcrop=new THREE.Mesh(stone.build(),solidMat());outcrop.castShadow=outcrop.receiveShadow=true;group.add(outcrop);
  // Equal time intervals yield a parabolic sheet. UVs follow the water rather than world height.
  const sheet=new THREE.PlaneGeometry(1,1,24,38),pos=sheet.attributes.position;
  for(let i=0;i<pos.count;i++){
    const u=pos.getX(i)*2,t=.5-pos.getY(i),f=Math.max(0,(t-.28)/.72);
    pos.setXYZ(i,u*(3.06-.65*f+.32*Math.sin(t*7)+.12*Math.cos(21*u)),top-23.1*f*f+.11*Math.cos(29*u)+.07*r(),
      lip+Math.min(0,t-.28)*25+15*f+.29*Math.sin(u*19)*f);
  }
  sheet.computeVertexNormals();
  const mat=new THREE.ShaderMaterial({
    uniforms:{clock:U.uTime,dusk:U.uDusk},side:THREE.DoubleSide,
    vertexShader:`varying vec2 v;
      void main(){v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 v;uniform float clock,dusk;
      void main(){
        float x=v.x+.006*sin(21.*v.y+clock*5.);
        float a=sin(174.*x+sin(54.*x)*2.);
        float streak=sin(v.y*33.+clock*10.+sin(93.*x)*2.);
        streak+=.46*sin(v.y*94.+clock*29.+sin(61.*x));
        float foam=smoothstep(.72,1.75,streak+.94*a)+.52*smoothstep(.58,.8,v.y)*(1.-smoothstep(.76,.87,v.y));
        foam+=(1.-smoothstep(.0,.23,v.y))*.68;
        vec3 c=mix(vec3(.045,.31,.36),vec3(.28,.64,.76),.42+.2*a+.26*(1.-v.y));
        gl_FragColor=vec4(mix(c,vec3(.89,.99,1.),clamp(foam,0.,.78))*(1.-.77*dusk),1.);
        #include <colorspace_fragment>
      }`
  });
  group.add(new THREE.Mesh(sheet,mat));
  const froth=new Geo(87);
  for(let i=0;i<66;i++){
    const a=r()*Math.PI*2,d=Math.sqrt(r())*4.6;
    froth.lump(.58+r()*.95,i%3?'#d3eef0':'#72bec4',Math.sin(a)*d,.14,76+Math.cos(a)*d*.69,.28,0,.26+(1-d/5)*.8);
  }
  group.add(new THREE.Mesh(froth.build(),solidMat()));
  // The spray follows short ballistic arcs above the foam. One draw call for both fine and coarse droplets.
  const spray=new THREE.BufferGeometry(), seeds=[];
  for(let i=0;i<180;i++)seeds.push(r()*2-1,r(),r());
  spray.setAttribute('position',new THREE.Float32BufferAttribute(seeds,3));
  spray.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,2,76),9);
  group.add(new THREE.Points(spray,new THREE.ShaderMaterial({
    uniforms:{clock:U.uTime,dusk:U.uDusk},transparent:true,depthWrite:false,
    vertexShader:`uniform float clock; varying float opacity;
      void main(){
        float t=fract(position.z+clock*(.75+position.y));
        vec3 p=vec3(position.x*(2.5+t*2.),.6+(6.+10.*position.y)*t*(1.-t),75.+3.*t+sin(28.*position.z));
        vec4 eye=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp(170./max(1.,-eye.z),1.,9.);
        opacity=.75*(1.-t);
      }`,
    fragmentShader:`uniform float dusk; varying float opacity;
      void main(){
        float a=1.-smoothstep(.2,.5,length(gl_PointCoord-.5));
        gl_FragColor=vec4(vec3(.82,.96,1.)*(1.-.7*dusk),a*opacity);
        #include <colorspace_fragment>
      }`
  })));
  return group;
}
