import * as T from 'three';

export const defaultRoomPreset='bright';
const ground='#8b8f92';

export const roomPresets={
  bright:{name:'明るい美術館',sky:'#f9f8f4',ambient:.54,reflection:.82,lights:[
    {type:'point',color:'#fff1db',power:5,at:[-2.8,3.9,-.25],range:9}
  ]},
  dark:{name:'暗室展示',sky:'#bbbccb',ambient:.065,reflection:.16,lights:[
    {type:'spot',color:'#ece5d5',power:5,at:[2.8,3.9,-.3],aim:[2.3,1.4,-2.1],angle:.72,edge:.95}
  ]},
  daylight:{name:'自然光',sky:'#e6efff',ambient:.25,reflection:.9,lights:[
    {type:'sun',color:'#fff5e5',power:.92,at:[-5.2,4.1,2.8],aim:[.2,0,-.5],shadow:true},
    {type:'spot',color:'#edf6ff',power:23,at:[-3.3,4.5,1.5],aim:[-.8,1.4,-2.15],angle:.76,edge:.96}
  ]},
  indirect:{name:'間接照明',sky:'#f8ead7',ambient:.29,reflection:.68,lights:[
    {type:'spot',color:'#fff0db',power:20,at:[-1.8,.65,-.45],aim:[-2.1,3.0,-2.18],angle:.79,edge:.98},
    {type:'point',color:'#fff4e5',power:6,at:[2.9,3.8,-.6],range:8}
  ]},
  ceiling:{name:'天井スポット照明',sky:'#d9dbe4',ambient:.22,reflection:.58,lights:[
    {type:'spot',color:'#fff4e0',power:30,at:[-2.2,4.8,-.4],aim:[-2.25,1,-2.17],angle:.44,edge:.83},
    {type:'spot',color:'#fff4e0',power:31,at:[2.1,4.8,-.45],aim:[2.3,1.2,-2.16],angle:.43,edge:.83},
    {type:'spot',color:'#fffaef',power:29,at:[.9,4.8,1.2],aim:[-.35,0,-.7],angle:.45,edge:.72,shadow:true}
  ]},
  wash:{name:'ウォールウォッシャー',sky:'#e9e6e0',ambient:.25,reflection:.53,lights:[
    {type:'spot',color:'#fff4de',power:28,at:[-2.45,3.65,-.65],aim:[-2.3,1.52,-2.19],angle:.88,edge:.96},
    {type:'spot',color:'#fff4de',power:25,at:[2.3,3.65,-.65],aim:[2.35,1.50,-2.19],angle:.88,edge:.96}
  ]},
  warm:{name:'暖色展示室',sky:'#f0deca',ambient:.37,reflection:.62,lights:[
    {type:'spot',color:'#ffd4a0',power:28,at:[-2.8,4,2.3],aim:[-.2,.2,-.82],angle:.85,edge:.92},
    {type:'point',color:'#ffe6bd',power:10,at:[2.8,2.9,-.9],range:8}
  ]},
  cool:{name:'寒色展示室',sky:'#e0eaff',ambient:.41,reflection:.94,lights:[
    {type:'sun',color:'#cbdfff',power:.62,at:[3.1,5.3,2.8],aim:[-.1,.35,-.2]},
    {type:'spot',color:'#d7e9ff',power:18,at:[-2.9,3.45,.2],aim:[-1.7,1.1,-2.13],angle:.74,edge:.92}
  ]}
};

export function makeRoomRig(presetId,allowShadow){
  const preset=roomPresets[presetId];
  const group=new T.Group();
  const hemisphere=new T.HemisphereLight(preset.sky,ground,preset.ambient);
  group.add(hemisphere);
  const lights=[[hemisphere,preset.ambient]];
  for(const item of preset.lights){
    let light;
    if(item.type==='sun'){
      light=new T.DirectionalLight(item.color,item.power);
      Object.assign(light.shadow.camera,{left:-3,right:3,top:3,bottom:-3,near:.4,far:15});
      light.shadow.camera.updateProjectionMatrix();
    }else if(item.type==='spot'){
      light=new T.SpotLight(item.color,item.power,12,item.angle,item.edge,1.7);
      light.shadow.camera.near=.35;
      light.shadow.camera.far=12;
    }else light=new T.PointLight(item.color,item.power,item.range,2);
    light.position.set(...item.at);
    if(item.aim){
      light.target.position.set(...item.aim);
      group.add(light.target);
    }
    if(allowShadow&&item.shadow){
      light.castShadow=true;
      light.shadow.mapSize.set(512,512);
      light.shadow.normalBias=.026;
      light.shadow.bias=-.00025;
      light.shadow.intensity=.42;
    }
    group.add(light);
    lights.push([light,item.power]);
  }
  return {group,lights,reflection:preset.reflection};
}
