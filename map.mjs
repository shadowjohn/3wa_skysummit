import {wrapAz, rad} from './logic.mjs';
let viewMap, construction;
const base = 'https://3wa.tw/inc/javascript/easymap8/';
export function loadScript(src) {
  return new Promise((resolve,reject)=>{
    const s=document.createElement('script'); s.src=src; s.async=true; s.onload=resolve;
    s.onerror=()=>{s.remove();reject(new Error('載入失敗'));};
    document.head.append(s);
  });
}
export function destination(p, az, km) {
  const d=km/6371, a=az*rad, b=p.latitude*rad;
  const lat=Math.asin(Math.sin(b)*Math.cos(d)+Math.cos(b)*Math.sin(d)*Math.cos(a));
  const lon=p.longitude*rad+Math.atan2(Math.sin(a)*Math.sin(d)*Math.cos(b),Math.cos(d)-Math.sin(b)*Math.sin(lat));
  return [wrapAz(lon/rad+180)-180,lat/rad];
}
function features(p, az) {
  const start=[p.longitude,p.latitude];
  return {type:'FeatureCollection',features:[
    {type:'Feature',geometry:{type:'Point',coordinates:start},properties:{}},
    {type:'Feature',geometry:{type:'LineString',coordinates:[start,destination(p,az,2.8)]},properties:{}}
  ]};
}
export async function openMap(p, az) {
  if(!construction) construction=(async()=>{
    if(!window.Easymap) {
      const css=document.createElement('link'); css.rel='stylesheet';css.href=base+'easymap.css';document.head.append(css);
      await loadScript(base+'easymap.js');
    }
    const host=new window.Easymap('e8',{center:{longitude:p.longitude,latitude:p.latitude},zoom:11,style:{version:8,sources:{},layers:[{id:'background',type:'background',paint:{'background-color':'#292436'}}]}});
    await host.ready;
    const native=host.getNativeContext().maplibre.map;
    native.addSource('observer',{type:'geojson',data:features(p,az)});
    native.addLayer({id:'sight',type:'line',source:'observer',filter:['==','$type','LineString'],paint:{'line-color':'#e9a769','line-width':3}});
    native.addLayer({id:'location',type:'circle',source:'observer',filter:['==','$type','Point'],paint:{'circle-color':'#ffdfb2','circle-radius':6,'circle-stroke-width':2,'circle-stroke-color':'#15101c'}});
    return native;
  })().catch(err=>{construction=null;throw err;});
  viewMap=await construction;
  updateMap(p,az,true);
}
export function updateMap(p,az,recenter=false) {
  if(!viewMap) return;
  viewMap.getSource('observer').setData(features(p,az));
  if(recenter) {
    viewMap.resize();
    viewMap.jumpTo({center:[p.longitude,p.latitude]});
  }
}
