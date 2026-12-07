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
    color:'#f2faf6',roughness:.115,metalness:0,envMapIntensity:2.35,
    ior:1.46,clearcoat:.12,clearcoatRoughness:.13,
    transparent:true,opacity:.011,depthWrite:false,side:T.FrontSide
  });
  material.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>','#include <common>\nvarying vec3 vPanePosition;')
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vPanePosition = (modelMatrix * vec4(transformed, 1.0)).xyz;
      `);
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>','#include <common>\nvarying vec3 vPanePosition;')
      .replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        // Small surface waviness breaks up highlights without a texture or extra render pass.
        vec2 ripple = vec2(
          sin(dot(vPanePosition, vec3(37.0, 42.0, 27.0))),
          cos(dot(vPanePosition, vec3(26.0, -35.0, 39.0)))
        );
        normal = normalize(normal + vec3(ripple * 0.003, 0.0));
      `)
      .replace('#include <opaque_fragment>',`
        #include <opaque_fragment>
        vec3 viewer = normalize(vViewPosition);
        float incident = clamp(dot(normal, viewer), 0.0, 1.0);
        float grazing = pow(1.0 - incident, 4.0);
        // Dielectric reflection for an IOR of 1.46, with a cap for angled views.
        float fresnel = 0.035 + 0.965 * grazing;
        vec3 reflected = inverseTransformDirection(reflect(-viewer, normal), viewMatrix);
        float panel = smoothstep(0.84, 0.97, dot(reflected, normalize(vec3(-0.48, 0.14, 0.86))));
        float verticalPanel = smoothstep(0.10, 0.19, reflected.x)
          * (1.0 - smoothstep(0.25, 0.36, reflected.x))
          * smoothstep(0.12, 0.60, reflected.z);
        panel = max(panel, 0.88 * verticalPanel);
        float reflection = clamp(length(reflectedLight.indirectSpecular), 0.0, 1.0);
        float edge = smoothstep(0.50, 0.91, grazing);
        vec3 tint = mix(vec3(1.0), vec3(0.72, 0.91, 0.85), edge);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.79, 0.85, 0.88), panel * 0.32) * tint;
        float offAxis = smoothstep(0.08, 0.46, 1.0 - incident);
        gl_FragColor.a = min(0.21, gl_FragColor.a + 0.13 * fresnel
          + (0.009 + 0.065 * offAxis) * panel + 0.014 * offAxis * reflection);
      `);
  };
  // Full scene transmission requires an additional pass and misses transparent artwork.
  // The pane blends only reflected light so the transparent photo stays legible.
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
      color:'#74978c',roughness:.25,ior:1.46,envMapIntensity:1.1,transparent:true,opacity:.43,depthWrite:false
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
