import React,{useEffect,useRef,useState}from"react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

type Position=[number,number];
type Geometry={type:"Polygon"|"MultiPolygon";coordinates:any};
type Props={value:Geometry|null;onChange:(value:Geometry|null)=>void;disabled?:boolean};
const cloneParts=(value:Geometry|null):Position[][][]=>{
 if(value?.type==="MultiPolygon")return value.coordinates.map((part:any)=>part.map((ring:any)=>ring.map((p:any)=>[Number(p[0]),Number(p[1])] as Position)));
 if(value?.type==="Polygon")return [value.coordinates.map((ring:any)=>ring.map((p:any)=>[Number(p[0]),Number(p[1])] as Position))];
 return [[[]]];
};
const toGeometry=(parts:Position[][][]):Geometry|null=>{
 const nonEmpty=parts.map(part=>part.filter(ring=>ring.length>0)).filter(part=>part.length>0);
 if(!nonEmpty.length)return null;
 return nonEmpty.length===1?{type:"Polygon",coordinates:nonEmpty[0]}:{type:"MultiPolygon",coordinates:nonEmpty};
};
export default function DeliveryZoneMapEditor({value,onChange,disabled=false}:Props){
 const mapElement=useRef<HTMLDivElement|null>(null),mapRef=useRef<L.Map|null>(null),layersRef=useRef<L.LayerGroup|null>(null);
 const partsRef=useRef<Position[][][]>(cloneParts(value)),onChangeRef=useRef(onChange),commitRef=useRef<(next:Position[][][])=>void>(()=>{}),activePartRef=useRef(0),activeRingRef=useRef(0),disabledRef=useRef(disabled);
 const[parts,setParts]=useState<Position[][][]>(cloneParts(value)),[activePart,setActivePart]=useState(0),[activeRing,setActiveRing]=useState(0);
 useEffect(()=>{onChangeRef.current=onChange;},[onChange]);
 const valueSignature=JSON.stringify(value);
 useEffect(()=>{const next=cloneParts(value);partsRef.current=next;setParts(next);setActivePart(0);setActiveRing(0);},[valueSignature]);
 const commit=(next:Position[][][])=>{partsRef.current=next;setParts(next);onChangeRef.current(toGeometry(next));};
 useEffect(()=>{commitRef.current=commit;activePartRef.current=activePart;activeRingRef.current=activeRing;disabledRef.current=disabled;},[onChange,activePart,activeRing,disabled]);
 useEffect(()=>{
  if(!mapElement.current||mapRef.current)return;
  const map=L.map(mapElement.current,{center:[20.5937,78.9629],zoom:5,scrollWheelZoom:true});
  const tileUrl=import.meta.env.VITE_DELIVERY_MAP_TILE_URL||"https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
  L.tileLayer(tileUrl,{maxZoom:19,attribution:"&copy; OpenStreetMap contributors"}).addTo(map);
  const layers=L.layerGroup().addTo(map);mapRef.current=map;layersRef.current=layers;
  map.on("click",(event:L.LeafletMouseEvent)=>{
   if(disabledRef.current)return;
   const partIndex=activePartRef.current,ringIndex=activeRingRef.current;
   const next=partsRef.current.map(part=>part.map(ring=>ring.map(point=>[...point] as Position)));
   while(next.length<=partIndex)next.push([[]]);
   while(next[partIndex].length<=ringIndex)next[partIndex].push([]);
   const ring=next[partIndex][ringIndex];
   if(ring.length>=4&&ring[0][0]===ring[ring.length-1][0]&&ring[0][1]===ring[ring.length-1][1])return;
   ring.push([Number(event.latlng.lng.toFixed(7)),Number(event.latlng.lat.toFixed(7))]);
   commitRef.current(next);
  });
  return()=>{map.remove();mapRef.current=null;layersRef.current=null;};
 },[]);
 useEffect(()=>{
  const map=mapRef.current,layers=layersRef.current;if(!map||!layers)return;
  layers.clearLayers();
  const all:Position[]=[];
  parts.forEach((part,partIndex)=>{
   part.forEach((ring,ringIndex)=>{
    if(!ring.length)return;
    ring.forEach(p=>all.push(p));
    const latLngs=ring.map(p=>[p[1],p[0]] as [number,number]);
    if(ring.length>=4&&ring[0][0]===ring[ring.length-1][0]&&ring[0][1]===ring[ring.length-1][1]){
     if(ringIndex===0)L.polygon(latLngs,{color:partIndex===activePart?"#2563eb":"#64748b",weight:2,fillOpacity:0.12}).addTo(layers);
     else L.polyline(latLngs,{color:"#d97706",weight:2,dashArray:"5 4"}).addTo(layers);
    }else L.polyline(latLngs,{color:partIndex===activePart?"#2563eb":"#64748b",weight:2,dashArray:"5 4"}).addTo(layers);
    ring.forEach((p,index)=>L.circleMarker([p[1],p[0]],{radius:4,color:partIndex===activePart&&ringIndex===activeRing?"#1d4ed8":"#475569",fillOpacity:1}).bindTooltip(`Area ${partIndex+1}, ring ${ringIndex+1}, point ${index+1}`).addTo(layers));
   });
  });
  if(all.length){const bounds=L.latLngBounds(all.map(p=>[p[1],p[0]] as [number,number]));if(bounds.isValid()&&map.getZoom()<7)map.fitBounds(bounds.pad(0.2));}
 },[parts,activePart,activeRing]);
 function updateCurrent(mutator:(ring:Position[])=>Position[]){
  const next=parts.map(part=>part.map(ring=>ring.map(p=>[...p] as Position)));
  while(next.length<=activePart)next.push([[]]);while(next[activePart].length<=activeRing)next[activePart].push([]);
  next[activePart][activeRing]=mutator(next[activePart][activeRing]);commit(next);
 }
 function closeRing(){updateCurrent(ring=>{if(ring.length<3)throw new Error("Add at least three vertices before closing a ring.");const first=ring[0],last=ring[ring.length-1];return last[0]===first[0]&&last[1]===first[1]?ring:[...ring,[...first] as Position];});}
 function addHole(){const outer=parts[activePart]?.[0]??[];if(outer.length<4||outer[0][0]!==outer[outer.length-1][0]||outer[0][1]!==outer[outer.length-1][1])return;const next=parts.map(part=>part.map(r=>r.map(p=>[...p] as Position)));next[activePart].push([]);setActiveRing(next[activePart].length-1);commit(next);}
 function addArea(){const next=parts.map(part=>part.map(r=>r.map(p=>[...p] as Position)));next.push([[]]);setActivePart(next.length-1);setActiveRing(0);commit(next);}
 function undo(){updateCurrent(ring=>{const next=[...ring];if(next.length>1&&next[0][0]===next[next.length-1][0]&&next[0][1]===next[next.length-1][1])next.pop();next.pop();return next;});}
 function clear(){commit([[[]]]);setActivePart(0);setActiveRing(0);}
 return <section className="delivery-zone-map-editor">
  <div className="delivery-zone-map-toolbar">
   <label>Area<select disabled={disabled||parts.length===0} value={activePart} onChange={e=>{setActivePart(Number(e.target.value));setActiveRing(0);}}>{parts.map((_,i)=><option key={i} value={i}>Area {i+1}</option>)}</select></label>
   <label>Ring<select disabled={disabled||!parts[activePart]?.length} value={activeRing} onChange={e=>setActiveRing(Number(e.target.value))}>{(parts[activePart]??[[]]).map((_,i)=><option key={i} value={i}>{i===0?"Outer boundary":`Hole ${i}`}</option>)}</select></label>
   <button type="button" disabled={disabled||(parts[activePart]?.[activeRing]?.length??0)<3} onClick={()=>{try{closeRing();}catch{}}}>Close ring</button>
   <button type="button" className="secondary" disabled={disabled} onClick={addHole}>Add hole</button>
   <button type="button" className="secondary" disabled={disabled} onClick={addArea}>Add area</button>
   <button type="button" className="secondary" disabled={disabled||!parts[activePart]?.[activeRing]?.length} onClick={undo}>Undo point</button>
   <button type="button" className="secondary" disabled={disabled} onClick={clear}>Clear</button>
  </div>
  <p className="sub">Click the map to add longitude/latitude vertices. Close each ring before adding a hole. Multiple areas are saved as MultiPolygon. OpenStreetMap tiles require network access and attribution.</p>
  <div ref={mapElement} className="delivery-zone-map-canvas" role="application" aria-label="Interactive delivery service zone map editor"/>
  <small>{parts.length} area(s) · {parts.reduce((n,p)=>n+p.reduce((m,r)=>m+r.length,0),0)} vertices</small>
 </section>;
}
