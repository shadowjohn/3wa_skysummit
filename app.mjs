import {POSE,DEMO_TIME,BODIES,initCatalog,coordinates,wrapAz,deltaAz,clamp,project,separation,deviceLook,phaseName,terminatorX,brightLimbAngle,moonGuide} from './logic.mjs';
import {looksVisible,horizonAt} from './terrain.mjs';
import {starPositions,PATTERNS} from './stars.mjs';
const $=id=>document.getElementById(id), A=globalThis.Astronomy;
const native=location.hostname==='appassets.androidplatform.net';
const netOrigin=native?'https://network.skysummit.local':location.origin;
const cvs=$('sky'),ctx=cvs.getContext('2d'),video=$('ar-video'),frame=$('network-frame');
const cover=$('welcome'), arrow=$('moon-guide');
let page='sky', port, foreground=true, videoAllowed=false, sensorEnabled=native;
let wantedCamera=native, videoPending=false, videoStream=null, cameraEpoch=0;
let gpsFix=null, autoGps=native, webGps=null, gpsState=native?'等待定位':'使用固定演示點';
let pos={...POSE}, time=new Date(), liveTime=true, sky=[],sun, view={az:0,alt:25}, selected='Moon';
let guide=false, guideMessage='', lastRaw=null, align=0, paintPending=false;
let profile=null, terrainCenter=null, terrainId=0, terrainBusy=false, terrainPending=null, terrainTimeout;
let frameReady=false, mapSent=0, mapCenter=false, mapLoaded=null, drag;
const zoneFmt=new Intl.DateTimeFormat('zh-TW',{timeZone:'Asia/Taipei',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const degree=(n,d=0)=>n.toFixed(d)+'°';
const say=s=>{if($('hint').textContent!==s)$('hint').textContent=s;};
const alive=()=>foreground&&!document.hidden;
const labelTerrain=s=>{$('terrain-state').textContent=s;};
const gpsWish=cmd=>port?.postMessage(cmd);
function solve(){
  sky=[...BODIES.map(([key,label,color])=>({key,label,color,...coordinates(A,key,time,pos)})),...starPositions(A,time,pos)];
  sun=coordinates(A,'Sun',time,pos);
  $('time').textContent=zoneFmt.format(time)+(liveTime?'':' · 演示');
  paintSoon();
}
function drawMoon(p,item,w,h,projection){
  const r=11;
  ctx.save();
  ctx.translate(p.x,p.y);
  ctx.rotate(brightLimbAngle(item,sun,projection,w,h));
  ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.fillStyle='#211e2b';ctx.fill();
  ctx.strokeStyle='#ffe6bd60';ctx.lineWidth=1;ctx.stroke();
  ctx.beginPath();ctx.arc(0,0,r,-Math.PI/2,Math.PI/2);
  for(let i=1;i<=40;i++){const y=r-2*r*i/40;ctx.lineTo(terminatorX(item.moonLight,y,r),y);}
  ctx.closePath();ctx.fillStyle=item.color;ctx.shadowColor=item.color;ctx.shadowBlur=11;ctx.fill();ctx.restore();
}
function draw(){
  paintPending=false;
  if(page!=='sky')return;
  const {width:w,height:h}=cvs.getBoundingClientRect();
  if(!w||!h||!sun)return;
  const scale=Math.min(devicePixelRatio||1,2), width=Math.round(w*scale), height=Math.round(h*scale);
  if(cvs.width!==width||cvs.height!==height){cvs.width=width;cvs.height=height;}
  ctx.setTransform(scale,0,0,scale,0,0);
  ctx.clearRect(0,0,w,h);
  const crop=(videoStream&&video.videoWidth&&video.videoHeight)
    ?Math.min(video.videoWidth,video.videoHeight)*Math.max(w/video.videoWidth,h/video.videoHeight):Math.min(w,h);
  const projection={...view,focal:crop/(2*Math.tan(29*Math.PI/180))};
  const isDay=sun.alt>-4, at=p=>project(p,projection,w,h);
  function trace(samples){
    ctx.beginPath();let open=false;
    for(const point of samples){
      const p=at(point);
      if(!p||Math.abs(p.x-w/2)>3*w||Math.abs(p.y-h/2)>3*h){open=false;continue;}
      if(open)ctx.lineTo(p.x,p.y);else ctx.moveTo(p.x,p.y);
      open=true;
    }
    ctx.stroke();
  }
  const samples=fn=>Array.from({length:181},(_,i)=>fn(view.az-90+i));
  ctx.lineWidth=1;ctx.strokeStyle='#cec4dc49';
  for(const alt of [-30,-15,15,30,45,60,75]) trace(samples(az=>({az,alt})));
  for(let az=0;az<360;az+=15)trace(Array.from({length:85},(_,i)=>({az,alt:-80+i*2})));
  ctx.lineWidth=2;ctx.strokeStyle=profile?'#ffbf8ed0':'#e7b2cf9e';
  trace(samples(az=>({az,alt:horizonAt(profile,az)})));
  ctx.font='12px "Segoe UI","Microsoft JhengHei",sans-serif';
  const visible=sky.filter(x=>x.alt>=0&&looksVisible(x.alt,x.az,profile));
  const points=new Map(visible.map(x=>[x.key,at(x)]));
  const onScreen=p=>p&&p.x>=8&&p.x<=w-8&&p.y>=32&&p.y<=h-28;
  const labels=[];
  function label(name,p,color){
    const len=ctx.measureText(name).width;
    const x=clamp(p.x+9,3,Math.max(3,w-len-4)),y=p.y-8;
    if(labels.some(l=>x<l.x+l.len+5&&x+len+5>l.x&&Math.abs(y-l.y)<15))return;
    labels.push({x,y,len});ctx.textAlign='left';ctx.lineWidth=3;ctx.strokeStyle='#130f22db';
    ctx.strokeText(name,x,y);ctx.fillStyle=color;ctx.fillText(name,x,y);
  }
  const nearest=visible.map(x=>[separation(x,view),x]).sort((a,b)=>a[0]-b[0])[0];
  const pick=guide?sky.find(x=>x.key==='Moon') : nearest&&nearest[0]<4?nearest[1]:sky.find(x=>x.key===selected);
  for(const [name,edges] of PATTERNS){
    let marker;
    ctx.beginPath();ctx.lineWidth=1.5;ctx.strokeStyle=isDay?'#c3bff270':'#bab2f4bd';
    for(const [a,b] of edges){
      const p=points.get(a),q=points.get(b);
      if(!p||!q||(!onScreen(p)&&!onScreen(q)))continue;
      ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y);marker=onScreen(p)?p:q;
    }
    ctx.stroke();
    if(marker)label(name,{x:marker.x,y:marker.y+28},'#ddd3ff');
  }
  for(const item of visible){
    const p=points.get(item.key);if(!onScreen(p))continue;
    if(item.key==='Moon')drawMoon(p,item,w,h,projection);
    else{
      ctx.globalAlpha=isDay&&item.key!=='Venus'?.64:1;
      ctx.fillStyle=item.color;ctx.shadowColor=item.color;ctx.shadowBlur=8;
      ctx.beginPath();ctx.arc(p.x,p.y,item.mag===undefined?3.2:clamp(3.1-item.mag*.45,1.2,4),0,Math.PI*2);ctx.fill();
      ctx.shadowBlur=0;ctx.globalAlpha=1;
    }
    if(item.mag===undefined||item.mag<1.36||item.key==='Polaris'||pick===item) label(item.label,p,'#fff3e9');
  }
  $('heading').textContent='方位 '+degree(wrapAz(view.az),1)+'　仰角 '+degree(view.alt,1);
  if(pick){
    const detail='方位 '+degree(pick.az,1)+' · 仰角 '+degree(pick.alt,1)
      +(pick.moonLight!==null?' · '+phaseName(A.MoonPhase(time))+' · 照亮 '+(pick.moonLight*100).toFixed(0)+'%':'')
      +(pick.alt<0?' · 在地平線下':!looksVisible(pick.alt,pick.az,profile)?' · 在地形輪廓下':'');
    if($('target-name').textContent!==pick.label)$('target-name').textContent=pick.label;
    if($('target-detail').textContent!==detail)$('target-detail').textContent=detail;
  }
  const moon=sky.find(x=>x.key==='Moon');
  if(!guide||!moon||moon.alt<0||!looksVisible(moon.alt,moon.az,profile)){
    arrow.hidden=true;
    if(guide){guide=false;say(moon?.alt<0?'月亮目前在地平線下。': '月亮目前在取樣的山稜後方。');}
    return;
  }
  const q=moonGuide(moon,projection,w,h);
  arrow.hidden=q.centered;
  if(q.centered){guide=false;say('已對準月亮附近。');}
  else{
    arrow.style.left=q.x+'px';arrow.style.top=q.y+'px';
    arrow.firstElementChild.style.transform='rotate('+q.rotation+'deg)';
    const msg=sensorEnabled?'循箭頭移動手機，讓月亮靠近中央。':'循箭頭拖曳天空，或啟用手機指向。';
    if(guideMessage!==msg||$('hint').textContent!==msg){guideMessage=msg;say(msg);}
  }
}
function paintSoon(){if(!paintPending){paintPending=true;requestAnimationFrame(draw);}}
function pointAtMoon(){
  const moon=sky.find(x=>x.key==='Moon');
  if(moon){view={az:moon.az,alt:clamp(moon.alt,-75,89),roll:0};paintSoon();}
}
function sensorMode(enable){
  sensorEnabled=enable;align=0;
  $('sensors').setAttribute('aria-pressed',String(enable));
  if(lastRaw&&enable)applyPose(lastRaw);
}
function acceptPose(q){
  if(!alive()||!Number.isFinite(q.az)||!Number.isFinite(q.alt))return;
  lastRaw=q;
  if(sensorEnabled)applyPose(q);
  if(page==='compass')updateCompass();
  if(page==='map')syncMap();
}
function applyPose(q){
  view={az:wrapAz(q.az+align),alt:clamp(q.alt,-89.8,89.8),roll:Number.isFinite(q.roll)?q.roll:0};
  paintSoon();
}
function onOrientation(e) {
  if(native||(!e.absolute&&!Number.isFinite(e.webkitCompassHeading)&&e.type!=='deviceorientationabsolute'))return;
  const alpha=!e.absolute&&Number.isFinite(e.webkitCompassHeading)?360-e.webkitCompassHeading:e.alpha;
  const q=deviceLook(alpha,e.beta,e.gamma);
  if(q)acceptPose({...q,top:wrapAz(-alpha),trueNorth:!!e.absolute});
}
async function enableSensor(){
  try{
    if(!native&&!window.DeviceOrientationEvent)throw Error();
    if(!native&&typeof DeviceOrientationEvent.requestPermission==='function'&&await DeviceOrientationEvent.requestPermission(true)!=='granted')throw Error();
    liveTime=true;time=new Date();$('demo').selectedIndex=0;setPosition();sensorMode(true);
    say(lastRaw?'手機指向中。':'等待手機方向；若無感測器，仍可拖曳。');
  }catch{say('無法讀取手機方向，仍可拖曳使用。');}
}
function updateCompass(){
  const a=lastRaw?.top;
  const available=Number.isFinite(a);
  $('compass-needle').hidden=!available;
  if(available)$('compass-needle').style.transform='rotate('+(-a)+'deg)';
  $('compass-value').textContent=available?degree(wrapAz(a),1)+' · '+['北','東北','東','東南','南','西南','西','西北'][Math.round(a/45)%8]:'請將手機放平';
  $('compass-source').textContent=available?(lastRaw.trueNorth?'真北修正':'磁北')+ (lastRaw.accuracy===0?' · 感測不穩，請遠離金屬':' · 避開金屬與磁場'):'等待方向感測器資料。';
}
function ensureFrame(){
  if(!frame.getAttribute('src')){
    frame.src=netOrigin+new URL('./network.html',location.href).pathname;
    setTimeout(()=>{if(!frameReady){labelTerrain('地形未取得 · 使用地平線');$('map-status').textContent='地圖元件尚未載入。';}},20000);
  }
}
function sendNet(data){if(frameReady)frame.contentWindow.postMessage(data,netOrigin);}
function syncMap(force=false){
  if(page!=='map'||(!force&&performance.now()-mapSent<170))return;
  ensureFrame();
  const p=gpsFix||POSE;
  const angle=lastRaw&&(Math.abs(lastRaw.alt)>65?lastRaw.top:lastRaw.az);
  $('map-position').textContent=gpsFix?'GPS '+gpsFix.latitude.toFixed(5)+', '+gpsFix.longitude.toFixed(5)+' · 精度約 '+Math.round(gpsFix.accuracy)+' m'+(Number.isFinite(angle)?' · 朝向 '+degree(angle):''):'尚無 GPS，地圖先顯示臺中示範點。';
  if(!frameReady)return;
  sendNet({type:'map',pos:{latitude:p.latitude,longitude:p.longitude},az:Number.isFinite(angle)?angle:null,recenter:mapCenter});
  mapSent=performance.now();mapCenter=false;
}
function requestTerrain(force=false){
  if(!alive())return;
  const p={latitude:+pos.latitude.toFixed(3),longitude:+pos.longitude.toFixed(3)};
  if(!force&&terrainCenter&&Math.hypot(terrainCenter.latitude-p.latitude,terrainCenter.longitude-p.longitude)<.0016)return;
  terrainCenter=p;terrainPending={type:'terrain',id:++terrainId,pos:p};profile=null;
  labelTerrain('地形取樣中…');$('terrain-credit').textContent='';paintSoon();
  ensureFrame();startTerrain();
}
function startTerrain(){
  if(!frameReady||!terrainPending||terrainBusy||!alive())return;
  const p=terrainPending;terrainPending=null;terrainBusy=true;activeTerrainId=p.id;
  sendNet(p);
  terrainTimeout=setTimeout(()=>endTerrain({id:p.id}),20000);
}
function endTerrain(data){
  clearTimeout(terrainTimeout);terrainBusy=false;
  if(data.id===terrainId){
    const valid=Array.isArray(data.angles)&&data.angles.length===72&&data.angles.every(a=>Number.isFinite(a)&&Math.abs(a)<=90);
    profile=valid?{angles:data.angles}:null;
    const source=data.source==='Cesium World Terrain'?'Cesium World Terrain':'國土測繪中心 20m DTM';
    labelTerrain(valid?source+' · 粗略山稜':'地形未取得 · 使用地平線');
    $('terrain-credit').textContent=valid?'地形來源：'+source+'（不含近處建物）':'';
    paintSoon();
  }
  startTerrain();
}
addEventListener('message',e=>{
  if(e.source!==frame.contentWindow||e.origin!==netOrigin)return;
  const d=e.data??{};
  if(d.type==='ready'){frameReady=true;startTerrain();syncMap(true);}
  if(d.type==='terrain-result'&&terrainBusy&&d.id===activeTerrainId)endTerrain(d);
  if(d.type==='map-result'){
    mapLoaded=!!d.ok;
    $('map-status').textContent=!mapLoaded?'E8 暫時無法載入，重開頁籤可再試。':'OSM 底圖 · '+gpsState;
  }
});
let activeTerrainId=0;
function setPosition(){
  const p=liveTime&&gpsFix?gpsFix:POSE;
  pos={...p};
  $('site').textContent=!liveTime?'臺中 · 固定演示點':gpsFix?'我的位置 · '+gpsState:'臺中示範點 · '+gpsState;
  solve();requestTerrain();
}
function acceptFix(d){
  if(!autoGps||!alive()||![d.latitude,d.longitude,d.accuracy].every(Number.isFinite))return;
  if(Math.abs(d.latitude)>90||Math.abs(d.longitude)>180)return;
  const first=!gpsFix;
  gpsFix={latitude:d.latitude,longitude:d.longitude,accuracy:d.accuracy,height:Number.isFinite(d.height)?d.height:0};
  gpsState='定位中';if(liveTime)setPosition();
  if(first)mapCenter=true;
  if(page==='map'&&mapLoaded)$('map-status').textContent='OSM 底圖 · '+gpsState;
  syncMap(true);
}
function updateGpsStatus(s){
  gpsState=s;
  if(s==='定位已關閉'||s==='未授權定位'){gpsFix=null;mapCenter=true;}
  if(liveTime)setPosition();
  if(page==='map'&&mapLoaded)$('map-status').textContent='OSM 底圖 · '+gpsState;
  syncMap(true);
}
function runWebGps(){
  if(webGps!==null||!alive()||!autoGps||!navigator.geolocation)return;
  webGps=navigator.geolocation.watchPosition(p=>acceptFix({...p.coords,latitude:p.coords.latitude,longitude:p.coords.longitude,height:p.coords.altitude,accuracy:p.coords.accuracy}),()=>{
    autoGps=false;navigator.geolocation.clearWatch(webGps);webGps=null;updateGpsStatus('未取得定位');
  },{enableHighAccuracy:true,maximumAge:5000,timeout:15000});
}
function stopVideo(){
  cameraEpoch++;
  videoStream?.getTracks().forEach(t=>t.stop());
  videoStream=null;video.srcObject=null;
  $('camera-toggle').setAttribute('aria-pressed','false');paintSoon();
}
function canVideo(){return native&&alive()&&page==='sky'&&liveTime&&!cover.open&&wantedCamera&&videoAllowed;}
async function syncVideo(){
  if(!canVideo()){
    if(videoStream||videoPending)stopVideo();
    if(native&&!liveTime)$('camera-state').textContent='月相演示 · 相機暫停';
    return;
  }
  if(videoStream||videoPending)return;
  if(!navigator.mediaDevices?.getUserMedia){$('camera-state').textContent='這個裝置不支援相機預覽。';return;}
  const epoch=cameraEpoch;
  videoPending=true;$('camera-state').textContent='啟動後置相機…';
  try{
    const stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{exact:'environment'},width:{ideal:1280},height:{ideal:720}}});
    if(epoch!==cameraEpoch||!canVideo()){stream.getTracks().forEach(t=>t.stop());return;}
    videoStream=stream;video.srcObject=stream;
    for(const track of stream.getTracks())track.addEventListener('ended',()=>{if(videoStream===stream){stopVideo();$('camera-state').textContent='相機已中斷，可按相機重試。';}});
    $('camera-toggle').setAttribute('aria-pressed','true');
    $('camera-state').textContent='後置相機 · 方位疊圖為近似';paintSoon();
  }catch{
    if(epoch===cameraEpoch){wantedCamera=false;$('camera-state').textContent='無法開啟後置相機，可按相機重試。';}
  }finally{videoPending=false;if(epoch!==cameraEpoch&&canVideo())syncVideo();}
}
function syncLife(){
  if(!alive()){
    stopVideo();lastRaw=null;
    if(webGps!==null){navigator.geolocation.clearWatch(webGps);webGps=null;}
    return;
  }
  syncVideo();if(!native)runWebGps();
  startTerrain();
}
function switchTab(next){
  page=next;
  for(const key of ['sky','map','compass']){
    $(key+'-page').hidden=key!==next;const b=$('tab-'+key);b.setAttribute('aria-pressed',String(key===next));
  }
  frame.classList.toggle('network-off',next!=='map');
  frame.tabIndex=next==='map'?0:-1;frame.setAttribute('aria-hidden',String(next!=='map'));
  if(next==='map'){mapCenter=true;syncMap(true);}
  if(next==='compass')updateCompass();
  syncLife();paintSoon();
}
for(const key of ['sky','map','compass'])$('tab-'+key).onclick=()=>switchTab(key);
$('recenter').onclick=()=>{mapCenter=true;syncMap(true);};
$('opacity').oninput=e=>{video.style.opacity=String(1-e.target.value/100);$('opacity-value').value=e.target.value+'%';};
$('camera-toggle').onclick=()=>{
  if(!native){$('camera-state').textContent='後置相機 AR 請使用 Android App。';return;}
  if(!liveTime){$('camera-state').textContent='回到現在即可使用相機。';return;}
  wantedCamera=!wantedCamera||!videoAllowed;
  if(wantedCamera){gpsWish('camera:on');syncVideo();}
  else{stopVideo();$('camera-state').textContent='相機已關閉';}
};
video.onloadedmetadata=paintSoon;
$('gps').onclick=()=>{
  if(native&&autoGps&&gpsFix){autoGps=false;gpsWish('gps:off');updateGpsStatus('定位已關閉');return;}
  autoGps=true;
  if(native)gpsWish('gps:on');else if(navigator.geolocation)runWebGps();else updateGpsStatus('瀏覽器不支援定位');
};
$('moon').onclick=()=>{
  selected='Moon';guide=true;
  arrow.classList.remove('pulse');void arrow.offsetWidth;arrow.classList.add('pulse');
  paintSoon();
};
$('demo').onchange=()=>{
  if(!$('demo').value)return;
  liveTime=false;time=new Date($('demo').value);guide=false;
  sensorMode(false);setPosition();pointAtMoon();syncVideo();say('月相演示不使用目前的位置與時間。');
};
$('now').onclick=()=>{liveTime=true;time=new Date();$('demo').selectedIndex=0;guide=false;setPosition();if(native)sensorMode(true);syncVideo();};
$('sensors').onclick=()=>{if(sensorEnabled){sensorMode(false);say('切回手動拖曳。');}else enableSensor();};
$('compass-enable').onclick=enableSensor;
$('align').onclick=()=>{
  const moon=sky.find(x=>x.key==='Moon');
  if(!liveTime||!gpsFix||!sensorEnabled||!lastRaw||!moon||!looksVisible(moon.alt,moon.az,profile)||moon.alt>75||Math.abs(moon.alt-lastRaw.alt)>12){
    say('請用目前時間與 GPS 定位，開啟手機指向，將相機對準看得到的月亮再校正。');return;
  }
  align=deltaAz(moon.az,lastRaw.az);applyPose(lastRaw);say('已校正觀星方位；指北針不套用月亮偏移。');
};
$('terrain').onclick=()=>requestTerrain(true);
$('cover-open').onclick=()=>{cover.showModal();syncVideo();};
$('cover-start').onclick=()=>cover.close();
cover.addEventListener('close',syncVideo);
cvs.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||sensorEnabled)return;
  drag={id:e.pointerId,x:e.clientX,y:e.clientY};cvs.setPointerCapture(e.pointerId);
});
cvs.addEventListener('pointermove',e=>{
  if(drag?.id!==e.pointerId)return;
  view.az=wrapAz(view.az-(e.clientX-drag.x)*.25);
  view.alt=clamp(view.alt+(e.clientY-drag.y)*.25,-88,89);
  drag={id:e.pointerId,x:e.clientX,y:e.clientY};paintSoon();
});
for(const name of ['pointerup','pointercancel','lostpointercapture'])cvs.addEventListener(name,e=>{if(drag?.id===e.pointerId)drag=null;});
addEventListener('deviceorientationabsolute',onOrientation);addEventListener('deviceorientation',onOrientation);
document.addEventListener('visibilitychange',syncLife);
addEventListener('message',e=>{
  if(!native||port||e.data!=='skysummit-native-v2'||e.ports.length!==1||e.source!==null)return;
  port=e.ports[0];
  port.onmessage=ev=>{
    let d;try{d=JSON.parse(ev.data);}catch{return;}
    if(d.type==='state'){
      foreground=d.foreground;videoAllowed=d.camera;
      if(!videoAllowed&&d.permissionAsked)$('camera-state').textContent='相機未授權，仍可看星圖。';
      if(!d.sensor){sensorMode(false);say('手機沒有方向感測器，可拖曳天空。');}
      syncLife();
    }else if(d.type==='position')acceptFix(d);
    else if(d.type==='gps-status')updateGpsStatus({off:'定位已關閉',denied:'未授權定位',waiting:'等待定位',disabled:'請開啟手機定位',stale:'GPS 訊號中斷'}[d.state]||'等待定位');
    else if(d.type==='pose')acceptPose(d);
  };
  gpsWish('startup');
});
new ResizeObserver(paintSoon).observe(cvs);
if(A){
  initCatalog(A);sensorMode(native);setPosition();
  if(!native)$('camera-state').textContent='後置相機 AR 請使用 Android App。';
  setInterval(()=>{if(liveTime&&alive()){time=new Date();solve();}},5000);
}else{say('找不到天文引擎，請先執行 npm ci 和 npm run build。');}
