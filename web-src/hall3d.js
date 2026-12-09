/* 3D 좌석 화면 (Three.js, 전역 THREE 사용). React 쪽 Seats 컴포넌트가 buildHall(bridge) 로 만들고
   bridge.three.dispose() 로 치운다. 화면 요소는 appHtml.ts 의 마크업을 id 로 찾아 쓴다. */
import { won } from './data';
const THREE = window.THREE;

export function buildHall(SITE){
var $=function(id){return document.getElementById(id)};
var canvas=$('stage');
if(!window.THREE){$('fail').style.display='grid';return}
var renderer;
try{renderer=new THREE.WebGLRenderer({canvas:canvas,antialias:true,alpha:true})}catch(e){$('fail').style.display='grid';return}
renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));
renderer.outputEncoding=THREE.sRGBEncoding;
var reduce=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- 상영관 데이터 ----------
   좌석 배열(열, 번호, 통로, 좌석 종류)은 7개 관 모두 실제 예매 좌석표 그대로다.
   미터 치수(좌석 간격, 줄 간격, 단 높이, 상영관 크기, 4관 외 스크린 크기)는 추정값이다. */
var HALLS={
  1:{pitch:7.64,wheel:[5,8],rows:'ABCDKLMN=1-4@0 5-12@36.47 13-16@103.53;E=13-16@103.53;FGHIJ=3-4@15.29 5-12@36.47 13-16@103.53'},
  2:{pitch:7.64,wheel:[3,6],rows:'ABCDKLM=1-2@0 3-10@21.18 11-13@88.24;E=1-2@0;FGHIJ=1-2@0 3-10@21.18'},
  3:{pitch:7.41,wheel:[8,11],rows:'ABCDKLM=1-3@0 4-11@28.82 12-13@96.06;E=12-13@96.06;FGHIJ=4-11@28.82 12-13@96.06'},
  4:{pitch:7.64,wheel:[17,22],sw:21.7,sh:9.1,couple:'M',label:'수퍼플렉스',rows:'ABCDKLM=1-8@0 9-22@67.06 23-30@180;E=1-8@0;FGHIJ=1-8@0 9-22@67.06 23-28@180'},
  5:{pitch:7.64,wheel:[3,6],rows:'ABCDEFGHI=3-10@21.18 11-12@88.24;J=1-2@0 3-10@21.18 11-12@88.24'},
  6:{pitch:7.64,wheel:[7,10],rows:'ABCDEFGHI=1-2@0 3-10@21.18;J=1-2@0 3-10@21.18 11-12@88.65'},
  7:{pitch:7.64,wheel:[9,12],rows:'ABCDEFGHIJK=1-2@0 3-12@21.18;LMNO=1-2@0 3-12@21.18 13-14@103.53'}
};
var HID=SITE.ctx.hall,dead=false,cleanup=[];
var HALL=HALLS[HID];
/* 치수는 여기 한 곳에서만 정한다. 현장에서 재면 HALLS[n].dim={pitch,rowd,rise,eye}에 넣는다.
   (상영관 GLB도 같은 값으로 만들었으므로 값을 바꾸면 build_cinema.py의 같은 값도 고쳐 다시 내보낸다) */
var DIM=HALL.dim||{},MEASURED=!!HALL.dim;
var PITCH=DIM.pitch||0.58,ROWD=DIM.rowd||1.15,RISE=DIM.rise||0.40,EYE=DIM.eye||1.15,DEG=180/Math.PI;
function clamp(v){return v<0?0:v>1?1:v}
function segOf(seg){var a=seg.split('@'),rg=a[0].split('-');return {a:+rg[0],b:+rg[1],left:parseFloat(a[1])}}
var rowMap={};
HALL.rows.split(';').forEach(function(p){var q=p.split('=');q[0].split('').forEach(function(L){rowMap[L]=q[1].split(' ').map(segOf)})});
var LET=Object.keys(rowMap).sort().join(''),ROWS=LET.length,raw=[],best=null;
LET.split('').forEach(function(L,r){
  if(!best||rowMap[L].length>best.length)best=rowMap[L];
  rowMap[L].forEach(function(g){for(var c=g.a;c<=g.b;c++)raw.push([r,c,(g.left/HALL.pitch+(c-g.a))*PITCH])});
});
var xs=raw.map(function(s){return s[2]}),minX=Math.min.apply(null,xs),maxX=Math.max.apply(null,xs),CX=(minX+maxX)/2,SPANW=maxX-minX+0.5;
var SW=HALL.sw||SPANW*1.12,SH=HALL.sh||SW/2.39,SBOT=HALL.sw?1.3:1.1,SCY=SBOT+SH/2,Z0=Math.max(4.5,SW*0.37);
var aisleX=[];
(function(){var sg=best.map(function(g){var x0=g.left/HALL.pitch*PITCH-CX;return [x0,x0+(g.b-g.a)*PITCH]});for(var i=0;i<sg.length-1;i++)aisleX.push((sg[i][1]+sg[i+1][0])/2)})();

/* 예시 예매 현황을 그럴듯하게 만들 때만 쓰는 내부 계산이다. 화면에는 좌석 점수나 추천을 보여주지 않는다. */
function viewScore(x,fy,z){
  var ey=fy+EYE;
  var th=(Math.atan2(SW/2-x,z)-Math.atan2(-SW/2-x,z))*DEG;
  var vert=Math.atan2(SCY-ey,z)*DEG;
  var off=Math.abs(Math.atan2(x,z))*DEG;
  var A=HALL.sw?((th>=45&&th<=62)?1:(th<45?clamp((th-26)/19):clamp((105-th)/43))) /* 대형관 기준 */
               :((th>=36&&th<=45)?1:(th<36?clamp((th-20)/16):clamp((70-th)/25)));
  var B=vert<=15?1:clamp((35-vert)/20);
  var C=clamp((45-off)/45);
  A*=0.5+0.5*C; /* 측면 좌석은 화면이 좁아 보여 시야각이 유리하게 나오므로 보정 */
  return {total:Math.round(100*(0.4*A+0.3*B+0.3*C)),th:th,vert:vert,off:off,A:A,B:B,C:C};
}

/* ---------- 좌석 데이터 (예매 현황과 가격은 예시) ---------- */
var seed=20261212+HID*977+SITE.seedExtra(),FILLK=SITE.fillK();
function rnd(){seed|=0;seed=seed+0x6D2B79F5|0;var t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}
var seats=[];
raw.forEach(function(a){
  var r=a[0],x=a[2]-CX,fy=r*RISE,z=Z0+r*ROWD,s=viewScore(x,fy,z);
  var couple=HALL.couple===LET[r],wheel=r===0&&a[1]>=HALL.wheel[0]&&a[1]<=HALL.wheel[1];
  seats.push({i:seats.length,r:r,c:a[1]-1,x:x,fy:fy,z:z,s:s,couple:couple,foot:r===0&&!wheel,wheel:wheel,
    price:couple?18000:r<3?12000:15000,
    st:!wheel&&rnd()<(0.12+0.5*Math.pow(s.total/100,2))*FILLK?1:0}); /* 0 가능 1 예매됨 2 내가 선택 3 내가 예매 */
});
function mate(s){return s.couple?seats[s.c%2===0?s.i+1:s.i-1]:null}
/* 서버 연결: 좌석 상태를 서버에서 받고, 선택은 서버에 선점을 요청한다 (둘러보기에서는 쓰지 않는다) */
var LIVE=!!SITE.api&&!SITE.ctx.tour,SHOW=LIVE?SITE.api+'/showtimes/'+encodeURIComponent(SITE.showKey()):'',byId={},pendingIds={},es=null;
function sid(s){return LET[s.r]+(s.c+1)}
seats.forEach(function(s){byId[sid(s)]=s;if(LIVE)s.st=0});
function call(method,path,body){
  return fetch(SHOW+path,{method:method,headers:{'content-type':'application/json'},body:body?JSON.stringify(body):undefined,keepalive:method==='DELETE'})
    .then(function(r){return r.json().then(function(j){if(!r.ok)throw j;return j})});
}
seats.forEach(function(s){if(s.couple&&s.c%2===1)s.st=seats[s.i-1].st});
function nb(i,d){var n=seats[i+d];return n&&n.r===seats[i].r?n:null}
function name(s){return LET[s.r]+'열 '+(s.c+1)+'번'+(s.couple?' 시네커플석':s.wheel?' 장애인석':s.foot?' 발받침석':'')}
function won(n){return n.toLocaleString('ko-KR')+'원'}

