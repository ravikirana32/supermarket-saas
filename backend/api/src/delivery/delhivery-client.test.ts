import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
vi.mock("./delhivery-credential-vault.js",()=>({getDelhiveryCredentials:vi.fn(async()=>({apiToken:"test-token-123456",environment:"staging"}))}));
import {checkDelhiveryPincodeServiceability,testDelhiveryCredentials,trackDelhiveryWaybill} from "./delhivery-client.js";
const response=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{"content-type":"application/json"}});
describe("Delhivery B2C API contract",()=>{
 beforeEach(()=>{vi.stubGlobal("fetch",vi.fn(async(url:URL,init:RequestInit)=>{expect(String(url)).toContain("staging-express.delhivery.com");expect(new Headers(init.headers).get("authorization")).toBe("Token test-token-123456");return response({delivery_codes:[{postal_code:{pin:560001,pre_paid:"Y",cash:"N",pickup:"Y"}}]});}));});
 afterEach(()=>vi.unstubAllGlobals());
 it("checks one pincode and maps prepaid, COD and pickup independently",async()=>{await expect(checkDelhiveryPincodeServiceability("tenant-id","560001")).resolves.toEqual({pincode:"560001",serviceable:true,prepaid:true,cod:false,pickup:true,provider:"delhivery"});});
 it("rejects malformed pincodes before calling the provider",async()=>{await expect(checkDelhiveryPincodeServiceability("tenant-id","56000")).rejects.toThrow("DELHIVERY_PINCODE_INVALID");expect(fetch).not.toHaveBeenCalled();});
 it("tests submitted credentials without persisting them",async()=>{await expect(testDelhiveryCredentials({apiToken:"temporary-token-123456",environment:"staging"},"560001")).resolves.toMatchObject({connectionVerified:true,pincode:"560001"});});
 it("maps Delhivery tracking scans to bounded event history",async()=>{vi.mocked(fetch).mockImplementationOnce(async()=>response({ShipmentData:[{Shipment:{AWB:"123456789012",ReferenceNo:"ORDER-1",Status:{Status:"In Transit"},Scans:[{ScanDetail:{Scan:"In Transit",ScanDateTime:"2026-12-06T10:00:00Z",ScannedLocation:"Bengaluru"}}]}}]}));await expect(trackDelhiveryWaybill("tenant-id","123456789012","ORDER-1")).resolves.toMatchObject({found:true,currentStatus:"In Transit",events:[{status:"In Transit",location:"Bengaluru"}]});});
});
