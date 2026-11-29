(function(){
const $=id=>document.getElementById(id),cv=$('field'),main=document.querySelector('main');
$('about').onclick=()=>{const o=$('credit').hidden;$('credit').hidden=!o;$('about').setAttribute('aria-expanded',o);main.classList.toggle('open',o)};
$('closeCredit').onclick=()=>$('about').click();
const fail=()=>{$('offline').textContent='Could not draw the cell on this device.';$('offline').hidden=false};
const gl=cv.getContext('webgl2',{antialias:true,premultipliedAlpha:true});if(!gl)return fail();
function program(vs,fs){const p=gl.createProgram();for(const[t,src]of[[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){const s=gl.createShader(t);gl.shaderSource(s,'#version 300 es\nprecision highp float;\n'+src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw gl.getShaderInfoLog(s);gl.attachShader(p,s)}gl.linkProgram(p);return p}
const prog=program(`uniform mat3 rot;uniform float dist,focal;uniform vec2 view,pan;
layout(location=0) in vec3 p;layout(location=1) in vec3 n;layout(location=2) in float ao;out vec3 vn,vq,vm,vg;out float va;
void main(){vec3 q=rot*p;vq=q;vn=rot*n;va=ao;vm=p;vg=n;float z=dist-q.z;gl_Position=vec4(q.x*focal/view.x*2.+pan.x*z,q.y*focal/view.y*2.+pan.y*z,(z-dist)/4.*z,z);}`,
`in vec3 vn,vq,vm,vg;in float va;uniform mat3 rot;uniform float dist,sem,px;out vec4 o;
float hash(vec3 p){p=fract(p*.3183099+vec3(.1,.17,.13));p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
  mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
/* fine grain of the surface, worked out for every pixel so it stays sharp up close */
float skin(vec3 p){return noise(p*90.)*.65+noise(p*210.+7.3)*.35;}
void main(){float px_=length(fwidth(vm)),seen=1.-smoothstep(.004,.012,px_),h0=skin(vm),e=.0016;
 vec3 slope=(vec3(skin(vm+vec3(e,0,0)),skin(vm+vec3(0,e,0)),skin(vm+vec3(0,0,e)))-h0)/e,m=normalize(vg);slope-=m*dot(slope,m);
 vec3 n=normalize(mix(normalize(vn),rot*normalize(m-slope*.0065),seen)),eye=normalize(vec3(0.,0.,dist)-vq),key=normalize(vec3(-.6,.65,.45));
 vec3 g_=normalize(vn);if(dot(g_,eye)<0.){g_=-g_;n=-n;}
 float lit=dot(n,key)*.5+.5,rim=pow(1.-max(dot(g_,eye),0.),2.5),spec=pow(max(dot(reflect(-key,n),eye),0.),24.),open_=pow(va,1.5);
 vec3 c=mix(vec3(.20,.34,.50),vec3(.98,.96,.90),lit*lit*1.1);
 c*=.30+.78*open_;
 c+=rim*vec3(.30,.60,.75)*.45*open_+spec*.22*open_;
 if(sem>.5){
   /* electron microscope look: gray, bright edges, dark hollows, film grain */
   float g=(.12+.45*max(dot(n,normalize(vec3(.45,.65,.5))),0.)+.40*pow(1.-max(dot(g_,eye),0.),1.6)*.6)*(.32+.85*pow(va,1.4));
   float grain=fract(sin(dot(floor(gl_FragCoord.xy/px),vec2(12.9898,78.233)))*43758.5453)-.5;
   c=vec3(clamp(g*1.28+grain*.08,0.,1.));}
 o=vec4(c*(1.+(h0-.5)*.22*seen),1.);}`);
const U=n=>gl.getUniformLocation(prog,n);
let count=0,size=[2.2,2.2,2.2],sem=1,yaw=0,pitch=0,zoom=1,goal=null,dirty=true,panX=0;
const request=()=>{if(!dirty){dirty=true;requestAnimationFrame(render)}};
function render(){
  dirty=false;
  const dpr=Math.min(devicePixelRatio||1,3),W=cv.clientWidth,H=cv.clientHeight,w=Math.round(W*dpr),h=Math.round(H*dpr);
  if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h}
  let moving=false;if(goal){let k=0;[zoom,pitch]=[zoom+(goal[0]-zoom)*.12,pitch+(goal[1]-pitch)*.12];if(Math.abs(goal[0]-zoom)<.005&&Math.abs(goal[1]-pitch)<.005){[zoom,pitch]=goal;goal=null}else moving=true}
  const fit=Math.min(W*.94/size[0],H*.64/size[1]),dist=9,focal=fit*zoom*dist*dpr;
  const cy=Math.cos(yaw),sy=Math.sin(yaw),cx=Math.cos(pitch),sx=Math.sin(pitch);
  gl.viewport(0,0,w,h);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);
  gl.useProgram(prog);gl.uniformMatrix3fv(U('rot'),false,[cy,sx*sy,-cx*sy, 0,cx,sx, sy,-sx*cy,cx*cy]);
  gl.uniform1f(U('dist'),dist);gl.uniform1f(U('focal'),focal);gl.uniform2f(U('view'),w,h);gl.uniform2f(U('pan'),0,-.04);gl.uniform1f(U('sem'),sem);gl.uniform1f(U('px'),dpr);
  gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_INT,0);
  if(moving)request();
}
function build(m,buf){
  const P=Float32Array.from(new Int16Array(buf,0,m.verts*3),v=>v/25000),I=new Uint32Array(buf,m.at,m.tris*3),A=new Uint8Array(buf,m.ao,m.verts),N=new Float32Array(P.length);
  for(let t=0;t<I.length;t+=3){const a=I[t]*3,b=I[t+1]*3,c=I[t+2]*3;
    const ux=P[b]-P[a],uy=P[b+1]-P[a+1],uz=P[b+2]-P[a+2],vx=P[c]-P[a],vy=P[c+1]-P[a+1],vz=P[c+2]-P[a+2];
    const x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx;for(const i of[a,b,c]){N[i]+=x;N[i+1]+=y;N[i+2]+=z}}
  gl.bindVertexArray(gl.createVertexArray());
  [[P,3,gl.FLOAT,false],[N,3,gl.FLOAT,false],[A,1,gl.UNSIGNED_BYTE,true]].forEach(([d,n,t,nz],i)=>{gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,d,gl.STATIC_DRAW);gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,t,nz,0,0)});
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,I,gl.STATIC_DRAW);count=I.length;
}
const touches=new Map();let pinch=0;
const setZoom=z=>{zoom=Math.max(.6,Math.min(7,z));goal=null;request()};
cv.onpointerdown=e=>{cv.setPointerCapture(e.pointerId);touches.set(e.pointerId,[e.clientX,e.clientY]);goal=null;pinch=0};
cv.onpointermove=e=>{const p=touches.get(e.pointerId);if(!p)return;const q=[e.clientX,e.clientY];touches.set(e.pointerId,q);
  if(touches.size===1){yaw=(yaw+(q[0]-p[0])*.008)%(Math.PI*2);pitch=Math.max(-1.571,Math.min(1.571,pitch+(q[1]-p[1])*.008));request()}
  else{const[a,b]=[...touches.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]);if(pinch)setZoom(zoom*d/pinch);pinch=d}};