/* ---------- 장면 ---------- */
function col(h){return new THREE.Color(h).convertSRGBToLinear()}
var mobile=Math.min(window.innerWidth,window.innerHeight)<560;
renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.25;
renderer.shadowMap.enabled=!mobile;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
var scene=new THREE.Scene();
scene.background=null;renderer.setClearColor(0x000000,0);
scene.fog=new THREE.Fog(col(0x060509),60,160);
var procHall=new THREE.Group();scene.add(procHall);
var camera=new THREE.PerspectiveCamera(58,1,0.1,200);

var ROOMW=Math.max(SPANW+3.2,SW+1.9),ROOMD=Z0+(ROWS-1)*ROWD+3.8,ROOMH=Math.max(SBOT+SH+1.4,(ROWS-1)*RISE+3.2),WALLX=ROOMW/2,MIDZ=Z0+ROWS*ROWD*0.5;
function floorAt(z){var r=Math.round((z-Z0-0.05)/ROWD);return Math.max(0,Math.min(ROWS-1,r))*RISE}

/* 조명: 하우스 조명(전체 보기) ↔ 상영 조명(좌석 시점) */
var amb=new THREE.AmbientLight(0xffffff,0.4);scene.add(amb);
var hemi=new THREE.HemisphereLight(col(0xffe3c4),col(0x1a1420),0.5);scene.add(hemi);
var key=new THREE.SpotLight(col(0xffe6c9),1.0,90,1.1,0.7,1);
key.position.set(0,ROOMH-0.4,MIDZ+1);key.target.position.set(0,2,MIDZ);
key.castShadow=!mobile;key.shadow.mapSize.set(2048,2048);key.shadow.camera.near=2;key.shadow.camera.far=42;key.shadow.bias=-0.0006;
scene.add(key,key.target);
var sideL=new THREE.PointLight(col(0xffb877),0.6,34,2);sideL.position.set(-WALLX+1,ROOMH*0.68,MIDZ);scene.add(sideL);
var sideR=new THREE.PointLight(col(0xffb877),0.6,34,2);sideR.position.set(WALLX-1,ROOMH*0.68,MIDZ);scene.add(sideR);
var screenLight=new THREE.SpotLight(0xffffff,1.6,75,1.15,0.9,1.2);
screenLight.position.set(0,SCY,0.4);screenLight.target.position.set(0,ROOMH*0.3,Z0+ROWS*ROWD*0.7);scene.add(screenLight,screenLight.target);

/* 캔버스로 만든 재질 텍스처 (원격 이미지를 쓰지 않는다) */
function noiseTex(size,draw,rep){
  var c=document.createElement('canvas');c.width=c.height=size;draw(c.getContext('2d'),size);
  var t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(rep,rep);return t;
}
var weave=noiseTex(128,function(g,s){
  g.fillStyle='#808080';g.fillRect(0,0,s,s);
  for(var y=0;y<s;y+=2)for(var x=0;x<s;x+=2){var v=110+Math.floor(Math.random()*70)+((x/2+y/2)%2?12:-12);g.fillStyle='rgb('+v+','+v+','+v+')';g.fillRect(x,y,2,2)}
},5);
var carpet=noiseTex(256,function(g,s){
  g.fillStyle='#1c1722';g.fillRect(0,0,s,s);
  for(var k=0;k<5200;k++){var v=Math.random();g.fillStyle=v<0.5?'rgba(70,52,84,.55)':v<0.85?'rgba(12,10,16,.6)':'rgba(140,96,60,.35)';g.fillRect(Math.random()*s,Math.random()*s,1.6,1.6)}
},1);carpet.encoding=THREE.sRGBEncoding;
var curtainTex=noiseTex(256,function(g,s){
  for(var x=0;x<s;x++){var f=0.5+0.5*Math.sin(x/s*Math.PI*2*9);var v=Math.floor(20+70*f*f);g.fillStyle='rgb('+v+','+Math.floor(v*0.12)+','+Math.floor(v*0.2)+')';g.fillRect(x,0,1,s)}
},1);curtainTex.encoding=THREE.sRGBEncoding;

/* 벽, 바닥, 계단 */
var room=new THREE.Mesh(new THREE.BoxGeometry(ROOMW,ROOMH,ROOMD),
  new THREE.MeshStandardMaterial({color:col(0x221c22),roughness:1,side:THREE.BackSide}));
room.position.set(0,ROOMH/2-0.01,ROOMD/2-0.6);room.receiveShadow=true;procHall.add(room);
/* 전체 보기에서 건축 단면 모형처럼 보이게: 바닥 받침과 벽 윗단 마감. 좌석 시점에서는 벽 밖이라 보이지 않는다 */
var shellMat=new THREE.MeshStandardMaterial({color:col(0x3b3438),roughness:.9});
var capMat=new THREE.MeshStandardMaterial({color:col(0x8c8387),roughness:.8});
var plinth=new THREE.Mesh(new THREE.BoxGeometry(ROOMW+0.5,0.6,ROOMD+0.5),shellMat);
plinth.position.set(0,-0.31,ROOMD/2-0.6);scene.add(plinth);
/* 벽 두께: 카메라 쪽 벽은 잘라낸 단면처럼 숨기고, 반대쪽 벽만 두께와 윗단을 보여 준다 */
var walls=[];
[[ROOMW+0.5,0.25,0,-0.6-0.125,0,-1],[ROOMW+0.5,0.25,0,ROOMD-0.6+0.125,0,1],[0.25,ROOMD,-WALLX-0.125,ROOMD/2-0.6,-1,0],[0.25,ROOMD,WALLX+0.125,ROOMD/2-0.6,1,0]].forEach(function(c){
  var g=new THREE.Group();g.position.set(c[2],0,c[3]);
  var w=new THREE.Mesh(new THREE.BoxGeometry(c[0],ROOMH,c[1]),shellMat);w.position.y=ROOMH/2;
  var cap=new THREE.Mesh(new THREE.BoxGeometry(c[0],0.1,c[1]),capMat);cap.position.y=ROOMH+0.05;
  g.add(w,cap);g.userData.n=new THREE.Vector2(c[4],c[5]);walls.push(g);scene.add(g);
});
function cutaway(cp){
  walls.forEach(function(g){var n=g.userData.n;g.visible=(cp.x-g.position.x)*n.x+(cp.z-g.position.z)*n.y<0});
}

var dummy=new THREE.Object3D();
function put(mesh,k,x,y,z,sx,sy,sz){dummy.position.set(x,y,z);dummy.rotation.set(0,0,0);dummy.scale.set(sx||1,sy||1,sz||1);dummy.updateMatrix();mesh.setMatrixAt(k,dummy.matrix)}

