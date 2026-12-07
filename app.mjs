import {POSE,DEMO_TIME,BODIES,initCatalog,coordinates,wrapAz,deltaAz,clamp,project,separation,deviceLook,phaseName,terminatorX,brightLimbAngle} from './logic.mjs';
import {openMap,updateMap} from './map.mjs';
import {looksVisible,horizonAt,terrainProfile} from './terrain.mjs';
const $=id=>document.getElementById(id);
const A=globalThis.Astronomy;
const cvs=$('sky'), ctx=cvs.getContext('2d');
let pos={...POSE}, time=new Date(DEMO_TIME), liveTime=false, sky=[],sun, camera={az:72,alt:30}, selected='Moon';
let profile=null, loadIndex=0, sensor=false, lastRaw, align=0, paintPending=false;
let creditDisplay;
function showCredits(p){
  if(creditDisplay) { creditDisplay.destroy(); creditDisplay=null; }
  const container=document.getElementById('terrain-credit');
  container.replaceChildren();
  if(p?.credits?.length){
    const C=p.C;
    creditDisplay=new C.CreditDisplay(container,' · ');
    creditDisplay.beginFrame();
    for(const credit of p.credits)creditDisplay.addCreditToNextFrame(new C.Credit(credit.html,true));
    creditDisplay.endFrame();
    creditDisplay.update();
  }
}
const zoneFmt=new Intl.DateTimeFormat('zh-TW',{timeZone:'Asia/Taipei',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const degree=(n, d=0)=>n.toFixed(d)+'°';

function solve() {
  sky=BODIES.map(([key,label,color])=>({key,label,color,...coordinates(A,key,time,pos)}));
  sun=coordinates(A,'Sun',time,pos);
  $('time').textContent=zoneFmt.format(time)+(liveTime?'':' · 演示');
}
function markMoon(s) {
  selected='Moon';
  const moon=sky.find(x=>x.key==='Moon');
  if(!moon) return;
  stopSensor();
  camera={az:moon.az,alt:clamp(moon.alt,-75,89)};
  $('hint').textContent=s??(looksVisible(moon.alt,moon.az,profile)?'準星已移向月亮。':'月亮目前在地形或地平線以下，方位仍可查看。');
  paintSoon();
}
function drawMoon(p,item,w,h){
  const r=11;
  ctx.save();
  ctx.translate(p.x,p.y);
  ctx.rotate(brightLimbAngle(item,sun,camera,w,h));
  ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);
  ctx.fillStyle='#211e2b';ctx.fill();
  ctx.strokeStyle='#ffe6bd60';ctx.lineWidth=1;ctx.stroke();
  ctx.beginPath();ctx.arc(0,0,r,-Math.PI/2,Math.PI/2);
  for(let i=1;i<=40;i++){
    const y=r-2*r*i/40;
    ctx.lineTo(terminatorX(item.moonLight,y,r),y);
  }
  ctx.closePath();
  ctx.fillStyle=item.color;ctx.shadowColor=item.color;ctx.shadowBlur=11;
  ctx.fill();
  ctx.restore();
}

function draw() {
  paintPending=false;
  const {width:w,height:h}=cvs.getBoundingClientRect();
  if(w<=0||h<=0) return;
  const scale=Math.min(devicePixelRatio||1,2), width=Math.round(w*scale), height=Math.round(h*scale);
  if(cvs.width!==width||cvs.height!==height){cvs.width=width;cvs.height=height;}
  ctx.setTransform(scale,0,0,scale,0,0);
  const bg=ctx.createLinearGradient(0,0,0,h);
  bg.addColorStop(0,'#15152e');bg.addColorStop(.65,'#2e243e');bg.addColorStop(1,'#603a51');
  ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
  function trace(samples){
    ctx.beginPath();let open=false;
    for(const point of samples){
      const p=project(point,camera,w,h);
      if(!p||Math.abs(p.x-w/2)>3*w||Math.abs(p.y-h/2)>3*h){open=false;continue;}
      if(open)ctx.lineTo(p.x,p.y);else ctx.moveTo(p.x,p.y);
      open=true;
    }
    ctx.stroke();
  }
  const samples=fn=>Array.from({length:181},(_,i)=>fn(camera.az-90+i));
  ctx.lineWidth=1;ctx.strokeStyle='#83739148';
  for(const alt of [-30,-15,15,30,45,60,75]) trace(samples(az=>({az,alt})));
  for(let az=0;az<360;az+=15)trace(Array.from({length:85},(_,i)=>({az,alt:-80+i*2})));
  ctx.lineWidth=2;ctx.strokeStyle=profile?'#e7a876b0':'#ca9aaf70';
  trace(samples(az=>({az,alt:horizonAt(profile,az)})));
  ctx.font='12px "Segoe UI","Microsoft JhengHei",sans-serif';
  const visible=sky.filter(x=>looksVisible(x.alt,x.az,profile));
  for(const item of visible) {
    const p=project(item,camera,w,h);
    if(!p||p.x<8||p.x>w-8||p.y<28||p.y>h-18)continue;
    const isMoon=item.key==='Moon', size=isMoon?9:3.1;
    if(isMoon)drawMoon(p,item,w,h);
    else {
      ctx.fillStyle=item.color;ctx.shadowColor=item.color;ctx.shadowBlur=8;
      ctx.beginPath();ctx.arc(p.x,p.y,size,0,2*Math.PI);ctx.fill();ctx.shadowBlur=0;
    }
    ctx.textAlign=p.x>w-90?'right':'left';
    ctx.fillStyle='#fff3e9';ctx.fillText(item.label,p.x+(p.x>w-90?-14:14),p.y-11);
  }
  const nearest=visible.map(x=>[separation(x,camera),x]).sort((a,b)=>a[0]-b[0])[0];
  const pick=nearest&&nearest[0]<4?nearest[1]:sky.find(x=>x.key===selected);
  $('heading').textContent='方位 '+degree(wrapAz(camera.az),1)+'　仰角 '+degree(camera.alt,1);
  if(!pick) return;
  const name=pick.label;
  if($('target-name').textContent!==name) $('target-name').textContent=name;
  const detail='方位 '+degree(pick.az,1)+' · 仰角 '+degree(pick.alt,1)
    +(pick.moonLight!==null?' · '+phaseName(A.MoonPhase(time))+' · 照亮 '+(pick.moonLight*100).toFixed(0)+'%':'')
    +(!looksVisible(pick.alt,pick.az,profile)?(profile?' · 在地形輪廓下':' · 在地平線下'):'');
  if($('target-detail').textContent!==detail)$('target-detail').textContent=detail;
  updateMap(pos,camera.az);
}
function paintSoon(){if(!paintPending){paintPending=true;requestAnimationFrame(draw);}}
function stopSensor(){
  sensor=false;lastRaw=null;align=0;
  $('sensors').setAttribute('aria-pressed','false');
}
function onOrientation(e) {
  if(inAndroid)return;
  if(!sensor||(!e.absolute&&!Number.isFinite(e.webkitCompassHeading)&&e.type!=='deviceorientationabsolute'))return;
  const alpha=!e.absolute&&Number.isFinite(e.webkitCompassHeading)?360-e.webkitCompassHeading:e.alpha;
  const q=deviceLook(alpha,e.beta,e.gamma);
  if(!q)return;
  acceptPose(q);
}
function acceptPose(q){
  if(!lastRaw) $('hint').textContent='手機指向中。把背面朝向目標；方位可能受磁場影響，可對準已知月亮再校正。';
  lastRaw=q;
  camera={az:wrapAz(q.az+align),alt:clamp(q.alt,-88,89)};
  paintSoon();
}
let drag;
cvs.addEventListener('pointerdown',e=>{
  if(!e.isPrimary)return;
  stopSensor();drag={id:e.pointerId,x:e.clientX,y:e.clientY};
  cvs.setPointerCapture(e.pointerId);
});
cvs.addEventListener('pointermove',e=>{
  if(drag?.id!==e.pointerId)return;
  camera.az=wrapAz(camera.az-(e.clientX-drag.x)*.25);
  camera.alt=clamp(camera.alt+(e.clientY-drag.y)*.25,-88,89);
  drag={id:e.pointerId,x:e.clientX,y:e.clientY};paintSoon();
});
for(const event of ['pointerup','pointercancel','lostpointercapture']) cvs.addEventListener(event,e=>{if(drag?.id===e.pointerId)drag=null;});
$('moon').onclick=()=>markMoon();
$('demo').onchange=()=>{
  pos={...POSE};profile=null;++loadIndex;showCredits(null);time=new Date(document.getElementById("demo").value||DEMO_TIME);liveTime=false;
  $('site').textContent='臺中 · 固定測試點';$('terrain-state').textContent='尚未載入地形';
  solve();markMoon();updateMap(pos,camera.az,true);
};
$('now').onclick=()=>{liveTime=true;time=new Date();solve();markMoon();};
$('gps').onclick=()=>{
  if(!navigator.geolocation){$('hint').textContent='這個瀏覽器無法定位，請用 HTTPS 或保留固定測試點。';return;}
  $('hint').textContent='等待定位許可…';
  navigator.geolocation.getCurrentPosition(p=>{
    pos={latitude:p.coords.latitude,longitude:p.coords.longitude,height:Number.isFinite(p.coords.altitude)?p.coords.altitude:0};
    $('site').textContent='我的位置 · 本次使用';profile=null;++loadIndex;showCredits(null);
    $('terrain-state').textContent='尚未載入地形';
    liveTime=true;time=new Date();
    solve();markMoon('已用這次定位計算；位置不寫入儲存。');updateMap(pos,camera.az,true);
  },()=>{$('hint').textContent='沒有取得定位，固定測試點仍可使用。';},{timeout:8000,maximumAge:0});
};
$('sensors').onclick=async()=>{
  if(sensor){stopSensor();$('hint').textContent='已切回手動拖曳。';return;}
  if(inAndroid) {
    if(window.skyNativeRotationAvailable===false){document.getElementById("hint").textContent="裝置未提供指南針旋轉資料，可繼續拖曳。";return;}
    sensor=true;
    document.getElementById("sensors").setAttribute("aria-pressed","true");
    document.getElementById("hint").textContent="等待手機的方位資料…";
    setTimeout(()=>{if(sensor&&!lastRaw){stopSensor();document.getElementById("hint").textContent="未收到方位資料，可以手動拖曳。";}},2400);
    return;
  }
  if(!window.DeviceOrientationEvent){$('hint').textContent='沒有裝置方向資訊，可繼續手動拖曳。';return;}
  try {
    if(typeof DeviceOrientationEvent.requestPermission==='function' &&
      await DeviceOrientationEvent.requestPermission(true)!=='granted')throw Error('denied');
    sensor=true;$('sensors').setAttribute('aria-pressed','true');
    $('hint').textContent='等待手機的方位資料…';
    setTimeout(()=>{if(sensor&&!lastRaw){stopSensor();$('hint').textContent='未收到方位資料，可繼續手動拖曳。';}},2400);
  } catch { stopSensor();$('hint').textContent='沒有方向權限，可繼續手動拖曳。'; }
};
$('align').onclick=()=>{
  const moon=sky.find(x=>x.key==='Moon');
  if(!lastRaw||!moon||moon.alt<0||moon.alt>75||Math.abs(moon.alt-lastRaw.alt)>12){
    $('hint').textContent='請先開手機指向，將背面朝向看得到的月亮，再校正。';return;
  }
  align=deltaAz(moon.az,lastRaw.az);
  camera={az:moon.az,alt:lastRaw.alt};
  $('hint').textContent='已校正方位；仰角仍使用手機讀值。';paintSoon();
};
$('map-card').ontoggle=async()=>{
  if(!$('map-card').open) return;
  try {
    $('map-status').textContent='載入 E8…';
    await openMap(pos,camera.az);
    $('map-status').textContent='位置與視線已顯示（不含線上底圖）。';
  } catch {$('map-status').textContent='目前無法載入 E8。天空觀測仍可使用。';}
};
$('terrain').onclick=async()=>{
  const id=++loadIndex;
  const button=document.getElementById('terrain');button.disabled=true;
  showCredits(null);profile=null;paintSoon();
  $('terrain-state').textContent='正在取樣地形…';
  let token;
  try {token=(await import('./config.local.mjs')).cesiumPublicToken;} catch {}
  try {
    const data=await terrainProfile(pos,token);
    if(id!==loadIndex)return;
    profile=data;pos.height=profile.height;showCredits(data);solve();paintSoon();
    $('terrain-state').textContent=profile.source+' · 粗略山稜';
    $('hint').textContent='山稜已取樣。近處建物、雲霧及窄山頭不在這份判斷內。';
  } catch {
    if(id!==loadIndex)return;
    $('terrain-state').textContent='地形未取得 · 使用地平線';profile=null;paintSoon();
    $('hint').textContent='沒有取得地形，仍可看月亮與亮星的計算方位。';
  } finally {button.disabled=false;}
};
window.addEventListener('deviceorientationabsolute',onOrientation);
window.addEventListener('deviceorientation',onOrientation);
new ResizeObserver(paintSoon).observe(cvs);
if(A){
  initCatalog(A);solve();markMoon();
  setInterval(()=>{if(liveTime){time=new Date();solve();paintSoon();}},10000);
}else{
  $('hint').textContent='找不到天文引擎，請先完成 npm ci 和 npm run build。';
  for(const id of ['moon','demo','now','gps','sensors','align','terrain'])$(id).disabled=true;
}

// Native shell forwards only its local sensor angles. Web retains its browser sensor mode.
const inAndroid=location.hostname==='appassets.androidplatform.net';
const cover=$('welcome');
$('cover-open').onclick=()=>cover.showModal();
if(inAndroid) cover.showModal();
$('cover-start').onclick=()=>{cover.close();};
window.addEventListener('skysummit-pose',e=>{
  if(!inAndroid||!sensor||!Number.isFinite(e.detail?.az)||!Number.isFinite(e.detail?.alt))return;
  acceptPose(e.detail);
});
