import {describe,it,expect} from "vitest";
import {calculateDistanceKm,matchDeliveryZone,calculateDeliveryFee,optimizeDeliveryStops} from "./service.js";

describe("P28 delivery platform rules",()=>{
 it("calculates geodesic distance in kilometres",()=>{
  const d=calculateDistanceKm(12.9716,77.5946,12.9352,77.6245);
  expect(d).toBeGreaterThan(4);
  expect(d).toBeLessThan(6);
 });
 it("matches a configured postal or city zone case-insensitively",()=>{
  const z={state_code:"KA",city_names:["Bengaluru"],postal_codes:["560001"],center_latitude:null,center_longitude:null,radius_km:null};
  expect(matchDeliveryZone({city:"bengaluru",postalCode:"560099"},z).matches).toBe(true);
  expect(matchDeliveryZone({city:"Mysuru",postalCode:"560001"},z).matches).toBe(true);
  expect(matchDeliveryZone({city:"Mysuru",postalCode:"570001",stateCode:"KA"},z).matches).toBe(false);
  expect(matchDeliveryZone({city:"Bengaluru",postalCode:"560001",stateCode:"TN"},z).matches).toBe(false);
 });
 it("requires coordinates when a radius zone is configured and rejects out-of-radius addresses",()=>{
  const z={city_names:["Bengaluru"],postal_codes:[],center_latitude:12.9716,center_longitude:77.5946,radius_km:5};
  expect(matchDeliveryZone({city:"Bengaluru",postalCode:"560001"},z).matches).toBe(false);
  expect(matchDeliveryZone({city:"Bengaluru",postalCode:"560001",latitude:12.9716,longitude:77.5946},z).matches).toBe(true);
  expect(matchDeliveryZone({city:"Bengaluru",postalCode:"560001",latitude:13.10,longitude:77.90},z).matches).toBe(false);
 });
 it("calculates base plus rounded-up per-kilometre fees and free threshold",()=>{
  expect(calculateDeliveryFee({baseFeeMinor:"2000",perKmFeeMinor:"500",freeThresholdMinor:null,itemsSubtotalMinor:"10000",distanceKm:2.2})).toBe("3500");
  expect(calculateDeliveryFee({baseFeeMinor:"2000",perKmFeeMinor:"500",freeThresholdMinor:"10000",itemsSubtotalMinor:"10000",distanceKm:2.2})).toBe("0");
 });
 it("rejects per-kilometre fees without a verified distance",()=>{
  expect(()=>calculateDeliveryFee({baseFeeMinor:"100",perKmFeeMinor:"20",freeThresholdMinor:null,itemsSubtotalMinor:"5000",distanceKm:null})).toThrow("DELIVERY_DISTANCE_REQUIRED_FOR_FEE");
 });
});

describe("P289 delivery route planning",()=>{
 it("orders stops by nearest-neighbour distance without mutating input",()=>{
  const input=[{id:"b",latitude:12.98,longitude:77.60},{id:"a",latitude:12.95,longitude:77.59}];
  const result=optimizeDeliveryStops({latitude:12.9716,longitude:77.5946},input);
  expect(result.stops.map(x=>x.id)).toEqual(["b","a"]);
  expect(result.stops.map(x=>x.sequence)).toEqual([1,2]);
  expect(result.totalDistanceKm).toBeGreaterThan(0);expect(input[0].id).toBe("b");
 });
 it("returns an empty route with zero distance",()=>{
  expect(optimizeDeliveryStops({latitude:12.97,longitude:77.59},[])).toMatchObject({stops:[],totalDistanceKm:0});
 });
});