var carpetMat=new THREE.MeshStandardMaterial({map:carpet,roughness:1});
var floor=new THREE.Mesh(new THREE.PlaneGeometry(ROOMW-0.1,ROOMD-0.1),carpetMat.clone());
floor.material.map=carpet.clone();floor.material.map.needsUpdate=true;floor.material.map.repeat.set(8,10);
floor.rotation.x=-Math.PI/2;floor.position.set(0,0.005,ROOMD/2-0.6);floor.receiveShadow=true;procHall.add(floor);
carpet.repeat.set(7,1);
var steps=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),carpetMat,ROWS-1);
for(var r=1;r<ROWS;r++)put(steps,r-1,0,r*RISE/2,Z0+r*ROWD+0.05,ROOMW-0.2,r*RISE,ROWD);
steps.receiveShadow=true;procHall.add(steps);

var stripMat=new THREE.MeshBasicMaterial({color:col(0xffb347),toneMapped:false});
var strips=new THREE.InstancedMesh(new THREE.BoxGeometry(0.5,0.025,0.04),stripMat,Math.max(1,ROWS*aisleX.length));
var a;
for(r=0;r<ROWS;r++)for(a=0;a<aisleX.length;a++)put(strips,r*aisleX.length+a,aisleX[a],r*RISE+0.018,Z0+r*ROWD-0.5);
/* 통로 바닥 조명은 '내가 선택' 노란 좌석과 헷갈려서 넣지 않는다 */

/* 흡음 패널, 벽등, 스피커, 천장 조명 */
var PANELS=Math.max(2,Math.floor((ROOMD-3)/1.78));
var panels=new THREE.InstancedMesh(new THREE.BoxGeometry(0.1,2.7,1.55),new THREE.MeshStandardMaterial({color:0xffffff,roughness:.95,bumpMap:weave,bumpScale:0.006}),PANELS*2);
var pc=new THREE.Color();
for(var k=0;k<PANELS;k++){
  var pz=1.6+k*1.78,py=floorAt(pz)+2.1;
  for(a=0;a<2;a++){
    put(panels,k*2+a,(a?1:-1)*(WALLX-0.06),py,pz);
    pc.copy(k%2?col(0x3a1f2e):col(0x24202c));panels.setColorAt(k*2+a,pc);
  }
}
panels.receiveShadow=true;procHall.add(panels);
var lampMat=new THREE.MeshBasicMaterial({color:col(0xffc98a),toneMapped:false});
var sconces=new THREE.InstancedMesh(new THREE.BoxGeometry(0.06,0.5,0.14),lampMat,Math.max(1,Math.floor((ROOMD-3)/3.56))*2);
for(k=0;k<Math.max(1,Math.floor((ROOMD-3)/3.56));k++){var sz=2.5+k*3.56;for(a=0;a<2;a++)put(sconces,k*2+a,(a?1:-1)*(WALLX-0.14),floorAt(sz)+4.1,sz)}
/* 벽등도 노란 점으로 보여 좌석 색과 헷갈리므로 넣지 않는다 */
var speakers=new THREE.InstancedMesh(new THREE.BoxGeometry(0.34,0.62,0.44),new THREE.MeshStandardMaterial({color:col(0x0d0c10),roughness:.6}),Math.max(1,Math.floor((ROOMD-4)/5.2))*2);
for(k=0;k<Math.max(1,Math.floor((ROOMD-4)/5.2));k++){var kz=5+k*5.2;for(a=0;a<2;a++)put(speakers,k*2+a,(a?1:-1)*(WALLX-0.22),floorAt(kz)+5.1,kz)}
procHall.add(speakers);
var downs=new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16,0.16,0.04,16),lampMat,Math.max(1,Math.floor((ROOMD-4)/4.4))*3);
for(k=0;k<Math.max(1,Math.floor((ROOMD-4)/4.4))*3;k++)put(downs,k,(k%3-1)*ROOMW*0.27,ROOMH-0.05,4+Math.floor(k/3)*4.4);
/* 천장 조명은 전체 보기에서 좌석 위에 뜬 노란 점처럼 보여 넣지 않는다 */

