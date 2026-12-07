import { Gallery, defaults, backgrounds } from './scene.js';
import { lightColors, lightingPresets } from './lighting.js';
import { defaultRoomPreset, roomPresets } from './room-lighting.js';
import { canvas, decode, cutout, composite, crop, png } from './mask.js';
import { examples, exampleImage } from './examples.js';
import { records, store, remove } from './storage.js';

const $=id=>document.getElementById(id);
const say=message=>{$('notice').textContent=message;};
let state, source, mask, baseline, artwork, id, gallery, hero, stream;
let generation=0, screen='landing', editingDraft=false, busy=false;
let undo=[], redo=[], brush='erase', shift=[0,0], stroke, fit=1, frame;
const preview=$('maskCanvas'), viewport=$('maskViewport');

function stopCamera(){
  stream?.getTracks().forEach(track=>track.stop());stream=null;
  $('video').srcObject=null;$('capture').hidden=true;
}
function show(target){
  stopCamera();generation++;busy=false;
  $('continue').disabled=false;
  screen=target;
  for(const section of document.querySelectorAll('.screen')) section.hidden=section.id!==target;
  say('');scrollTo(0,0);
}
function fresh(settings={}) {
  state=structuredClone({...defaults,...settings});
  if(!Object.hasOwn(lightingPresets,state.lightingPreset))state.lightingPreset='standard';
  if(!Object.hasOwn(roomPresets,state.roomPreset))state.roomPreset=defaultRoomPreset;
  source=mask=baseline=artwork=id=null;
  undo=[];redo=[];editingDraft=false;
}
function createGallery(target){
  try {return new Gallery($(target));}
  catch(error){
    console.warn('WebGL:',error);
    $(target).textContent='3D表示には WebGL 2 に対応したブラウザが必要です。';
    return null;
  }
}
function render(){
  cancelAnimationFrame(frame);
  frame=requestAnimationFrame(()=>{
    if(screen==='studio')gallery?.update(state,artwork);
  });
}
function studio(viewing=false){
  show('studio');
  $('studio').classList.toggle('viewing',viewing);
  $('controls').hidden=viewing;$('view').hidden=viewing;$('viewActions').hidden=!viewing;
  if(!gallery)gallery=createGallery('scene');
  $('save').disabled=$('png').disabled=!gallery;
  if(!viewing)buildControls();
  render();
}
function importScreen(keep){
  show('importer');
  editingDraft=keep;
  if(!keep)fresh();
  $('retouch').hidden=!mask;
  $('progress').textContent='';
  if(mask)resetView();
}
$('home').onclick=()=>{show('landing');};
$('create').onclick=()=>importScreen(false);
$('upload').onclick=()=>$('file').click();
$('cancelCamera').onclick=stopCamera;
$('camera').onclick=async()=>{
  stopCamera();
  const token=++generation;
  busy=false;$('continue').disabled=false;
  try{
    const input=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
    if(token!==generation){input.getTracks().forEach(track=>track.stop());return;}
    stream=input;
    $('capture').hidden=false;
    $('video').srcObject=stream;
    $('progress').textContent='';
  }catch{
    if(token===generation)$('progress').textContent='カメラを利用できません。端末の設定を確認するか、画像を選択してください。';
  }
};
$('snap').onclick=async()=>{
  const video=$('video');
  if(!video.videoWidth)return;
  const shot=canvas(video.videoWidth,video.videoHeight);
  shot.getContext('2d').drawImage(video,0,0);
  stopCamera();
  try{await ingest(await png(shot));}catch(error){say(error.message);}
};
$('file').onchange=()=>{
  const [file]=$('file').files;
  $('file').value='';
  if(file)void ingest(file);
};
async function ingest(file){
  stopCamera();
  const token=++generation;
  busy=true;
  $('continue').disabled=true;
  $('progress').textContent='画像を読み込み中…';
  try{
    const original=await decode(file);
    if(token!==generation)return;
    const result=await cutout(original,message=>{
      if(token===generation)$('progress').textContent=message;
    });
    if(token!==generation)return;
    source=original;mask=result.mask;
    baseline=copy(mask);undo=[];redo=[];
    $('progress').textContent=result.message;
    $('retouch').hidden=false;
    resetView();
  }catch(error){
    if(token===generation)$('progress').textContent='画像を開けませんでした。JPEG・PNG・WebP画像を選び直してください。';
    console.warn(error);
  }finally{
    if(token===generation){busy=false;$('continue').disabled=false;}
  }
}
function copy(image){
  const out=canvas(image.width,image.height);out.getContext('2d').drawImage(image,0,0);return out;
}
function refreshMask(){
  if(!mask)return;
  composite(source,mask,preview);
  $('undo').disabled=!undo.length;$('redo').disabled=!redo.length;
}
function transform(){
  if(!mask||!viewport.clientWidth)return;
  fit=Math.min(viewport.clientWidth/mask.width,viewport.clientHeight/mask.height,1);
  const scale=fit*Number($('zoom').value);
  const maxX=Math.max(0,(mask.width*scale-viewport.clientWidth)/2);
  const maxY=Math.max(0,(mask.height*scale-viewport.clientHeight)/2);
  shift=[Math.max(-maxX,Math.min(maxX,shift[0])),Math.max(-maxY,Math.min(maxY,shift[1]))];
  const x=(viewport.clientWidth-mask.width*scale)/2+shift[0];
  const y=(viewport.clientHeight-mask.height*scale)/2+shift[1];
  preview.style.transform='translate('+x+'px,'+y+'px) scale('+scale+')';
}
function resetView(){
  shift=[0,0];$('zoom').value=1;
  preview.width=source.width;preview.height=source.height;
  refreshMask();transform();
}
new ResizeObserver(transform).observe(viewport);
$('zoom').oninput=transform;
for(const button of document.querySelectorAll('[data-brush]')){
  button.onclick=()=>{
    brush=button.dataset.brush;
    for(const item of document.querySelectorAll('[data-brush]'))item.setAttribute('aria-pressed',item===button);
  };
}
function remember(){
  undo.push(copy(mask));if(undo.length>12)undo.shift();redo=[];
}
$('undo').onclick=()=>{if(undo.length){redo.push(mask);mask=undo.pop();refreshMask();}};
$('redo').onclick=()=>{if(redo.length){undo.push(mask);mask=redo.pop();refreshMask();}};
$('resetMask').onclick=()=>{remember();mask=copy(baseline);refreshMask();};
function paint(e){
  const b=preview.getBoundingClientRect(), scale=b.width/preview.width;
  const x=(e.clientX-b.left)/scale,y=(e.clientY-b.top)/scale;
  const g=mask.getContext('2d');
  g.globalCompositeOperation=brush==='erase'?'destination-out':'source-over';
  g.lineCap='round';g.lineJoin='round';g.lineWidth=Number($('brush').value)/scale;
  g.beginPath();g.moveTo(...(stroke.point||[x-.01,y]));g.lineTo(x,y);g.stroke();
  g.globalCompositeOperation='source-over';
  stroke.point=[x,y];refreshMask();
}
viewport.onpointerdown=e=>{
  if(!mask||!e.isPrimary||e.button!==0)return;
  if(brush!=='pan' && e.target!==preview)return;
  viewport.setPointerCapture(e.pointerId);
  stroke={origin:[e.clientX,e.clientY],shift:[...shift]};
  if(brush!=='pan'){remember();paint(e);}
};
viewport.onpointermove=e=>{
  if(!stroke||!e.isPrimary)return;
  if(brush==='pan'){
    shift=[stroke.shift[0]+e.clientX-stroke.origin[0],stroke.shift[1]+e.clientY-stroke.origin[1]];
    transform();
  }else paint(e);
};
for(const event of ['pointerup','pointercancel','lostpointercapture'])viewport.addEventListener(event,()=>stroke=null);
$('continue').onclick=()=>{
  if(!source||!mask||busy)return;
  artwork=crop(composite(source,mask));
  if(artwork.width===1&&artwork.height===1&&!artwork.getContext('2d').getImageData(0,0,1,1).data[3]){
    $('progress').textContent='画像がすべて透明です。復元ブラシで展示物を戻してください。';return;
  }
  if(!editingDraft)state=structuredClone(defaults);
  studio();
};
$('angle').onclick=()=>{state.angle=[0,0];if(gallery)gallery.update(state,artwork);};
$('view').onclick=()=>studio(true);
$('edit').onclick=()=>studio(false);

