import {describe,expect,it} from "vitest";
import {validateHeldCart} from "./held-sales-service.js";
const base={warehouseId:"11111111-1111-4111-8111-111111111111",stockLocationId:"22222222-2222-4222-8222-222222222222",lines:[{variantId:"33333333-3333-4333-8333-333333333333",quantity:"1.250"}]};
describe("GR-07 held-sale contracts",()=>{
 it("accepts a bounded positive-quantity cart snapshot",()=>expect(()=>validateHeldCart(base)).not.toThrow());
 it("rejects an empty cart",()=>expect(()=>validateHeldCart({...base,lines:[]})).toThrow("HELD_SALE_LINES_REQUIRED"));
 it("rejects non-positive or malformed quantities",()=>expect(()=>validateHeldCart({...base,lines:[{...base.lines[0],quantity:"0"}]})).toThrow("HELD_SALE_LINE_INVALID"));
 it("rejects invalid location identifiers",()=>expect(()=>validateHeldCart({...base,warehouseId:"bad"})).toThrow("HELD_SALE_LOCATION_REQUIRED"));
});