/* 스크린, 마스킹, 커튼, 비상구 표시 */
var sc=document.createElement('canvas');sc.width=1024;sc.height=Math.round(1024*SH/SW);
var sx2=sc.getContext('2d');
var screenTex=new THREE.CanvasTexture(sc);screenTex.encoding=THREE.sRGBEncoding;
var screen=new THREE.Mesh(new THREE.PlaneGeometry(SW,SH),new THREE.MeshBasicMaterial({map:screenTex,fog:false,toneMapped:false}));
screen.position.set(0,SCY,0);scene.add(screen);
var frame=new THREE.Mesh(new THREE.PlaneGeometry(SW+0.7,SH+0.7),new THREE.MeshBasicMaterial({color:0x020203}));
frame.position.set(0,SCY,-0.05);procHall.add(frame);
var curtainMat=new THREE.MeshStandardMaterial({map:curtainTex,roughness:1});
[-1,1].forEach(function(sd){
  var cw=(ROOMW-SW-0.7)/2,cu=new THREE.Mesh(new THREE.PlaneGeometry(cw,ROOMH-0.6),curtainMat);
  cu.position.set(sd*(SW/2+0.35+cw/2),(ROOMH-0.6)/2,-0.3);procHall.add(cu);
});
var stage=new THREE.Mesh(new THREE.BoxGeometry(SW+1.2,0.5,1.6),new THREE.MeshStandardMaterial({color:col(0x0c0b0f),roughness:.7}));
stage.position.set(0,0.25,0.5);stage.receiveShadow=true;procHall.add(stage);
var exC=document.createElement('canvas');exC.width=192;exC.height=64;
(function(g){g.fillStyle='#0c7a43';g.fillRect(0,0,192,64);g.fillStyle='#eafff3';g.font='700 34px sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText('비상구 EXIT',96,34)})(exC.getContext('2d'));
var exT=new THREE.CanvasTexture(exC);exT.encoding=THREE.sRGBEncoding;
[-1,1].forEach(function(sd){
  var ex=new THREE.Mesh(new THREE.PlaneGeometry(0.9,0.3),new THREE.MeshBasicMaterial({map:exT,toneMapped:false,fog:false}));
  ex.position.set(sd*(WALLX-0.17),3.0,3.0);ex.rotation.y=-sd*Math.PI/2;scene.add(ex);
});

/* 스크린 영상: 별, 행성, 태양빛 */
var starC=document.createElement('canvas');starC.width=768;starC.height=320;
(function(g){for(var i=0;i<420;i++){var b=Math.random();g.fillStyle='rgba(255,255,255,'+(0.25+0.75*b*b)+')';var q=b>0.94?1.8:1;g.fillRect(Math.random()*768,Math.random()*320,q,q)}})(starC.getContext('2d'));
var probe=document.createElement('canvas');probe.width=4;probe.height=2;var pg=probe.getContext('2d');
/* 스크린: 그 영화의 포스터 아트(직접 만든 AI 이미지)를 스크린 비율로 잘라 띄운다.
   좌석 시점에서는 천천히 위아래로 훑어 상영 중인 느낌을 낸다. 그림을 못 불러오면 제목 카드로 대신한다. */
var art=null,artY=0.5;
(function(){
  var src=SITE.screenArt&&SITE.screenArt();if(!src)return;
  var im=new Image();im.crossOrigin='anonymous';im.onload=function(){if(dead)return;art=im;drawScreen(performance.now());sampleScreen()};im.src=src;
})();
function drawTitle(t){
  var w=sc.width,h=sc.height,g=sx2.createLinearGradient(0,0,0,h);
  g.addColorStop(0,'#1c2634');g.addColorStop(1,'#46556b');
  sx2.fillStyle=g;sx2.fillRect(0,0,w,h);
  sx2.textAlign='center';sx2.fillStyle='rgba(255,255,255,.94)';sx2.font='600 '+Math.round(h*0.1)+'px sans-serif';
  sx2.fillText(SITE.movieTitle()||(HID+'관 스크린'),w/2,h/2);
}
function drawScreen(t){
  var w=sc.width,h=sc.height;
  if(!art){drawTitle(t);screenTex.needsUpdate=true;return}
  var iw=art.naturalWidth,ih=art.naturalHeight,s=Math.max(w/iw,h/ih),cw=w/s,ch=h/s;
  /* 좌석 시점에서는 위아래로 40초에 한 번 천천히 훑는다 */
  var target=mode==='seat'&&!reduce?0.5+0.28*Math.sin(t*0.00016):0.5;
  artY+=(target-artY)*0.04;
  sx2.drawImage(art,(iw-cw)/2,(ih-ch)*artY,cw,ch,0,0,w,h);
  /* 영사 빛이 가장자리에서 조금 떨어지는 느낌 */
  var v=sx2.createRadialGradient(w/2,h/2,h*0.3,w/2,h/2,w*0.62);
  v.addColorStop(0,'rgba(0,0,0,0)');v.addColorStop(1,'rgba(0,0,0,.28)');
  sx2.fillStyle=v;sx2.fillRect(0,0,w,h);
  screenTex.needsUpdate=true;
}
var scCol=new THREE.Color(1,1,1);
function sampleScreen(){
  var d,rr=0,gg=0,bb=0;
  try{pg.drawImage(sc,0,0,4,2);d=pg.getImageData(0,0,4,2).data}catch(e){return} /* 그림을 읽을 수 없는 환경이면 빛 색은 그대로 둔다 */
  for(var i=0;i<d.length;i+=4){rr+=d[i];gg+=d[i+1];bb+=d[i+2]}
  scCol.setRGB(rr/2040,gg/2040,bb/2040);
  var lum=0.3*scCol.r+0.5*scCol.g+0.2*scCol.b;
  screenLight.color.setRGB(0.35+scCol.r,0.35+scCol.g,0.4+scCol.b);
  screenLight.intensity=1.1+2.2*lum;
}

/* 좌석 모델: 둥근 모서리 쿠션, 기울어진 등받이, 머리받침, 팔걸이, 컵홀더 */
function rbox(w,h,d,rad,seg){
  var g=new THREE.BoxGeometry(w,h,d,seg,seg,seg),p=g.attributes.position,n=g.attributes.normal;
  var v=new THREE.Vector3(),c=new THREE.Vector3(),hx=w/2-rad,hy=h/2-rad,hz=d/2-rad;
  for(var i=0;i<p.count;i++){
    v.fromBufferAttribute(p,i);
    c.set(Math.max(-hx,Math.min(hx,v.x)),Math.max(-hy,Math.min(hy,v.y)),Math.max(-hz,Math.min(hz,v.z)));
    v.sub(c);if(v.lengthSq()<1e-12)continue;
    v.normalize();n.setXYZ(i,v.x,v.y,v.z);
    p.setXYZ(i,c.x+v.x*rad,c.y+v.y*rad,c.z+v.z*rad);
  }
  return g;
}
function at(x,y,z,rx){return new THREE.Matrix4().compose(new THREE.Vector3(x,y,z),new THREE.Quaternion().setFromEuler(new THREE.Euler(rx||0,0,0)),new THREE.Vector3(1,1,1))}
function merge(list){
  var pos=[],nor=[],uv=[],idx=[],off=0;
  list.forEach(function(it){
    var g=it[0].clone();g.applyMatrix4(it[1]);
    var p=g.attributes.position,n=g.attributes.normal,u=g.attributes.uv,ix=g.index,i;
    for(i=0;i<p.count;i++){pos.push(p.getX(i),p.getY(i),p.getZ(i));nor.push(n.getX(i),n.getY(i),n.getZ(i));uv.push(u?u.getX(i):0,u?u.getY(i):0)}
    if(ix){for(i=0;i<ix.count;i++)idx.push(ix.getX(i)+off)}else{for(i=0;i<p.count;i++)idx.push(i+off)}
    off+=p.count;
  });
  var out=new THREE.BufferGeometry();
  out.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  out.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));
  out.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  out.setIndex(idx);
  return out;
}
var q=mobile?3:5;
var fabricGeo=merge([
  [rbox(0.50,0.14,0.48,0.055,q),at(0,0.47,-0.03,0.07)],
  [rbox(0.50,0.68,0.12,0.05,q),at(0,0.86,0.27,0.19)],
  [rbox(0.38,0.17,0.10,0.045,q-1),at(0,1.215,0.345,0.19)]
]);
var arm=rbox(0.075,0.05,0.44,0.02,2),leg=new THREE.BoxGeometry(0.05,0.6,0.3),cup=new THREE.CylinderGeometry(0.042,0.036,0.035,14);
var hardGeo=merge([
  [arm,at(-0.287,0.64,0.01)],[arm,at(0.287,0.64,0.01)],
  [leg,at(-0.287,0.32,0.08)],[leg,at(0.287,0.32,0.08)],
  [cup,at(-0.287,0.675,-0.17)],[cup,at(0.287,0.675,-0.17)],
  [new THREE.BoxGeometry(0.42,0.36,0.36),at(0,0.2,0.04)]
]);
var N=seats.length;
var fabric=new THREE.InstancedMesh(fabricGeo,new THREE.MeshStandardMaterial({color:0xffffff,roughness:.92,bumpMap:weave,bumpScale:0.004}),N);
var hard=new THREE.InstancedMesh(hardGeo,new THREE.MeshStandardMaterial({color:col(0x26232c),roughness:.5,metalness:.1}),N);
function placeSeats(f,hd){seats.forEach(function(s){var k=s.wheel?0.0001:1;put(f,s.i,s.x,s.fy,s.z,k,k,k);put(hd,s.i,s.x,s.fy,s.z,k,k,k)})}
placeSeats(fabric,hard);
fabric.castShadow=fabric.receiveShadow=true;hard.castShadow=hard.receiveShadow=true;
scene.add(fabric,hard);
/* 좌석 아래 접지 그림자: 좌석이 바닥에 붙어 보이게 한다 */
var blobC=document.createElement('canvas');blobC.width=blobC.height=64;
(function(g){var rg=g.createRadialGradient(32,32,4,32,32,31);rg.addColorStop(0,'rgba(0,0,0,.8)');rg.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=rg;g.fillRect(0,0,64,64)})(blobC.getContext('2d'));
var blobG=new THREE.PlaneGeometry(0.95,1.05);blobG.rotateX(-Math.PI/2);
var blobs=new THREE.InstancedMesh(blobG,new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(blobC),transparent:true,depthWrite:false}),N);
seats.forEach(function(s){var k=s.wheel?0.0001:1;put(blobs,s.i,s.x,s.fy+0.024,s.z+0.05,k,k,k)});
scene.add(blobs);
/* 영사기 빛줄기: 좌석 시점에서 객석 조명이 어두워질 때만 보인다 */
var beamG=new THREE.BufferGeometry();
(function(){
  var px=0,py=ROOMH-1.0,pz=ROOMD-1.4,c=[[-SW/2,SCY+SH/2],[SW/2,SCY+SH/2],[SW/2,SCY-SH/2],[-SW/2,SCY-SH/2]],v=[];
  for(var i=0;i<4;i++){var p=c[i],q=c[(i+1)%4];v.push(px,py,pz,p[0],p[1],0.1,q[0],q[1],0.1)}
  beamG.setAttribute('position',new THREE.Float32BufferAttribute(v,3));
})();
var beamMat=new THREE.MeshBasicMaterial({color:0x9db8ff,transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide,fog:false});
scene.add(new THREE.Mesh(beamG,beamMat));
/* 장애인석: 좌석 대신 바닥 표시 */
var wheels=seats.filter(function(s){return s.wheel});
var pads=new THREE.InstancedMesh(new THREE.BoxGeometry(0.5,0.03,0.72),new THREE.MeshStandardMaterial({color:0xffffff,roughness:.7}),Math.max(1,wheels.length));
wheels.forEach(function(s,k){s.pad=k;put(pads,k,s.x,s.fy+0.02,s.z+0.02)});
pads.receiveShadow=true;scene.add(pads);

