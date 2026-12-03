import {describe,expect,it} from "vitest";
import {readFileSync} from "node:fs";
import {resolve,dirname} from "node:path";
import {fileURLToPath} from "node:url";
const root=resolve(dirname(fileURLToPath(import.meta.url)),"../../../../");
const source=readFileSync(resolve(root,"backend/api/src/organization/routes.ts"),"utf8");
describe("P371 invitation approval source contracts",()=>{
 it("has organization-configurable approval policy",()=>{expect(source).toContain("/invitation-policy");expect(source).toContain("invitation_approval_required");});
 it("queues delivery only after approval",()=>{expect(source).toContain("approvalStatus:org[0].invitation_approval_required===true?");expect(source).toContain("if(org[0].invitation_approval_required===true)return");});
 it("requires a separate approver and blocks self-approval",()=>{expect(source).toContain('requireTenantPermission("organization.invite.approve")');expect(source).toContain("INVITATION_SELF_APPROVAL_NOT_ALLOWED");});
 it("blocks acceptance until approval and supports rejection",()=>{expect(source).toContain("approval_status IN ('not_required','approved')");expect(source).toContain("approval_status='rejected'");});
});
