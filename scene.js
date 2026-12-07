import * as T from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { canvas, png } from './mask.js';

const dimensions={square:[1.75,1.65,1.55],tall:[1.36,2.26,1.34],wide:[2.35,1.32,1.48],round:[1.69,1.75,1.69]};
export const backgrounds={white:['#dedbd5','#a9a59d'],black:['#aaa8a5','#696762'],wood:['#c9c2b6','#948577']};
export const defaults={
  shape:'square',material:'white',place:'base',size:100,x:0,y:0,z:0,tilt:0,
  lx:-2,lz:3,ly:4.6,power:28,light:'white',shadow:true,density:55,blur:25,
  wall:backgrounds.white[0],floor:backgrounds.white[1],
  title:'',artist:'',year:'',medium:'',description:'',
  panel:'stand',px:0,py:0,ps:100,paper:'#f5f0e5',ink:'#292824',angle:[0,0]
};
const clamp=T.MathUtils.clamp;
const rad=T.MathUtils.degToRad;

function woodTexture() {
  const c=canvas(512,512), g=c.getContext('2d');
  g.fillStyle='#946544';g.fillRect(0,0,512,512);
  for(let i=0;i<260;i++){
    g.strokeStyle=i%3?'rgba(249,199,141,.14)':'rgba(53,27,14,.18)';
    g.lineWidth=i%5===0?2:1;
    const x=i*2+Math.sin(i*13)*3;
    g.beginPath();g.moveTo(x,0);g.bezierCurveTo(x+13,150,x-10,350,x+3,512);g.stroke();
  }
  return c;
}
function wrap(g,text,width){
  const lines=[];
  for(const paragraph of text.split(/\r?\n/)){
    let line='';
    for(const char of paragraph){
      if(line && g.measureText(line+char).width>width){lines.push(line);line='';}
      line+=char;
    }
    lines.push(line);
  }
  return lines;
}
function labelTexture(s) {
  const c=canvas(1536,960), g=c.getContext('2d');
  g.fillStyle=s.paper;g.fillRect(0,0,c.width,c.height);
  g.fillStyle=s.ink;g.textBaseline='top';
  const fields=[
    [s.title.trim(),1.55,'Georgia, "Yu Mincho", serif'],
    [[s.artist,s.year,s.medium].map(x=>x.trim()).filter(Boolean).join('  /  '),.85,'sans-serif'],
    [s.description.trim(),1,'sans-serif']
  ].filter(([value])=>value);
  let block=[];
  for(let size=76;size>=12;size-=2){
    block=fields.map(([value,scale,family])=>{
      const fontSize=Math.floor(size*scale);
      const font=fontSize+'px '+family;
      g.font=font;
      return {font,lines:wrap(g,value,1360),height:Math.ceil(fontSize*1.37)};
    });
    if(block.reduce((sum,row)=>sum+row.height*row.lines.length+32,0)<=820) break;
  }
  let y=78;
  for(const row of block){
    g.font=row.font;
    for(const line of row.lines){
      if(y+row.height>904){g.fillText('…',80,y);return c;}
      g.fillText(line,80,y);
      y+=row.height;
    }
    y+=32;
  }
  return c;
}
export class Gallery {
  constructor(parent,onAngle=()=>{}){
    this.parent=parent;this.onAngle=onAngle;
    this.renderer=new T.WebGLRenderer({antialias:true,alpha:false,preserveDrawingBuffer:true});
    this.renderer.setClearColor('#dedbd5');
    this.renderer.setPixelRatio(Math.min(devicePixelRatio,1.65));
    this.renderer.toneMapping=T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure=1.42;
    this.scene=new T.Scene();
    const pmrem=new T.PMREMGenerator(this.renderer), room=new RoomEnvironment();
    this.environment=pmrem.fromScene(room,0);
    this.scene.environment=this.environment.texture;
    room.dispose();pmrem.dispose();
    this.camera=new T.PerspectiveCamera(33,1,.1,70);
    this.root=new T.Group();this.scene.add(this.root);
    parent.append(this.renderer.domElement);
    this.renderer.domElement.setAttribute('aria-label','ショーケースの3D展示');
    this.observer=new ResizeObserver(()=>this.resize());
    this.observer.observe(parent);
    let drag=null;
    const element=this.renderer.domElement;
    element.addEventListener('pointerdown',e=>{
      if(!this.state || !e.isPrimary || e.button!==0)return;
      element.setPointerCapture(e.pointerId);
      drag=[e.clientX,e.clientY,...this.state.angle];
    });
    element.addEventListener('pointermove',e=>{
      if(!drag || !e.isPrimary)return;
      this.state.angle=[clamp(drag[2]+(drag[0]-e.clientX)*.12,-20,20),clamp(drag[3]+(e.clientY-drag[1])*.12,-12,13)];
      this.onAngle(this.state.angle);this.draw();
    });
    for(const event of ['pointerup','pointercancel','lostpointercapture'])element.addEventListener(event,()=>drag=null);
  }
  resize(){
    if(!this.parent.clientWidth || !this.parent.clientHeight)return;
    this.renderer.setSize(this.parent.clientWidth,this.parent.clientHeight,false);
    this.camera.aspect=this.parent.clientWidth/this.parent.clientHeight;
    this.camera.updateProjectionMatrix();
    this.draw();
  }
  clear(){
    const textures=new Set();
    this.root.traverse(o=>{
      o.geometry?.dispose();
      if(o.material){
        for(const key of ['map','alphaMap']) if(o.material[key]) textures.add(o.material[key]);
        o.material.dispose();
      }
    });
    for(const texture of textures)texture.dispose();
    this.root.clear();
  }
  update(s,image){
    this.state=s;
    this.clear();
    const root=this.root;
    const [w,h,d]=dimensions[s.shape], round=s.shape==='round', base=.88, deck=base+.06;
    const box=(a,b,c)=>new T.BoxGeometry(a,b,c);
    const solid=(color,roughness=.85)=>new T.MeshStandardMaterial({color,roughness});
    const tex=(source)=>{
      const t=new T.CanvasTexture(source);t.colorSpace=T.SRGBColorSpace;return t;
    };
    const mesh=(geometry,material,x,y,z,parent=root)=>{
      const o=new T.Mesh(geometry,material);o.position.set(x,y,z);parent.add(o);return o;
    };
    const caseShape=(width,height,depth)=>round?new T.CylinderGeometry(width/2,width/2,height,64):box(width,height,depth);
    const baseMaterial=solid({white:'#ede9e1',black:'#222425',wood:'#ffffff'}[s.material],.55);
    if(s.material==='wood')baseMaterial.map=tex(woodTexture());
    mesh(caseShape(w,base,d),baseMaterial,0,base/2,0);
    mesh(caseShape(w+.025,.06,d+.025),solid(s.material==='black'?'#353639':'#e4ded0'),0,base+.03,0);
    mesh(box(22,.06,22),solid(s.floor),0,-.031,0);
    mesh(box(22,12,.08),solid(s.wall),0,6,-2.22);
    mesh(box(22,.045,.055),solid(s.floor),0,.023,-2.15);
    root.add(new T.HemisphereLight('#fff6e9','#8e9096',1.2));
    const light=new T.SpotLight(({white:'#fff8ed',warm:'#ffd3a1',cool:'#c7dfff'})[s.light],s.power,13,.66,.72,1.65);
    light.position.set(s.lx,s.ly,s.lz);light.target.position.set(0,deck+.55,0);
    root.add(light,light.target);

    const glass=new T.MeshPhysicalMaterial({
      color:'#dcefeb',roughness:.12,metalness:.25,envMapIntensity:1.5,
      // A single subtle outer glass layer avoids washing out the artwork.
      transparent:true,opacity:.035,depthWrite:false,side:T.FrontSide
    });
    const glassMesh=mesh(round?new T.CylinderGeometry(w/2,w/2,h,64,1,true):box(w,h,d),glass,0,deck+h/2,0);
    glassMesh.renderOrder=6;
    const edge=new T.MeshStandardMaterial({color:'#9aaea9',transparent:true,opacity:.47,metalness:.35,roughness:.25,depthWrite:false});
    if(round){
      const cap=mesh(new T.CircleGeometry(w/2,64),glass,0,deck+h,0);cap.rotation.x=-Math.PI/2;cap.renderOrder=6;
      for(const height of [deck,deck+h]){
        const rim=mesh(new T.TorusGeometry(w/2,.012,8,64),edge,0,height,0);
        rim.rotation.x=Math.PI/2;rim.renderOrder=7;
      }
    } else {
      for(const x of [-w/2,w/2])for(const z of [-d/2,d/2])mesh(box(.012,h,.012),edge,x,deck+h/2,z).renderOrder=7;
      for(const height of [deck,deck+h]){
        for(const x of [-w/2,w/2])mesh(box(.012,.012,d),edge,x,height,0).renderOrder=7;
        for(const z of [-d/2,d/2])mesh(box(w,.012,.012),edge,0,height,z).renderOrder=7;
      }
    }

    if(image){
      const platform=s.place==='riser'?.25:0;
      const surface=deck+platform;
      const a=image.width/image.height, t=rad(s.tilt), c=Math.abs(Math.cos(t)), n=Math.abs(Math.sin(t));
      const usable=round?.69:1;
      const height=Math.min(w*.76*usable/(a*c+n),(h-platform)*.65/(a*n+c))*s.size/100;
      const width=height*a;
      const ex=(width*c+height*n)/2,ey=(width*n+height*c)/2;
      const side=Math.max(0,w*usable/2-ex-.035), depth=d*.31;
      const x=s.x/100*side,z=s.z/100*depth;
      const resting=surface+ey+.005;
      const lift=Math.max(0,deck+h-ey-.05-resting);
      const y=resting+lift*clamp((s.place==='float'?.42:0)+s.y/155,0,1);
      const holder=new T.Group();holder.position.set(x,y,z);holder.rotation.z=t;root.add(holder);this.art=holder;
      const photo=mesh(new T.PlaneGeometry(width,height),new T.MeshBasicMaterial({
        // Preserve the original photo colors independently of the gallery lighting and exposure.
        map:tex(image),transparent:true,alphaTest:.018,side:T.DoubleSide,toneMapped:false,depthWrite:false
      }),0,0,0,holder);
      photo.renderOrder=4;
      const riserWidth=Math.min(w*.71,Math.max(.46,ex*2+.12));
      if(platform)mesh(box(riserWidth,platform,.52),solid('#b3a99a'),x,deck+platform/2,z);
      if(s.shadow){
        const shadow=canvas(512,512),g=shadow.getContext('2d');
        const receiverWidth=platform?riserWidth:w,receiverDepth=platform?.52:d;
        const left=(platform?x:0)-receiverWidth/2,front=(platform?z:0)+receiverDepth/2;
        const silhouette=canvas(image.width,image.height),sg=silhouette.getContext('2d');
        sg.drawImage(image,0,0);sg.globalCompositeOperation='source-in';sg.fillStyle='#302921';sg.fillRect(0,0,image.width,image.height);
        const point=(u,v)=>{
          const dx=(u-.5)*width,dy=(.5-v)*height;
          const qx=x+dx*Math.cos(t)-dy*Math.sin(t),qy=y+dx*Math.sin(t)+dy*Math.cos(t);
          const scale=(light.position.y-surface)/Math.max(.12,light.position.y-qy);
          const sx=light.position.x+(qx-light.position.x)*scale;
          const sz=light.position.z+(z-light.position.z)*scale;
          return [(sx-left)/receiverWidth*512,(front-sz)/receiverDepth*512];
        };
        g.save();
        if(round&&!platform){g.beginPath();g.arc(256,256,253,0,Math.PI*2);g.clip();}
        g.globalAlpha=s.density/100;
        g.filter='blur('+Math.max(.2,s.blur*.21+(y-resting)*2)+'px)';
        for(let row=0;row<32;row++){
          const v=row/32, end=(row+1)/32;
          const a0=point(0,v),b0=point(1,v),a1=point(0,end);
          g.setTransform(b0[0]-a0[0],b0[1]-a0[1],a1[0]-a0[0],a1[1]-a0[1],a0[0],a0[1]);
          g.drawImage(silhouette,0,image.height*v,image.width,image.height/32,0,0,1,1.035);
        }
        g.restore();
        const sh=mesh(new T.PlaneGeometry(receiverWidth,receiverDepth),new T.MeshBasicMaterial({map:tex(shadow),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}),left+receiverWidth/2,surface+.003,front-receiverDepth/2);
        sh.rotation.x=-Math.PI/2;sh.renderOrder=2;
      }
    } else this.art=null;

    if([s.title,s.artist,s.year,s.medium,s.description].some(value=>value.trim())){
      const size=s.ps/100, shift=s.px/100, up=s.py/100;
      const panel=new T.Group();root.add(panel);
      let width;
      if(s.panel==='wall'){width=.98*size;panel.position.set(w/2+.69+shift*.35,1.8+up*.45,-2.173);}
      if(s.panel==='stand'){
        width=.78*size;panel.position.set(w/2+.58+shift*.38,1.03+up*.32,d*.23);panel.rotation.x=-.21;
        mesh(box(.042,panel.position.y,.05),solid('#716a61'),panel.position.x,panel.position.y/2,panel.position.z);
        mesh(box(.38,.035,.35),solid('#716a61'),panel.position.x,.017,panel.position.z);
      }
      if(s.panel==='base'){
        width=Math.min(w*.54,.8*size);
        const x=shift*(w/2-width/2-.035);
        const z=round?Math.sqrt((w/2)**2-x*x):d/2;
        panel.position.set(x,clamp(.48+up*.24,width*.32,base-width*.32),z+.018);
        if(round)panel.rotation.y=Math.asin(x/(w/2));
      }
      if(s.panel==='inside'){
        width=Math.min(w*.32,.49*size);
        panel.position.set(clamp(w*.24+shift*.17,-w*.29,w*.29),deck+width*.31+clamp(up,0,1)*.06,d*.27);
        panel.rotation.x=-.26;
      }
      mesh(box(width,width*.625,.022),solid(s.paper),0,0,0,panel);
      mesh(new T.PlaneGeometry(width,width*.625),new T.MeshBasicMaterial({map:tex(labelTexture(s)),toneMapped:false}),0,0,.0115,panel);
    }
    this.draw();
  }
  draw(){
    if(!this.state)return;
    const [w,h]=dimensions[this.state.shape];
    const [x,y]=this.state.angle;
    const hasPanel=[this.state.title,this.state.artist,this.state.description,this.state.year,this.state.medium].some(value=>value.trim());
    const target=new T.Vector3(hasPanel&&['wall','stand'].includes(this.state.panel)?.26:0,(h+.88)*.49,0);
    const horizontal=rad(13+x), vertical=rad(10+y);
    const distance=Math.max(5.1,(h+.88)*1.94,(w+1.34)/(Math.max(.58,this.camera.aspect)*.53));
    this.camera.position.copy(target).add(new T.Vector3(
      Math.sin(horizontal)*Math.cos(vertical)*distance,
      Math.sin(vertical)*distance,
      Math.cos(horizontal)*Math.cos(vertical)*distance
    ));
    this.camera.lookAt(target);
    if(this.art)this.art.rotation.y=rad(x*.66+7);
    this.renderer.render(this.scene,this.camera);
  }
  async export(width=2000,aspect=this.camera.aspect){
    const height=Math.round(width/clamp(aspect,.7,2.6));
    const oldAspect=this.camera.aspect;
    const previous=this.renderer.getSize(new T.Vector2()),ratio=this.renderer.getPixelRatio();
    const snapshot=canvas(width,height);
    try {
      this.renderer.setPixelRatio(1);this.renderer.setSize(width,height,false);
      this.camera.aspect=width/height;this.camera.updateProjectionMatrix();this.draw();
      snapshot.getContext('2d').drawImage(this.renderer.domElement,0,0);
    } finally {
      this.renderer.setPixelRatio(ratio);this.renderer.setSize(previous.x,previous.y,false);
      this.camera.aspect=oldAspect;this.camera.updateProjectionMatrix();this.draw();
    }
    return png(snapshot);
  }
  dispose(){
    this.observer.disconnect();this.clear();this.environment.dispose();
    this.renderer.dispose();this.renderer.forceContextLoss();this.renderer.domElement.remove();
  }
}