var heat=false,hover=-1,current=-1,recs=[],view2d=false,btn2d=[],stats={t0:Date.now(),previews:0,picks2d:0};
var COL={wheel:col(0x2f6fd0),avail:col(0xa82b40),taken:col(0x2b2832),mine:col(0xffb347),
  booked:col(0x8c6a33),good:col(0x5fcf98),mid:col(0xe6ab3f),bad:col(0xd9566b)};
var tmp=new THREE.Color(),white=new THREE.Color(0xffffff);
function paint(s){
  upd2d(s);
  if(s.st===1)tmp.copy(COL.taken);
  else if(s.st===2)tmp.copy(COL.mine);
  else if(s.st===3)tmp.copy(COL.booked);
  else if(heat){var v=s.s.total/100;if(v<0.6)tmp.copy(COL.bad).lerp(COL.mid,v/0.6);else tmp.copy(COL.mid).lerp(COL.good,(v-0.6)/0.4)}
  else tmp.copy(s.wheel?COL.wheel:COL.avail);
  if(s.i===hover&&s.st!==1)tmp.lerp(white,0.35);
  if(s.wheel){pads.setColorAt(s.pad,tmp);pads.instanceColor.needsUpdate=true;return}
  fabric.setColorAt(s.i,tmp);fabric.instanceColor.needsUpdate=true;
}
seats.forEach(paint);

/* 추천 표시 핀 */
var pins=[];
for(var p=0;p<3;p++){
  var pin=new THREE.Mesh(new THREE.ConeGeometry(0.16,0.36,4),new THREE.MeshBasicMaterial({color:0xffe08a,fog:false,toneMapped:false}));
  pin.rotation.x=Math.PI;pin.visible=false;scene.add(pin);pins.push(pin);
}

/* 블렌더에서 만든 모델(seat.json, hall1~7.json: GLB를 base64로 담은 파일)을 불러와 코드로 만든 임시 모델과 바꾼다. 실패하면 임시 모델을 그대로 쓴다. */
(function(){
  if(!THREE.GLTFLoader)return;
  var L=new THREE.GLTFLoader();
  function loadModel(url,cb){
    fetch(url).then(function(r){return r.json()}).then(function(j){
      var b=atob(j.glb),u=new Uint8Array(b.length);
      for(var i=0;i<b.length;i++)u[i]=b.charCodeAt(i);
      L.parse(u.buffer,'',cb,function(){});
    }).catch(function(){});
  }
  loadModel('seat.json',function(g){
    if(dead)return;
    var fg=null,hg=null;
    g.scene.updateMatrixWorld(true);
    g.scene.traverse(function(o){
      if(!o.isMesh)return;
      var geo=o.geometry.clone();geo.applyMatrix4(o.matrixWorld);
      if(/Fabric/i.test(o.name)||/Fabric/i.test(o.material.name||''))fg=geo;else hg=geo;
    });
    if(!fg||!hg)return;
    /* 모델에 천 무늬용 좌표와 음영을 입힌다. 음영은 조명 계산 없이 높이와 틈 위치로 만든 것이다. */
    function dress(geo,fab){
      var p=geo.attributes.position,n=geo.attributes.normal,c=new Float32Array(p.count*3),uv=new Float32Array(p.count*2),i,x,y,z,ax,ay,az,ao;
      for(i=0;i<p.count;i++){
        x=p.getX(i);y=p.getY(i);z=p.getZ(i);ax=Math.abs(n.getX(i));ay=Math.abs(n.getY(i));az=Math.abs(n.getZ(i));
        if(ay>=ax&&ay>=az){uv[2*i]=x*2;uv[2*i+1]=z*2}else if(ax>=az){uv[2*i]=z*2;uv[2*i+1]=y*2}else{uv[2*i]=x*2;uv[2*i+1]=y*2}
        ao=0.72+0.28*Math.min(1,Math.max(0,(y-0.3)/0.6));
        if(fab)ao*=0.72+0.28*Math.min(1,Math.hypot(y-0.54,z-0.15)/0.15);
        c[3*i]=c[3*i+1]=c[3*i+2]=ao;
      }
      geo.setAttribute('uv',new THREE.BufferAttribute(uv,2));geo.setAttribute('color',new THREE.BufferAttribute(c,3));
    }
    dress(fg,true);dress(hg,false);
    var fm=fabric.material.clone(),hm2=hard.material.clone();
    fm.vertexColors=true;fm.bumpScale=0.0025;hm2.vertexColors=true;
    var f2=new THREE.InstancedMesh(fg,fm,N),h2=new THREE.InstancedMesh(hg,hm2,N);
    placeSeats(f2,h2);
    f2.castShadow=f2.receiveShadow=h2.castShadow=h2.receiveShadow=true;
    scene.remove(fabric);scene.remove(hard);fabric=f2;hard=h2;scene.add(fabric);scene.add(hard);
    seats.forEach(paint);
  });
  loadModel('hall'+HID+'.json',function(g){
    if(dead)return;
    g.scene.traverse(function(o){
      if(!o.isMesh)return;
      var n=o.material.name||'';
      if(n==='Lamp'||n==='StepLamp')o.visible=false; /* 노란 조명 블록은 좌석 색과 헷갈려 숨긴다 */
      else{
        o.material.side=THREE.FrontSide;o.receiveShadow=true;
        if(/^Panel/.test(n)){o.material.bumpMap=weave;o.material.bumpScale=0.006;o.material.needsUpdate=true}
      }
    });
    scene.add(g.scene);procHall.visible=false;
  });
})();

