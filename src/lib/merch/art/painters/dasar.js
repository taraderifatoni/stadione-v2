/* eslint-disable */
// Pelukis motif jersey Stadione (kanvas 400x410). Dimuat hanya di peramban lewat import dinamis.
export const W=400,H=410;
export function rng(seed){let a=seed>>>0;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const hex=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
export const mix=(a,b,t)=>{const x=hex(a),y=hex(b);return'#'+x.map((v,i)=>Math.round(v+(y[i]-v)*t).toString(16).padStart(2,'0')).join('')};
export const rgba=(h,a)=>{const [r,g,b]=hex(h);return `rgba(${r},${g},${b},${a})`};
export const lum=h=>{const[r,g,b]=hex(h).map(v=>v/255);return .2126*r**2.2+.7152*g**2.2+.0722*b**2.2};
export const ink=h=>lum(h)>.27?'#11131b':'#ffffff';
const bump=(cx,cy,r,lobes,amp,ph)=>{const p=new Path2D();for(let a=0;a<=360;a+=4){const t=a*Math.PI/180,rr=r*(1+amp*Math.sin(lobes*t+ph));const x=cx+Math.cos(t)*rr,y=cy+Math.sin(t)*rr*.86;a?p.lineTo(x,y):p.moveTo(x,y)}p.closePath();return p};
// ---- full-bleed prints in 400x410 space
export const PRINT={
 senja(g,c){const gr=g.createLinearGradient(0,0,80,H);gr.addColorStop(0,c[0]);gr.addColorStop(.5,mix(c[0],c[1],.55));gr.addColorStop(1,c[1]);g.fillStyle=gr;g.fillRect(0,0,W,H);
  const sun=g.createRadialGradient(200,222,4,200,222,210);sun.addColorStop(0,rgba(c[2],.95));sun.addColorStop(.28,rgba(c[2],.55));sun.addColorStop(1,rgba(c[2],0));g.fillStyle=sun;g.fillRect(0,0,W,H);
  g.beginPath();g.arc(200,222,58,0,7);g.fillStyle=rgba(c[2],.92);g.fill();
  for(let k=0;k<5;k++){g.beginPath();g.moveTo(-10,H);for(let x=-10;x<=W+10;x+=5)g.lineTo(x,235+k*36+Math.sin(x/58+k*1.6)*13+Math.sin(x/23+k)*4);g.lineTo(W+10,H);g.closePath();g.fillStyle=rgba(mix(c[1],'#000000',.16+k*.12),.55);g.fill();g.strokeStyle=rgba(c[2],.22);g.lineWidth=1.6;g.stroke()}},
 halftone(g,c){g.fillStyle=c[0];g.fillRect(0,0,W,H);
  const dots=(sp,col,off,maxr,fn)=>{g.fillStyle=col;for(let y=-sp;y<H+sp;y+=sp*.866){const row=Math.round(y/(sp*.866));for(let x=-sp;x<W+sp;x+=sp){const xx=x+((row&1)?sp/2:0)+off,yy=y+off;const t=fn(xx,yy);if(t<=0)continue;g.beginPath();g.arc(xx,yy,maxr*Math.min(1,t),0,7);g.fill()}}};
  dots(10,c[1],0,5.8,(x,y)=>Math.max(0,(y/H-.14)*1.25));dots(10,c[2],5,2.6,(x,y)=>Math.max(0,(y/H-.6)*1.8))},
 kawung(g,c){const base=c[0];g.fillStyle=base;g.fillRect(0,0,W,H);const tone=mix(base,c[1],.22),line=mix(base,c[1],.62);
  const s=62;for(let cy=-s;cy<H+s;cy+=s/2)for(let cx=-s;cx<W+s;cx+=s/2){const odd=(Math.round(cy/(s/2))+Math.round(cx/(s/2)))&1;if(odd)continue;
   [[1,0],[-1,0],[0,1],[0,-1]].forEach(([dx,dy])=>{g.beginPath();g.ellipse(cx+dx*s*.25,cy+dy*s*.25,dx?s*.25:s*.115,dx?s*.115:s*.25,0,0,7);g.fillStyle=tone;g.fill();g.lineWidth=1.3;g.strokeStyle=line;g.stroke()});
   g.beginPath();g.arc(cx,cy,3.6,0,7);g.fillStyle=c[2];g.fill()}
  const v=g.createLinearGradient(0,0,0,H);v.addColorStop(.55,rgba(base,0));v.addColorStop(1,rgba(base,.78));g.fillStyle=v;g.fillRect(0,0,W,H)},
 parang(g,c){const base=c[0];g.fillStyle=base;g.fillRect(0,0,W,H);
  for(let k=-12;k<18;k++){g.save();g.translate(k*46,0);g.beginPath();for(let y=-30;y<H+40;y+=3)g.lineTo(y*.75+Math.sin(y/26)*17,y);g.lineWidth=15;g.lineCap='round';g.strokeStyle=rgba(mix(base,c[1],.5),.32);g.stroke();g.lineWidth=2.1;g.strokeStyle=rgba(c[1],.8);g.stroke();
   g.beginPath();for(let y=-30;y<H+40;y+=3)g.lineTo(y*.75+Math.sin(y/26)*17+23,y);g.lineWidth=1.1;g.strokeStyle=rgba(c[2],.55);g.stroke();g.restore()}
  const gr=g.createLinearGradient(0,0,W,H);gr.addColorStop(0,'rgba(255,255,255,.1)');gr.addColorStop(1,'rgba(0,0,0,.3)');g.fillStyle=gr;g.fillRect(0,0,W,H)},
 kuas(g,c){const R=rng(11);g.fillStyle=c[0];g.fillRect(0,0,W,H);
  const brush=(p0,p1,p2,w,col)=>{const bz=u=>[(1-u)**2*p0[0]+2*(1-u)*u*p1[0]+u*u*p2[0],(1-u)**2*p0[1]+2*(1-u)*u*p1[1]+u*u*p2[1]];
   const N=40,L=[],Rr=[];for(let i=0;i<=N;i++){const u=i/N,[x,y]=bz(u),[x2,y2]=bz(Math.min(1,u+.01)),dx=x2-x||1e-3,dy=y2-y,l=Math.hypot(dx,dy),nx=-dy/l,ny=dx/l;const env=Math.pow(Math.sin(Math.PI*(.06+.94*u)),.45)*(1+.08*Math.sin(u*17));const wv=w/2*env;L.push([x+nx*wv*(1+.06*Math.sin(u*31)),y+ny*wv*(1+.06*Math.sin(u*31))]);Rr.push([x-nx*wv*(1+.05*Math.sin(u*23+2)),y-ny*wv*(1+.05*Math.sin(u*23+2))])}
   g.beginPath();L.forEach((p,i)=>i?g.lineTo(...p):g.moveTo(...p));Rr.reverse().forEach(p=>g.lineTo(...p));g.closePath();g.fillStyle=col;g.fill();
   for(let h=0;h<70;h++){const t=(R()*2-1)*.96,u0=R()*.1,u1=.55+R()*.5;g.beginPath();for(let u=u0;u<=Math.min(1.12,u1+.4);u+=.025){const [x,y]=bz(Math.min(u,1)),[x2,y2]=bz(Math.min(1,u+.01)),dx=x2-x||1e-3,dy=y2-y,l=Math.hypot(dx,dy),nx=-dy/l,ny=dx/l;const px=x+nx*t*w/2*.95+(u>1?(u-1)*160:0)*(dx/l),py=y+ny*t*w/2*.95+(u>1?(u-1)*160:0)*(dy/l);u===u0?g.moveTo(px,py):g.lineTo(px,py)}g.strokeStyle=R()<.5?rgba(mix(col,'#ffffff',.35),.32):rgba(mix(col,'#000000',.4),.28);g.lineWidth=.8+R()*1.6;g.lineCap='round';g.stroke()}};
  brush([-40,330],[150,230],[440,170],96,c[1]);brush([-30,90],[170,190],[440,60],74,c[2]);brush([-40,410],[200,330],[450,300],58,mix(c[1],'#ffffff',.2));
  g.fillStyle=c[2];for(let i=0;i<34;i++){g.beginPath();g.arc(R()*W,R()*H,.6+R()*2.2,0,7);g.fill()}},
 mega(g,c){const dark=mix(c[0],'#000000',.35);g.fillStyle=dark;g.fillRect(0,0,W,H);
  const cloud=(cx,cy,R0,ph,rot)=>{for(let k=0;k<6;k++){const r=R0*(1-k*.15);g.save();g.translate(cx,cy);g.rotate(rot);g.translate(-cx,-cy);const p=bump(cx+ (k*R0*.04),cy,r,7,.1,ph);g.fillStyle=k%2?mix(c[0],c[1],.18+k*.1):mix(c[0],c[1],.4+k*.08);g.fill(p);g.lineWidth=3;g.strokeStyle=rgba(c[2],.5);g.stroke(p);g.restore()}};
  cloud(70,320,160,.4,-.3);cloud(330,290,140,1.6,.3);cloud(190,110,120,2.6,-.1);cloud(380,60,80,.9,.5);cloud(10,90,80,3.4,.2);
  const gr=g.createLinearGradient(0,0,0,H);gr.addColorStop(0,'rgba(255,255,255,.1)');gr.addColorStop(1,'rgba(0,0,0,.25)');g.fillStyle=gr;g.fillRect(0,0,W,H)},
 topo(g,c){const gr0=g.createLinearGradient(0,0,W,H);gr0.addColorStop(0,c[0]);gr0.addColorStop(1,mix(c[0],'#000000',.35));g.fillStyle=gr0;g.fillRect(0,0,W,H);
  const ring=(cx,cy,n,step,col,lw)=>{for(let i=1;i<=n;i++){g.beginPath();for(let a=0;a<=360;a+=3){const t=a*Math.PI/180,r=i*step*(1+.2*Math.sin(3*t+i*.33)+.11*Math.sin(5*t-i*.2));const x=cx+Math.cos(t)*r*1.15,y=cy+Math.sin(t)*r*.9;a?g.lineTo(x,y):g.moveTo(x,y)}g.closePath();g.fillStyle=rgba(col,.035);g.fill();g.strokeStyle=rgba(col,i%5==0?1:.6);g.lineWidth=i%5==0?lw*1.9:lw;g.stroke()}};
  ring(100,330,24,15,c[1],1.5);ring(330,90,18,15,c[2],1.5);ring(230,420,9,22,c[1],1.3)},
 shatter(g,c){const R=rng(21);const n=8,m=9,pts=[];for(let j=0;j<=m;j++){pts[j]=[];for(let i=0;i<=n;i++)pts[j][i]=[i*W/n+(i&&i<n?(R()-.5)*50:0),j*H/m+(j&&j<m?(R()-.5)*46:0)]}
  const col=(x,y)=>{const t=Math.min(1,Math.max(0,(x/W*.4+y/H*.78)+(R()-.5)*.22));return t<.5?mix(c[0],c[1],t*2):mix(c[1],c[2],(t-.5)*2)};
  for(let j=0;j<m;j++)for(let i=0;i<n;i++){const a=pts[j][i],b=pts[j][i+1],d=pts[j+1][i],e=pts[j+1][i+1];[[a,b,e],[a,e,d]].forEach(tri=>{const cx=(tri[0][0]+tri[1][0]+tri[2][0])/3,cy=(tri[0][1]+tri[1][1]+tri[2][1])/3;g.beginPath();g.moveTo(...tri[0]);g.lineTo(...tri[1]);g.lineTo(...tri[2]);g.closePath();g.fillStyle=col(cx,cy);g.fill();g.strokeStyle='rgba(255,255,255,.09)';g.lineWidth=.7;g.stroke()})}
  const v=g.createLinearGradient(0,0,0,H);v.addColorStop(0,'rgba(255,255,255,.06)');v.addColorStop(1,'rgba(0,0,0,.28)');g.fillStyle=v;g.fillRect(0,0,W,H)},
};
export function crest(g,x,y,s,letter,col){g.save();g.translate(x,y);g.scale(s,s);g.beginPath();g.moveTo(0,0);g.lineTo(22,0);g.lineTo(22,17);g.quadraticCurveTo(22,27,11,33);g.quadraticCurveTo(0,27,0,17);g.closePath();g.fillStyle='#fff';g.fill();g.lineWidth=1.6;g.strokeStyle='#101010';g.stroke();g.fillStyle=col;g.fillRect(3,3,16,10);g.fillStyle='#101010';g.font='800 italic 14px BC';g.textAlign='center';g.fillText(letter,11,25);g.restore()}
