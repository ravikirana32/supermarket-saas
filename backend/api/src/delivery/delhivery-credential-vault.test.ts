import {beforeEach,describe,expect,it} from "vitest";
import {encryptProviderCredentials,decryptProviderCredentials} from "./credential-vault.js";
beforeEach(()=>{process.env.DELIVERY_CREDENTIALS_ENCRYPTION_ACTIVE_KEY_ID="v1";process.env.DELIVERY_CREDENTIALS_ENCRYPTION_KEY="0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";process.env.DELIVERY_CREDENTIALS_ENCRYPTION_KEYS_JSON="{}";});
describe("Delhivery tenant credential encryption contract",()=>{
 it("encrypts token, environment, seller GSTIN, client identity and webhook secret together",()=>{const value={email:"production",password:"delhivery-token-secret",webhookSecret:JSON.stringify({clientName:"Merchant HQ",sellerGstTin:"29ABCDE1234F1Z5",webhookSecret:"one-time-webhook-secret"})};const encrypted=encryptProviderCredentials(value);expect(encrypted.ciphertext).not.toContain(value.password);expect(decryptProviderCredentials(encrypted)).toEqual(value);});
 it("rejects tampered Delhivery credential ciphertext",()=>{const encrypted=encryptProviderCredentials({email:"staging",password:"token",webhookSecret:"{}"});expect(()=>decryptProviderCredentials({...encrypted,ciphertext:Buffer.from("tampered").toString("base64")})).toThrow();});
});