/* ---------- 카메라 ---------- */
var T=new THREE.Vector3(0,ROOMH*0.2,ROOMD*0.5-0.6);
var narrow=($('view3d').clientWidth||800)<820;
/* 좁은 화면에서는 더 가깝고 위에서 내려다봐서 좌석을 누르기 쉽게 한다 */
var orb=narrow?{theta:0.35,phi:0.62,R:ROOMD*1.05}:{theta:0.6,phi:0.95,R:ROOMD*1.4};
var mode='overview',yawOff=0,pitchOff=0,FITR=orb.R;
var look=new THREE.Vector3(),tw=null;
function orbPos(out){
  return out.set(T.x+orb.R*Math.sin(orb.phi)*Math.sin(orb.theta),T.y+orb.R*Math.cos(orb.phi),T.z+orb.R*Math.sin(orb.phi)*Math.cos(orb.theta));
}
/* 상영관 모형의 여덟 꼭짓점이 화면에 꽉 차도록 거리를 맞춘다 (위 버튼과 아래 범례 자리는 비워 둔다) */
var fitCam=new THREE.PerspectiveCamera(58,1,0.1,400),corners=[];
[-1,1].forEach(function(x){[-0.65,ROOMH+0.15].forEach(function(y){[-0.85,ROOMD-0.35].forEach(function(z){corners.push(new THREE.Vector3(x*(WALLX+0.25),y,z))})})});
function fitR(){
  fitCam.fov=camera.fov;fitCam.aspect=camera.aspect;fitCam.updateProjectionMatrix();
  var keep=orb.R,lo=3,hi=ROOMD*5,p=new THREE.Vector3();
  for(var it=0;it<22;it++){
    var mid=(lo+hi)/2,ok=true;orb.R=mid;orbPos(fitCam.position);fitCam.lookAt(T);fitCam.updateMatrixWorld();
    for(var i=0;i<8&&ok;i++){p.copy(corners[i]).project(fitCam);if(p.z>1||Math.abs(p.x)>0.94||p.y>0.8||p.y<-0.84)ok=false}
    if(ok)hi=mid;else lo=mid;
  }
  orb.R=keep;return hi;
}
function eyeOf(s,out){return out.set(s.x,s.fy+EYE,s.z+0.02)}
function fly(toPos,toLook,after){
  if(reduce){camera.position.copy(toPos);look.copy(toLook);camera.lookAt(look);after&&after();return}
  tw={p0:camera.position.clone(),l0:look.clone(),p1:toPos.clone(),l1:toLook.clone(),t0:performance.now(),d:1100,after:after};
}
var screenC=new THREE.Vector3(0,SCY,0);
function seatLook(s,out){
  var e=eyeOf(s,new THREE.Vector3());
  var dx=screenC.x-e.x,dy=screenC.y-e.y,dz=screenC.z-e.z;
  var yaw=Math.atan2(dx,dz)+yawOff,pit=Math.atan2(dy,Math.sqrt(dx*dx+dz*dz))+pitchOff;
  return out.set(e.x+Math.sin(yaw)*Math.cos(pit),e.y+Math.sin(pit),e.z+Math.cos(yaw)*Math.cos(pit));
}
orbPos(camera.position);look.copy(T);camera.lookAt(look);

function goSeat(i){
  if(view2d)set2d(false);
  var s=seats[i];current=i;mode='seat';yawOff=0;pitchOff=0;
  stats.previews++;$('app').classList.add('seatmode');
  fly(eyeOf(s,new THREE.Vector3()),screenC.clone());
  renderPanel();
}
function goOverview(){
  mode='overview';current=-1;$('app').classList.remove('seatmode');
  orb.R=FITR;
  fly(orbPos(new THREE.Vector3()),T.clone());
  renderPanel();
}

/* 머리줄: 예매 중이면 영화와 회차, 둘러보기면 상영관 이름만 보여준다 */
var CTX=SITE.ctx,TOUR=!!CTX.tour;
$('movieName').textContent=TOUR?(HID+'관 둘러보기'):SITE.movieTitle();
(function(){var src=SITE.screenArt&&SITE.screenArt(),im=$('rPoster');if(im&&src&&!TOUR){im.src=src;im.hidden=false}else if(im)im.hidden=true})();
$('hallInfo').textContent=(TOUR?'':SITE.dateLabel()+' '+CTX.time+'\n')+HID+'관'+(HALL.label?' '+HALL.label:'')+', '+seats.length+'석';
(function(){
  var est=MEASURED?'실측':'추정',rowsTxt=[
    '좌석 배열·열 이름·통로·좌석 종류: 실제 예매 좌석표 그대로',
    '스크린 크기 '+SW.toFixed(1)+'×'+SH.toFixed(1)+'m: '+(HALL.sw?'공개된 수치':'추정 (좌석 폭에서 계산)'),
    '좌석 간격 '+PITCH.toFixed(2)+'m · 줄 간격 '+ROWD.toFixed(2)+'m · 단 높이 '+RISE.toFixed(2)+'m: '+est,
    '앉은 눈높이 '+EYE.toFixed(2)+'m · 첫 줄까지 거리 '+Z0.toFixed(1)+'m: '+est,
    '그래서 시야는 실제와 비슷한 느낌을 주는 참고용이고, 실측값을 넣으면 그대로 반영됩니다'];
  var ul=$('dimList');ul.textContent='';
  rowsTxt.forEach(function(t){var li=document.createElement('li');li.textContent=t;ul.appendChild(li)});
})();
if(TOUR){
  $('bPay').hidden=true;$('bar').hidden=true;$('bPick').style.display='none';$('bBook').hidden=false;
  $('bBook').addEventListener('click',function(){SITE.go('booking')});
}

/* ---------- 상태와 UI ---------- */
var holdEnd=0;
function mine(){return seats.filter(function(s){return s.st===2})}
function toast(msg){var t=$('toast');t.textContent=msg;t.classList.add('on');clearTimeout(toast.h);toast.h=setTimeout(function(){t.classList.remove('on')},2600)}
var STN=['선택 가능','예매됨','내가 선택','예매 완료'];
function renderPanel(){
  var has=current>=0;
  $('pEmpty').hidden=has;$('pSeat').hidden=!has;
  if(!has){renderFacts();return}
  var s=seats[current],v=s.s;
  $('sName').textContent=name(s);
  $('sState').textContent=STN[s.st];
  $('sState').className='state st'+s.st;
  $('sInfo').textContent=(s.couple?'시네커플석':s.wheel?'장애인석':s.foot?'발받침석':'일반석')+', '+won(s.price)+'\n스크린까지 약 '+Math.round(s.z)+'m';
  var b=$('bPick');
  b.disabled=s.st===1||s.st===3;
  b.textContent=s.st===2?'선택 취소':s.st===0?'이 좌석 선택':'선택할 수 없는 좌석';
  $('bLeft').disabled=!nb(current,-1);$('bRight').disabled=!nb(current,1);
}
/* 좌석을 고르기 전 빈 자리에는 이 관의 사실만 보여 준다: 남은 좌석, 스크린, 요금 */
function renderFacts(){
  var dl=$('facts');if(!dl)return;dl.textContent='';
  var left=seats.filter(function(s){return s.st===0}).length,pr={};
  seats.forEach(function(s){var k=s.couple?'시네커플석':s.r<3?'앞쪽 '+LET.slice(0,3).split('').join(', ')+'열':'일반석';if(!(k in pr))pr[k]=s.price});
  var rows=[[TOUR?'좌석':'남은 좌석',TOUR?seats.length+'석':left+' / '+seats.length+'석',!TOUR],['스크린',SW.toFixed(1)+' × '+SH.toFixed(1)+'m']];
  Object.keys(pr).forEach(function(k){rows.push([k,won(pr[k])])});
  rows.forEach(function(r){var dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=r[0];dd.textContent=r[1];if(r[2])dd.className='em';dl.append(dt,dd)});
}
function renderBar(){
  var m=mine();
  $('selList').textContent=m.length?m.map(function(s){return LET[s.r]+(s.c+1)}).join(', '):'없음';
  $('selTotal').textContent=won(m.reduce(function(a,s){return a+s.price},0));
  $('bPay').disabled=!m.length;
  $('timerWrap').hidden=!m.length;
  if(!m.length)holdEnd=0;else if(!holdEnd)holdEnd=Date.now()+300000;
}
function toggle(i){
  var s=seats[i],m=mate(s),grp=m?[s,m]:[s];
  var ids=grp.map(sid);
  if(s.st===0){
    if(mine().length+grp.length>8){toast('한 번에 8석까지 선택할 수 있어요');return}
    grp.forEach(function(g){g.st=2;paint(g)});
    toast((m?'커플석 2자리':name(s))+'을 5분 동안 잡아 뒀어요');
    if(LIVE){
      /* 화면에는 먼저 표시하고, 서버가 거절하면 되돌린다 */
      ids.forEach(function(id){pendingIds[id]=1});
      call('POST','/holds',{hall:HID,client:SITE.client,seats:ids}).then(function(j){
        ids.forEach(function(id){delete pendingIds[id]});
        holdEnd=j.holdUntil-j.now+Date.now();
      },function(e){
        ids.forEach(function(id){delete pendingIds[id]});
        var lost=(e&&e.conflict)||[];
        grp.forEach(function(g){if(g.st===2){g.st=lost.indexOf(sid(g))>=0?1:0;paint(g)}});
        toast(e&&e.error==='seat_taken'?'방금 다른 사람이 선택한 좌석이에요':(e&&e.message)||'서버에 연결하지 못해 선택이 취소됐어요');
        renderPanel();renderBar();
      });
    }
  }else if(s.st===2){
    grp.forEach(function(g){g.st=0;paint(g)});
    if(LIVE)call('DELETE','/holds',{client:SITE.client,seats:ids}).catch(function(){});
  }
  else return;
  renderPanel();renderBar();
}
function applyLive(changes){
  var id,s,c,touched=false;
  for(id in changes){
    s=byId[id];c=changes[id];if(!s||pendingIds[id])continue;
    if(c==='free'){if(s.st===1||s.st===2){s.st=0;paint(s);touched=true}}
    else if(s.st===0){s.st=1;paint(s);touched=true;toast('방금 '+name(s)+'이 '+(c==='sold'?'예매됐어요':'선택됐어요'))}
  }
  if(touched){renderPanel();renderBar()}
}
if(LIVE){
  call('GET','/seats?hall='+HID+'&client='+encodeURIComponent(SITE.client)).then(function(j){
    if(dead)return;
    var id,s;
    for(id in j.seats){s=byId[id];if(!s)continue;s.st=j.seats[id]==='mine'?2:1;paint(s)}
    if(j.holdUntil)holdEnd=j.holdUntil-j.now+Date.now();
    renderPanel();renderBar();
  },function(){toast('서버에서 좌석 상태를 받지 못했어요')});
  try{
    es=new EventSource(SHOW+'/events');
    es.onmessage=function(ev){if(dead)return;try{applyLive(JSON.parse(ev.data).changes||{})}catch(e){}};
  }catch(e){}
  cleanup.push(function(){
    if(es)es.close();
    if(mine().length)call('DELETE','/holds',{client:SITE.client}).catch(function(){});
  });
  $('liveTag').hidden=false;
}
$('bAll').addEventListener('click',function(){if(view2d)set2d(false);goOverview()});

