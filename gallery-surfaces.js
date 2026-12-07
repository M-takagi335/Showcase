import * as T from 'three';
import { canvas } from './mask.js';

const finishes={
  wall:{repeat:[3,1.75],variation:13,roughness:[.78,.91],bump:.009,environment:.55},
  floor:{repeat:[4,4],variation:26,roughness:[.51,.71],bump:.010,environment:.78}
};
const maps=new Map();

function noise(size,seed){
  const grid=new Float32Array(size*size);
  let state=seed;
  for(let i=0;i<grid.length;i++){
    state=(Math.imul(1664525,state)+1013904223)>>>0;
    grid[i]=state/4294967296;
  }
  const at=(x,y)=>grid[(y%size)*size+x%size];
  return (u,v)=>{
    const x=u*size,y=v*size,left=Math.floor(x),top=Math.floor(y);
    const dx=x-left,dy=y-top;
    const sx=dx*dx*(3-2*dx),sy=dy*dy*(3-2*dy);
    const a=T.MathUtils.lerp(at(left,top),at(left+1,top),sx);
    const b=T.MathUtils.lerp(at(left,top+1),at(left+1,top+1),sx);
    return T.MathUtils.lerp(a,b,sy);
  };
}

function bake(type){
  const size=256, finish=finishes[type];
  const color=canvas(size,size), detail=canvas(size,size);
  const colorContext=color.getContext('2d'), detailContext=detail.getContext('2d');
  const pigment=colorContext.createImageData(size,size), micro=detailContext.createImageData(size,size);
  const seed=type==='wall'?29:236;
  const cloud=noise(5,seed), patch=noise(15,seed+17), pore=noise(78,seed+31);
  for(let y=0;y<size;y++){
    for(let x=0;x<size;x++){
      const u=x/size,v=y/size,i=(y*size+x)*4;
      const broad=cloud(u,v), regional=patch(u,v), fine=pore(u,v);
      const variation=(1-broad)*.53+(1-regional)*.28+(1-fine)*.19;
      const value=255-finish.variation*variation;
      pigment.data.set([value,value,value,255],i);
      const [low,high]=finish.roughness;
      const roughness=T.MathUtils.lerp(low,high,.68*regional+.32*fine);
      const height=128+(regional-.5)*32+(fine-.5)*98;
      // Three samples red for bump height and green for roughness.
      micro.data.set([height,roughness*255,0,255],i);
    }
  }
  colorContext.putImageData(pigment,0,0);
  detailContext.putImageData(micro,0,0);
  return {color,detail};
}

export function gallerySurface(type){
  if(!maps.has(type))maps.set(type,bake(type));
  const finish=finishes[type], source=maps.get(type);
  const pigment=new T.CanvasTexture(source.color), micro=new T.CanvasTexture(source.detail);
  for(const texture of [pigment,micro]){
    texture.wrapS=texture.wrapT=T.RepeatWrapping;
    texture.repeat.set(...finish.repeat);
    texture.anisotropy=2;
  }
  pigment.colorSpace=T.SRGBColorSpace;
  return new T.MeshStandardMaterial({
    map:pigment,roughness:1,roughnessMap:micro,bumpMap:micro,
    bumpScale:finish.bump,envMapIntensity:finish.environment
  });
}
