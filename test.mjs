import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRequire} from 'node:module';
import {POSE,DEMO_TIME,coordinates,initCatalog,deviceLook,project,separation,deltaAz,phaseName,terminatorX,brightLimbAngle} from './logic.mjs';
import {horizonAt,looksVisible} from './terrain.mjs';
import {destination} from './map.mjs';
const A=createRequire(import.meta.url)('astronomy-engine');
initCatalog(A);
const close=(a,b,t=.001)=>assert.ok(Math.abs(a-b)<t, `${a} vs ${b}`);
test('固定台中演示時刻的月亮方位、仰角與照明比例',()=>{
 const m=coordinates(A,'Moon',new Date(DEMO_TIME),POSE);
 // JPL Horizons 301 / coord@399, 2026-12-24 12:00 UTC (airless az/el).
 close(m.az,72.276661,.1); close(m.alt,29.849192,.1); close(m.moonLight,0.9952986,.001);
 assert.ok(m.moonLight>.98 && m.moonLight<=1);
});
test('跨正北的角差、南北轉向與月亮置中',()=>{
 close(deltaAz(1,359),2);
 close(separation({az:359,alt:0},{az:1,alt:0}),2);
 assert.deepEqual(project({az:72,alt:30},{az:72,alt:30},400,300),{x:200,y:150});
 assert.equal(project({az:180,alt:0},{az:0,alt:0},400,300),null);
});
test('手機背面射線：朝北、朝東、平放往下和 null',()=>{
 close(deviceLook(0,90,0).az,0);
 close(deviceLook(270,90,0).az,90);
 close(deviceLook(0,0,0).alt,-90);
 assert.equal(deviceLook(null,90,0),null);
});
test('地形角插值跨正北，遮住在稜線下的天體',()=>{
 const angles=Array(72).fill(5);angles[71]=15;
 const p={angles};
 close(horizonAt(p,357.5),10);
 assert.equal(looksVisible(9,357.5,p),false);
 assert.equal(looksVisible(11,357.5,p),true);
 assert.equal(looksVisible(-1,10,null),false);
});
test('E8 地圖視線朝東時經度增加',()=>{
 const [lon,lat]=destination(POSE,90,2.8);
 assert.ok(lon>POSE.longitude);close(lat,POSE.latitude,.001);
});

test('月面亮區隨月相改變，亮側朝向太陽',()=>{
 assert.equal(phaseName(36),'眉月');
 assert.equal(phaseName(93),'上弦月');
 assert.equal(phaseName(186),'滿月');
 close(terminatorX(0,0),1);
 close(terminatorX(.5,0),0);
 close(terminatorX(1,0),-1);
 const sight={az:0,alt:40};
 close(brightLimbAngle(sight,{az:90,alt:0},sight,400,300),0);
 close(Math.abs(brightLimbAngle(sight,{az:270,alt:0},sight,400,300)),Math.PI);
});