/* ---------- 2D 좌석표: 3D가 불편하거나 느린 기기를 위한 평면 보기 ---------- */
function upd2d(s){
  var b=btn2d[s.i];if(!b)return;
  b.className='st s'+s.st+(s.wheel&&s.st===0?' wh':'')+(s.i===current?' cur':'');
  b.disabled=s.st===1||s.st===3;b.setAttribute('aria-pressed',String(s.st===2));
}
function build2d(){
  var box=$('map2dIn');box.textContent='';btn2d=[];
  var W2=$('view3d').clientWidth,avail=Math.max(280,Math.min(980,W2-32));
  var k=Math.max(36,Math.min(46,(avail-28)/SPANW)),sw=Math.max(9,PITCH*k*0.86),rh=Math.max(16,sw*1.3);
  box.style.width=(SPANW*k+28)+'px';box.style.height=(44+ROWS*rh)+'px';
  var scr=document.createElement('div');scr.className='scr';scr.textContent='SCREEN';box.appendChild(scr);
  for(var r=0;r<ROWS;r++){var l=document.createElement('span');l.className='rl';l.textContent=LET[r];l.style.top=(44+r*rh+(sw-12)/2)+'px';box.appendChild(l)}
  seats.forEach(function(s){
    var b=document.createElement('button');b.type='button';
    b.style.left=(28+(s.x+SPANW/2)*k-sw/2)+'px';b.style.top=(44+s.r*rh)+'px';b.style.width=sw+'px';b.style.height=sw+'px';
    b.textContent=sw>=17?String(s.c+1):'';b.setAttribute('aria-label',name(s));
    b.addEventListener('click',function(){
      var prev=current;current=s.i;
      if(TOUR)renderPanel();else{stats.picks2d++;toggle(s.i)}
      if(prev>=0&&prev!==s.i)upd2d(seats[prev]);upd2d(s);var m2=mate(s);if(m2)upd2d(m2);
    });
    box.appendChild(b);btn2d[s.i]=b;upd2d(s);
  });
}
function set2d(on){
  view2d=on;$('map2d').hidden=!on;
  $('b2d').setAttribute('aria-pressed',String(on));$('b2d').textContent=on?'3D로 보기':'2D 좌석표';
  $('rowView').style.display=on?'':'none';$('bAll').style.display=on?'none':'';$('bLeft').parentNode.style.display=on?'none':'';
  if(on){if(mode==='seat'){mode='overview';tw=null}$('app').classList.remove('seatmode');build2d()}
  $('pEmpty').querySelector('p').textContent=on?(TOUR?'좌석을 누르면 좌석 정보가 나옵니다.':'좌석을 누르면 바로 선택됩니다.'):'좌석을 누르면 그 자리에서 보는 스크린으로 이동합니다.';
  renderPanel();
}
$('b2d').addEventListener('click',function(){set2d(!view2d)});
$('bView').addEventListener('click',function(){var c=current;set2d(false);if(c>=0)goSeat(c)});
$('bPick').addEventListener('click',function(){if(current>=0)toggle(current)});
function side(d){if(current<0)return;var n=nb(current,d);if(n)goSeat(n.i)}
$('bLeft').addEventListener('click',function(){side(-1)});
$('bRight').addEventListener('click',function(){side(1)});
var onKey=function(e){
  if(SITE.view!=='seats'||mode!=='seat'||view2d)return;
  if(e.key==='ArrowLeft'){side(-1);e.preventDefault()}
  else if(e.key==='ArrowRight'){side(1);e.preventDefault()}
  else if(e.key==='Escape')goOverview();
};
window.addEventListener('keydown',onKey);cleanup.push(function(){window.removeEventListener('keydown',onKey)});
$('bPay').addEventListener('click',function(){
  var m=mine();if(!m.length)return;
  var zones=m.map(function(s){return (s.r<ROWS/3?'앞':s.r<ROWS*2/3?'중간':'뒤')+'·'+(Math.abs(s.x)>SPANW*0.3?'측면':'가운데')});
  SITE.toPay({seats:m.map(name),count:m.length,total:m.reduce(function(a,s){return a+s.price},0),
    stats:{secs:Math.round((Date.now()-stats.t0)/1000),previews:stats.previews,picks2d:stats.picks2d,zones:zones}});
});
/* 사이트 쪽에서 부르는 창구: 남은 선점 시간, 결제 확정(좌석 시점 화면을 한 장 찍어 돌려준다) */
SITE.three={
  holdLeft:function(){return holdEnd?Math.max(0,holdEnd-Date.now()):0},
  confirm:function(){
    var m=mine(),shot='';if(!m.length)return null;
    try{
      eyeOf(m[0],camera.position);camera.lookAt(screenC);
      amb.intensity=0.09;hemi.intensity=0.12;key.intensity=0.23;sideL.intensity=sideR.intensity=0.14;
      renderer.render(scene,camera);shot=canvas.toDataURL('image/jpeg',0.82);
    }catch(e){shot=''}
    m.forEach(function(s){s.st=3;paint(s)});holdEnd=0;
    renderBar();renderPanel();
    return {shot:shot};
  },
  dispose:function(){
    dead=true;cleanup.forEach(function(f){try{f()}catch(e){}});
    try{renderer.dispose();renderer.forceContextLoss()}catch(e){}
  }
};
if(LIVE)SITE.three.book=function(){return call('POST','/bookings',{client:SITE.client})};
SITE.onSeats=function(){resize()};

