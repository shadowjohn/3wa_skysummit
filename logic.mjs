export const rad = Math.PI / 180;
export const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
export const wrapAz = x => ((x % 360) + 360) % 360;
export const deltaAz = (a, b) => wrapAz(a - b + 180) - 180;

export const POSE = { latitude: 24.143, longitude: 120.674, height: 90 };
export const DEMO_TIME = '2026-12-24T12:00:00Z';
export const BODIES = [
  ['Moon', '月亮', '#ffdcaa'],
  ['Venus', '金星', '#fff2c9'],
  ['Mercury', '水星', '#dbcfba'],
  ['Jupiter', '木星', '#f5e1c8'],
  ['Mars', '火星', '#f1a991'],
  ['Saturn', '土星', '#e7dbe0'],
  ['Star1', '天狼星', '#d9e5ff'],
];
export function initCatalog(A) {
  // J2000. SIMBAD Sirius identifier * alf CMa; 6:45:08.917, −16:42:58.02, ≈8.6 light years.
  A.DefineStar(A.Body.Star1, 6 + 45/60 + 8.917/3600, -(16 + 42/60 + 58.02/3600), 8.6);
}
export function coordinates(A, body, time, position) {
  const origin = new A.Observer(position.latitude, position.longitude, position.height);
  const eq = A.Equator(A.Body[body], time, origin, true, true);
  const p = A.Horizon(time, origin, eq.ra, eq.dec, 'normal');
  return { az: p.azimuth, alt: p.altitude, moonLight: body === 'Moon' ? A.Illumination(A.Body.Moon, time).phase_fraction : null };
}

// ENU directions, with azimuth increasing clockwise from true north. Camera forward is
// the phone's back-facing viewing direction, not the top edge of a phone lying flat.
export function direction(az, alt) {
  const a = az * rad, h = alt * rad;
  return [Math.sin(a)*Math.cos(h), Math.cos(a)*Math.cos(h), Math.sin(h)];
}
const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
export function separation(a, b) { return Math.acos(clamp(dot(direction(a.az,a.alt), direction(b.az,b.alt)), -1, 1))/rad; }
export function project(target, view, width, height) {
  const az = view.az*rad, alt = view.alt*rad;
  const forward = direction(view.az,view.alt);
  const right = [Math.cos(az), -Math.sin(az), 0];
  const up = [-Math.sin(az)*Math.sin(alt), -Math.cos(az)*Math.sin(alt), Math.cos(alt)];
  const vector = direction(target.az,target.alt), z = dot(vector,forward);
  if(z <= 0) return null;
  const focal = view.focal || Math.min(width,height) / (2*Math.tan(29*rad));
  const x=focal*dot(vector,right)/z,y=-focal*dot(vector,up)/z;
  const r=(view.roll||0)*rad, c=Math.cos(r), s=Math.sin(r);
  return {x:width/2+x*c-y*s,y:height/2+x*s+y*c};
}
export function deviceLook(alpha, beta, gamma) {
  if (![alpha,beta,gamma].every(Number.isFinite)) return null;
  const a=alpha*rad, b=beta*rad, g=gamma*rad;
  // W3C intrinsic Z-X'-Y'' applied to the back-camera ray (0, 0, -1).
  const e=-(Math.cos(a)*Math.sin(g) + Math.sin(a)*Math.sin(b)*Math.cos(g));
  const n=-(Math.sin(a)*Math.sin(g) - Math.cos(a)*Math.sin(b)*Math.cos(g));
  const u=-Math.cos(b)*Math.cos(g);
  return { az:wrapAz(Math.atan2(e,n)/rad),alt:Math.asin(clamp(u,-1,1))/rad };
}

export function phaseName(deg){
  const p=wrapAz(deg), d=10;
  if(p<=d||p>=360-d)return '新月';
  if(p<90-d)return '眉月';
  if(p<=90+d)return '上弦月';
  if(p<180-d)return '盈凸月';
  if(p<=180+d)return '滿月';
  if(p<270-d)return '虧凸月';
  if(p<=270+d)return '下弦月';
  return '殘月';
}
export function terminatorX(fraction, y, radius=1) {
  return (1-2*clamp(fraction,0,1))*Math.sqrt(Math.max(0,radius*radius-y*y));
}
export function brightLimbAngle(moon,sun,view,w,h) {
  const m=direction(moon.az,moon.alt), s=direction(sun.az,sun.alt);
  const a=dot(m,s), t=s.map((v,i)=>v-a*m[i]);
  const length=Math.hypot(...t);
  if(length<1e-8) return 0;
  const v=m.map((x,i)=>x+.005*t[i]/length);
  const q={az:wrapAz(Math.atan2(v[0],v[1])/rad),alt:Math.atan2(v[2],Math.hypot(v[0],v[1]))/rad};
  const p=project(moon,view,w,h), q2=project(q,view,w,h);
  return p&&q2?Math.atan2(q2.y-p.y,q2.x-p.x):0;
}

export function moonGuide(target,view,w,h) {
  if(separation(target,view)<3)return {centered:true};
  const p=project(target,view,w,h);
  let dx=p?.x-w/2,dy=p?.y-h/2;
  if(!p){
    const da=deltaAz(target.az,view.az),de=target.alt-view.alt,r=(view.roll||0)*rad;
    dx=da*Math.cos(r)+de*Math.sin(r);dy=da*Math.sin(r)-de*Math.cos(r);
  }
  const r=Math.max(1,Math.hypot(dx,dy));
  const limit=Math.min((w/2-26)/Math.max(.001,Math.abs(dx)),(h/2-48)/Math.max(.001,Math.abs(dy)));
  const k=Math.max(0,Math.min(limit,Math.max(.76,48/r)));
  return {centered:false,x:w/2+dx*k,y:h/2+dy*k,rotation:Math.atan2(dx,-dy)/rad};
}
