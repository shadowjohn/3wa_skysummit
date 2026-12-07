import {destination,loadScript} from './map.mjs';
import {rad,wrapAz} from './logic.mjs';
const root='https://3wa.tw/inc/javascript/cesium/Cesium-1.141/Build/Cesium/';
let lib, cachedToken, cachedProvider;
async function getProvider(C,token){
  if(!cachedProvider||token!==cachedToken){
    cachedToken=token;
    cachedProvider=(async()=>{
      const resource=token?await C.IonResource.fromAssetId(1,{accessToken:token}):null;
      return {resource,provider:await C.CesiumTerrainProvider.fromUrl(resource||'https://3wa.tw/data/terrain20M/all_taiwan')};
    })().catch(e=>{cachedProvider=null;throw e;});
  }
  return cachedProvider;
}
async function library() {
  if(!lib) lib=(async()=>{window.CESIUM_BASE_URL=root;await loadScript(root+'Cesium.js');return window.Cesium;})()
    .catch(e=>{lib=null;throw e;});
  return lib;
}
export const STEP=5;
export function horizonAt(profile,az) {
  if(!profile) return 0;
  const bin=wrapAz(az)/STEP;
  const a=Math.floor(bin),f=bin-a;
  return profile.angles[a]*(1-f)+profile.angles[(a+1)%profile.angles.length]*f;
}
export function looksVisible(alt,az,profile) {return alt>=horizonAt(profile,az);}
export async function terrainProfile(position, token) {
  const C=await library();
  const {resource,provider}=await getProvider(C,token);
  const origin=C.Cartographic.fromDegrees(position.longitude,position.latitude);
  const distances=[.15,.35,.75,1.25,2,3.5,6,9,14,22,34,51,75];
  const points=[];
  for(let az=0;az<360;az+=STEP) for(const km of distances) {
    const [lo,la]=destination(position,az,km);
    points.push(C.Cartographic.fromDegrees(lo,la));
  }
  // One batched, bounded coarse sample, not one network call per device motion.
  const level=10;
  await C.sampleTerrain(provider,level,[origin,...points]);
  if(!Number.isFinite(origin.height) || points.some(p=>!Number.isFinite(p.height))) {
    throw new Error('地形覆蓋不完整');
  }
  origin.height+=1.65;
  const ort=C.Transforms.eastNorthUpToFixedFrame(C.Cartographic.toCartesian(origin));
  const inverse=C.Matrix4.inverseTransformation(ort,new C.Matrix4());
  const angles=[];
  for(let i=0;i<points.length;i+=distances.length) {
    const ray=points.slice(i,i+distances.length).map(p=>{
      const enu=C.Matrix4.multiplyByPoint(inverse,C.Cartographic.toCartesian(p),new C.Cartesian3());
      return Math.atan2(enu.z,Math.hypot(enu.x,enu.y))/rad;
    });
    angles.push(Math.max(...ray));
  }
  const credits=[...(resource?.credits??[]),...(provider.credit?[provider.credit]:[])];
  return {angles,height:origin.height,C,source:token?'Cesium World Terrain':'國土測繪中心 20m DTM',credits};
}
