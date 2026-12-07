import { canvas } from './mask.js';
export const examples=[
  {kind:'bottle',settings:{title:'役割を終えた容器',medium:'プラスチック',year:'2026年',shape:'tall',panel:'stand',description:'中身がなくなったあとも、容器は手に収まる形を保ち続ける。'}},
  {kind:'paper',settings:{title:'書かれなかったこと',medium:'紙',material:'black',wall:'#aca9a2',floor:'#77736b',place:'float',shape:'round',description:'書き始める前に丸められた紙。その折り目だけが、書かれなかった言葉の跡をとどめる。'}},
  {kind:'stone',settings:{title:'帰り道の断片',medium:'石',material:'wood',wall:'#c9c2b6',floor:'#948577',place:'riser',shape:'wide',description:'踏まれるところにあった小さな石を拾い、目の高さに置いた。'}}
];
function polygon(g,points,fill){
  g.beginPath();g.moveTo(...points[0]);
  for(const p of points.slice(1))g.lineTo(...p);
  g.closePath();g.fillStyle=fill;g.fill();
}
export function exampleImage(kind){
  const bottle=kind==='bottle', image=canvas(bottle?300:420,bottle?540:330);
  const g=image.getContext('2d');
  if(bottle){
    g.beginPath();g.moveTo(112,68);g.lineTo(112,102);
    g.bezierCurveTo(107,128,55,137,57,187);g.lineTo(57,448);
    g.quadraticCurveTo(49,502,86,513);g.lineTo(207,513);
    g.quadraticCurveTo(252,505,243,459);g.lineTo(243,188);
    g.bezierCurveTo(247,139,190,125,188,103);g.lineTo(188,68);g.closePath();
    const glass=g.createLinearGradient(54,0,246,0);
    for(const [position,color] of [[0,'#6a929e'],[.10,'#ccedf1'],[.21,'#91b5c0'],[.37,'#e8f1ec'],[.60,'#aecbcf'],[.87,'#e1eef0'],[1,'#68838b']])glass.addColorStop(position,color);
    g.fillStyle=glass;g.fill();g.strokeStyle='#809ea5';g.lineWidth=3;g.stroke();
    g.save();g.clip();g.strokeStyle='#537a87';g.lineWidth=4;
    for(const y of [203,222,244,339,361,388,415,457,486]){
      g.beginPath();g.moveTo(57,y);g.quadraticCurveTo(150,y+12,244,y);g.stroke();
      g.strokeStyle='rgba(70,111,125,.52)';
    }
    g.fillStyle='#dde9e7';g.fillRect(57,258,187,77);
    g.fillStyle='#5c7981';g.fillRect(57,268,187,6);g.fillRect(57,322,187,3);
    g.font='20px Georgia';g.textAlign='center';g.fillText('WATER',150,307);
    g.restore();
    const cap=g.createLinearGradient(106,0,194,0);cap.addColorStop(0,'#4e6478');cap.addColorStop(.33,'#8094a3');cap.addColorStop(1,'#364b62');
    g.fillStyle=cap;g.beginPath();g.roundRect(105,48,90,29,5);g.fill();
    g.strokeStyle='#5f7589';for(let x=110;x<193;x+=5){g.beginPath();g.moveTo(x,52);g.lineTo(x,73);g.stroke();}
    return image;
  }
  const ring=kind==='paper'?[[51,150],[98,89],[140,91],[191,44],[236,74],[290,63],[331,106],[371,184],[344,225],[312,271],[217,287],[136,266],[78,232]]:[[33,194],[57,137],[109,91],[169,72],[240,77],[316,112],[365,160],[388,224],[313,265],[173,274],[81,252]];
  const center=kind==='paper'?[193,169]:[196,160];
  for(let i=0;i<ring.length;i++){
    const light=kind==='paper'?192+(i*43)%58:89+(i*37)%66;
    polygon(g,[center,ring[i],ring[(i+1)%ring.length]],'rgb('+light+','+(light-4)+','+(light-9)+')');
  }
  g.save();g.beginPath();g.moveTo(...ring[0]);for(const p of ring.slice(1))g.lineTo(...p);g.closePath();g.clip();
  if(kind==='paper'){
    polygon(g,[[97,104],[193,169],[187,236],[152,187]],'#f9f4e7');
    polygon(g,[[193,169],[278,120],[329,143],[240,178]],'#f1eddf');
    polygon(g,[[213,91],[193,169],[248,144]],'#c6bfb0');
  }else{
    for(let i=0;i<2300;i++){
      const x=(i*81.317)%420,y=(i*29.903)%330;
      g.fillStyle=i%4?'#d8cbb32c':'#2c262455';
      g.fillRect(x,y,1+i%3,1+i%2);
    }
    g.strokeStyle='#c6bba88b';g.lineWidth=1.3;
    g.beginPath();g.moveTo(42,206);g.bezierCurveTo(115,187,160,192,270,229);g.stroke();
  }
  g.restore();return image;
}
