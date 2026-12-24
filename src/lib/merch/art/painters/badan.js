/* eslint-disable */
// Pelukis motif jersey Stadione (kanvas 400x410). Dimuat hanya di peramban lewat import dinamis.
import {PRINT,mix,rgba,rng,lum,ink,crest,W,H} from './dasar.js';
export {mix,rgba,lum,ink,rng,W,H};
const P2=(d)=>new Path2D(d);
const mirror=(d)=>d.replace(/([MLCQZ])([^MLCQZ]*)/g,(m,c,args)=>{if(c==='Z')return 'Z';const n=args.trim().split(/[\s,]+/).map(Number);const out=[];for(let i=0;i<n.length;i+=2)out.push((400-n[i])+' '+n[i+1]);return c+out.join(' ')});
const BODY_D='M155 36L96 56Q84 62 78 74L38 138L86 164L104 126C106 170 114 230 112 280C111 320 108 350 104 368Q200 386 296 368C292 350 289 320 288 280C286 230 294 170 296 126L314 164L362 138L322 74Q316 62 304 56L245 36Q200 30 155 36Z';
export const BODY2=(back)=>P2(BODY_D.replace('Q200 30 155 36Z',`Q200 ${back?34:30} 155 36Z`));
const SL='M96 56Q84 62 78 74L38 138L86 164L104 126C112 108 116 84 96 56Z';
const SIDE='M104 126C106 170 114 230 112 280C111 320 108 350 104 368L152 378C150 330 148 280 144 230C140 190 134 150 124 135Z';
const YOKE='M155 36L96 56C116 84 112 108 104 126Q200 170 296 126C288 108 284 84 304 56L245 36Q200 30 155 36Z';
export const PANEL={sleeveL:P2(SL),sleeveR:P2(mirror(SL)),sideL:P2(SIDE),sideR:P2(mirror(SIDE)),yoke:P2(YOKE)};
export const CUFF=[[[38,138],[86,164],[93,150],[46,125]],[[362,138],[314,164],[307,150],[354,125]]];
export const HEM='M104 368Q200 386 296 368';
const clip=(g,p,fn)=>{g.save();g.clip(p);fn();g.restore()};
const fill=(g,p,col)=>{g.fillStyle=col;g.fill(p)};
const both=(g,fn)=>{clip(g,PANEL.sleeveL,()=>fn('L'));clip(g,PANEL.sleeveR,()=>fn('R'))};
const sides=(g,fn)=>{clip(g,PANEL.sideL,()=>fn('L'));clip(g,PANEL.sideR,()=>fn('R'))};
function blade(g,px,py,ang,len,w,col,edge){g.save();g.translate(px,py);g.rotate(ang);g.beginPath();g.moveTo(0,0);g.bezierCurveTo(w*.9,-len*.25,w*.9,-len*.8,0,-len);g.bezierCurveTo(-w*.9,-len*.8,-w*.9,-len*.25,0,0);g.fillStyle=col;g.fill();g.lineWidth=1.4;g.strokeStyle=edge;g.stroke();g.beginPath();g.moveTo(0,-len*.12);g.lineTo(0,-len*.86);g.strokeStyle=rgba(edge,.5);g.lineWidth=1;g.stroke();g.restore()}
export const DES={
 garuda(g,c){g.fillStyle=c[0];g.fillRect(0,0,W,H);
  const cx=200,cy=250;for(let ring=0;ring<3;ring++){for(let i=-9;i<=9;i++){const ang=i*9.2*Math.PI/180,len=[250,205,150][ring]*(1-Math.abs(i)*.012);blade(g,cx,cy,ang,len,[24,22,19][ring],[c[1],mix(c[1],c[2],.5),c[2]][ring],mix(c[0],'#000000',.4))}}
  g.beginPath();g.arc(cx,cy+8,46,0,7);g.fillStyle=c[0];g.fill();
  const v=g.createLinearGradient(0,250,0,H);v.addColorStop(0,rgba(c[0],0));v.addColorStop(.7,rgba(c[0],.95));g.fillStyle=v;g.fillRect(0,250,W,H);
  both(g,()=>{fill(g,PANEL.sleeveL,mix(c[0],'#000000',.2));fill(g,PANEL.sleeveR,mix(c[0],'#000000',.2));for(let i=0;i<5;i++){g.strokeStyle=rgba(c[1],.8-i*.12);g.lineWidth=2;g.beginPath();g.moveTo(10,90+i*14);g.lineTo(130,46+i*14+40);g.stroke();g.beginPath();g.moveTo(390,90+i*14);g.lineTo(270,46+i*14+40);g.stroke()}});
  sides(g,()=>{g.fillStyle=mix(c[0],'#000000',.35);g.fillRect(0,100,W,300)})},
 harimau(g,c){g.fillStyle=c[1];g.fillRect(0,0,W,H);const gr=g.createLinearGradient(0,0,0,H);gr.addColorStop(0,'rgba(255,255,255,.18)');gr.addColorStop(1,'rgba(120,30,0,.35)');g.fillStyle=gr;g.fillRect(0,0,W,H);
  const R=rng(9);const stripes=(side)=>{for(let i=0;i<10;i++){const y=100+i*27+(R()-.5)*8,len=60+R()*50,th=9+R()*6;const x0=side<0?96:304;g.beginPath();g.moveTo(x0,y);const k=-side;g.bezierCurveTo(x0+k*len*.35,y-th*.9,x0+k*len*.7,y-th*.2,x0+k*len,y+6+R()*8);g.bezierCurveTo(x0+k*len*.7,y+th*.7,x0+k*len*.3,y+th*1.1,x0,y+th);g.closePath();g.fillStyle=c[0];g.fill()}};
  stripes(-1);stripes(1);
  both(g,()=>{fill(g,PANEL.sleeveL,c[0]);fill(g,PANEL.sleeveR,c[0]);g.strokeStyle=c[1];g.lineWidth=7;for(let i=0;i<4;i++){g.beginPath();g.moveTo(0,70+i*22);g.lineTo(130,30+i*22+70);g.moveTo(400,70+i*22);g.lineTo(270,30+i*22+70);g.stroke()}});
  clip(g,PANEL.yoke,()=>{const yg=g.createLinearGradient(0,30,0,150);yg.addColorStop(0,c[0]);yg.addColorStop(1,rgba(c[0],0));g.fillStyle=yg;g.fillRect(0,0,W,170)});
  g.fillStyle=c[2];for(let i=0;i<22;i++){g.beginPath();g.arc(130+R()*140,200+R()*160,1+R()*2,0,7);g.globalAlpha=.5;g.fill();g.globalAlpha=1}},
 ombak(g,c){const bg=g.createLinearGradient(0,0,0,H);bg.addColorStop(0,mix(c[0],'#000000',.2));bg.addColorStop(.55,c[0]);bg.addColorStop(1,mix(c[0],c[1],.5));g.fillStyle=bg;g.fillRect(0,0,W,H);
  for(let k=6;k>=0;k--){const by=380-k*42,amp=14+k*3;g.beginPath();g.moveTo(-10,H+10);for(let x=-10;x<=W+10;x+=4)g.lineTo(x,by-x*.18+Math.sin(x/(28+k*3)+k)*amp+Math.sin(x/11+k*2)*2.5);g.lineTo(W+10,H+10);g.closePath();g.fillStyle=mix(c[0],c[1],Math.min(1,.12+k*.14));g.fill();
   g.beginPath();for(let x=-10;x<=W+10;x+=4){const y=by-x*.18+Math.sin(x/(28+k*3)+k)*amp+Math.sin(x/11+k*2)*2.5;x<0?g.moveTo(x,y):g.lineTo(x,y)}g.strokeStyle=rgba(c[2],.85);g.lineWidth=2.4;g.stroke();
   const R=rng(k+4);g.fillStyle=rgba(c[2],.8);for(let x=0;x<W;x+=9){if(R()<.45){const y=by-x*.18+Math.sin(x/(28+k*3)+k)*amp;g.beginPath();g.arc(x,y-4-R()*5,1+R()*1.6,0,7);g.fill()}}}
  both(g,()=>{const sg=g.createLinearGradient(0,40,0,170);sg.addColorStop(0,mix(c[0],'#000000',.35));sg.addColorStop(1,c[0]);g.fillStyle=sg;g.fillRect(0,0,W,H)});
  clip(g,PANEL.yoke,()=>{g.fillStyle=mix(c[0],'#000000',.45);g.fillRect(0,0,W,H);g.fillStyle=rgba(c[2],.9);const R=rng(2);for(let i=0;i<26;i++){g.beginPath();g.arc(120+R()*160,40+R()*80,.6+R()*1.4,0,7);g.fill()}})},
 bromo(g,c){const sk=g.createLinearGradient(0,0,0,300);sk.addColorStop(0,mix(c[0],'#000000',.3));sk.addColorStop(.6,c[0]);sk.addColorStop(1,mix(c[0],c[1],.7));g.fillStyle=sk;g.fillRect(0,0,W,H);
  const sun=g.createRadialGradient(200,225,2,200,225,150);sun.addColorStop(0,rgba(c[2],1));sun.addColorStop(.25,rgba(c[2],.5));sun.addColorStop(1,rgba(c[2],0));g.fillStyle=sun;g.fillRect(0,0,W,H);
  const mt=(pts,col)=>{g.beginPath();g.moveTo(-10,H+10);pts.forEach(p=>g.lineTo(...p));g.lineTo(W+10,H+10);g.closePath();g.fillStyle=col;g.fill()};
  mt([[-10,300],[60,262],[110,290],[160,236],[200,250],[250,226],[300,282],[350,258],[410,300]],mix(c[0],c[1],.55));
  mt([[-10,340],[50,300],[120,330],[200,252],[215,246],[222,250],[290,320],[350,296],[410,336]],mix(c[0],'#000000',.35));
  g.beginPath();g.moveTo(190,250);g.bezierCurveTo(176,214,222,206,206,170);g.bezierCurveTo(196,150,226,134,214,100);g.lineWidth=14;g.strokeStyle=rgba(c[2],.22);g.lineCap='round';g.stroke();
  mt([[-10,372],[80,346],[160,366],[240,340],[320,368],[410,344]],mix(c[0],'#000000',.62));
  const R=rng(5);g.fillStyle='#fff';for(let i=0;i<30;i++){g.globalAlpha=.4+R()*.5;g.beginPath();g.arc(R()*W,R()*160,.5+R()*1.3,0,7);g.fill()}g.globalAlpha=1;
  both(g,()=>{g.fillStyle=mix(c[0],'#000000',.35);g.fillRect(0,0,W,H);g.fillStyle=rgba(c[2],.9);g.fillRect(0,0,W,8)})},
 ikat(g,c){g.fillStyle=c[0];g.fillRect(0,0,W,H);
  const band=(y,h,cols)=>{g.save();g.shadowColor=rgba(cols[0],.9);g.shadowBlur=3.5;const cell=26;for(let x=-cell;x<W+cell;x+=cell){const cx=x+cell/2;g.beginPath();g.moveTo(cx,y);g.lineTo(cx+cell/2,y+h/2);g.lineTo(cx,y+h);g.lineTo(cx-cell/2,y+h/2);g.closePath();g.fillStyle=cols[0];g.fill();g.beginPath();g.moveTo(cx,y+h*.26);g.lineTo(cx+cell*.25,y+h/2);g.lineTo(cx,y+h*.74);g.lineTo(cx-cell*.25,y+h/2);g.closePath();g.fillStyle=cols[1];g.fill()}g.restore()};
  g.fillStyle=mix(c[0],c[1],.2);for(let y=0;y<H;y+=9)g.fillRect(0,y,W,1.6);
  band(112,44,[c[1],c[2]]);band(164,22,[c[2],c[0]]);band(194,44,[c[1],c[2]]);
  for(let i=0;i<3;i++){g.fillStyle=rgba(c[2],.9);g.fillRect(0,252+i*14,W,4)}
  g.fillStyle=rgba(c[1],.35);for(let x=0;x<W;x+=18)g.fillRect(x,300,9,70);
  both(g,()=>{g.fillStyle=mix(c[0],'#000000',.25);g.fillRect(0,0,W,H);band(110,34,[c[1],c[2]])});
  clip(g,PANEL.yoke,()=>{g.fillStyle=mix(c[0],'#000000',.3);g.fillRect(0,0,W,H)})},
 kilat(g,c){g.fillStyle=c[0];g.fillRect(0,0,W,H);
  const dots=(sp,col,maxr,fn)=>{g.fillStyle=col;for(let y=-sp;y<H+sp;y+=sp*.866){const row=Math.round(y/(sp*.866));for(let x=-sp;x<W+sp;x+=sp){const xx=x+((row&1)?sp/2:0);const t=fn(xx,y);if(t<=0)continue;g.beginPath();g.arc(xx,y,maxr*Math.min(1,t),0,7);g.fill()}}};
  dots(9,mix(c[0],c[1],.5),4.6,(x,y)=>Math.max(0,(Math.abs(x-200)/200-.25)*1.7));
  g.save();g.shadowColor=c[1];g.shadowBlur=18;g.beginPath();g.moveTo(236,28);g.lineTo(150,205);g.lineTo(205,200);g.lineTo(160,392);g.lineTo(268,170);g.lineTo(212,176);g.lineTo(262,28);g.closePath();g.fillStyle=c[1];g.fill();g.restore();
  g.beginPath();g.moveTo(236,28);g.lineTo(150,205);g.lineTo(205,200);g.lineTo(160,392);g.lineTo(268,170);g.lineTo(212,176);g.lineTo(262,28);g.closePath();g.strokeStyle=c[2];g.lineWidth=2.6;g.stroke();
  both(g,()=>{g.fillStyle=c[1];g.fillRect(0,0,W,H);g.strokeStyle=c[0];g.lineWidth=8;for(let i=0;i<5;i++){g.beginPath();g.moveTo(0,60+i*24);g.lineTo(140,20+i*24+80);g.moveTo(400,60+i*24);g.lineTo(260,20+i*24+80);g.stroke()}})},
 retro(g,c){g.fillStyle=c[0];g.fillRect(0,0,W,H);
  const zig=(y0,h,col,amp,per)=>{g.beginPath();g.moveTo(-10,y0);for(let x=-10;x<=W+10;x+=per){g.lineTo(x+per/2,y0+amp);g.lineTo(x+per,y0)}g.lineTo(W+10,y0+h);for(let x=W+10;x>=-10;x-=per){g.lineTo(x-per/2,y0+h+amp);g.lineTo(x-per,y0+h)}g.closePath();g.fillStyle=col;g.fill()};
  zig(96,24,c[1],18,36);zig(130,24,c[2],18,36);zig(164,24,mix(c[1],c[0],.2),18,36);
  g.fillStyle=c[1];g.fillRect(0,290,W,10);g.fillStyle=c[2];g.fillRect(0,306,W,6);
  both(g,()=>{g.fillStyle=c[1];g.fillRect(0,0,W,H);g.fillStyle=c[0];g.fillRect(0,0,W,40);g.fillStyle=c[2];g.fillRect(0,74,W,16);g.fillStyle=c[0];g.fillRect(0,100,W,10)});
  clip(g,PANEL.yoke,()=>{g.fillStyle=mix(c[0],'#000000',.15);g.fillRect(0,0,W,H)});
  sides(g,()=>{g.fillStyle=c[1];g.fillRect(0,0,W,H);g.fillStyle=c[2];g.fillRect(0,0,W,H);g.fillStyle=c[1];g.fillRect(0,0,W,H)})},
 aurora(g,c){g.fillStyle=mix(c[0],'#000000',.25);g.fillRect(0,0,W,H);
  const blob=(x,y,r,col,a)=>{const gr=g.createRadialGradient(x,y,2,x,y,r);gr.addColorStop(0,rgba(col,a));gr.addColorStop(1,rgba(col,0));g.fillStyle=gr;g.fillRect(0,0,W,H)};
  blob(90,330,260,c[1],.95);blob(330,120,230,c[2],.85);blob(200,60,200,mix(c[0],c[1],.5),.8);blob(320,380,190,mix(c[1],c[2],.5),.7);blob(40,60,150,c[2],.5);
  g.lineWidth=1.2;for(let k=0;k<9;k++){g.beginPath();for(let x=-10;x<=W+10;x+=6)g.lineTo(x,80+k*34+Math.sin(x/60+k*.7)*22);g.strokeStyle=`rgba(255,255,255,${.1+(k%3)*.05})`;g.stroke()}
  const R=rng(3);for(let i=0;i<2600;i++){g.fillStyle=`rgba(${R()<.5?255:0},${R()<.5?255:0},${R()<.5?255:0},.035)`;g.fillRect(R()*W,R()*H,1.2,1.2)}},
 halftone:PRINT.halftone,
 topo:PRINT.topo,
};
// per-design collar/trim style overrides handled by cfg
