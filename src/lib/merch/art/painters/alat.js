/* eslint-disable */
// Pelukis motif jersey Stadione (kanvas 400x410). Dimuat hanya di peramban lewat import dinamis.
import {mix,rgba,rng,lum,ink,W,H,PANEL} from './lama.js';
export {mix,rgba,rng,lum,ink,W,H,PANEL};
export let g;export const setG=x=>{g=x};
export const B=c=>{g.fillStyle=c;g.fillRect(-300,-300,1000,1000)};
export const RC=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h)};
export const LG=(cs,x0=0,y0=30,x1=0,y1=380)=>{const q=g.createLinearGradient(x0,y0,x1,y1);cs.forEach((c,i)=>q.addColorStop(i/(cs.length-1),c));g.fillStyle=q;g.fillRect(-300,-300,1000,1000)};
export const GL=(x,y,r,c,a=1)=>{const q=g.createRadialGradient(x,y,1,x,y,r);q.addColorStop(0,rgba(c,a));q.addColorStop(1,rgba(c,0));g.fillStyle=q;g.fillRect(x-r,y-r,2*r,2*r)};
const pth=(p,cl)=>{g.beginPath();p.forEach((q,i)=>i?g.lineTo(q[0],q[1]):g.moveTo(q[0],q[1]));if(cl)g.closePath()};
export const P=(p,c)=>{pth(p,1);g.fillStyle=c;g.fill()};
export const L=(p,w,c,cl)=>{pth(p,cl);g.lineWidth=w;g.strokeStyle=c;g.lineJoin='round';g.stroke()};
export const C=(x,y,r,c)=>{g.beginPath();g.arc(x,y,Math.max(.1,r),0,7);g.fillStyle=c;g.fill()};
export const O=(x,y,r,w,c,a=0,b=6.3)=>{g.beginPath();g.arc(x,y,Math.max(.1,r),a,b);g.lineWidth=w;g.strokeStyle=c;g.stroke()};
export const E=(x,y,rx,ry,rot,c)=>{g.beginPath();g.ellipse(x,y,rx,ry,rot,0,7);g.fillStyle=c;g.fill()};
export const D=(d,c,w)=>{const p=new Path2D(d);if(w){g.lineWidth=w;g.strokeStyle=c;g.stroke(p)}else{g.fillStyle=c;g.fill(p)}};
export const AT=(x,y,r,s,f)=>{g.save();g.translate(x,y);g.rotate(r);g.scale(s,s);f();g.restore()};
export const N=(n,f)=>{for(let i=0;i<n;i++)f(i)};
export const CL=(p,f)=>{g.save();g.clip(p);f();g.restore()};
export const SL=f=>{CL(PANEL.sleeveL,()=>f(-1));CL(PANEL.sleeveR,()=>f(1))};
export const SLL=f=>CL(PANEL.sleeveL,f),SLR=f=>CL(PANEL.sleeveR,f);
export const SD=f=>{CL(PANEL.sideL,()=>f(-1));CL(PANEL.sideR,()=>f(1))};
export const YK=f=>CL(PANEL.yoke,f);
export const T=(t,x,y,s,c,r=0,al='center',w=0)=>{g.save();g.translate(x,y);g.rotate(r);g.font=`800 italic ${s}px BC`;g.textAlign=al;if(w){g.lineWidth=w;g.strokeStyle=c;g.strokeText(t,0,0)}else{g.fillStyle=c;g.fillText(t,0,0)}g.restore()};
export const A=(a,f)=>{g.save();g.globalAlpha=a;f();g.restore()};
export const GW=(c,b,f)=>{g.save();g.shadowColor=c;g.shadowBlur=b*3;f();g.restore()};
// bidang di bawah garis y=f(x)
export const UN=(f,c,bot=420)=>{g.beginPath();g.moveTo(-10,bot);for(let x=-10;x<=410;x+=3)g.lineTo(x,f(x));g.lineTo(410,bot);g.closePath();g.fillStyle=c;g.fill()};
export const CV=(f,w,c,x0=-10,x1=410)=>{g.beginPath();for(let x=x0;x<=x1;x+=3)x===x0?g.moveTo(x,f(x)):g.lineTo(x,f(x));g.lineWidth=w;g.strokeStyle=c;g.stroke()};
export const FD=(c,y0,y1)=>{const q=g.createLinearGradient(0,y0,0,y1);q.addColorStop(0,rgba(c,0));q.addColorStop(1,c);g.fillStyle=q;g.fillRect(-10,Math.min(y0,y1),420,Math.abs(y1-y0))};
export const RGN=(x,y,r,n,k=0)=>Array.from({length:n},(_,i)=>[x+r*Math.cos(k+i*2*Math.PI/n),y+r*Math.sin(k+i*2*Math.PI/n)]);
export const STAR=(x,y,r,q,n,k=-Math.PI/2)=>Array.from({length:2*n},(_,i)=>{const a=k+i*Math.PI/n,R=i%2?q:r;return[x+R*Math.cos(a),y+R*Math.sin(a)]});
export const GRID=(s,f,ox=0,sy=s)=>{let j=0;for(let y=0;y<415;y+=sy,j++){let i=0;for(let x=-s;x<415+s;x+=s,i++)f(x+(j%2?ox:0),y,i,j)}};
export const cl=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
export const LEAF=(x,y,r,s,c,v)=>AT(x,y,r,s,()=>{D('M0 0C18 -14 22 -50 0 -84C-22 -50 -18 -14 0 0Z',c);if(v)D('M0 0L0 -78M0 -18L12 -30M0 -18L-12 -30M0 -36L14 -50M0 -36L-14 -50M0 -54L9 -66M0 -54L-9 -66',v,1.6)});
export const PALM=(x,y,r,s,c)=>AT(x,y,r,s,()=>{N(11,i=>{const t=-10-i*11;[-1,1].forEach(k=>AT(0,t,k*(1.25-i*.07),1,()=>D('M0 0C6 -14 5 -34 0 '+(-62+i*3)+'C-5 -34 -6 -14 0 0Z',c)))});D('M0 10L0 -140',c,3)});
export const MONS=(x,y,r,s,c,h)=>AT(x,y,r,s,()=>{D('M0 0C50 -6 62 -50 40 -84C26 -104 8 -112 0 -120C-8 -112 -26 -104 -40 -84C-62 -50 -50 -6 0 0Z',c);N(4,i=>[-1,1].forEach(k=>D(`M${k*16} ${-26-i*20}L${k*70} ${-34-i*24}L${k*70} ${-22-i*24}Z`,h)));D('M0 0L0 -108',h,2.4)});
export const RACK=(x,y,r,s,c,h)=>AT(x,y,r,s,()=>{D('M-7 62L-7 30C-14 14 -46 4 -46 -40C-46 -78 -24 -96 0 -96C24 -96 46 -78 46 -40C46 4 14 14 7 30L7 62Q0 66 -7 62Z',c);for(let a=-3;a<=3;a++)for(let b=-3;b<=3;b++)if(a*a+b*b<10)C(a*11,-46+b*11,2.7,h);P([[0,2],[-10,26],[10,26]],h)});
export const BALL=(x,y,r,c,s)=>{C(x,y,r,c);g.save();g.beginPath();g.arc(x,y,r,0,7);g.clip();O(x-r*1.15,y,r*.95,r*.13,s);O(x+r*1.15,y,r*.95,r*.13,s);g.restore()};
