import * as ort from 'onnxruntime-web/wasm';

export function canvas(w,h) {
  return Object.assign(document.createElement('canvas'), {width:w,height:h});
}
export async function decode(blob,limit=1400) {
  const bitmap = await createImageBitmap(blob);
  const ratio = Math.min(1,limit/Math.max(bitmap.width,bitmap.height));
  const result=canvas(Math.max(1,Math.round(bitmap.width*ratio)),Math.max(1,Math.round(bitmap.height*ratio)));
  result.getContext('2d').drawImage(bitmap,0,0,result.width,result.height);
  bitmap.close();
  return result;
}
export function png(image) {
  return new Promise((resolve,reject)=>image.toBlob(blob=>blob?resolve(blob):reject(new Error('画像を書き出せませんでした。')),'image/png'));
}
let session;
async function load(report) {
  ort.env.wasm.wasmPaths = new URL('./runtime/',document.baseURI).href;
  ort.env.wasm.numThreads=1;
  const response=await fetch('./models/u2netp.onnx');
  if(!response.ok) throw new Error('モデルを取得できません。');
  const reader=response.body.getReader();
  const bytes=new Uint8Array(4574861);
  let offset=0;
  for(;;){
    const {done,value}=await reader.read();
    if(done) break;
    bytes.set(value,offset);
    offset+=value.length;
    report('背景除去モデルを読み込み中 '+Math.round(offset/bytes.length*100)+'%');
  }
  if(offset!==bytes.length) throw new Error('モデルの読み込みが不完全です。');
  report('背景除去モデルを準備中…');
  return ort.InferenceSession.create(bytes,{executionProviders:['wasm']});
}
export async function cutout(source,report) {
  const pixels=source.getContext('2d').getImageData(0,0,source.width,source.height).data;
  const mask=canvas(source.width,source.height);
  const ctx=mask.getContext('2d',{willReadFrequently:true});
  const alpha=ctx.createImageData(mask.width,mask.height);
  let transparent=false;
  for(let i=3;i<pixels.length;i+=4){
    alpha.data[i]=pixels[i];
    transparent ||= pixels[i]<255;
  }
  ctx.putImageData(alpha,0,0);
  if(transparent) return {mask,message:'透明画像をそのまま使用しました。'};
  try {
    session ??= load(report).catch(error=>{session=null;throw error});
    const net=await session;
    report('写真から展示物を抽出中…');
    const n=320, count=n*n;
    const small=canvas(n,n), c=small.getContext('2d');
    c.drawImage(source,0,0,n,n);
    const image=c.getImageData(0,0,n,n).data;
    const input=new Float32Array(count*3);
    const mean=[.485,.456,.406], sd=[.229,.224,.225];
    let peak=1;
    for(let i=0;i<count;i++) peak=Math.max(peak,image[i*4],image[i*4+1],image[i*4+2]);
    for(let channel=0;channel<3;channel++){
      for(let i=0;i<count;i++) input[count*channel+i]=(image[i*4+channel]/peak-mean[channel])/sd[channel];
    }
    const tensor=new ort.Tensor('float32',input,[1,3,n,n]);
    const output=await net.run({[net.inputNames[0]]:tensor},[net.outputNames[0]]);
    const matte=output[net.outputNames[0]];
    let min=Infinity,max=-Infinity;
    for(const value of matte.data){min=Math.min(value,min);max=Math.max(value,max);}
    if(max-min<.001){matte.dispose();throw new Error('輪郭を特定できません。');}
    const result=c.createImageData(n,n);
    for(let i=0;i<count;i++) result.data[i*4+3]=255*Math.min(1,Math.max(0,((matte.data[i]-min)/(max-min)-.08)/.84));
    matte.dispose();
    c.putImageData(result,0,0);
    ctx.clearRect(0,0,mask.width,mask.height);
    ctx.drawImage(small,0,0,mask.width,mask.height);
    return {mask,message:'自動切り抜きが完了しました。ブラシで輪郭を調整できます。'};
  } catch(error) {
    console.warn('Background removal:',error);
    return {mask,message:'自動切り抜きができませんでした。消去ブラシで背景を取り除けます。'};
  }
}
export function composite(source,mask,out=canvas(source.width,source.height)){
  const ctx=out.getContext('2d');
  ctx.clearRect(0,0,out.width,out.height);
  ctx.drawImage(source,0,0);
  ctx.globalCompositeOperation='destination-in';
  ctx.drawImage(mask,0,0);
  ctx.globalCompositeOperation='source-over';
  return out;
}
export function crop(image) {
  const {width,height}=image;
  const data=image.getContext('2d').getImageData(0,0,width,height).data;
  let left=width,right=-1,top=height,bottom=-1;
  for(let y=0;y<height;y++){
    for(let x=0;x<width;x++){
      if(data[(y*width+x)*4+3]>12){
        left=Math.min(left,x);right=Math.max(right,x);
        top=Math.min(top,y);bottom=Math.max(bottom,y);
      }
    }
  }
  if(right<0) return canvas(1,1);
  const out=canvas(right-left+1,bottom-top+1);
  out.getContext('2d').drawImage(image,left,top,out.width,out.height,0,0,out.width,out.height);
  return out;
}
