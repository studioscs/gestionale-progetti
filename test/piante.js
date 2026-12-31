/* PIANTE INVENTATE: da una pianta nota si fa il disegno (vettoriale, come dal CAD, o scansione a due linee), lo si
   legge come fa l'app e si confronta quello che torna con l'originale: locali, superfici, porte, finestre, larghezze.
   prova(seme, 'pieni'|'linee', quante, angolo) */
const B=f=>require((process.env.BIM||'../bim/')+f+'.js'),G=B('geometria');G.usaClip(require('polygon-clipping'));
const MD=B('modello'),RIC=B('riconosci'),RAS=B('raster');
module.exports=(s,modo,Q,ang)=>{const R=()=>(s=(s*16807)%2147483647)/2147483647,pick=a=>a[Math.floor(R()*a.length)],rn=(a,b)=>Math.round((a+R()*(b-a))*100)/100;
const st={n:0,loc:0,area:0,maxA:0,muri:0,por:[0,0,0],fin:[0,0,0],esatti:0};const brutti=[];
for(let t=0;t<Q;t++){const nx=1+Math.floor(R()*3),ny=1+Math.floor(R()*3),X=[0],Y=[0];for(let i=0;i<nx;i++)X.push(X[i]+rn(2.8,5));for(let i=0;i<ny;i++)Y.push(Y[i]+rn(2.8,5));const se=pick([.3,.35,.45]),si=pick([.1,.12,.2]);
 const p=MD.pianoNuovo('T',0);let id=0;const m=(a,b,q)=>{const o={id:'m'+id++,a,b,s:q};p.muri.push(o);return o;};
 X.forEach((x,i)=>m([x,0],[x,Y[ny]],i&&i<nx?si:se));Y.forEach((y,j)=>m([0,y],[X[nx],y],j&&j<ny?si:se));
 const occ=[];p.muri.forEach(w=>{const vert=w.a[0]===w.b[0],L=vert?Y:X,O=vert?X:Y;for(let i=0;i+1<L.length;i++){const l=L[i+1]-L[i];if(R()<.35)continue;const e=w.s===se,W=e?rn(.8,1.5):pick([.7,.8,.9]);const lo=L[i]+.35+W/2,hi=L[i+1]-.35-W/2;if(hi<=lo)continue;const pos=rn(lo,hi);p.aperture.push({id:'o'+id++,muro:w.id,pos,l:W,h:e?1.4:2.1,dav:e?.9:0,tipo:e?'finestra':'porta',lato:R()<.5?1:-1,cerniera:R()<.5?'a':'b'});}});
 for(let i=0;i<nx;i++)for(let j=0;j<ny;j++)p.locali.push({id:'l'+i+j,nome:'x',x:(X[i]+X[i+1])/2,y:(Y[j]+Y[j+1])/2});
 const an=pick([ang||0,0]),ro=q=>[q[0]*Math.cos(an)-q[1]*Math.sin(an),q[0]*Math.sin(an)+q[1]*Math.cos(an)];p.muri.forEach(w=>{w.a=ro(w.a);w.b=ro(w.b);});
 const g=MD.geo(p),scala=modo==='pieni'?100:200,k=RIC.MM*scala;const off=[600/2,400];const PT=q=>[q[0]/k+300,-q[1]/k+500];
 // vuoti
 const som=G.som,per=G.per;const vani=g.ap.map(v=>{const {u,n}=v.g.asse,h=v.g.m.s/2,w=v.o.l/2;return {v,u,n,h,w,r:[[ -w,-h],[w,-h],[w,h],[-w,h]].map(([a,b])=>som(som(v.c,per(u,a)),per(n,b)))};});
 const pieni=G.differenza(g.veri,vani.map(x=>[x.r]));const linee=[],curve=[];vani.forEach(x=>{const P=(a,b)=>som(som(x.v.c,per(x.u,a)),per(x.n,b));if(x.v.o.tipo==='finestra'){[-x.h,-.02,.02,x.h].forEach(y=>linee.push([P(-x.w,y),P(x.w,y)]));}else{const l=x.v.o.lato,c=x.v.o.cerniera==='a'?-1:1,o=P(c*x.w,l*x.h),r=2*x.w,arc=[];for(let q=0;q<=8;q++){const f=q/8*Math.PI/2;arc.push(som(som(o,per(x.u,-c*r*Math.cos(f))),per(x.n,l*r*Math.sin(f))));}curve.push(arc);linee.push([o,arc[8]]);}});
 let ric;try{ if(modo==='pieni'){const ca=[];pieni.forEach(q=>{ca.push({p:q[0].map(PT),buchi:q.slice(1).map(b=>b.map(PT)),c:'#606060'});});
   // senza buchi: triangoli/muri a pezzi, come fanno i CAD
   const pz=[];p.muri.forEach(w=>{const x=g.per(w.id),{u,n,l}=x.asse,h=w.s/2,V=vani.filter(z=>z.v.g===x).map(z=>[z.v.o.pos-z.w,z.v.o.pos+z.w]).sort((a,b)=>a[0]-b[0]);let a=-x.est[0];V.concat([[l+x.est[1],0]]).forEach(([b,c])=>{pz.push({p:[[a,-h],[b,-h],[b,h],[a,h]].map(([i,j])=>PT(som(som(w.a,per(u,i)),per(n,j)))),c:'#606060'});a=c;});});
   ric=RIC.riconosci({campiture:pz,linee:linee.map(l=>({a:PT(l[0]),b:PT(l[1])})),curve:curve.map(c=>({p:c.map(PT)})),testi:[]},{scala:100}); }
  else { const dpi=200,m=0.0254/dpi*scala;const bb=G.riq([].concat(...pieni.map(q=>q[0]))),W=Math.round((bb[2]-bb[0]+3)/m),H=Math.round((bb[3]-bb[1]+3)/m),d=new Uint8Array(W*H);const px=q=>[(q[0]-bb[0]+1.5)/m,(bb[3]+1.5-q[1])/m];
   const seg=(a,b,sp)=>{a=px(a);b=px(b);const L=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.ceil(L*2)+1;for(let i=0;i<=n;i++){const x=a[0]+(b[0]-a[0])*i/n,y=a[1]+(b[1]-a[1])*i/n;for(let u=-sp;u<=sp;u++)for(let v=-sp;v<=sp;v++){const X=Math.round(x+u*.5),Y=Math.round(y+v*.5);if(X>=0&&Y>=0&&X<W&&Y<H)d[Y*W+X]=1;}}};
   pieni.forEach(q=>q.forEach(r=>{for(let i=0;i+1<r.length;i++)seg(r[i],r[i+1],1);}));linee.forEach(l=>seg(l[0],l[1],0));curve.forEach(c=>{for(let i=0;i+1<c.length;i++)seg(c[i],c[i+1],0);});
   ric=RAS.riconosci({d,w:W,h:H},m,72/dpi,[0,0,W*72/dpi,H*72/dpi],{scala},RIC); }
 }catch(e){brutti.push([t,'ERR '+e.message]);continue;}
 const q=MD.daRiconoscimento(ric,'x',0),g2=MD.geo(q);st.n++;const A=g.locali.map(l=>l.area).sort((a,b)=>a-b),A2=g2.locali.map(l=>l.area).sort((a,b)=>a-b),sa=A.reduce((a,b)=>a+b,0),sb=A2.reduce((a,b)=>a+b,0);const dA=Math.abs(sa-sb)/sa;st.area+=dA;st.maxA=Math.max(st.maxA,dA);if(A.length===A2.length)st.loc++;
 const np=x=>x.aperture.filter(o=>o.tipo==='porta').length,nf=x=>x.aperture.filter(o=>o.tipo!=='porta').length;st.por[0]+=np(p);st.por[1]+=np(q);st.fin[0]+=nf(p);st.fin[1]+=nf(q);const mu=q.muri.length===p.muri.length;if(mu)st.muri++;
 const lA=[...p.aperture].reduce((a,o)=>a+o.l,0),lB=[...q.aperture].reduce((a,o)=>a+o.l,0);
 if(A.length!==A2.length||dA>.02||np(p)!==np(q)||nf(p)!==nf(q)||Math.abs(lA-lB)>.05*p.aperture.length+.02)brutti.push([t,'locali',A.length,A2.length,'area%',(dA*100).toFixed(1),'porte',np(p),np(q),'fin',nf(p),nf(q),'larg',lA.toFixed(2),lB.toFixed(2),'an',an,'se',se,'si',si]);
}
return {n:st.n,loc:st.loc,area:st.area/st.n,maxA:st.maxA,por:st.por,fin:st.fin,brutti:brutti.map(b=>b.join(' '))};};
