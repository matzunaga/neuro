(function(){
const $=id=>document.getElementById(id),cv=$('field'),main=document.querySelector('main');
$('about').onclick=()=>{const o=$('credit').hidden;$('credit').hidden=!o;$('about').setAttribute('aria-expanded',o);main.classList.toggle('open',o)};
$('closeCredit').onclick=()=>$('about').click();
const fail=()=>{$('offline').hidden=false};
const gl=cv.getContext('webgl2',{antialias:true,premultipliedAlpha:true});if(!gl)return fail();
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),smooth=v=>{v=clamp(v);return v*v*(3-2*v)};
const add=(a,b,s=1)=>[a[0]+b[0]*s,a[1]+b[1]*s,a[2]+b[2]*s],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const norm=a=>{const l=Math.hypot(...a)||1;return[a[0]/l,a[1]/l,a[2]/l]};
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];

/* measured on neutrophil-like HL-60 cells (Fritz-Laylin et al., 2017), played 20 times faster */
const FAST=20,SPEED=8.57/60*FAST,POD_EVERY=60/1.9/FAST,POD_LIFE=60/FAST,PODS=8;

function program(vs,fs){const p=gl.createProgram();for(const[t,src]of[[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){const s=gl.createShader(t);gl.shaderSource(s,'#version 300 es\nprecision highp float;\n'+src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw gl.getShaderInfoLog(s);gl.attachShader(p,s)}gl.linkProgram(p);return p}
const CAMERA=`uniform mat3 rot;uniform float dist,focal;uniform vec2 view;uniform vec3 look;
vec4 project(vec3 q){float z=dist-q.z;return vec4(q.x*focal/view.x*2.,q.y*focal/view.y*2.-.08*z,(z-dist)/150.*z,z);}`;
/* shape: 0 = the cell (body plus thin ruffled sheets), 1 = a ball (nucleus lobes, bacteria) */
const SHAPE=`uniform int cell;uniform vec3 center,head;uniform float size,time;uniform vec4 pod[${PODS}];uniform vec3 flat_[${PODS}];
vec3 surface(vec3 d){
 if(cell==0)return center+d*size;
 float ripple=sin(d.x*9.+time*1.7)*sin(d.y*11.-time*1.3)*sin(d.z*10.+time*1.1);
 vec3 p=d*size*(1.+.05*ripple);
 p+=head*dot(d,head)*size*.28;
 p.y*=.82;
 float back=exp(-(1.+dot(d,head))*9.);p-=head*back*size*.75;
 for(int i=0;i<${PODS};i++){float len=pod[i].w;if(len<=0.)continue;
  vec3 a=pod[i].xyz,n=flat_[i],t=cross(a,n);
  float u=dot(d,n),w=dot(d,t),c=smoothstep(.1,.8,dot(d,a));
  float sheet=exp(-u*u/.016-pow(w/.66,4.))*c;
  p+=a*len*sheet*(1.+.16*sin(w*13.+time*4.+float(i)*2.))+n*len*sheet*.20*sin(w*6.+time*3.+float(i));}
 return center+p;}`;
const solid=program(CAMERA+SHAPE+`layout(location=0) in vec3 d;out vec3 vn,vq,vm;
void main(){vec3 e1=normalize(cross(d,abs(d.y)<.9?vec3(0,1,0):vec3(1,0,0))),e2=cross(d,e1);
 vec3 p=surface(d),a=surface(normalize(d+e1*.01)),b=surface(normalize(d+e2*.01));
 vec3 n=normalize(cross(a-p,b-p));
 vq=rot*(p-look);vn=rot*n;vm=d*size;gl_Position=project(vq);}`,
`in vec3 vn,vq,vm;uniform float dist,opacity,edge,glass,grain;uniform vec3 base,shade;out vec4 o;
float hash(vec3 p){p=fract(p*.3183099+vec3(.1,.17,.13));p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
  mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
void main(){float h=noise(vm*2.2)*.65+noise(vm*6.+7.)*.35;
 vec3 n=normalize(vn),eye=normalize(vec3(0.,0.,dist)-vq),key=normalize(vec3(-.5,.7,.6));
 if(dot(n,eye)<0.)n=-n;
 float lit=dot(n,key)*.5+.5,rim=pow(1.-abs(dot(n,eye)),2.2),spec=pow(max(dot(reflect(-key,n),eye),0.),30.);
 vec3 c=mix(shade,base,lit*lit*1.15)*(1.+(h-.5)*grain)+rim*vec3(.30,.60,.75)*.6+spec*.4;
 float a=glass>.5?clamp(opacity+edge*rim+spec*.3,0.,1.)*(1.+(h-.5)*grain):1.;
 o=vec4(c*a,a);}`);
const points=program(CAMERA+`layout(location=0) in vec4 p;uniform float scale;out float a;
void main(){vec3 q=rot*(p.xyz-look);gl_Position=project(q);float z=max(dist-q.z,1.);a=p.w*smoothstep(dist*.12,dist*.45,z)*(1.-smoothstep(dist*1.2,dist*1.8,z));gl_PointSize=clamp(scale*dist/z,1.,40.);}`,
`in float a;uniform vec3 tint;out vec4 o;void main(){float v=a*smoothstep(1.,.2,length(gl_PointCoord-.5)*2.);o=vec4(tint*v,v);}`);
const U=(p,n)=>gl.getUniformLocation(p,n);

function sphere(level){
  const t=(1+Math.sqrt(5))/2,V=[[-1,t,0],[1,t,0],[-1,-t,0],[1,-t,0],[0,-1,t],[0,1,t],[0,-1,-t],[0,1,-t],[t,0,-1],[t,0,1],[-t,0,-1],[-t,0,1]].map(norm);
  let F=[[0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],[1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],[3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],[4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]];
  for(let l=0;l<level;l++){const m=new Map(),mid=(a,b)=>{const k=a<b?a*1e6+b:b*1e6+a;if(!m.has(k)){m.set(k,V.length);V.push(norm(add(V[a],V[b])))}return m.get(k)};
    F=F.flatMap(([a,b,c])=>{const x=mid(a,b),y=mid(b,c),z=mid(c,a);return[[a,x,z],[b,y,x],[c,z,y],[x,y,z]]})}
  const vao=gl.createVertexArray();gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(V.flat()),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint32Array(F.flat()),gl.STATIC_DRAW);
  return{vao,n:F.length*3};
}
const big=sphere(6),small=sphere(3);

/* ---------- the chase, stepped at a fixed rate so it always plays the same way ---------- */
let S,seed;const rnd=()=>(seed=seed*16807%2147483647)/2147483647;
function newPrey(){const a=Math.atan2(S.head[2],S.head[0])+(rnd()<.5?-1:1)*(.5+rnd()*.8),r=21+rnd()*5;
  return{p:add(S.pos,[Math.cos(a)*r,(rnd()-.5)*5,Math.sin(a)*r]),drift:norm([Math.cos(a+rnd()-.5),0,Math.sin(a+rnd()-.5)]),born:S.t,state:'free',at:0}}
function reset(){seed=11;S={t:0,pos:[0,0,0],head:[1,0,0],pods:[],next:0,prey:null,meals:[]};
  S.prey={p:[23,1,10],drift:norm([.5,0,.8]),born:-9,state:'free',at:0}}
function spawn(dir,long,life){const d=norm(dir),up=[0,1,0],side=norm(cross(up,d));
  /* sheets stand at different angles */
  const a=(rnd()-.5)*2.6,n=norm(add([side[0]*Math.sin(a),side[1]*Math.sin(a),side[2]*Math.sin(a)],cross(d,side),Math.cos(a)));
  S.pods.push({d,n,long,life,born:S.t});if(S.pods.length>PODS)S.pods.shift()}
function step(dt){
  S.t+=dt;const q=S.prey,to=add(q.p,S.pos,-1),far=Math.hypot(...to),aim=norm(to);
  /* the bacterium cannot swim: it drifts and jitters */
  if(q.state==='free'){q.drift=norm(add(q.drift,[rnd()-.5,0,rnd()-.5],dt*1.6));
    q.p=add(q.p,q.drift,SPEED*.45*dt);q.p=add(q.p,[rnd()-.5,rnd()-.5,rnd()-.5],dt*5);q.p[1]+=(S.pos[1]-q.p[1])*dt*.15;
    S.head=norm(add(S.head,add(aim,S.head,-1),Math.min(1,dt*1.3)));
    S.pos=add(S.pos,S.head,SPEED*dt);
    if(far<10.5&&dot(aim,S.head)>.7){q.state='cup';q.at=S.t;
      const side=norm(cross([0,1,0],aim));
      for(const s of[-1,1]){const d=norm(add(aim,side,s*.42));S.pods.push({d,n:norm(cross([0,1,0],d)),long:7.2,life:3.2,born:S.t})}
      while(S.pods.length>PODS)S.pods.shift()}}
  else{const k=S.t-q.at;S.pos=add(S.pos,S.head,SPEED*.3*dt);
    const goal=add(add(S.pos,S.head,2.6),[0,.6,0]),pull=smooth((k-.9)/1.8);
    q.p=add(q.p,add(goal,q.p,-1),Math.min(1,dt*(.6+pull*4)));
    if(k>3){S.meals.push({off:add(q.p,S.pos,-1),at:S.t});if(S.meals.length>3)S.meals.shift();S.prey=newPrey()}}
  if(S.t>=S.next){S.next=S.t+POD_EVERY;if(S.prey.state==='free'){
    const f=norm(add(S.head,norm(add(S.prey.p,S.pos,-1))));spawn(add(f,[(rnd()-.5)*1.5,(rnd()-.5)*.9,(rnd()-.5)*1.5]),3.8+rnd()*2.4,POD_LIFE)}}
  S.pods=S.pods.filter(p=>S.t-p.born<p.life);
}

/* collagen fibers, drawn as strings of dots in a box that wraps around the cell */
const BOX=64,fibers=[],FIB=90,DOTS=60,fdata=new Float32Array(FIB*DOTS*4);
(function(){seed=5;for(let i=0;i<FIB;i++){let c;do{c=[(rnd()-.5)*BOX,(rnd()-.5)*30,(rnd()-.5)*BOX]}while(Math.abs(c[1])<7);
  fibers.push({c,d:norm([rnd()-.5,(rnd()-.5)*.35,rnd()-.5]),bend:[rnd()-.5,rnd()-.5,rnd()-.5],len:10+rnd()*16})}})();
function cloud(data){const vao=gl.createVertexArray();gl.bindVertexArray(vao);const buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,data,gl.DYNAMIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,4,gl.FLOAT,false,0,0);return[vao,buf]}
const [fvao,fbuf]=cloud(fdata);
const wrap=(v,c)=>((v-c)%BOX+BOX*1.5)%BOX-BOX/2+c;

const q=new URLSearchParams(location.search),frozen=q.get('t');
let yaw=-.5,pitch=.42,zoom=1,goal=null,last=0,acc=0,eye=null;
function render(now){
  const dt=last?clamp((now-last)/1000,0,.1):0;last=now;
  if(frozen===null){acc+=dt;while(acc>=1/60){step(1/60);acc-=1/60}}
  const dpr=Math.min(devicePixelRatio||1,2.5),W=cv.clientWidth,H=cv.clientHeight,w=Math.round(W*dpr),h=Math.round(H*dpr);
  if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h}
  if(goal!==null){zoom+=(goal-zoom)*.05;if(Math.abs(goal-zoom)<.01){zoom=goal;goal=null}}
  /* follow the cell, leaning toward what it is hunting */
  const to=add(S.prey.p,S.pos,-1),lean=add(S.pos,to,S.prey.state==='free'?Math.min(.35,6/Math.hypot(...to)):.2);
  eye=eye&&frozen===null?add(eye,add(lean,eye,-1),Math.min(1,dt*1.8)):lean;
  const dist=90,focal=Math.min(W,H*.75)/31*zoom*dist*dpr;
  const cy=Math.cos(yaw),sy=Math.sin(yaw),cx=Math.cos(pitch),sx=Math.sin(pitch);
  const rot=[cy,sx*sy,-cx*sy, 0,cx,sx, sy,-sx*cy,cx*cy];
  gl.viewport(0,0,w,h);gl.clearColor(0,0,0,0);gl.depthMask(true);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  const set=p=>{gl.useProgram(p);gl.uniformMatrix3fv(U(p,'rot'),false,rot);gl.uniform1f(U(p,'dist'),dist);gl.uniform1f(U(p,'focal'),focal);gl.uniform2f(U(p,'view'),w,h);gl.uniform3fv(U(p,'look'),eye)};
  const pods=new Float32Array(PODS*4),flats=new Float32Array(PODS*3);
  S.pods.forEach((p,i)=>{const k=(S.t-p.born)/p.life,len=p.long*smooth(k/.4)*(1-smooth((k-.55)/.45));pods.set([...p.d,len],i*4);flats.set(p.n,i*3)});
  set(solid);gl.uniform1f(U(solid,'time'),S.t);gl.uniform3fv(U(solid,'head'),S.head);gl.uniform4fv(U(solid,'pod'),pods);gl.uniform3fv(U(solid,'flat_'),flats);
  const draw=(mesh,cell,center,size,base,shade,grain,glass,op,edge)=>{gl.uniform1i(U(solid,'cell'),cell);gl.uniform3fv(U(solid,'center'),center);gl.uniform1f(U(solid,'size'),size);gl.uniform3fv(U(solid,'base'),base);gl.uniform3fv(U(solid,'shade'),shade);gl.uniform1f(U(solid,'grain'),grain);gl.uniform1f(U(solid,'glass'),glass?1:0);gl.uniform1f(U(solid,'opacity'),op||1);gl.uniform1f(U(solid,'edge'),edge||0);gl.bindVertexArray(mesh.vao);gl.drawElements(gl.TRIANGLES,mesh.n,gl.UNSIGNED_INT,0)};
  gl.enable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.disable(gl.CULL_FACE);
  /* nucleus: joined lobes, trailing behind the middle */
  const side=norm(cross([0,1,0],S.head));
  [[-.6,-1.2,0,1.9],[-2.2,.5,.4,1.7],[.2,1.4,-.2,1.55]].forEach(([f,s,u,r])=>draw(small,0,add(add(add(S.pos,S.head,f),side,s),[0,u,0]),r,[.55,.50,.72],[.22,.18,.38],.35));
  const germ=(p,r)=>{draw(small,0,p,r,[1,.87,.06],[.55,.38,.0],.25);draw(small,0,add(p,[.75*r,.45*r,.3*r]),r*.8,[1,.87,.06],[.55,.38,.0],.25)};
  germ(S.prey.p,.95);
  for(const m of S.meals){const k=S.t-m.at;m.off=add(m.off,add([-S.head[0],1,-S.head[2]],m.off,-1),.01);germ(add(S.pos,m.off),.95*(1-.7*smooth(k/14)))}
  /* collagen */
  let n=0;for(const f of fibers){const c=[wrap(f.c[0],eye[0]),f.c[1]+eye[1],wrap(f.c[2],eye[2])];
    const fade=clamp((BOX/2-Math.max(Math.abs(c[0]-eye[0]),Math.abs(c[2]-eye[2])))/10);
    for(let i=0;i<DOTS;i++){const s=i/(DOTS-1)-.5,p=add(add(c,f.d,s*f.len),f.bend,(s*s-.08)*f.len*.5);fdata.set([...p,.30*fade*Math.min(1,(.5-Math.abs(s))*6)],n);n+=4}}
  gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
  set(points);gl.uniform1f(U(points,'scale'),focal/dist*.5);gl.uniform3f(U(points,'tint'),.92,.97,1);
  gl.bindVertexArray(fvao);gl.bindBuffer(gl.ARRAY_BUFFER,fbuf);gl.bufferSubData(gl.ARRAY_BUFFER,0,fdata);gl.drawArrays(gl.POINTS,0,FIB*DOTS);
  set(solid);gl.enable(gl.CULL_FACE);
  for(const face of[gl.FRONT,gl.BACK]){gl.cullFace(face);draw(big,1,S.pos,5.6,[.98,.96,.90],[.30,.46,.62],.28,true,face===gl.FRONT?.20:.30,.50)}
  requestAnimationFrame(render);
}
const touches=new Map();let pinch=0;
const setZoom=z=>{zoom=clamp(z,.5,3);goal=null};
cv.onpointerdown=e=>{cv.setPointerCapture(e.pointerId);touches.set(e.pointerId,[e.clientX,e.clientY]);goal=null;pinch=0};
cv.onpointermove=e=>{const p=touches.get(e.pointerId);if(!p)return;const r=[e.clientX,e.clientY];touches.set(e.pointerId,r);
  if(touches.size===1){yaw=(yaw+(r[0]-p[0])*.008)%(Math.PI*2);pitch=clamp(pitch+(r[1]-p[1])*.008,-1.4,1.4)}
  else{const[a,b]=[...touches.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]);if(pinch)setZoom(zoom*d/pinch);pinch=d}};
cv.onpointerup=cv.onpointercancel=e=>{touches.delete(e.pointerId);pinch=0};
cv.addEventListener('wheel',e=>{e.preventDefault();setZoom(zoom*Math.exp(-e.deltaY*.0015))},{passive:false});
$('close').onclick=()=>{goal=1.9};
$('fit').onclick=()=>{goal=1};
$('again').onclick=()=>{reset();eye=null};
reset();if(frozen!==null)for(let i=0;i<+frozen*60;i++)step(1/60);
if(q.get('z'))zoom=+q.get('z');
requestAnimationFrame(render);
})();
