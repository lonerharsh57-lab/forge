// Forge physique viewer — real 3D mesh with per-region morphs.
// Asset: MakeHuman core CC0 (see physique.json and README). No biometric inference.
(()=>{
  'use strict';
  let assetPromise;
  function loadMesh(){return assetPromise ||= fetch('/physique.json').then(r=>{if(!r.ok)throw Error('mesh unavailable');return r.json()}).then(a=>{
    const decode=(s,T)=>{const b=atob(s),v=new Uint8Array(b.length);for(let i=0;i<b.length;i++)v[i]=b.charCodeAt(i);return new T(v.buffer)};
    const mesh={count:a.vertexCount,quant:a.quant,groups:a.groups,base:decode(a.base,Int16Array),delta:decode(a.delta,Int16Array),masks:decode(a.masks,Uint8Array),materials:decode(a.materials,Uint8Array),indices:decode(a.indices,Uint16Array)};
    if(mesh.count<100||mesh.count>65535||mesh.base.length!==mesh.count*3||mesh.delta.length!==mesh.base.length||mesh.masks.length!==mesh.count*4||mesh.materials.length!==mesh.count*2||mesh.indices.length%3)throw Error('invalid physique mesh');
    return mesh;
  }).catch(e=>{assetPromise=null;throw e})}
  let view=null,angle=.12,targetAngle=.12,frame=0,selected='all',baseline=false,drag=null,serial=0;
  let preferences=window.matchMedia('(prefers-reduced-motion: reduce)');
  const glVertex=`
    attribute vec3 p;attribute vec3 n;attribute vec3 color;attribute float shine;
    uniform float angle;uniform float aspect;
    varying vec3 vNormal;varying vec3 vColor;varying float vShine;
    void main(){
      float c=cos(angle),s=sin(angle);
      mat3 r=mat3(c,0.,-s,0.,1.,0.,s,0.,c);
      vec3 q=r*p,normal=r*n;
      vNormal=normal;vColor=color;vShine=shine;
      gl_Position=vec4(q.x/(1.02*aspect),q.y/1.02,-q.z*.7,1.);
    }`;
  const glFragment=`
    precision mediump float;
    varying vec3 vNormal;varying vec3 vColor;varying float vShine;
    void main(){
      vec3 N=normalize(vNormal);
      vec3 key=normalize(vec3(-.65,.8,1.0)), fill=normalize(vec3(.85,.25,.35)),rim=normalize(vec3(.5,.7,-1.));
      float k=max(dot(N,key),0.), f=max(dot(N,fill),0.), r=max(dot(N,rim),0.);
      float diffuse=.39+.47*k+.19*f+.13*r;
      vec3 H=normalize(key+vec3(0.,0.,1.));
      float spec=pow(max(dot(N,H),0.),22.)*.18*vShine;
      vec3 col=vColor*diffuse+vec3(.72,.83,1.)*(spec+.055*pow(1.-abs(N.z),2.)*r);
      gl_FragColor=vec4(clamp(col,0.,1.),1.);
    }`;
  const shapeArray=mesh=>{const progress=muscleProgress(db);return mesh.groups.map(id=>baseline?0:(progress[id]?.shape||0))};
  function buildData(mesh){
    const N=mesh.count,buffer=new Float32Array(N*10),pos=new Float32Array(N*3),norm=new Float32Array(N*3),rank=shapeArray(mesh),focus=mesh.groups.indexOf(selected);
    const {base,delta,masks,materials,indices,quant}=mesh;
    for(let i=0;i<N;i++){
      let a=masks[i*4],b=masks[i*4+1],mix=masks[i*4+2]/255,confidence=masks[i*4+3]/255;
      let morph=(rank[a]||0)*mix+(rank[b]||0)*(1-mix);
      for(let j=0;j<3;j++)pos[i*3+j]=(base[i*3+j]+delta[i*3+j]*morph)/quant;
      const mat=materials[i*2],waist=materials[i*2+1]/255;
      let color=mat===1?[.15+waist*.08,.21+waist*.08,.29+waist*.09]:mat===2?[.26,.31,.39]:[.59,.65,.71];
      const hi=focus<0?0:((a===focus?mix:0)+(b===focus?1-mix:0))*confidence;
      // Selected muscle is tinted even through the compression shorts, for quads/glutes.
      const highlight=Math.min(1,hi*1.3);
      if(highlight>0){const tint=mat===1?[.27,.53,.78]:[.42,.74,.99];color=color.map((c,j)=>c+(tint[j]-c)*highlight)}
      buffer.set(color,i*10+6);buffer[i*10+9]=mat===1?.25:.75;
    }
    for(let i=0;i<indices.length;i+=3){
      const a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3;
      const ux=pos[b]-pos[a],uy=pos[b+1]-pos[a+1],uz=pos[b+2]-pos[a+2],vx=pos[c]-pos[a],vy=pos[c+1]-pos[a+1],vz=pos[c+2]-pos[a+2];
      const x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx;
      for(const j of [a,b,c]){norm[j]+=x;norm[j+1]+=y;norm[j+2]+=z}
    }
    for(let i=0;i<N;i++){
      const j=i*3,k=i*10,len=Math.hypot(norm[j],norm[j+1],norm[j+2])||1;
      buffer[k]=pos[j];buffer[k+1]=pos[j+1];buffer[k+2]=pos[j+2];buffer[k+3]=norm[j]/len;buffer[k+4]=norm[j+1]/len;buffer[k+5]=norm[j+2]/len;
    }
    return buffer;
  }
  function initGL(canvas,mesh){
    const gl=canvas.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:false,powerPreference:'low-power'});
    if(!gl)return null;
    const shader=(type,source)=>{const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s};
    const vs=shader(gl.VERTEX_SHADER,glVertex),fs=shader(gl.FRAGMENT_SHADER,glFragment),program=gl.createProgram();gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('shader link failed');
    gl.useProgram(program);const buffer=gl.createBuffer(),index=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,index);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,mesh.indices,gl.STATIC_DRAW);
    for(const [name,len,offset] of [['p',3,0],['n',3,12],['color',3,24],['shine',1,36]]){const a=gl.getAttribLocation(program,name);gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,len,gl.FLOAT,false,40,offset)}
    const uAngle=gl.getUniformLocation(program,'angle'),uAspect=gl.getUniformLocation(program,'aspect');
    gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.clearColor(0,0,0,0);
    return {update(data){gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,data,gl.DYNAMIC_DRAW)},draw(a,w,h){gl.viewport(0,0,w,h);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.uniform1f(uAngle,a);gl.uniform1f(uAspect,w/h);gl.drawElements(gl.TRIANGLES,mesh.indices.length,gl.UNSIGNED_SHORT,0)},dispose(){gl.deleteBuffer(buffer);gl.deleteBuffer(index);gl.deleteProgram(program);gl.deleteShader(vs);gl.deleteShader(fs)}};
  }
  // Fallback is a true 3D projected triangle surface drawn using Canvas2D. No WebGL required.
  function init2D(canvas,mesh){
    const ctx=canvas.getContext('2d');if(!ctx)return null;let data=null;const ind=mesh.indices;
    return {update(d){data=d},draw(a,w,h){
      if(!data)return;const c=Math.cos(a),s=Math.sin(a),scale=h/2.04,vert=new Float32Array(mesh.count*3);
      for(let i=0;i<mesh.count;i++){let k=i*10,j=i*3;vert[j]=w/2+(c*data[k]+s*data[k+2])*scale;vert[j+1]=h/2-data[k+1]*scale;vert[j+2]=-s*data[k]+c*data[k+2]}
      const sorted=[];for(let i=0;i<ind.length;i+=3){const a=ind[i]*3,b=ind[i+1]*3,c=ind[i+2]*3;const cross=(vert[b]-vert[a])*(vert[c+1]-vert[a+1])-(vert[b+1]-vert[a+1])*(vert[c]-vert[a]);if(cross>=0)continue;sorted.push([i,(vert[a+2]+vert[b+2]+vert[c+2])/3])}
      sorted.sort((a,b)=>a[1]-b[1]);ctx.clearRect(0,0,w,h);
      for(const [i] of sorted){const u=ind[i],v=ind[i+1],z=ind[i+2],ux=u*10,vx=v*10,zx=z*10,nx=(data[ux+3]+data[vx+3]+data[zx+3])/3,ny=(data[ux+4]+data[vx+4]+data[zx+4])/3,nz=(data[ux+5]+data[vx+5]+data[zx+5])/3,rx=nx*c+nz*s,rz=-nx*s+nz*c,light=.36+.60*Math.max(0,(-.4*rx+.62*ny+.67*rz))+.18*Math.max(0,.86*rx+.35*rz);
        const rgb=[6,7,8].map(j=>Math.min(255,Math.round((data[ux+j]+data[vx+j]+data[zx+j])/3*light*255)));
        ctx.fillStyle='rgb('+rgb.join(',')+')';ctx.strokeStyle=ctx.fillStyle;ctx.lineWidth=.5;ctx.beginPath();ctx.moveTo(vert[u*3],vert[u*3+1]);ctx.lineTo(vert[v*3],vert[v*3+1]);ctx.lineTo(vert[z*3],vert[z*3+1]);ctx.closePath();ctx.fill();ctx.stroke();
      }
    },dispose(){}};
  }
  function status(text){const el=document.querySelector('.avatar-status');if(el){el.textContent=text||'';el.hidden=!text}}
  function renderNow(){
    if(!view?.renderer||!view.canvas.isConnected)return;view.renderer.draw(angle,view.canvas.width,view.canvas.height);
  }
  function update(){if(view?.renderer){view.renderer.update(buildData(view.mesh));renderNow()}}
  function resize(){
    if(!view?.canvas.isConnected)return;const r=view.canvas.getBoundingClientRect(),dpr=Math.min(devicePixelRatio||1,view.gl?1.6:1);
    const w=Math.max(1,Math.round(r.width*dpr)),h=Math.max(1,Math.round(r.height*dpr));if(view.canvas.width!==w)view.canvas.width=w;if(view.canvas.height!==h)view.canvas.height=h;renderNow();
  }
  function tick(){
    frame=0;if(!view?.renderer||!view.canvas.isConnected)return;
    if(preferences.matches||!view.gl){angle=targetAngle;renderNow();return}
    const diff=targetAngle-angle;if(Math.abs(diff)<.004){angle=targetAngle;renderNow();return}
    angle+=diff*.20;renderNow();frame=requestAnimationFrame(tick);
  }
  function animate(){if(!frame)frame=requestAnimationFrame(tick)}
  function rotate(which){
    const desired=which==='back'?Math.PI:.12;
    const cycle=Math.round((angle-desired)/(Math.PI*2));
    targetAngle=desired+cycle*Math.PI*2;animate();
    const f=document.querySelector('[data-view="front"]'),b=document.querySelector('[data-view="back"]');f?.setAttribute('aria-pressed',String(which==='front'));b?.setAttribute('aria-pressed',String(which==='back'));
  }
  function choose(id,shouldFace=true){selected=id;if(shouldFace&&id!=='all'){const g=muscleGroups.find(x=>x[0]===id);if(g)rotate(g[2])}update()}
  function compare(v){baseline=!!v;update()}
  function dispose(){if(frame)cancelAnimationFrame(frame);frame=0;view?.observer?.disconnect();view?.renderer?.dispose();view=null;drag=null}
  async function refresh(){
    const c=document.querySelector('.physique-canvas');if(c===view?.canvas)return;
    dispose();if(!c)return;const thisSerial=++serial;
    selected=avatarMuscle;baseline=avatarBaseline;status('loading avatar…');
    try{
      const mesh=await loadMesh();if(thisSerial!==serial||!c.isConnected)return;
      let canvas=c,renderer=null,gl=false;
      try{renderer=initGL(canvas,mesh);gl=!!renderer}catch(e){console.warn('3d viewer unavailable',e.message)}
      if(!renderer){if(canvas.getContext('webgl')){const replacement=canvas.cloneNode();canvas.replaceWith(replacement);canvas=replacement}renderer=init2D(canvas,mesh)}
      if(!renderer)throw Error('graphics unavailable');
      view={canvas,renderer,mesh,gl,observer:null};canvas.dataset.renderer=gl?'webgl':'canvas';
      canvas.addEventListener('pointerdown',e=>{if(e.button!==0)return;drag={x:e.clientX,start:targetAngle};canvas.setPointerCapture(e.pointerId)});
      canvas.addEventListener('pointermove',e=>{if(!drag)return;targetAngle=drag.start+(e.clientX-drag.x)*.009;animate()});
      const end=()=>{drag=null};canvas.addEventListener('pointerup',end);canvas.addEventListener('pointercancel',end);
      canvas.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();targetAngle+=(e.key==='ArrowLeft'?-1:1)*.27;animate()}});
      canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();status('graphics paused · reopen this view')});
      if('ResizeObserver' in window){view.observer=new ResizeObserver(resize);view.observer.observe(canvas)}
      renderer.update(buildData(mesh));resize();status('');
    }catch(e){if(thisSerial===serial&&c.isConnected){status('avatar unavailable · muscle ranks still work');console.warn('physique viewer',e.message)}}
  }
  window.addEventListener('resize',resize,{passive:true});
  window.forgeAvatar={refresh,choose,compare,rotate};refresh();
})();
