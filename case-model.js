import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const cases=new Map();
const loader=new GLTFLoader();
export function loadCase(shape){
  if(!cases.has(shape)){
    const url=new URL(import.meta.env.BASE_URL+'cases/'+shape+'.glb',document.baseURI);
    const model=loader.loadAsync(url.href).then(({scene})=>{
      const root=scene.getObjectByName('Showcase');
      if(!root?.getObjectByName('DeckTop') || !root.getObjectByName('OptionalRiser')){
        throw new Error('Showcase model is missing required parts.');
      }
      return root;
    }).catch(error=>{
      cases.delete(shape);
      throw error;
    });
    cases.set(shape,model);
  }
  return cases.get(shape);
}

const surfaces={
  white:{body:'#eeebe5',deck:'#dbd6cc',roughness:.74},
  black:{body:'#222428',deck:'#3b3b3c',roughness:.55},
  wood:{body:'#ffffff',deck:'#b4a290',roughness:.68}
};

export function glassMaterial(){
  const material=new T.MeshPhysicalMaterial({
    color:'#d6e9e1',roughness:.15,metalness:.07,envMapIntensity:2.1,
    ior:1.46,clearcoat:.34,clearcoatRoughness:.15,
    transparent:true,opacity:.019,depthWrite:false,side:T.FrontSide
  });
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>', `
      #include <opaque_fragment>
      vec3 viewer = normalize(vViewPosition);
      float grazing = pow(1.0 - abs(dot(normal, viewer)), 4.0);
      vec3 reflected = inverseTransformDirection(reflect(-viewer, normal), viewMatrix);
      float strip = smoothstep(0.72, 0.94, dot(reflected, normalize(vec3(-0.65, 0.25, -0.72))));
      float softbox = strip * smoothstep(-0.45, 0.30, reflected.y);
      vec3 refracted = refract(-viewer, normal, 1.0 / 1.46);
      float tint = grazing * (0.08 + 0.08 * abs(refracted.y));
      gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.55, 0.76, 0.69), tint);
      gl_FragColor.a = min(0.14, gl_FragColor.a + 0.115 * grazing + 0.035 * softbox);
    `);
  };
  return material;
}

function fitParts(group,palette){
  group.traverse(part=>{
    if(!part.isMesh)return;
    part.userData.sharedCaseGeometry=true;
    const name=part.name;
    if(name.startsWith('Glass_')){
      part.material=palette.glass;
      part.renderOrder=6;
    }else if(name.startsWith('Edge_') || name.startsWith('Join_')&&!name.includes('Silicone')){
      part.material=palette.edge;
      part.renderOrder=7;
    }else if(name.startsWith('Frame_') || name.startsWith('Metal_')&&!name.includes('ShadowPlinth')){
      part.material=palette.metal;
    }else if(name==='PedestalBody'){
      part.material=palette.body;
      part.castShadow=true;
    }else if(name==='DeckTop'){
      part.material=palette.deck;
      part.castShadow=true;
    }else if(name==='Riser_Body'){
      part.material=palette.riser;
    }else part.material=palette.seal;
  });
}

export function assembleCase(model,finish,wood){
  const design=surfaces[finish];
  const palette={
    body:new T.MeshStandardMaterial({
      color:design.body,roughness:design.roughness,map:finish==='wood'?wood():null,envMapIntensity:.62
    }),
    deck:new T.MeshStandardMaterial({color:design.deck,roughness:.85,envMapIntensity:.55}),
    metal:new T.MeshStandardMaterial({color:'#8c7865',metalness:.72,roughness:.34}),
    glass:glassMaterial(),
    edge:new T.MeshPhysicalMaterial({
      color:'#769d8f',roughness:.26,metalness:.24,transparent:true,opacity:.45,depthWrite:false
    }),
    seal:new T.MeshStandardMaterial({color:'#242422',roughness:.87}),
    riser:new T.MeshStandardMaterial({color:'#b3a99a',roughness:.81})
  };
  const part=model.clone(true);
  const riser=part.getObjectByName('OptionalRiser');
  riser.removeFromParent();
  fitParts(part,palette);
  fitParts(riser,palette);
  return {part,riser};
}
