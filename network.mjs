import {openMap,updateMap} from './map.mjs';
import {terrainProfile} from './terrain.mjs';
const native=location.hostname==='network.skysummit.local';
const parentOrigin=native?'https://appassets.androidplatform.net':location.origin;
const send=x=>parent.postMessage(x,parentOrigin);
let latest;
addEventListener('message',async e=>{
  if(e.source!==parent||e.origin!==parentOrigin)return;
  const {type,pos,az,id,recenter}=e.data??{};
  if(!['terrain','map'].includes(type)||!pos||!Number.isFinite(pos.latitude)||!Number.isFinite(pos.longitude))return;
  if(type==='terrain'){
    let token;
    if(!native)try{token=(await import('./config.local.mjs')).cesiumPublicToken;}catch{}
    try{
      const {angles,height,source}=await terrainProfile(pos,token);
      send({type:'terrain-result',id,angles,height,source});
    }catch{send({type:'terrain-result',id});}
  }else{
    latest={pos,az,recenter:!!recenter||!!latest?.recenter};
    try{
      await openMap(pos,az);
      if(!latest)return;
      const current=latest;latest=null;
      updateMap(current.pos,current.az,current.recenter);
      send({type:'map-result',ok:true});
    }catch{latest=null;send({type:'map-result',ok:false});}
  }
});
window.addEventListener('resize',()=>{ if(latest)updateMap(latest.pos,latest.az); });
send({type:'ready'});