const config=[
  ['ショーケース',[
    ['shape','形状',{square:'正方形型',tall:'縦長型',wide:'横長型',round:'円柱型'}],
    ['material','材質',{white:'ホワイト',black:'ブラック',wood:'ウッド'}]
  ]],
  ['展示物の配置',[
    ['place','配置',{base:'台座に置く',float:'空中に浮かせる',riser:'小さな台に載せる'}],
    ['size','大きさ',[15,138]],['x','左右',[-100,100]],['y','上下',[-100,100]],['z','前後',[-100,100]],['tilt','傾き',[-35,35]]
  ]],
  ['ショーケース照明',[
    ['lx','ライトの左右',[-4,4,.1]],['lz','ライトの前後',[-4,5,.1]],['ly','ライトの高さ',[3.5,7,.1]],
    ['power','ライトの強さ',[0,65]],['light','ライトの色',lightColors],
    ['shadow','影を表示','checkbox'],['density','影の濃さ',[0,100]],['blur','影のぼかし',[0,100]]
  ]],
  ['展示室照明',[]],
  ['背景',[['wall','壁の色','color'],['floor','床の色','color']]],
  ['作品情報',[
    ['title','作品タイトル','text','消費のあとに残るもの'],['artist','作者名','text','展示 花子'],
    ['year','制作年','text','2026年'],['medium','素材','text','プラスチック'],
    ['description','作品説明文','textarea','かつて内容物を保持していた容器は、その役割を終え、空虚な存在となった。']
  ]],
  ['説明パネル',[
    ['panel','形式',{wall:'壁掛け型',stand:'スタンド型',base:'台座一体型',inside:'ケース内設置型'}],
    ['px','左右の位置',[-100,100]],['py','上下の位置',[-100,100]],
    ['ps','大きさ',[52,145]],['paper','背景色','color'],['ink','文字色','color']
  ]]
];
function el(tag,text,parent){
  const item=document.createElement(tag);
  if(text)item.textContent=text;
  if(parent)parent.append(item);
  return item;
}
function button(parent,text,action){
  const item=el('button',text,parent);item.onclick=action;return item;
}
function field(parent,[key,text,type,placeholder],onChange=()=>{}){
  const label=el('label',null,parent);
  el('span',text,label);
  const options=typeof type==='object'&&!Array.isArray(type);
  const input=el(options?'select':type==='textarea'?'textarea':'input',null,label);
  input.dataset.key=key;
  if(options){
    for(const [value,name] of Object.entries(type))el('option',name,input).value=value;
  }else if(Array.isArray(type)){
    input.type='range';
    [input.min,input.max,input.step]=[type[0],type[1],type[2]||1];
  }else if(type!=='textarea')input.type=type;
  if(placeholder){
    input.placeholder=placeholder;
    input.maxLength=type==='textarea'?2400:180;
  }
  if(type==='checkbox')input.checked=state[key];else input.value=state[key];
  input.oninput=()=>{
    state[key]=type==='checkbox'?input.checked:Array.isArray(type)?Number(input.value):input.value;
    if(key==='material'){
      [state.wall,state.floor]=backgrounds[state.material];
      for(const color of ['wall','floor'])$('controls').querySelector('[data-key='+color+']').value=state[color];
    }
    onChange();
    render();
  };
  return input;
}
function lightingControls(parent,fields){
  const label=el('label',null,parent);
  el('span','照明プリセット',label);
  const select=el('select',null,label);
  for(const [id,preset] of Object.entries(lightingPresets)){
    el('option',preset.name,select).value=id;
  }
  select.value=state.lightingPreset;
  const status=el('p',null,parent);
  status.className='lighting-status';
  status.setAttribute('role','status');
  const reset=button(parent,'プリセットに戻す',applyPreset);
  const inputs=new Map();
  const manual=el('details',null,parent);
  manual.className='lighting-manual';
  el('summary','手動で調整',manual);
  for(const data of fields)inputs.set(data[0],field(manual,data,refreshStatus));

  const extra=el('details',null,manual);
  el('summary','補助光・環境光',extra);
  for(const data of [
    ['fillPower','補助光の強さ',[0,25,.1]],['fillColor','補助光の色',lightColors],
    ['ambientPower','環境光の強さ',[0,1.6,.01]],['ambientColor','環境光の色',lightColors],
    ['reflection','環境反射の強さ',[0,1.5,.01]]
  ])inputs.set(data[0],field(extra,data,refreshStatus));

  function refreshStatus(){
    const preset=lightingPresets[state.lightingPreset];
    const changed=Object.entries(preset.settings).some(([key,value])=>state[key]!==value);
    status.textContent=preset.name+(changed?'（手動調整あり）':'');
    reset.disabled=!changed;
  }
  function applyPreset(){
    state.lightingPreset=select.value;
    const {settings}=lightingPresets[select.value];
    Object.assign(state,settings);
    for(const [key,value] of Object.entries(settings)){
      if(inputs.has(key))inputs.get(key).value=value;
    }
    refreshStatus();
    render();
  }
  select.onchange=applyPreset;
  refreshStatus();
}
function roomControls(parent){
  const names=Object.fromEntries(Object.entries(roomPresets).map(([id,preset])=>[id,preset.name]));
  const select=field(parent,['roomPreset','展示室スタイル',names],refresh);
  const brightness=field(parent,['roomBrightness','展示室の明るさ',[45,145]],refresh);
  const status=el('output',null,parent);
  status.className='room-level';
  status.setAttribute('aria-live','polite');
  const reset=button(parent,'初期の明るさに戻す',()=>{
    brightness.value=state.roomBrightness=defaults.roomBrightness;
    refresh();
    render();
  });
  const compare=el('details',null,parent);
  compare.className='room-comparison';
  el('summary','照明の比較',compare);
  const choices=el('div',null,compare);
  choices.className='room-choices';
  const thumbnails=new Map();
  for(const [id,name] of Object.entries(names)){
    const choice=button(choices,null,()=>{
      select.value=id;
      select.dispatchEvent(new Event('input'));
    });
    const preview=el('img',null,choice);
    preview.alt='';preview.loading='lazy';preview.width=240;preview.height=150;
    preview.src=import.meta.env.BASE_URL+'room-previews/'+id+'.webp';
    el('span',name,choice);
    thumbnails.set(id,choice);
  }
  function refresh(){
    status.textContent=state.roomBrightness+'%';
    reset.disabled=state.roomBrightness===defaults.roomBrightness;
    for(const [id,choice] of thumbnails)choice.setAttribute('aria-pressed',id===state.roomPreset);
  }
  refresh();
}

