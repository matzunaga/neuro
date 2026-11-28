(function(){
const $=id=>document.getElementById(id),cv=$('field'),main=document.querySelector('main');
$('about').onclick=()=>{const o=$('credit').hidden;$('credit').hidden=!o;$('about').setAttribute('aria-expanded',o);main.classList.toggle('open',o)};
$('closeCredit').onclick=()=>$('about').click();
const fail=()=>{$('offline').hidden=false};
const gl=cv.getContext('webgl2',{antialias:true,premultipliedAlpha:true});if(!gl)return fail();
const clamp=v=>Math.max(0,Math.min(1,v)),smooth=v=>{v=clamp(v);return v*v*(3-2*v)};
function program(vs,fs){const p=gl.createProgram();for(const[t,src]of[[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){const s=gl.createShader(t);gl.shaderSource(s,'#version 300 es\nprecision highp float;\n'+src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw gl.getShaderInfoLog(s);gl.attachShader(p,s)}gl.linkProgram(p);return p}
const CAMERA=`uniform mat3 rot;uniform float dist,focal;uniform vec2 view;uniform float aim;
vec4 project(vec3 q){q.y-=aim;float z=dist-q.z;return vec4(q.x*focal/view.x*2.,q.y*focal/view.y*2.-.16*z,(z-dist)/1200.*z,z);}`;
/* heartbeat: depends only on position, so joined parts stay joined. Atria squeeze first, then ventricles. */
const BEAT=`uniform vec2 squeeze;uniform vec3 atriaC,ventC;
vec3 beat(vec3 p){vec3 a=p-atriaC,v=p-ventC;
 float wa=exp(-dot(a,a)/1500.),wv=exp(-pow(dot(v,v)/2300.,2.));
 return p-a*.11*wa*squeeze.x-v*.13*wv*squeeze.y;}`;
const solid=program(CAMERA+BEAT+`layout(location=0) in vec3 p;layout(location=1) in vec3 n;layout(location=2) in float f;out vec3 vn,vq,vp,vm;out float vf;
uniform float swell,front,fat;
void main(){vf=f;float g=(f-front)/14.,bulge=fat+swell*exp(-g*g);
 vq=rot*beat(p+n/max(length(n),1e-4)*bulge);vn=rot*n;vp=p;vm=n;gl_Position=project(vq);}`,
`in vec3 vn,vq,vp,vm;in float vf;uniform float dist,opacity,edge,glass;uniform vec3 base,shade;uniform mat3 rot;uniform float front,pulse,drift,flows;uniform vec3 origin;uniform float radius,sheen;uniform float dim;out vec4 o;
float hash(vec3 p){p=fract(p*.3183099+vec3(.1,.17,.13));p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
  mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
/* membrane grain: coarse lumps plus fine pores, in micrometers */
float skin(vec3 p){return noise(p*.35)*.65+noise(p*.95+7.3)*.35;}
void main(){float reach=flows>.5?vf:length(vp-origin);if(reach>radius)discard;
 float seen=1.-smoothstep(.5,1.8,length(fwidth(vp))),h=skin(vp),e=.2;
 vec3 slope=(vec3(skin(vp+vec3(e,0,0)),skin(vp+vec3(0,e,0)),skin(vp+vec3(0,0,e)))-h)/e,m=normalize(vm);slope-=m*dot(slope,m);
 vec3 n=normalize(mix(normalize(vn),rot*normalize(m-slope*.6),seen)),eye=normalize(vec3(0.,0.,dist)-vq),key=normalize(vec3(-.5,.7,.6));
 if(dot(normalize(vn),eye)<0.)n=-n;
 float d=dot(n,key)*.5+.5,rim=pow(1.-abs(dot(n,eye)),2.2),spec=pow(max(dot(reflect(-key,n),eye),0.),30.);
 vec3 c=mix(shade,base,d*d*1.15)*(1.+(h-.5)*.22*seen)+rim*vec3(.30,.60,.75)*.6+spec*.4;
 /* blood: a bright pulse that travels along the arteries, soft bands that drift through the veins */
 float g=(vf-front)/16.,glow=pulse*exp(-g*g);
 if(drift!=0.)glow=pow(.5+.5*sin((vf+drift)*.16),6.)*.24;
 c=mix(c,vec3(1.,.86,.62),clamp(glow,0.,1.)*.8);
 float haze=smoothstep(0.,150.,-vq.z)*.45*(1.-glow);c=mix(c,vec3(.06,.68,.85),haze);
 float a=glass>.5?clamp(opacity+edge*rim+spec*.3*opacity*4.,0.,1.):1.;
 /* bright rim where the part is still being drawn */
 float edgeLight=radius<900.?exp(-pow((radius-reach)/5.,2.)):0.;
 c=mix(c,vec3(1.,.97,.8),edgeLight);a=clamp(a+edgeLight*.5,0.,1.);
 /* while building, everything but the newest piece steps back */
 c=mix(c,vec3(.10,.66,.82),dim*.62);if(glass>.5)a*=1.-dim*.45;
 o=vec4(c*a,a);}`);
const points=program(CAMERA+`layout(location=0) in vec4 p;uniform float scale;out float a;
void main(){vec3 q=rot*p.xyz;gl_Position=project(q);a=p.w;gl_PointSize=clamp(scale*dist/max(dist-q.z,1.),1.5,48.);}`,
`in float a;uniform vec3 tint;uniform float hard;out vec4 o;void main(){float d=length(gl_PointCoord-.5)*2.;float v=a*smoothstep(1.,hard,d);o=vec4(tint*v,v);}`);
const U=(p,n)=>gl.getUniformLocation(p,n);

/* looks: base, shade, opacity and edge opacity outside, then inside */
const LOOK={
 valves:{base:[.96,.95,.91],shade:[.26,.40,.52]},
 chambers:{base:[.93,.52,.50],shade:[.36,.20,.36],out:[.50,.35],in:[.07,.20]},
 aorta:{base:[.90,.13,.10],shade:[.42,.03,.07]},
 coronary:{base:[1,.87,.08],shade:[.50,.40,.02]},
 lungart:{base:[.46,.55,.74],shade:[.16,.20,.36]},
 lungvein:{base:[.98,.55,.45],shade:[.50,.18,.18]},
 veins:{base:[.22,.24,.30],shade:[.05,.06,.11]}};
let parts=[],size,svao,specks,squeeze=[0,0],meta_;
function mesh(P,I,F){
  const N=new Float32Array(P.length);
  for(let t=0;t<I.length;t+=3){const a=I[t]*3,b=I[t+1]*3,c=I[t+2]*3;
    const ux=P[b]-P[a],uy=P[b+1]-P[a+1],uz=P[b+2]-P[a+2],vx=P[c]-P[a],vy=P[c+1]-P[a+1],vz=P[c+2]-P[a+2];
    const x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx;for(const i of[a,b,c]){N[i]+=x;N[i+1]+=y;N[i+2]+=z}}
  for(let i=0;i<N.length;i+=3){const l=Math.hypot(N[i],N[i+1],N[i+2])||1;N[i]/=l;N[i+1]/=l;N[i+2]/=l}
  const vao=gl.createVertexArray();gl.bindVertexArray(vao);
  [P,N].forEach((d,i)=>{gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,d,gl.STATIC_DRAW);gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,3,gl.FLOAT,false,0,0)});
  if(F){gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,F,gl.STATIC_DRAW);gl.enableVertexAttribArray(2);gl.vertexAttribPointer(2,1,gl.FLOAT,false,0,0)}
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,I,gl.STATIC_DRAW);
  return vao;
}
function cloud(data,usage){const vao=gl.createVertexArray();gl.bindVertexArray(vao);const buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,data,usage);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,4,gl.FLOAT,false,0,0);return[vao,buf]}
let seed=7;const rnd=()=>(seed=seed*16807%2147483647)/2147483647;
function build(meta,bin){
  size=meta.size;meta_=meta;
  parts=meta.parts.map(m=>{const P=Float32Array.from(new Int16Array(bin,m.at,m.v*3),v=>v/100),I=new Uint16Array(bin,m.at+m.v*6,m.i),F=m.flow?Float32Array.from(new Uint16Array(bin,m.at+m.v*6+m.i*2,m.v),v=>v/10):null;return{kind:m.kind,id:m.name,P,F,n:m.i,vao:mesh(P,I,F)}});
  /* vessels fill outward from the heart along their own length; the rest spreads from the aortic valve */
  for(const p of parts){p.from=meta.valve;let r=0;if(p.F)for(const v of p.F)r=Math.max(r,v);else for(let i=0;i<p.P.length;i+=3)r=Math.max(r,Math.hypot(p.P[i]-p.from[0],p.P[i+1]-p.from[1],p.P[i+2]-p.from[2]));p.reach=r+8}
  specks=new Float32Array(150*4);const sp=[];for(let i=0;i<150;i++)sp.push([(rnd()-.5)*520,(rnd()-.5)*600,(rnd()-.5)*350,rnd()]);
  specks.sp=sp;svao=cloud(specks,gl.DYNAMIC_DRAW);
}