cv.onpointerup=cv.onpointercancel=e=>{touches.delete(e.pointerId);pinch=0};
cv.addEventListener('wheel',e=>{e.preventDefault();setZoom(zoom*Math.exp(-e.deltaY*.0015))},{passive:false});
const paint=()=>{main.classList.toggle('sem',sem===1);$('look').textContent=sem?'Blue view':'Microscope view'};
$('look').onclick=()=>{sem=1-sem;paint();request()};
$('front').onclick=()=>{yaw=0;goal=[1,0];request()};
$('close').onclick=()=>{goal=[2.5,pitch];request()};
paint();
addEventListener('resize',()=>{if(count)request()});
const get=u=>fetch(u).then(r=>{if(!r.ok)throw 0;return r});
Promise.all([get('data/mesh.json?v=2').then(r=>r.json()),get('data/mesh.bin.gz?v=2').then(r=>new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())]).then(([m,b])=>{
  build(m,b);const q=new URLSearchParams(location.search);if(q.get('z'))zoom=+q.get('z');if(q.get('p'))pitch=+q.get('p');if(q.get('y'))yaw=+q.get('y');if(q.get('s')){sem=+q.get('s');paint()}
  $('offline').hidden=true;dirty=false;request()}).catch(e=>{console.error(e);fail()});
})();
