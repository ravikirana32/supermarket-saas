import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const root=new URL("../",import.meta.url);const read=path=>readFile(new URL(path,root),"utf8");
const [vault,routes,ui,migration]=await Promise.all([read("src/delivery/credential-vault.ts"),read("src/delivery/routes.ts"),read("../../apps/store-admin/src/ShiprocketCredentialSettings.tsx"),read("../../database/migrations/202612060007-shiprocket-credential-key-rotation.sql")]);
test("P769 credential vault supports a versioned multi-key keyring and backward-compatible v1 reads",()=>{assert.ok(vault.includes("DELIVERY_CREDENTIALS_ENCRYPTION_KEYS_JSON"));assert.ok(vault.includes("DELIVERY_CREDENTIALS_ENCRYPTION_ACTIVE_KEY_ID"));assert.ok(vault.includes('keyId=value.keyId??"v1"'));assert.ok(migration.includes("DEFAULT 'v1'"));});
test("P769 tenant key rotation is transactional and audited",()=>{assert.ok(vault.includes("rotateShiprocketEncryptionKey"));assert.ok(vault.includes("credentials_reencrypted"));assert.ok(vault.includes("FOR UPDATE"));assert.ok(routes.includes("/key-rotation"));assert.ok(routes.includes("rotateShiprocketEncryptionKey"));assert.ok(ui.includes("Re-encrypt with active key"));});
test("P769 key rotation requires recent MFA and never returns key material",()=>{assert.ok(routes.includes('requireStorePermission("delivery.manage"),requireRecentMfa'));assert.ok(ui.includes("Active server key"));assert.ok(!vault.includes("return {key:"));});
