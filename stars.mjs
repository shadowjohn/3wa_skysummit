
export const STARS = [
  // HIP identifiers; rounded Hipparcos J2000 RA (degrees) and declination.
  ['Polaris','北極星',11767,37.9546,89.2641,1.98],
  ['Dubhe','天樞',54061,165.932,61.751,1.79],
  ['Merak','天璇',53910,165.460,56.382,2.37],
  ['Phecda','天璣',58001,178.458,53.695,2.44],
  ['Megrez','天權',59774,183.856,57.033,3.31],
  ['Alioth','玉衡',62956,193.507,55.960,1.77],
  ['Mizar','開陽',65378,200.981,54.925,2.23],
  ['Alkaid','搖光',67301,206.885,49.313,1.86],
  ['Acrux','十字架二',60718,186.650,-63.099,0.77],
  ['Mimosa','十字架三',62434,191.930,-59.689,1.25],
  ['Gacrux','十字架一',61084,187.791,-57.113,1.63],
  ['Imai','十字架四',59747,183.787,-58.749,2.79],
  ['Canopus','老人星',30438,95.988,-52.696,-0.74],
  ['Arcturus','大角星',69673,213.915,19.182,-0.05],
  ['Vega','織女星',91262,279.235,38.784,0.03],
  ['Altair','牛郎星',97649,297.696,8.868,0.77],
  ['Capella','五車二',24608,79.172,45.998,0.08],
  ['Rigel','參宿七',24436,78.634,-8.202,0.13],
  ['Betelgeuse','參宿四',27989,88.793,7.407,0.42],
  ['Procyon','南河三',37279,114.825,5.225,0.34],
  ['Aldebaran','畢宿五',21421,68.980,16.509,0.86],
  ['Antares','心宿二',80763,247.352,-26.432,1.06],
  ['Spica','角宿一',65474,201.298,-11.161,0.97],
  ['Deneb','天津四',102098,310.358,45.280,1.25],
  ['Regulus','軒轅十四',49669,152.093,11.967,1.35],
  ['Pollux','北河三',37826,116.329,28.026,1.14],
  ['Castor','北河二',36850,113.650,31.888,1.58],
  ['Fomalhaut','北落師門',113368,344.413,-29.622,1.16],
  ['Alnitak','參宿一',26727,85.190,-1.943,1.74],
  ['Alnilam','參宿二',26311,84.053,-1.202,1.69],
  ['Mintaka','參宿三',25930,83.002,-0.299,2.23],
];
export const PATTERNS=[
  ['北斗七星',[['Dubhe','Merak'],['Merak','Phecda'],['Phecda','Megrez'],['Megrez','Dubhe'],['Megrez','Alioth'],['Alioth','Mizar'],['Mizar','Alkaid']]],
  ['南十字星',[['Acrux','Gacrux'],['Mimosa','Imai']]],
  ['獵戶腰帶',[['Alnitak','Alnilam'],['Alnilam','Mintaka']]],
];
export function starPositions(A,time,pos) {
  const t=A.MakeTime(time), rotation=A.Rotation_EQJ_EQD(t);
  const observer=new A.Observer(pos.latitude,pos.longitude,pos.height);
  return STARS.map(([key,label,,ra,dec,mag])=>{
    const d=dec*Math.PI/180, a=ra*Math.PI/180;
    const eq=A.EquatorFromVector(A.RotateVector(rotation,new A.Vector(Math.cos(d)*Math.cos(a),Math.cos(d)*Math.sin(a),Math.sin(d),t)));
    const h=A.Horizon(t,observer,eq.ra,eq.dec,'normal');
    return {key,label,az:h.azimuth,alt:h.altitude,mag,color:'#d9e5ff',moonLight:null};
  });
}