/* the model is assembled from the inside out, then starts to turn */
const STEPS=[['valves'],['chambers'],['aorta'],['coronary'],['lungart','lungvein'],['veins']],STEP=1.4,BUILT=.3+STEPS.length*STEP;
const frozen=new URLSearchParams(location.search).get('b');let born=null,age=0,moved=false;
const grown=k=>clamp((age-.3-STEPS.findIndex(s=>s.includes(k))*STEP)/STEP);
let now_=-1,fading=0;
function reveal(p){gl.uniform1f(U(solid,'dim'),now_>=0&&!STEPS[now_].includes(p.kind)?fading:0);const g=grown(p.kind);gl.uniform3fv(U(solid,'origin'),p.from);gl.uniform1f(U(solid,'radius'),g>=1?1000:g*p.reach);return g}
const held=new URLSearchParams(location.search).get('u');
let yaw=-.15,pitch=.05,zoom=1,peel=0,goal=null,inside=0,idle=true,timer,last=0;
function render(now){
  const dt=last?Math.max(0,Math.min(.1,(now-last)/1000)):0;last=now;
  const dpr=Math.min(devicePixelRatio||1,3),W=cv.clientWidth,H=cv.clientHeight,w=Math.round(W*dpr),h=Math.round(H*dpr);
  if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h}
  if(goal!==null){zoom+=(goal-zoom)*.05;if(Math.abs(goal-zoom)<.01){zoom=goal;goal=null}}
  if(born===null)born=now;age=frozen!==null?+frozen:(now-born)/1000;
  const building=age<BUILT;
  /* start close on the first piece and ease back as the rest arrives */
  if(!moved&&frozen!==null||!moved&&building)zoom=1.6-.6*smooth((age-.3)/(BUILT-.3));
  else if(!moved&&age<BUILT+.5)zoom=1;
  now_=building?Math.max(0,Math.min(STEPS.length-1,Math.floor((age-.3)/STEP))):-1;
  fading=building?smooth((BUILT-age)/.5):0;
  document.querySelectorAll('.tags li').forEach(li=>{const k=li.dataset.part,on=building&&STEPS[now_].includes(k);
    li.style.opacity=grown(k)>0?(building&&!on?.4:1):0;li.classList.toggle('on',on)});
  if(idle&&!building)yaw=(yaw+dt*.22)%(Math.PI*2);
  /* the outer layers thin out as you move in */
  peel+=(Math.max(inside,building?0:smooth((zoom-1.1)/1.2))-peel)*.07;
  const fit=Math.min(W*.88/size[0],H*.54/size[1]),dist=900,focal=fit*zoom*dist*dpr;
  const cy=Math.cos(yaw),sy=Math.sin(yaw),cx=Math.cos(pitch),sx=Math.sin(pitch);
  const rot=[cy,sx*sy,-cx*sy, 0,cx,sx, sy,-sx*cy,cx*cy];
  /* one beat every 1.6 s, slowed so it can be followed */
  const T=1.6,u=held!==null?+held:(now/1000%T)/T,bump=(a,b)=>u>a&&u<b?Math.pow(Math.sin(Math.PI*(u-a)/(b-a)),2):0;
  squeeze=building?[0,0]:[bump(0,.22),bump(.2,.58)];
  /* arteries: pulse leaves as the ventricles squeeze. Coronaries: as they relax. */
  const since=a=>building?-1e4:((u-a+1)%1)*340;
  gl.viewport(0,0,w,h);gl.clearColor(0,0,0,0);gl.depthMask(true);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  const set=p=>{gl.useProgram(p);gl.uniformMatrix3fv(U(p,'rot'),false,rot);gl.uniform1f(U(p,'dist'),dist);gl.uniform1f(U(p,'focal'),focal);gl.uniform2f(U(p,'view'),w,h);gl.uniform1f(U(p,'aim'),meta_.valve[1]*clamp((zoom-1)/.6))};
  const draw=(p,glass)=>{const L=LOOK[p.kind];if(reveal(p)<=0)return;const k=p.kind,art=k==='aorta'||k==='lungart'||k==='coronary';
    gl.uniform2fv(U(solid,'squeeze'),squeeze);gl.uniform3fv(U(solid,'atriaC'),meta_.atria);gl.uniform3fv(U(solid,'ventC'),meta_.ventricles);
    gl.uniform1f(U(solid,'flows'),p.F?1:0);gl.uniform1f(U(solid,'front'),art?since(k==='coronary'?.56:.24):-1e4);gl.uniform1f(U(solid,'pulse'),art&&!building?1:0);
    gl.uniform1f(U(solid,'fat'),k==='coronary'?.7:0);
    gl.uniform1f(U(solid,'swell'),!building&&(k==='aorta'||k==='lungart')?1.1:0);
    gl.uniform1f(U(solid,'drift'),!building&&(k==='veins'||k==='lungvein')?now/1000*34+.001:0);gl.uniform3fv(U(solid,'base'),L.base);gl.uniform3fv(U(solid,'shade'),L.shade);gl.uniform1f(U(solid,'glass'),glass);
    if(glass){gl.uniform1f(U(solid,'opacity'),L.out[0]+(L.in[0]-L.out[0])*peel);gl.uniform1f(U(solid,'edge'),L.out[1]+(L.in[1]-L.out[1])*peel)}
    gl.bindVertexArray(p.vao);gl.drawElements(gl.TRIANGLES,p.n,gl.UNSIGNED_SHORT,0)};
  set(solid);gl.enable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.disable(gl.CULL_FACE);
  for(const p of parts)if(!LOOK[p.kind].out)draw(p,0);
  gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
  gl.enable(gl.DEPTH_TEST);set(solid);gl.enable(gl.CULL_FACE);
  for(const face of[gl.FRONT,gl.BACK]){gl.cullFace(face);for(const k of['chambers'])for(const p of parts)if(p.kind===k)draw(p,1)}
  gl.disable(gl.CULL_FACE);
  const s=now/1000;specks.sp.forEach((q,i)=>{const f=.5+.5*Math.sin(s*(1.2+q[3]*2)+q[3]*40);specks[i*4]=q[0]+Math.sin(s*.13+q[3]*9)*4;specks[i*4+1]=q[1]+Math.cos(s*.11+q[3]*7)*4;specks[i*4+2]=q[2];specks[i*4+3]=f*f*f*.8});
  set(points);gl.uniform1f(U(points,'scale'),dpr*6);gl.uniform3f(U(points,'tint'),1,.93,.55);gl.uniform1f(U(points,'hard'),0);
  gl.bindVertexArray(svao[0]);gl.bindBuffer(gl.ARRAY_BUFFER,svao[1]);gl.bufferSubData(gl.ARRAY_BUFFER,0,specks);gl.drawArrays(gl.POINTS,0,150);
  requestAnimationFrame(render);
}
const touches=new Map();let pinch=0;
const resume=()=>{clearTimeout(timer);timer=setTimeout(()=>{if(!touches.size)idle=true},4000)};
const setZoom=z=>{moved=true;zoom=Math.max(.7,Math.min(6,z));goal=null;inside=0};
cv.onpointerdown=e=>{moved=true;cv.setPointerCapture(e.pointerId);touches.set(e.pointerId,[e.clientX,e.clientY]);idle=false;goal=null;pinch=0};
cv.onpointermove=e=>{const p=touches.get(e.pointerId);if(!p)return;const q=[e.clientX,e.clientY];touches.set(e.pointerId,q);
  if(touches.size===1){yaw=(yaw+(q[0]-p[0])*.008)%(Math.PI*2);pitch=Math.max(-1.4,Math.min(1.4,pitch+(q[1]-p[1])*.008))}
  else{const[a,b]=[...touches.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]);if(pinch)setZoom(zoom*d/pinch);pinch=d}};
cv.onpointerup=cv.onpointercancel=e=>{touches.delete(e.pointerId);pinch=0;if(!touches.size)resume()};
cv.addEventListener('wheel',e=>{e.preventDefault();idle=false;setZoom(zoom*Math.exp(-e.deltaY*.0015));resume()},{passive:false});
$('again').onclick=()=>{born=null;moved=false;goal=null;inside=0;peel=0;zoom=1.6;idle=true;yaw=-.15};
$('close').onclick=()=>{moved=true;goal=1.8;inside=1;idle=true};
$('fit').onclick=()=>{moved=true;goal=1;inside=0;idle=true};
const get=u=>fetch(u).then(r=>{if(!r.ok)throw 0;return r});
Promise.all([get('data/heart.json?v=1').then(r=>r.json()),get('data/heart.bin?v=1').then(r=>r.arrayBuffer())]).then(([m,b])=>{
  build(m,b);const q=new URLSearchParams(location.search);if(q.get('z')){zoom=+q.get('z');idle=false}if(q.get('y'))yaw=+q.get('y');
  requestAnimationFrame(render)}).catch(e=>{console.error(e);fail()});
})();
