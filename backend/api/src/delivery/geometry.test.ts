import {describe,it,expect} from "vitest";
import {pointInDeliveryPolygon,validateDeliveryPolygonGeometry} from "./geometry.js";
const square={type:"Polygon",coordinates:[[[0,0],[4,0],[4,4],[0,4],[0,0]]]};
describe("delivery polygon geometry",()=>{
 it("accepts a valid polygon and contains interior points",()=>{expect(validateDeliveryPolygonGeometry(square)).toBeNull();expect(pointInDeliveryPolygon(2,2,square)).toBe(true);expect(pointInDeliveryPolygon(5,2,square)).toBe(false);});
 it("rejects self-intersecting rings",()=>{expect(validateDeliveryPolygonGeometry({type:"Polygon",coordinates:[[[0,0],[4,4],[0,4],[4,0],[0,0]]]})).toBe("DELIVERY_POLYGON_RING_SELF_INTERSECTION");});
 it("rejects holes outside the outer ring",()=>{expect(validateDeliveryPolygonGeometry({type:"Polygon",coordinates:[square.coordinates[0],[[5,5],[6,5],[6,6],[5,5]]]})).toBe("DELIVERY_POLYGON_HOLE_OUTSIDE_OUTER_RING");});
 it("supports multipolygons and points in separate parts",()=>{const multi={type:"MultiPolygon",coordinates:[square.coordinates,[[[10,10],[12,10],[12,12],[10,12],[10,10]]] ]};expect(validateDeliveryPolygonGeometry(multi)).toBeNull();expect(pointInDeliveryPolygon(11,11,multi)).toBe(true);});
 it("rejects overlapping multipolygon parts",()=>{const multi={type:"MultiPolygon",coordinates:[square.coordinates,[[[2,2],[5,2],[5,5],[2,5],[2,2]]] ]};expect(validateDeliveryPolygonGeometry(multi)).toBe("DELIVERY_MULTIPOLYGON_PARTS_OVERLAP");});
});
