import { beforeAll,beforeEach,describe,it,expect,vi } from "vitest";
const state=vi.hoisted(()=>({deliver:vi.fn(),bells:vi.fn()}));
vi.mock("npm:@supabase/supabase-js@2",()=>({createClient:vi.fn()}));
vi.mock("npm:@supabase/supabase-js@2/cors",()=>({corsHeaders:{}}));
vi.mock("npm:zod@3",async()=>await import("zod"));
vi.mock("../_shared/scheduler-auth.ts",()=>({isAuthorizedScheduler:vi.fn()}));
vi.mock("../_shared/sender-guard.ts",()=>({authorIsChurchAdmin:async()=>false,tenantSuspended:async()=>false}));
vi.mock("../_shared/pastoral-notice-sender.ts",()=>({createNoticeSender:async()=>({deliver:state.deliver,sent:{emails:0,texts:0}})}));
let send:any;
beforeAll(async()=>{vi.stubGlobal("Deno",{env:{get:()=>"test"},serve:vi.fn()});send=(await import("./index.ts")).sendAppointmentNotice;});
beforeEach(()=>{state.deliver.mockReset();state.bells.mockReset();});
const db={rpc:async()=>({data:true}),from:(table:string)=>{
 const data=table==="pastoral_appointments"?null:table==="pastoral_public_appointments"?{id:"appt",tenant_id:"church",pastor_user_id:"pastor",pastor_name:"Pastor",member_id:null,member_name:"Guest",email:"guest@example.com",phone:"+447700900999",starts_at:"2027-01-10T10:00:00Z",mode:"video",video_link:"https://meet.jit.si/Pastoral-"+"a".repeat(32),status:"Scheduled"}:table==="tenants"?{name:"Test Church",slug:"test",timezone:"Europe/London"}:table==="profiles"?[]:null;
 const q:any={select:()=>q,eq:()=>q,in:()=>q,order:()=>q,limit:()=>q,maybeSingle:async()=>({data}),then:(resolve:any)=>resolve({data}),insert:state.bells}; return q;
}};
describe("guest appointment notices",()=>{
 it("sends a guest confirmation without requiring a member record",async()=>{
  const result=await send(db,"appt","church","booked",null);expect(result.status).toBe(200);
  const guest=state.deliver.mock.calls.find(([d])=>d.contact.email==="guest@example.com")?.[0];
  expect(guest.contact.phone).toBe("+447700900999");expect(guest.memberId).toBe(null);
  expect(guest.email.text).toContain("/t/test/book-appointment");expect(guest.email.text).toContain("https://meet.jit.si/Pastoral-");
  expect(guest.sms.body).not.toContain("https://");
 });
 it("sends guest reminders and creates the pastor bell without inventing a guest account",async()=>{
  state.bells.mockResolvedValue({error:null});await send(db,"appt","church","reminder_day",null);
  expect(state.deliver.mock.calls.some(([d])=>d.contact.email==="guest@example.com"&&d.email.subject.includes("Appointment reminder"))).toBe(true);
  expect(state.bells).toHaveBeenCalledWith([expect.objectContaining({user_id:"pastor"})]);
 });
});
