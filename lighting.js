export const lightColors={white:'白色',warm:'暖色',cool:'寒色'};
export const standardLighting={
  lx:-2, ly:4.6, lz:3, power:28, light:'white',
  fillPower:7.8, fillColor:'warm', ambientPower:.92, ambientColor:'white',
  density:55, blur:25, reflection:.82, beam:.66, falloff:.72
};

function preset(name,overrides){
  return {name,settings:{...standardLighting,...overrides}};
}

export const lightingPresets={
  standard:preset('標準展示',{}),
  even:preset('正面均一',{
    lx:0,ly:4.5,lz:4.5,power:21,fillPower:18,fillColor:'white',ambientPower:1.26,
    density:23,blur:64,reflection:.72,beam:.80,falloff:.86
  }),
  left:preset('左上スポット',{
    lx:-3.4,ly:5.4,lz:2.1,power:43,fillPower:5.5,ambientPower:.74,
    density:65,blur:31,reflection:.76,beam:.53,falloff:.61
  }),
  right:preset('右上スポット',{
    lx:3.4,ly:5.4,lz:2.1,power:43,fillPower:5.5,ambientPower:.74,
    density:65,blur:31,reflection:.76,beam:.53,falloff:.61
  }),
  soft:preset('やわらか展示',{
    lx:-1.5,ly:5.1,lz:3.6,power:23,fillPower:14,ambientPower:1.18,
    density:35,blur:82,reflection:.76,beam:.81,falloff:.93
  }),
  dramatic:preset('ドラマチック',{
    lx:-3.4,ly:4.4,lz:1.4,power:59,fillPower:2.5,fillColor:'cool',ambientPower:.34,
    ambientColor:'cool',density:78,blur:23,reflection:.45,beam:.43,falloff:.50
  }),
  luxury:preset('高級展示',{
    lx:2.1,ly:5.2,lz:-1.8,power:37,light:'warm',fillPower:6.7,fillColor:'white',ambientPower:.59,
    density:58,blur:47,reflection:1.06,beam:.56,falloff:.77
  }),
  warm:preset('暖色ギャラリー',{
    lx:-2.2,ly:4.6,lz:2.7,power:35,light:'warm',fillPower:11,fillColor:'warm',ambientPower:.97,
    ambientColor:'warm',density:46,blur:54,reflection:.73,beam:.72,falloff:.81
  }),
  cool:preset('寒色ギャラリー',{
    lx:1.7,ly:5.3,lz:3.2,power:37,light:'cool',fillPower:8.5,fillColor:'cool',ambientPower:.90,
    ambientColor:'cool',density:49,blur:49,reflection:.93,beam:.68,falloff:.80
  })
};
