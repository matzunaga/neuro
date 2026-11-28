(function(){
const $=id=>document.getElementById(id),cv=$('field'),main=document.querySelector('main');
$('about').onclick=()=>{const o=$('credit').hidden;$('credit').hidden=!o;$('about').setAttribute('aria-expanded',o);main.classList.toggle('open',o)};
$('closeCredit').onclick=()=>$('about').click();
const fail=()=>{$('offline').hidden=false};
const gl=cv.getContext('webgl2',{antialias:true,premultipliedAlpha:true});if(!gl)return fail();
const clamp=v=>Math.max(0,Math.min(1,v)),smooth=v=>{v=clamp(v);return v*v*(3-2*v)};
function program(vs,fs){const p=gl.createProgram();for(const[t,src]of[[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){const s=gl.createShader(t);gl.shaderSource(s,'#version 300 es\nprecision highp float;\n'+src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw gl.getShaderInfoLog(s);gl.attachShader(p,s)}gl.linkProgram(p);return p}
const CAMERA=`uniform mat3 rot;uniform float dist,focal;uniform vec2 view;
vec4 project(vec3 q){float z=dist-q.z;return vec4(q.x*focal/view.x*2.,q.y*focal/view.y*2.-.16*z,(z-dist)/600.*z,z);}`;
const solid=program(CAMERA+`layout(location=0) in vec3 p;layout(location=1) in vec3 n;out vec3 vn,vq,vp,vm;
void main(){vq=rot*p;vn=rot*n;vp=p;vm=n;gl_Position=project(vq);}`,
`in vec3 vn,vq,vp,vm;uniform float dist,opacity,edge,glass;uniform vec3 base,shade;uniform mat3 rot;out vec4 o;
float hash(vec3 p){p=fract(p*.3183099+vec3(.1,.17,.13));p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
  mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
/* membrane grain: coarse lumps plus fine pores, in micrometers */
float skin(vec3 p){return noise(p*.55)*.65+noise(p*1.5+7.3)*.35;}
void main(){float seen=1.-smoothstep(.5,1.8,length(fwidth(vp))),h=skin(vp),e=.2;
 vec3 slope=(vec3(skin(vp+vec3(e,0,0)),skin(vp+vec3(0,e,0)),skin(vp+vec3(0,0,e)))-h)/e,m=normalize(vm);slope-=m*dot(slope,m);
 vec3 n=normalize(mix(normalize(vn),rot*normalize(m-slope*.6),seen)),eye=normalize(vec3(0.,0.,dist)-vq),key=normalize(vec3(-.5,.7,.6));
 if(dot(normalize(vn),eye)<0.)n=-n;
 float d=dot(n,key)*.5+.5,rim=pow(1.-abs(dot(n,eye)),2.2),spec=pow(max(dot(reflect(-key,n),eye),0.),30.);
 vec3 c=mix(shade,base,d*d*1.15)*(1.+(h-.5)*.22*seen)+rim*vec3(.30,.60,.75)*.6+spec*.4;
 float haze=smoothstep(0.,70.,-vq.z)*.45;c=mix(c,vec3(.06,.68,.85),haze);
 float a=glass>.5?clamp(opacity+edge*rim+spec*.3*opacity*4.,0.,1.):1.;
 o=vec4(c*a,a);}`);
const points=program(CAMERA+`layout(location=0) in vec4 p;uniform float scale;out float a;
void main(){vec3 q=rot*p.xyz;gl_Position=project(q);a=p.w;gl_PointSize=clamp(scale*dist/max(dist-q.z,1.),1.5,48.);}`,
`in float a;uniform vec3 tint;uniform float hard;out vec4 o;void main(){float d=length(gl_PointCoord-.5)*2.;float v=a*smoothstep(1.,hard,d);o=vec4(tint*v,v);}`);
const U=(p,n)=>gl.getUniformLocation(p,n);

/* looks: base, shade, opacity and edge opacity outside, then inside */
const LOOK={
 capsule:{base:[.96,.95,.91],shade:[.20,.45,.58],out:[.05,.55],in:[0,.12]},
 cortex:{base:[.96,.92,.84],shade:[.28,.42,.50],out:[.10,.35],in:[.01,.18]},
 column:{base:[.95,.88,.78],shade:[.40,.30,.30],out:[.14,.25],in:[.03,.22]},
 hilum:{base:[.22,.22,.22],shade:[.05,.05,.07]},
 pyramid:{base:[.93,.17,.12],shade:[.36,.02,.05]},
 papilla:{base:[1,.87,.08],shade:[.50,.40,.02]}};
let parts=[],size,paths=[],dvao,dbuf,drops,svao,specks;
function mesh(P,I){
  const N=new Float32Array(P.length);
  for(let t=0;t<I.length;t+=3){const a=I[t]*3,b=I[t+1]*3,c=I[t+2]*3;
    const ux=P[b]-P[a],uy=P[b+1]-P[a+1],uz=P[b+2]-P[a+2],vx=P[c]-P[a],vy=P[c+1]-P[a+1],vz=P[c+2]-P[a+2];
    const x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx;for(const i of[a,b,c]){N[i]+=x;N[i+1]+=y;N[i+2]+=z}}
  const vao=gl.createVertexArray();gl.bindVertexArray(vao);
  [P,N].forEach((d,i)=>{gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,d,gl.STATIC_DRAW);gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,3,gl.FLOAT,false,0,0)});
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,I,gl.STATIC_DRAW);
  return vao;
}
function cloud(data,usage){const vao=gl.createVertexArray();gl.bindVertexArray(vao);const buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,data,usage);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,4,gl.FLOAT,false,0,0);return[vao,buf]}
let seed=7;const rnd=()=>(seed=seed*16807%2147483647)/2147483647;
function build(meta,bin){
  size=meta.size;
  parts=meta.parts.map(m=>{const P=Float32Array.from(new Int16Array(bin,m.at,m.v*3),v=>v/100),I=new Uint16Array(bin,m.at+m.v*6,m.i);return{kind:m.kind,id:m.id,P,n:m.i,vao:mesh(P,I)}});
  /* drop paths: from around each pyramid's wide end, narrowing to its tip */
  for(const tip of parts.filter(p=>p.kind==='papilla')){
    const pyr=parts.find(p=>p.kind==='pyramid'&&p.id===tip.id);if(!pyr)continue;
    const end=[0,0,0];for(let i=0;i<tip.P.length;i++)end[i%3]+=tip.P[i]*3/tip.P.length;
    const V=[];for(let i=0;i<pyr.P.length;i+=3){const v=[pyr.P[i],pyr.P[i+1],pyr.P[i+2]];V.push({v,d:Math.hypot(v[0]-end[0],v[1]-end[1],v[2]-end[2])})}
    V.sort((a,b)=>b.d-a.d);const far=V.slice(0,Math.ceil(V.length*.3)),mid=[0,1,2].map(k=>far.reduce((s,f)=>s+f.v[k],0)/far.length);
    for(let i=0;i<60;i++){const f=far[Math.floor(rnd()*far.length)].v,w=.2+rnd()*.7;
      const a=mid.map((m,k)=>m+(f[k]-m)*w),start=a.map((v,k)=>v+(v-end[k])*.18);
      const bend=start.map((v,k)=>end[k]+(v-end[k])*.45+(mid[k]-end[k]-(v-end[k]))*.2);
      paths.push({a:start,b:bend,c:end,t:rnd(),v:.09+rnd()*.07})}
  }
  drops=new Float32Array(paths.length*4);[dvao,dbuf]=cloud(drops,gl.DYNAMIC_DRAW);
  specks=new Float32Array(150*4);const sp=[];for(let i=0;i<150;i++)sp.push([(rnd()-.5)*220,(rnd()-.5)*240,(rnd()-.5)*160,rnd()]);
  specks.sp=sp;svao=cloud(specks,gl.DYNAMIC_DRAW);
}

