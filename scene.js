import * as T from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { canvas, png } from './mask.js';
import { assembleCase, glassMaterial, loadCase } from './case-model.js';
import { gallerySurface } from './gallery-surfaces.js';
import { standardLighting } from './lighting.js';
import { defaultRoomPreset, makeRoomRig } from './room-lighting.js';

const dimensions={square:[1.75,1.65,1.55],tall:[1.36,2.26,1.34],wide:[2.35,1.32,1.48],round:[1.69,1.75,1.69]};
export const backgrounds={white:['#d6d5d1','#a7a49c'],black:['#aaa8a5','#696762'],wood:['#c9c2b6','#948577']};
export const defaults={
  shape:'square',material:'white',place:'base',size:100,x:0,y:0,z:0,tilt:0,
  ...standardLighting,lightingPreset:'standard',shadow:true,
  roomPreset:defaultRoomPreset,roomBrightness:100,
  wall:backgrounds.white[0],floor:backgrounds.white[1],
  title:'',artist:'',year:'',medium:'',description:'',
  panel:'stand',px:0,py:0,ps:100,paper:'#f5f0e5',ink:'#292824',angle:[0,0]
};
const clamp=T.MathUtils.clamp;
const rad=T.MathUtils.degToRad;
const keyTints={white:'#fff8ed',warm:'#ffd3a1',cool:'#c7dfff'};
const fillTints={white:'#faf8f4',warm:'#fff1db',cool:'#d0e4ff'};
const ambientTints={white:'#f9f8f4',warm:'#f9e4cb',cool:'#dbe8fa'};

let timber;
const contactCanvases=new Map();

function contactTexture(round){
  if(!contactCanvases.has(round)){
    const c=canvas(128,128),g=c.getContext('2d');
    g.filter='blur(7px)';
    g.fillStyle='#262019';
    g.beginPath();
    if(round)g.ellipse(64,64,47,47,0,0,Math.PI*2);
    else g.roundRect(14,14,100,100,7);
    g.fill();
    contactCanvases.set(round,c);
  }
  return contactCanvases.get(round);
}

