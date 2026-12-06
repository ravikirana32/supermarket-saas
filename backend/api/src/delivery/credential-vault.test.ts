import {describe,it,expect,beforeEach} from "vitest";
import {encryptProviderCredentials,decryptProviderCredentials} from "./credential-vault.js";

beforeEach(()=>{process.env.DELIVERY_CREDENTIALS_ENCRYPTION_KEY="0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";});
describe("tenant provider credential vault cryptography",()=>{
 it("round-trips Shiprocket account and webhook secrets",()=>{const value={email:"merchant@example.test",password:"secret-password",webhookSecret:"webhook-token-0123456789"};const encrypted=encryptProviderCredentials(value);expect(encrypted.version).toBe(1);expect(encrypted.ciphertext).not.toContain(value.password);expect(decryptProviderCredentials(encrypted)).toEqual(value);});
 it("rejects ciphertext tampering",()=>{const encrypted=encryptProviderCredentials({email:"merchant@example.test",password:"secret-password"});const altered={...encrypted,ciphertext:Buffer.from("tampered").toString("base64")};expect(()=>decryptProviderCredentials(altered)).toThrow();});
 it("rejects missing or malformed master encryption keys",()=>{process.env.DELIVERY_CREDENTIALS_ENCRYPTION_KEY="invalid";expect(()=>encryptProviderCredentials({email:"merchant@example.test",password:"secret-password"})).toThrow("DELIVERY_CREDENTIALS_ENCRYPTION_KEY_MUST_BE_32_BYTE_HEX");});
 it("rejects unsupported ciphertext versions",()=>{expect(()=>decryptProviderCredentials({version:2,nonce:"",tag:"",ciphertext:""})).toThrow("PROVIDER_CREDENTIAL_CIPHERTEXT_VERSION_UNSUPPORTED");});
});
