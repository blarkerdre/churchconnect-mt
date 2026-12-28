import { beforeAll, beforeEach, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({ trusted: false, cron:false, suspended:false, disabled:false, belongs:true, emailCount:0, row:null as any, delivered:vi.fn() }));
vi.mock("npm:@supabase/supabase-js@2", () => ({ createClient: () => ({ from: (table:string) => {
  const q:any={count:table==="email_send_log"?state.emailCount:0,select:()=>q,eq:()=>q,gte:()=>q,neq:()=>q,maybeSingle:async()=>({data:table==="followups"?state.row:table==="tenants"?{name:"Test Church",slug:"test"}:table==="profiles"?{email:"worker@example.test"}:null})};return q;
},rpc:async()=>({data:state.belongs}) }) }));
vi.mock("npm:@supabase/supabase-js@2/cors",()=>({corsHeaders:{}}));
vi.mock("npm:zod@3",async()=>await import("zod"));
vi.mock("../_shared/scheduler-auth.ts",()=>({isAuthorizedScheduler:async()=>state.trusted}));
vi.mock("../_shared/cron-auth.ts",()=>({authenticateCronRequest:()=>state.cron?null:new Response("Unauthorized",{status:401})}));
vi.mock("../_shared/sender-guard.ts",()=>({authorIsChurchAdmin:async()=>false,tenantSuspended:async()=>state.suspended,featureDisabled:async()=>state.disabled}));
vi.mock("../_shared/pastoral-notice-sender.ts",()=>({createNoticeSender:async()=>({deliver:state.delivered,sent:{emails:1,texts:1}})}));
let handler:(r:Request)=>Promise<Response>;
const body={record_id:"00000000-0000-4000-8000-000000000001",tenant_id:"00000000-0000-4000-8000-000000000002",event:"assigned",status:null};
const post=(b:any=body)=>handler(new Request("https://test.invalid",{method:"POST",body:JSON.stringify(b)}));
beforeAll(async()=>{vi.stubGlobal("Deno",{env:{get:()=>"test"},serve:(fn:typeof handler)=>{handler=fn;}});await import("./index.ts");});
beforeEach(()=>{state.trusted=false;state.cron=false;state.row=null;state.suspended=false;state.disabled=false;state.belongs=true;state.emailCount=0;state.delivered.mockClear();});
it("refuses signed-in or unauthenticated callers",async()=>{expect((await post()).status).toBe(401);expect(state.delivered).not.toHaveBeenCalled();});
it("validates saved-record requests",async()=>{state.trusted=true;expect((await post({...body,event:"anything"})).status).toBe(400);});
it("accepts nullable status from database jobs and refuses missing records",async()=>{state.trusted=true;expect((await post()).status).toBe(404);});
it("sends a saved assignment using the worker's account email",async()=>{state.trusted=true;state.row={assigned_to:"worker",status:"Pending"};expect((await post()).status).toBe(200);expect(state.delivered).toHaveBeenCalledWith(expect.objectContaining({contact:{email:"worker@example.test",phone:null},sms:expect.objectContaining({body:expect.stringContaining("Follow-ups")})}));});
it("skips suspended churches and disabled Follow-ups",async()=>{state.trusted=true;state.row={assigned_to:"worker",status:"Pending"};state.suspended=true;await post();expect(state.delivered).not.toHaveBeenCalled();state.suspended=false;state.disabled=true;await post();expect(state.delivered).not.toHaveBeenCalled();});
it("skips stale status-change jobs",async()=>{state.trusted=true;state.row={assigned_to:"worker",status:"Completed"};await post({...body,event:"status_changed",status:"Pending"});expect(state.delivered).not.toHaveBeenCalled();});

it("does not contact a worker who has left the church",async()=>{state.trusted=true;state.belongs=false;state.row={assigned_to:"worker",status:"Pending"};await post();expect(state.delivered).not.toHaveBeenCalled();});
it("skips email after three messages to that person in a day",async()=>{state.trusted=true;state.emailCount=3;state.row={assigned_to:"worker",status:"Pending"};await post();expect(state.delivered).toHaveBeenCalledWith(expect.objectContaining({contact:{email:null,phone:null}}));});

it("new tasks contact only the saved assignee",async()=>{state.trusted=true;state.row={assigned_to:"worker",created_by:"creator",status:"Pending"};await post({...body,event:"created"});expect(state.delivered).toHaveBeenCalledTimes(1);expect(state.delivered).toHaveBeenCalledWith(expect.objectContaining({contact:{email:"worker@example.test",phone:null}}));});
it("unassigned new tasks send no email or text",async()=>{state.trusted=true;state.row={assigned_to:null,created_by:"creator",status:"Pending"};await post({...body,event:"created"});expect(state.delivered).not.toHaveBeenCalled();});
it("reassignment sends once to the new worker only",async()=>{state.trusted=true;state.row={assigned_to:"new-worker",created_by:"creator",status:"Pending"};await post();expect(state.delivered).toHaveBeenCalledTimes(1);});