/* 다른 사용자의 예매를 흉내 낸다 (실제 서버에서는 웹소켓으로 받는 부분) */
var simId=setInterval(function(){
  if(LIVE||document.hidden||SITE.view!=='seats')return;
  var free=seats.filter(function(s){return s.st===0&&s.i!==current&&!s.wheel&&!(mate(s)&&mate(s).i===current)});
  if(free.length<40)return;
  var s=free[Math.floor(Math.random()*free.length)];
  s.st=1;paint(s);var sm=mate(s);if(sm){sm.st=1;paint(sm)}
    toast('방금 '+name(s)+'이 예매됐어요');
},7000);
cleanup.push(function(){clearInterval(simId)});

/* ---------- 입력 ---------- */
var ray=new THREE.Raycaster(),ndc=new THREE.Vector2();
function pick(e){
  var b=canvas.getBoundingClientRect();
  ndc.set((e.clientX-b.left)/b.width*2-1,-((e.clientY-b.top)/b.height)*2+1);
  ray.setFromCamera(ndc,camera);
  var hit=ray.intersectObjects([fabric,hard,pads],false);
  if(!hit.length||hit[0].instanceId===undefined)return -1;
  return hit[0].object===pads?(wheels[hit[0].instanceId]?wheels[hit[0].instanceId].i:-1):hit[0].instanceId;
}
var ptrs={},nP=0,moved=0,pinch=0;
function pd(){var k=Object.keys(ptrs);if(k.length<2)return 0;var a=ptrs[k[0]],b=ptrs[k[1]];return Math.hypot(a.x-b.x,a.y-b.y)}
canvas.addEventListener('pointerdown',function(e){
  try{canvas.setPointerCapture(e.pointerId)}catch(_){}
  ptrs[e.pointerId]={x:e.clientX,y:e.clientY};nP=Object.keys(ptrs).length;
  if(nP===1)moved=0;pinch=pd();setHover(-1);
});
canvas.addEventListener('pointermove',function(e){
  var p=ptrs[e.pointerId];
  if(!p){if(e.pointerType==='mouse')hoverAt(e);return}
  var dx=e.clientX-p.x,dy=e.clientY-p.y;p.x=e.clientX;p.y=e.clientY;
  moved+=Math.abs(dx)+Math.abs(dy);
  if(tw)return;
  if(nP>=2){var d=pd();if(pinch&&mode==='overview'){orb.R=Math.min(ROOMD*2.8,Math.max(7,orb.R*pinch/d))}pinch=d;return}
  if(mode==='overview'){
    orb.theta-=dx*0.006;orb.phi=Math.min(1.48,Math.max(0.2,orb.phi-dy*0.005));
  }else{
    yawOff=Math.min(1.1,Math.max(-1.1,yawOff+dx*0.003));
    pitchOff=Math.min(0.5,Math.max(-0.6,pitchOff+dy*0.003));
  }
});
function up(e){
  var had=ptrs[e.pointerId];delete ptrs[e.pointerId];
  var was=nP;nP=Object.keys(ptrs).length;pinch=0;
  if(had&&was===1&&moved<7&&e.type==='pointerup'){
    var i=pick(e);
    if(i>=0)goSeat(i);
  }
}
canvas.addEventListener('pointerup',up);canvas.addEventListener('pointercancel',up);
canvas.addEventListener('wheel',function(e){
  e.preventDefault();
  if(mode==='overview'&&!tw)orb.R=Math.min(ROOMD*2.8,Math.max(7,orb.R*(e.deltaY>0?1.08:0.93)));
},{passive:false});
canvas.addEventListener('pointerleave',function(){setHover(-1)});
function setHover(i){
  if(i===hover)return;
  var old=hover;hover=i;
  if(old>=0)paint(seats[old]);
  if(i>=0)paint(seats[i]);
  canvas.classList.toggle('pick',i>=0);
  if(i<0)$('tip').style.display='none';
}
function hoverAt(e){
  var i=pick(e);setHover(i);
  if(i<0)return;
  var s=seats[i],tip=$('tip'),b=$('view3d').getBoundingClientRect();
  tip.textContent=name(s)+'  '+STN[s.st]+'  '+won(s.price);
  tip.style.display='block';
  var tx=e.clientX-b.left+14,ty=e.clientY-b.top+14;
  if(tx+tip.offsetWidth>b.width-8)tx=e.clientX-b.left-tip.offsetWidth-10;
  tip.style.left=tx+'px';tip.style.top=ty+'px';
}

/* ---------- 루프 ---------- */
function resize(){
  var w=$('view3d').clientWidth,h=$('view3d').clientHeight;
  if(!w||!h)return;
  renderer.setSize(w,h,false);camera.aspect=w/h;
  camera.fov=w<h?72:58;camera.updateProjectionMatrix();
  FITR=fitR();if(mode==='overview'&&!tw)orb.R=FITR;
}
var onResize=function(){resize();if(view2d)build2d()};
window.addEventListener('resize',onResize);cleanup.push(function(){window.removeEventListener('resize',onResize)});resize();
var frameNo=0,house=1;
function checkHold(){
  if(!holdEnd)return;
  var left=Math.max(0,holdEnd-Date.now()),sec=Math.ceil(left/1000);
  $('timer').textContent=Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0');
  if(left<=0){
    mine().forEach(function(s){s.st=0;paint(s)});
    renderBar();renderPanel();toast('선점 시간이 지나 좌석 선택이 풀렸어요');
    if(SITE.view==='pay')SITE.go('seats');
  }
}
function tick(now){
  if(dead)return;
  requestAnimationFrame(tick);
  if(SITE.view!=='seats'||view2d){checkHold();return} /* 다른 화면이나 2D 보기에서는 3D를 그리지 않는다 */
  if(tw){
    var k=Math.min(1,(now-tw.t0)/tw.d),e=k<0.5?4*k*k*k:1-Math.pow(-2*k+2,3)/2;
    camera.position.lerpVectors(tw.p0,tw.p1,e);look.lerpVectors(tw.l0,tw.l1,e);camera.lookAt(look);
    if(k>=1){var af=tw.after;tw=null;af&&af()}
  }else if(mode==='overview'){
    orbPos(camera.position);look.copy(T);camera.lookAt(look);
  }else if(current>=0){
    eyeOf(seats[current],camera.position);seatLook(seats[current],look);camera.lookAt(look);
  }
  if(!reduce||frameNo===0){if(frameNo%2===0)drawScreen(now);if(frameNo%8===0)sampleScreen()}
  var hT=mode==='seat'?0.17:1;house+=(hT-house)*0.05;
  amb.intensity=0.05+0.35*house;hemi.intensity=0.06+0.5*house;key.intensity=0.12+0.95*house;
  sideL.intensity=sideR.intensity=0.08+0.5*house;
  lampMat.color.setRGB(0.25+0.75*house,0.18+0.42*house,0.1+0.16*house);
  beamMat.opacity=0.06*(1-house);beamMat.color.setRGB(0.35+0.65*scCol.r,0.35+0.65*scCol.g,0.45+0.55*scCol.b);
  frameNo++;
  for(var q=0;q<3;q++)if(pins[q].visible){
    var ps=pins[q].userData.s;
    pins[q].position.set(ps.x,ps.fy+1.75+(reduce?0:0.09*Math.sin(now*0.004+q)),ps.z+0.2);
    pins[q].rotation.y=reduce?0:now*0.002;
  }
  checkHold();
  cutaway(camera.position);
  renderer.render(scene,camera);
}
renderPanel();renderBar();
requestAnimationFrame(tick);
}
