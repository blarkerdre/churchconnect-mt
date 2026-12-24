import { beforeAll, beforeEach,describe,it,expect,vi } from "vitest";
const state=vi.hoisted(()=>({verified:false,challenge:true,disabled:false}));
vi.mock("npm:@supabase/supabase-js@2",()=>({createClient:()=>({rpc:async()=>({data:true}),from:(table:string)=>{const q:any={select:()=>q,eq:()=>q,gt:()=>q,maybeSingle:async()=>({data:table==="tenants"?{id:"00000000-0000-4000-8000-000000000002",name:"Test Church"}:state.challenge?{id:"check",email:"guest@example.com",verified:state.verified}:null})};return q;}})}));
vi.mock("npm:@supabase/supabase-js@2/cors",()=>({corsHeaders:{}}));
vi.mock("npm:zod@3",async()=>await import("zod"));
vi.mock("../_shared/sender-guard.ts",()=>({featureDisabled:async()=>state.disabled,tenantSuspended:async()=>false}));
vi.mock("../_shared/managed-email.ts",()=>({sendRawManagedEmail:vi.fn()}));
vi.mock("../_shared/pastoral-notice-sender.ts",()=>({createNoticeSender:vi.fn()}));
let handler:(req:Request)=>Promise<Response>;
beforeAll(async()=>{vi.stubGlobal("Deno",{env:{get:()=>"test"},serve:(fn:typeof handler)=>{handler=fn;}});await import("./index.ts");});
beforeEach(()=>{state.verified=false;state.challenge=true;state.disabled=false;});
const credentials={slug:"test-church",check:"00000000-0000-4000-8000-000000000001",secret:"a".repeat(64)};
const post=(b:unknown)=>handler(new Request("https://example.test",{method:"POST",body:JSON.stringify(b)}));
describe("public booking contact access",()=>{
 it("refuses private bookings until contact ownership is verified",async()=>{expect((await post({action:"mine",...credentials})).status).toBe(401);});
 it("refuses a secret that does not match a church-bound challenge",async()=>{state.challenge=false;expect((await post({action:"mine",...credentials})).status).toBe(401);});
 it("refuses booking when the feature is disabled",async()=>{state.disabled=true;expect((await post({action:"mine",...credentials})).status).toBe(404);});
 it("does not send codes without contact consent",async()=>{expect((await post({action:"start",slug:"test",name:"Guest",email:"guest@example.com",consent:false})).status).toBe(400);});
});