/* leader lines: each label stays put, its line ends on one fixed spot of the model */
const NS='http://www.w3.org/2000/svg';let leads=[];
function anchors(){
  const most=(list,score)=>{let best,at;for(const p of list)for(let i=0;i<p.P.length;i+=3){const v=[p.P[i],p.P[i+1],p.P[i+2]],s=score(v);if(best===undefined||s>best){best=s;at=v}}return at};
  const of=(k,id)=>parts.filter(p=>p.kind===k&&(!id||p.id===id));
  const middle=p=>[0,1,2].map(k=>{let s=0;for(let i=k;i<p.P.length;i+=3)s+=p.P[i];return s*3/p.P.length});
  const near=(list,t)=>most(list,v=>-Math.hypot(v[0]-t[0],v[1]-t[1],v[2]-t[2]));
  const byHeight=of('pyramid').map(p=>({p,c:middle(p)})).sort((a,b)=>b.c[1]-a.c[1]);
  const low=of('papilla',byHeight[byHeight.length-2].p.id)[0]||of('papilla')[0];
  const spot={
    capsule:most(of('capsule'),v=>v[2]+v[1]*.9),
    cortex:most(of('cortex'),v=>v[0]+v[1]*.9),
    column:most(of('column'),v=>-v[2]-v[1]*.8),
    pyramid:near([byHeight[Math.floor(byHeight.length*.65)].p],byHeight[Math.floor(byHeight.length*.65)].c),
    papilla:near([low],middle(low)),
    hilum:most(of('hilum'),v=>v[2]-Math.abs(v[1]+8)*.8)};
  leads=[...document.querySelectorAll('.tags li')].map(li=>{
    const make=(n,a)=>{const e=document.createElementNS(NS,n);for(const k in a)e.setAttribute(k,a[k]);$('leads').appendChild(e);return e};
    return{li,p:spot[li.dataset.part],line:make('polyline',{fill:'none',stroke:'#282828','stroke-width':1}),
      dot:make('circle',{r:3.5,fill:li.dataset.color,stroke:'#282828','stroke-width':1})}});
}
function lead(rot,focal,dist,dpr,W,H){
  const base=$('leads').getBoundingClientRect();
  for(const L of leads){
    const[x,y,z]=L.p,q=[0,1,2].map(k=>rot[k]*x+rot[3+k]*y+rot[6+k]*z),f=focal/(dist-q[2])/dpr;
    const px=W/2+q[0]*f,py=H*.58-q[1]*f,r=L.li.getBoundingClientRect();
    const left=r.left-base.left<W/2,sx=left?r.right-base.left+8:r.left-base.left-8,sy=r.top-base.top+r.height/2;
    const seen=px>8&&px<W-8&&py>8&&py<H-8;
    L.line.style.display=L.dot.style.display=seen?'':'none';
    if(!seen)continue;
    L.line.setAttribute('points',sx+','+sy+' '+(sx+(left?14:-14))+','+sy+' '+px+','+py);
    L.dot.setAttribute('cx',px);L.dot.setAttribute('cy',py);
    /* fainter while the spot is round the back */
    const o=.45+.55*smooth((q[2]+12)/24);L.line.style.opacity=L.dot.style.opacity=o;
  }
}
let yaw=-1.2,pitch=.08,zoom=1,peel=0,goal=null,inside=0,idle=true,timer,last=0;
function render(now){
  const dt=last?Math.max(0,Math.min(.1,(now-last)/1000)):0;last=now;
  const dpr=Math.min(devicePixelRatio||1,3),W=cv.clientWidth,H=cv.clientHeight,w=Math.round(W*dpr),h=Math.round(H*dpr);
  if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h}
  if(goal!==null){zoom+=(goal-zoom)*.05;if(Math.abs(goal-zoom)<.01){zoom=goal;goal=null}}
  if(idle)yaw=(yaw+dt*.22)%(Math.PI*2);
  /* the outer layers thin out as you move in */
  peel+=(Math.max(inside,smooth((zoom-1.1)/1.2))-peel)*.07;
  const fit=Math.min(W*.86/Math.max(size[0],size[2]),H*.50/size[1]),dist=420,focal=fit*zoom*dist*dpr;
  const cy=Math.cos(yaw),sy=Math.sin(yaw),cx=Math.cos(pitch),sx=Math.sin(pitch);
  const rot=[cy,sx*sy,-cx*sy, 0,cx,sx, sy,-sx*cy,cx*cy];
  gl.viewport(0,0,w,h);gl.clearColor(0,0,0,0);gl.depthMask(true);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  const set=p=>{gl.useProgram(p);gl.uniformMatrix3fv(U(p,'rot'),false,rot);gl.uniform1f(U(p,'dist'),dist);gl.uniform1f(U(p,'focal'),focal);gl.uniform2f(U(p,'view'),w,h)};
  const draw=(p,glass)=>{const L=LOOK[p.kind];gl.uniform3fv(U(solid,'base'),L.base);gl.uniform3fv(U(solid,'shade'),L.shade);gl.uniform1f(U(solid,'glass'),glass);
    if(glass){gl.uniform1f(U(solid,'opacity'),L.out[0]+(L.in[0]-L.out[0])*peel);gl.uniform1f(U(solid,'edge'),L.out[1]+(L.in[1]-L.out[1])*peel)}
    gl.bindVertexArray(p.vao);gl.drawElements(gl.TRIANGLES,p.n,gl.UNSIGNED_SHORT,0)};
  set(solid);gl.enable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.disable(gl.CULL_FACE);
  for(const p of parts)if(!LOOK[p.kind].out)draw(p,0);
  gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
  /* drops glow inside their pyramids */
  paths.forEach((p,i)=>{p.t=(p.t+p.v*dt)%1;const t=p.t,u=1-t;for(let k=0;k<3;k++)drops[i*4+k]=u*u*p.a[k]+2*u*t*p.b[k]+t*t*p.c[k];drops[i*4+3]=smooth(t*6)*smooth((1-t)*8)});
  set(points);gl.disable(gl.DEPTH_TEST);gl.uniform1f(U(points,'scale'),dpr*(2.6+zoom*1.6));gl.uniform3f(U(points,'tint'),1,.89,.12);gl.uniform1f(U(points,'hard'),.55);
  gl.bindVertexArray(dvao);gl.bindBuffer(gl.ARRAY_BUFFER,dbuf);gl.bufferSubData(gl.ARRAY_BUFFER,0,drops);gl.drawArrays(gl.POINTS,0,paths.length);
  gl.enable(gl.DEPTH_TEST);set(solid);gl.enable(gl.CULL_FACE);
  for(const face of[gl.FRONT,gl.BACK]){gl.cullFace(face);for(const k of['column','cortex','capsule'])for(const p of parts)if(p.kind===k)draw(p,1)}
  gl.disable(gl.CULL_FACE);
  const s=now/1000;specks.sp.forEach((q,i)=>{const f=.5+.5*Math.sin(s*(1.2+q[3]*2)+q[3]*40);specks[i*4]=q[0]+Math.sin(s*.13+q[3]*9)*4;specks[i*4+1]=q[1]+Math.cos(s*.11+q[3]*7)*4;specks[i*4+2]=q[2];specks[i*4+3]=f*f*f*.8});
  set(points);gl.uniform1f(U(points,'scale'),dpr*6);gl.uniform3f(U(points,'tint'),1,.93,.55);gl.uniform1f(U(points,'hard'),0);
  gl.bindVertexArray(svao[0]);gl.bindBuffer(gl.ARRAY_BUFFER,svao[1]);gl.bufferSubData(gl.ARRAY_BUFFER,0,specks);gl.drawArrays(gl.POINTS,0,150);
  lead(rot,focal,dist,dpr,W,H);
  requestAnimationFrame(render);
}
const touches=new Map();let pinch=0;
const resume=()=>{clearTimeout(timer);timer=setTimeout(()=>{if(!touches.size)idle=true},4000)};
const setZoom=z=>{zoom=Math.max(.7,Math.min(6,z));goal=null;inside=0};
cv.onpointerdown=e=>{cv.setPointerCapture(e.pointerId);touches.set(e.pointerId,[e.clientX,e.clientY]);idle=false;goal=null;pinch=0};
cv.onpointermove=e=>{const p=touches.get(e.pointerId);if(!p)return;const q=[e.clientX,e.clientY];touches.set(e.pointerId,q);
  if(touches.size===1){yaw=(yaw+(q[0]-p[0])*.008)%(Math.PI*2);pitch=Math.max(-1.4,Math.min(1.4,pitch+(q[1]-p[1])*.008))}
  else{const[a,b]=[...touches.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]);if(pinch)setZoom(zoom*d/pinch);pinch=d}};
cv.onpointerup=cv.onpointercancel=e=>{touches.delete(e.pointerId);pinch=0;if(!touches.size)resume()};
cv.addEventListener('wheel',e=>{e.preventDefault();idle=false;setZoom(zoom*Math.exp(-e.deltaY*.0015));resume()},{passive:false});
$('close').onclick=()=>{goal=2;inside=1;idle=true};
$('fit').onclick=()=>{goal=1;inside=0;idle=true};
const get=u=>fetch(u).then(r=>{if(!r.ok)throw 0;return r});
Promise.all([get('data/kidney.json?v=1').then(r=>r.json()),get('data/kidney.bin?v=1').then(r=>r.arrayBuffer())]).then(([m,b])=>{
  build(m,b);anchors();const q=new URLSearchParams(location.search);if(q.get('z')){zoom=+q.get('z');idle=false}if(q.get('y'))yaw=+q.get('y');
  requestAnimationFrame(render)}).catch(e=>{console.error(e);fail()});
})();
