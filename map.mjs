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
  const features=[{type:'Feature',geometry:{type:'Point',coordinates:start},properties:{}}];
  if(Number.isFinite(az)){
    const tip=destination(p,az,.11), base={longitude:tip[0],latitude:tip[1]};
    const left=destination(base,az+150,.031),right=destination(base,az-150,.031);
    features.push({type:'Feature',geometry:{type:'LineString',coordinates:[start,tip]},properties:{}});
    features.push({type:'Feature',geometry:{type:'Polygon',coordinates:[[tip,left,right,tip]]},properties:{}});
  }
  return {type:'FeatureCollection',features};
}
export async function openMap(p, az) {
  if(viewMap)return viewMap;
  if(!construction) construction=(async()=>{
    if(!window.Easymap) {
      const css=document.createElement('link'); css.rel='stylesheet';css.href=base+'easymap.css';document.head.append(css);
      await loadScript(base+'easymap.js');
    }
    const host=new window.Easymap('e8',{center:{longitude:p.longitude,latitude:p.latitude},zoom:16,style:{version:8,sources:{osm:{type:'raster',tiles:['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],tileSize:256,maxzoom:19,attribution:'© OpenStreetMap contributors'}},layers:[{id:'background',type:'background',paint:{'background-color':'#292436'}},{id:'osm',type:'raster',source:'osm'}]}});
    await host.ready;
    const native=host.getNativeContext().maplibre.map;
    native.addSource('observer',{type:'geojson',data:features(p,az)});
    native.addLayer({id:'sight-halo',type:'line',source:'observer',filter:['==','$type','LineString'],paint:{'line-color':'#fff','line-width':6}});
    native.addLayer({id:'sight',type:'line',source:'observer',filter:['==','$type','LineString'],paint:{'line-color':'#17559c','line-width':3}});
    native.addLayer({id:'arrow',type:'fill',source:'observer',filter:['==','$type','Polygon'],paint:{'fill-color':'#17559c','fill-outline-color':'#fff'}});
    native.addLayer({id:'location',type:'circle',source:'observer',filter:['==','$type','Point'],paint:{'circle-color':'#17559c','circle-radius':7,'circle-stroke-width':3,'circle-stroke-color':'#fff'}});
    viewMap=native;
    return native;
  })().catch(err=>{construction=null;document.getElementById('e8').replaceChildren();throw err;});
  return construction;
}
export function updateMap(p,az,recenter=false) {
  const source=viewMap?.getSource('observer');
  if(!source)return;
  source.setData(features(p,az));
  if(recenter) {
    viewMap.resize();
    viewMap.jumpTo({center:[p.longitude,p.latitude]});
  }
}