function buildControls(){
  const target=$('controls');target.replaceChildren();
  el('h2','作品を編集',target);
  const photo=el('details',null,target);
  el('summary','写真・切り抜き',photo);
  button(photo,'写真を変更・補正',()=>importScreen(true));
  for(const [name,fields] of config){
    const details=el('details',null,target);
    details.open=name==='ショーケース';
    el('summary',name,details);
    if(name==='ショーケース照明')lightingControls(details,fields);
    else if(name==='展示室照明')roomControls(details);
    else for(const data of fields)field(details,data);
    if(name==='展示物の配置'){
      button(details,'配置を初期化',()=>{
        for(const key of ['place','size','x','y','z','tilt']){
          state[key]=defaults[key];details.querySelector('[data-key='+key+']').value=state[key];
        }
        render();
      });
    }
  }
}
function download(blob,name){
  const url=URL.createObjectURL(blob),link=el('a');
  link.href=url;link.download=name;link.click();
  setTimeout(()=>URL.revokeObjectURL(url),3000);
}
$('png').onclick=async()=>{
  try{download(await gallery.export(),(state.title.trim()||'Showcase')+'.png');}
  catch(error){say(error.message);}
};
$('save').onclick=async()=>{
  const trigger=$('save');trigger.disabled=true;
  try{
    const record={
      id:id||crypto.randomUUID(),state:structuredClone(state),updated:Date.now(),
      thumbnail:await gallery.export(480,1.65),
      original:await png(source),mask:await png(mask),baseline:await png(baseline),artwork:await png(artwork)
    };
    await store(record);id=record.id;
    say('このブラウザに作品を保存しました。');
  }catch(error){say(error.name==='QuotaExceededError'?'保存容量が不足しています。保存作品を整理してから再試行してください。':'作品を保存できませんでした。');}
  finally{trigger.disabled=false;}
};
async function archive(){
  show('collection');
  const token=generation, root=$('saved');
  for(const picture of root.querySelectorAll('img'))URL.revokeObjectURL(picture.src);
  root.replaceChildren();
  try{
    const list=await records();
    if(token!==generation)return;
    if(!list.length)el('p','保存済みの作品はありません。',root);
    for(const record of list){
      const card=el('article',null,root);card.className='card';
      const image=el('img',null,card);image.alt='';image.src=URL.createObjectURL(record.thumbnail);
      el('h3',record.state.title||'無題',card);
      const actions=el('div',null,card);actions.className='actions';
      const open=async viewing=>{
        try{
          const images=await Promise.all([record.original,record.mask,record.baseline,record.artwork].map(blob=>decode(blob)));
          if(token!==generation)return;
          fresh(record.state);id=record.id;
          [source,mask,baseline,artwork]=images;
          studio(viewing);
        }catch{say('保存した作品を開けませんでした。');}
      };
      button(actions,'鑑賞',()=>open(true));
      button(actions,'再編集',()=>open(false));
      button(actions,'削除',async()=>{
        if(!confirm('この作品を削除しますか？'))return;
        try{await remove(record.id);if(screen==='collection')void archive();}
        catch{say('作品を削除できませんでした。');}
      });
    }
  }catch{say('保存作品を読み込めませんでした。');}
}
$('archive').onclick=archive;

function openExample(example){
  fresh(example.settings);
  source=exampleImage(example.kind);
  artwork=crop(source);
  baseline=copy(source);mask=copy(source);
  studio(true);
}
fresh();
hero=createGallery('heroScene');
if(hero)hero.update(structuredClone({...defaults,...examples[0].settings}),crop(exampleImage(examples[0].kind)));
for(const example of examples){
  const card=el('article',null,$('examples'));card.className='card';
  const previewImage=el('img',null,card);previewImage.alt='';
  const image=exampleImage(example.kind), thumbnail=canvas(480,290), context=thumbnail.getContext('2d');
  context.fillStyle='#e5e0d7';context.fillRect(0,0,480,290);
  const scale=190/Math.max(image.width,image.height);
  context.drawImage(image,240-image.width*scale/2,145-image.height*scale/2,image.width*scale,image.height*scale);
  previewImage.src=thumbnail.toDataURL();
  el('h3',example.settings.title,card);
  el('p',example.settings.medium,card);
  button(card,'見本を鑑賞する',()=>openExample(example));
}