function woodTexture(){
  if(timber)return timber;
  const c=canvas(512,512),g=c.getContext('2d');
  const colors=g.createLinearGradient(0,0,512,0);
  for(const [position,color] of [[0,'#70452e'],[.16,'#a57551'],[.37,'#805238'],[.64,'#a47752'],[.82,'#71472f'],[1,'#97714e']]){
    colors.addColorStop(position,color);
  }
  g.fillStyle=colors;g.fillRect(0,0,512,512);
  for(let i=0;i<480;i++){
    const x=i*1.1+Math.sin(i*11)*2;
    g.strokeStyle=i%3?'rgba(220,179,130,.14)':'rgba(52,29,21,.27)';
    g.lineWidth=i%11===0?2:1;
    g.beginPath();g.moveTo(x,0);
    g.bezierCurveTo(x+8*Math.sin(i*.08),120,x-13*Math.sin(i*.11),360,x+3,512);
    g.stroke();
  }
  timber=c;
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
    this.compact=matchMedia('(pointer: coarse)').matches;
    this.renderer=new T.WebGLRenderer({antialias:true,alpha:false,preserveDrawingBuffer:true});
    this.renderer.setClearColor('#dedbd5');
    this.renderer.setPixelRatio(Math.min(devicePixelRatio,this.compact?1.4:1.65));
    this.renderer.toneMapping=T.NeutralToneMapping;
    this.renderer.shadowMap.enabled=true;
    this.renderer.shadowMap.type=T.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate=false;
    this.renderer.toneMappingExposure=1.05;
    this.scene=new T.Scene();
    const pmrem=new T.PMREMGenerator(this.renderer), room=new RoomEnvironment();
    // The reflection map contains floating-point light panels and is baked once per renderer.
    this.environment=pmrem.fromScene(room,0,.1,100,{size:128});
    this.scene.environment=this.environment.texture;
    room.dispose();pmrem.dispose();
    this.camera=new T.PerspectiveCamera(33,1,.1,70);
    this.root=new T.Group();this.scene.add(this.root);
    this.floorMaterial=gallerySurface('floor');
    this.wallMaterial=gallerySurface('wall');
    this.models=new Map();
    this.failedModels=new Set();
    this.modelNotice=document.createElement('p');
    this.modelNotice.className='model-notice';
    this.modelNotice.setAttribute('role','status');
    this.modelNotice.hidden=true;
    parent.append(this.renderer.domElement,this.modelNotice);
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
    const textures=new Set(), materials=new Set();
    this.root.traverse(o=>{
      if(!o.userData.sharedCaseGeometry)o.geometry?.dispose();
      if(o.material && o.material!==this.floorMaterial && o.material!==this.wallMaterial)materials.add(o.material);
      o.shadow?.dispose();
    });
    for(const material of materials){
      for(const key of ['map','alphaMap','bumpMap','roughnessMap'])if(material[key])textures.add(material[key]);
      material.dispose();
    }
    for(const texture of textures)texture.dispose();
    this.root.clear();
  }
  setRoomLighting(s){
    if(this.roomId!==s.roomPreset){
      this.roomRig?.group.removeFromParent();
      this.roomRig?.group.traverse(part=>part.shadow?.dispose());
      this.roomRig=makeRoomRig(s.roomPreset,!this.compact);
      this.scene.add(this.roomRig.group);
      this.roomId=s.roomPreset;
      this.renderer.shadowMap.needsUpdate=true;
    }
    const scale=s.roomBrightness/100;
    for(const [light,power] of this.roomRig.lights)light.intensity=power*scale;
    this.scene.environmentIntensity=.42*s.reflection+.58*this.roomRig.reflection*scale;
  }
  update(s,image){
    this.state=s;this.image=image;
    const shape=s.shape;
    if(!this.models.has(shape) && !this.failedModels.has(shape)){
      this.modelNotice.textContent='ショーケースを読み込み中…';
      this.modelNotice.hidden=false;
      this.pendingShape ??= new Map();
      if(!this.pendingShape.has(shape)){
        const pending=loadCase(shape).then(model=>this.models.set(shape,model)).catch(error=>{
          console.warn('Case model:',error);
          this.failedModels.add(shape);
        }).finally(()=>{
          this.pendingShape.delete(shape);
          if(this.state?.shape===shape)this.update(this.state,this.image);
        });
        this.pendingShape.set(shape,pending);
      }
      this.parent.dataset.caseModel='loading';
      if(!this.root.children.length)this.resize();
      return;
    }
    const model=this.models.get(shape);
    this.modelNotice.hidden=Boolean(model);
    this.modelNotice.textContent=model?'':'3Dモデルを読み込めなかったため、簡易ケースを表示しています。';
    this.parent.dataset.caseModel=model?shape:'fallback';
    this.setRoomLighting(s);
    const unchanged=this.renderedImage===image && this.renderedModel===model && this.renderedState
      && Object.entries(s).every(([key,value])=>
        ['angle','roomPreset','roomBrightness'].includes(key) || value===this.renderedState[key]);
    if(unchanged){
      this.draw();
      return;
    }
    this.renderedState={...s};
    this.renderedImage=image;
    this.renderedModel=model;
    this.clear();
    const root=this.root;
    const [w,h,d]=dimensions[shape], round=shape==='round';
    const base=model?.userData.pedestalHeight ?? .88;
    const deck=model?.userData.deckHeight ?? .94;
    const innerW=model?.userData.interiorWidth ?? w;
    const innerH=model?.userData.interiorHeight ?? h;
    const innerD=model?.userData.interiorDepth ?? d;
    const box=(a,b,c)=>new T.BoxGeometry(a,b,c);
    const solid=(color,roughness=.85)=>new T.MeshStandardMaterial({color,roughness});
    const tex=(source)=>{
      const t=new T.CanvasTexture(source);t.colorSpace=T.SRGBColorSpace;return t;
    };
    const mesh=(geometry,material,x,y,z,parent=root)=>{
      const o=new T.Mesh(geometry,material);o.position.set(x,y,z);parent.add(o);return o;
    };
    const caseShape=(width,height,depth)=>round?new T.CylinderGeometry(width/2,width/2,height,64):box(width,height,depth);
    const loaded=model?assembleCase(model,s.material,()=>tex(woodTexture())):null;
    if(loaded)root.add(loaded.part);
    if(!loaded){
      const baseMaterial=solid({white:'#ede9e1',black:'#222425',wood:'#ffffff'}[s.material],.69);
      if(s.material==='wood')baseMaterial.map=tex(woodTexture());
      mesh(caseShape(w,base,d),baseMaterial,0,base/2,0);
      mesh(caseShape(w+.025,.06,d+.025),solid(s.material==='black'?'#353639':'#e4ded0'),0,base+.03,0);
    }
    const floor=this.floorMaterial,wall=this.wallMaterial;
    floor.color.set(s.floor);wall.color.set(s.wall);
    mesh(box(22,.06,22),floor,0,-.031,0).receiveShadow=true;
    mesh(box(22,12,.08),wall,0,6,-2.22).receiveShadow=true;
    const reveal=new T.Color(s.floor).lerp(new T.Color(s.wall),.38).multiplyScalar(.68);
    mesh(box(22,.014,.018),solid(reveal,.88),0,.006,-2.171);
    root.add(new T.HemisphereLight(ambientTints[s.ambientColor],'#8b8f92',s.ambientPower*.42));
    const fill=new T.SpotLight(fillTints[s.fillColor],s.fillPower,9,.73,.9,1.7);
    fill.position.set(-2.8,3.9,-.25);
    fill.target.position.set(0,deck+.35,0);
    root.add(fill,fill.target);
    const light=new T.SpotLight(keyTints[s.light],s.power,13,s.beam,s.falloff,1.65);
    light.position.set(s.lx,s.ly,s.lz);light.target.position.set(0,deck+.55,0);
    light.castShadow=Boolean(loaded && s.shadow && s.power>0);
    light.shadow.mapSize.set(512,512);
    light.shadow.camera.near=.25;light.shadow.camera.far=16;
    light.shadow.bias=-.00025;light.shadow.normalBias=.017;
    light.shadow.intensity=.18+s.density*.005;
    root.add(light,light.target);
    if(s.shadow){
      const contact=mesh(new T.PlaneGeometry(w+.48,d+.48),new T.MeshBasicMaterial({
        map:tex(contactTexture(round)),transparent:true,opacity:.22+s.density*.003,
        depthWrite:false,toneMapped:false
      }),0,.001,0);
      contact.rotation.x=-Math.PI/2;
    }

    if(!loaded){
      const glass=glassMaterial();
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

    }

    if(image){
      const platform=s.place==='riser'?.25:0;
      const surface=deck+platform;
      const a=image.width/image.height, t=rad(s.tilt), c=Math.abs(Math.cos(t)), n=Math.abs(Math.sin(t));
      const usable=round?.69:1;
      const height=Math.min(innerW*.74*usable/(a*c+n),(innerH-platform)*.65/(a*n+c))*s.size/100;
      const width=height*a;
      const ex=(width*c+height*n)/2,ey=(width*n+height*c)/2;
      const clearance=platform?.085:.04;
      const side=Math.max(0,innerW*usable/2-ex-clearance);
      const depth=platform?Math.min(innerD*.25,innerD/2-.29):innerD*.29;
      const x=s.x/100*side,z=s.z/100*depth;
      const resting=surface+ey+.005;
      const lift=Math.max(0,deck+innerH-ey-.05-resting);
      const y=resting+lift*clamp((s.place==='float'?.42:0)+s.y/155,0,1);
      const holder=new T.Group();holder.position.set(x,y,z);holder.rotation.z=t;root.add(holder);this.art=holder;
      const photo=mesh(new T.PlaneGeometry(width,height),new T.MeshBasicMaterial({
        // Preserve the original photo colors independently of the gallery lighting and exposure.
        map:tex(image),transparent:true,alphaTest:.018,side:T.DoubleSide,toneMapped:false
      }),0,0,0,holder);
      photo.renderOrder=4;
      const riserWidth=Math.min(w*.71,Math.max(.46,ex*2+.12));
      if(platform && loaded){
        loaded.riser.position.set(x,deck,z);
        loaded.riser.scale.set(riserWidth,platform,.52);
        root.add(loaded.riser);
      }else if(platform)mesh(box(riserWidth,platform,.52),solid('#b3a99a'),x,deck+platform/2,z);
      if(s.shadow){
        const shadow=canvas(384,384),g=shadow.getContext('2d');
        const projection=canvas(shadow.width,shadow.height), ink=projection.getContext('2d');
        const resolution=shadow.width;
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
          return [(sx-left)/receiverWidth*resolution,(front-sz)/receiverDepth*resolution];
        };
        g.save();
        if(round&&!platform){g.beginPath();g.arc(resolution/2,resolution/2,resolution/2-2,0,Math.PI*2);g.clip();}
        g.globalAlpha=s.density/100;
        g.filter='blur('+Math.max(.2,s.blur*.14+(y-resting)*3)+'px)';
        for(let row=0;row<32;row++){
          const v=row/32, end=(row+1)/32;
          const a0=point(0,v),b0=point(1,v),a1=point(0,end);
          ink.setTransform(b0[0]-a0[0],b0[1]-a0[1],a1[0]-a0[0],a1[1]-a0[1],a0[0],a0[1]);
          ink.drawImage(silhouette,0,image.height*v,image.width,image.height/32,0,0,1,1.035);
        }
        g.drawImage(projection,0,0);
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
        const mount=new T.Vector3(0,-width*.17,-.047)
          .applyEuler(panel.rotation).add(panel.position);
        mesh(box(.056,.048,.048),solid('#716a61'),0,-width*.17,-.028,panel);
        const footHeight=.035;
        const postHeight=mount.y-footHeight;
        mesh(box(.038,postHeight,.035),solid('#716a61'),
          mount.x,footHeight+postHeight/2,mount.z).castShadow=true;
        mesh(box(.38,footHeight,.35),solid('#716a61'),mount.x,footHeight/2,mount.z).castShadow=true;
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
    this.renderer.shadowMap.needsUpdate=true;
    this.draw();
  }
  draw(){
    if(!this.state)return;
    const [w,h]=dimensions[this.state.shape];
    const [x,y]=this.state.angle;
    const hasPanel=[this.state.title,this.state.artist,this.state.description,this.state.year,this.state.medium].some(value=>value.trim());
    const target=new T.Vector3(hasPanel&&['wall','stand'].includes(this.state.panel)?.26:0,(h+.88)*.49,0);
    const horizontal=rad(13+x), vertical=rad(10+y);
    const distance=Math.max(5.1,(h+.88)*2.12,(w+1.34)/(Math.max(.58,this.camera.aspect)*.53));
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
    await this.pendingShape?.get(this.state.shape);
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
    this.roomRig?.group.removeFromParent();
    this.roomRig?.group.traverse(part=>part.shadow?.dispose());
    for(const material of [this.floorMaterial,this.wallMaterial]){
      material.map.dispose();material.bumpMap.dispose();material.dispose();
    }
    this.renderer.dispose();this.renderer.forceContextLoss();this.renderer.domElement.remove();this.modelNotice.remove();
    this.state=null;
  }
}
