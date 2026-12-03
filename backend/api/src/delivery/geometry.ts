export type DeliveryPosition=[number,number];
export type DeliveryPolygon={type:"Polygon";coordinates:DeliveryPosition[][]}|{type:"MultiPolygon";coordinates:DeliveryPosition[][][]};
const EPS=1e-10;
const orient=(a:DeliveryPosition,b:DeliveryPosition,c:DeliveryPosition)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
const onSegment=(a:DeliveryPosition,b:DeliveryPosition,p:DeliveryPosition)=>Math.abs(orient(a,b,p))<=EPS&&
 p[0]>=Math.min(a[0],b[0])-EPS&&p[0]<=Math.max(a[0],b[0])+EPS&&p[1]>=Math.min(a[1],b[1])-EPS&&p[1]<=Math.max(a[1],b[1])+EPS;
function segmentsIntersect(a:DeliveryPosition,b:DeliveryPosition,c:DeliveryPosition,d:DeliveryPosition){
 const o1=orient(a,b,c),o2=orient(a,b,d),o3=orient(c,d,a),o4=orient(c,d,b);
 if(((o1>EPS&&o2< -EPS)||(o1< -EPS&&o2>EPS))&&((o3>EPS&&o4< -EPS)||(o3< -EPS&&o4>EPS)))return true;
 return onSegment(a,b,c)||onSegment(a,b,d)||onSegment(c,d,a)||onSegment(c,d,b);
}
function ringSelfIntersects(ring:DeliveryPosition[]){
 const edges=ring.length-1;
 for(let i=0;i<edges;i++)for(let j=i+1;j<edges;j++){
  if(j===i+1||(i===0&&j===edges-1))continue;
  if(segmentsIntersect(ring[i],ring[i+1],ring[j],ring[j+1]))return true;
 }
 return false;
}
function signedArea(ring:DeliveryPosition[]){
 let area=0;for(let i=0;i<ring.length-1;i++)area+=ring[i][0]*ring[i+1][1]-ring[i+1][0]*ring[i][1];return area/2;
}
function pointInRing(point:DeliveryPosition,ring:DeliveryPosition[]){
 let inside=false;
 for(let i=0,j=ring.length-1;i<ring.length;j=i++){
  const a=ring[i],b=ring[j];
  if(onSegment(a,b,point))return true;
  if(((a[1]>point[1])!==(b[1]>point[1]))&&point[0]<(b[0]-a[0])*(point[1]-a[1])/(b[1]-a[1]||Number.EPSILON)+a[0])inside=!inside;
 }
 return inside;
}
function ringsIntersect(a:DeliveryPosition[],b:DeliveryPosition[]){
 for(let i=0;i<a.length-1;i++)for(let j=0;j<b.length-1;j++)if(segmentsIntersect(a[i],a[i+1],b[j],b[j+1]))return true;
 return false;
}
function validatePolygonRings(rings:unknown):string|null{
 if(!Array.isArray(rings)||rings.length<1)return "DELIVERY_POLYGON_REQUIRES_OUTER_RING";
 for(let r=0;r<rings.length;r++){
  const ring=rings[r];
  if(!Array.isArray(ring)||ring.length<4)return "DELIVERY_POLYGON_RING_TOO_SHORT";
  for(const p of ring){
   if(!Array.isArray(p)||p.length!==2||!Number.isFinite(p[0])||!Number.isFinite(p[1])||p[0]<-180||p[0]>180||p[1]<-90||p[1]>90)
    return "DELIVERY_POLYGON_COORDINATE_INVALID";
  }
  const first=ring[0],last=ring[ring.length-1];
  if(Math.abs(first[0]-last[0])>EPS||Math.abs(first[1]-last[1])>EPS)return "DELIVERY_POLYGON_RING_NOT_CLOSED";
  if(Math.abs(signedArea(ring))<=EPS)return "DELIVERY_POLYGON_RING_AREA_ZERO";
  if(ringSelfIntersects(ring))return "DELIVERY_POLYGON_RING_SELF_INTERSECTION";
 }
 const outer=rings[0] as DeliveryPosition[];
 for(let i=1;i<rings.length;i++){
  const hole=rings[i] as DeliveryPosition[];
  if(ringsIntersect(outer,hole)||!pointInRing(hole[0],outer))return "DELIVERY_POLYGON_HOLE_OUTSIDE_OUTER_RING";
  for(let j=1;j<i;j++){
   const prior=rings[j] as DeliveryPosition[];
   if(ringsIntersect(prior,hole)||pointInRing(hole[0],prior)||pointInRing(prior[0],hole))return "DELIVERY_POLYGON_HOLES_OVERLAP";
  }
 }
 return null;
}
export function validateDeliveryPolygonGeometry(value:any):string|null{
 if(!value||typeof value!=="object")return "DELIVERY_POLYGON_GEOMETRY_INVALID";
 if(value.type==="Polygon")return validatePolygonRings(value.coordinates);
 if(value.type!=="MultiPolygon"||!Array.isArray(value.coordinates)||value.coordinates.length<1)return "DELIVERY_POLYGON_TYPE_UNSUPPORTED";
 for(const polygon of value.coordinates){const error=validatePolygonRings(polygon);if(error)return error;}
 for(let i=0;i<value.coordinates.length;i++)for(let j=i+1;j<value.coordinates.length;j++){
  const a=value.coordinates[i][0] as DeliveryPosition[],b=value.coordinates[j][0] as DeliveryPosition[];
  if(ringsIntersect(a,b)||pointInRing(a[0],b)||pointInRing(b[0],a))return "DELIVERY_MULTIPOLYGON_PARTS_OVERLAP";
 }
 return null;
}
function polygonContains(point:DeliveryPosition,rings:DeliveryPosition[][]){
 return pointInRing(point,rings[0])&&!rings.slice(1).some(hole=>pointInRing(point,hole));
}
export function pointInDeliveryPolygon(longitude:number,latitude:number,geometry:any):boolean{
 const point:DeliveryPosition=[longitude,latitude];
 if(geometry?.type==="Polygon"&&Array.isArray(geometry.coordinates))return polygonContains(point,geometry.coordinates);
 if(geometry?.type==="MultiPolygon"&&Array.isArray(geometry.coordinates))return geometry.coordinates.some((rings:DeliveryPosition[][])=>polygonContains(point,rings));
 return false;
}
