import {describe,expect,it} from "vitest";
import {readFileSync} from "node:fs";
import {resolve,dirname} from "node:path";
import {fileURLToPath} from "node:url";
const root=resolve(dirname(fileURLToPath(import.meta.url)),"../../../../");
const source=readFileSync(resolve(root,"backend/api/src/organization/routes.ts"),"utf8");
describe("P372 invitation approval regression",()=>{
 const start=source.indexOf('organizationRouter.post("/organizations/:organizationId/invitations"');
 const end=source.indexOf('organizationRouter.patch("/organizations/:organizationId/invitation-policy"',start);
 const invite=source.slice(start,end);
 it("reads the policy for the target organization",()=>expect(invite).toContain("SELECT id,invitation_approval_required FROM organization.organizations"));
 it("suppresses delivery until approval",()=>expect(invite).toContain("if(org[0].invitation_approval_required===true)return"));
});
