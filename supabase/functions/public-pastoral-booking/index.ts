// Public QR booking. No account needed, but contact ownership is verified before reserving or viewing.
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { createClient } from "npm:@supabase/supabase-js@2";
import { BookingBody, hash, randomCode, randomSecret, verifiedPhone, validDateRange } from "./rules.ts";
import { featureDisabled, tenantSuspended } from "../_shared/sender-guard.ts";
import { sendRawManagedEmail } from "../_shared/managed-email.ts";
import { createNoticeSender } from "../_shared/pastoral-notice-sender.ts";
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...corsHeaders,"Content-Type":"application/json","Cache-Control":"no-store"}});
const fields="id, member_name, pastor_name, starts_at, ends_at, mode, location, video_link, status";
Deno.serve(async req=>{
 if(req.method==="OPTIONS") return new Response("ok",{headers:corsHeaders});
 if(req.method!=="POST") return json({error:"Use the booking form"},405);
 try {
  const parsed=BookingBody.safeParse(await req.json().catch(()=>null));
  if(!parsed.success) return json({error:"Please check the booking form fields"},400);
  const b=parsed.data;
  const db=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  // Only open slots are public. All personal actions require a random challenge secret and verified contact codes.
  const ip=req.headers.get("x-forwarded-for")?.split(",")[0].trim() || req.headers.get("cf-connecting-ip") || "unknown";
  const {data:allowed,error:rateError}=await db.rpc("check_and_bump_rate_limit",{_ip_hash:await hash(ip),_endpoint:`pastoral-${b.action}`,_limit:b.action==="start"?5:60,_window_minutes:60});
  if(rateError||!allowed) return json({error:"Too many requests. Please try again later."},429);
  const {data:tenant,error:tenantError}=await db.from("tenants").select("id,name,slug,timezone,logo_url").eq("slug",b.slug).maybeSingle();
  if(tenantError||!tenant||await tenantSuspended(db,tenant.id)||await featureDisabled(db,tenant.id,"/pastoral-care")) return json({error:"Appointment booking is unavailable for this church."},404);
  if(b.action==="slots") {
   if(!validDateRange(b.from,b.to)) return json({error:"Choose a valid week"},400);
   const {data,error}=await db.rpc("public_pastoral_slots",{_tenant_id:tenant.id,_from:b.from,_to:b.to});
   if(error) throw error;
   return json({tenant,slots:data||[]});
  }
  if(b.action==="start") {
   if(b.website) return json({error:"Unable to verify this request"},400);
   const email=b.email.toLowerCase(),phone=verifiedPhone(b.phone);
   if(b.phone?.trim()&&!phone) return json({error:"Enter a valid phone number with country code"},400);
   for(const contact of [email,phone].filter(Boolean)) {
    const {data:ok,error}=await db.rpc("check_and_bump_rate_limit",{_ip_hash:await hash(String(contact)),_endpoint:"pastoral-contact-code",_limit:2,_window_minutes:60});
    if(error||!ok) return json({error:"Please wait before requesting another code"},429);
   }
   // Limit code sends per contact over 24 hours as well as by IP, across churches.
   for(const [column,value] of [["email",email],["phone",phone]]) {
    if(!value) continue;
    const {count,error}=await db.from("pastoral_booking_checks").select("id",{count:"exact",head:true}).eq(column,value).gte("created_at",new Date(Date.now()-86400000).toISOString());
    if(error||count===null||count>=3) return json({error:"Verification limit reached. Please try again tomorrow."},429);
   }
   const id=crypto.randomUUID(),secret=randomSecret(),eCode=randomCode(),pCode=phone?randomCode():null;
   const {error}=await db.from("pastoral_booking_checks").insert({id,tenant_id:tenant.id,name:b.name.replace(/<[^>]*>/g,""),email,phone,secret_hash:await hash(secret),email_code_hash:await hash(secret+eCode),phone_code_hash:pCode?await hash(secret+pCode):null});
   if(error) throw error;
   const mail=await sendRawManagedEmail({supabase:db,to:email,subject:"Your pastoral appointment verification code",html:`<p>Your appointment booking verification code is <strong>${eCode}</strong>.</p><p>It expires in 15 minutes. If you did not request this, ignore this email. Never share this code.</p>`,text:`Your appointment booking verification code is ${eCode}. It expires in 15 minutes. If you did not request this, ignore this email. Never share this code.`,label:"pastoral-booking-code",tenantId:tenant.id,idempotencyKey:`pastoral-code-${id}`,messageId:`pastoral-code-${id}`});
   if(!mail.sent) return json({error:"We could not deliver the email code. Contact the church for help."},503);
   if(phone&&pCode) {
    const sender=await createNoticeSender(db,tenant.id,tenant.name,"public-pastoral-booking");
    await sender.deliver({contact:{email:null,phone},sms:{body:`Your pastoral appointment booking code is ${pCode}. Expires in 15 minutes. If you did not request it, ignore this text. Never share this code.`,type:"pastoral-booking-code",referenceId:id},email:{subject:"",html:"",text:"",label:"",prefix:""}});
    if(sender.sent.texts!==1) return json({error:"Text verification is unavailable. Remove the phone number to book with email only, or contact the church."},503);
   }
   return json({check:id,secret,phone_required:!!phone});
  }
  const secretHash=await hash(b.secret);
  // Bind every challenge to the church from the URL, never to a caller-supplied tenant id.
  const {data:check,error:checkError}=await db.from("pastoral_booking_checks").select("id,email,verified,expires_at").eq("id",b.check).eq("tenant_id",tenant.id).eq("secret_hash",secretHash).gt("expires_at",new Date().toISOString()).maybeSingle();
  if(checkError||!check) return json({error:"Please verify your contact details again"},401);
  if(b.action==="verify") {
   const {data:ok,error}=await db.rpc("verify_pastoral_booking_check",{_id:b.check,_secret:secretHash,_email_code:await hash(b.secret+b.email_code),_phone_code:b.phone_code?await hash(b.secret+b.phone_code):null});
   return error||!ok?json({error:"The code is incorrect, expired, or has been tried too often"},400):json({verified:true});
  }
  if(!check.verified) return json({error:"Enter your verification codes before continuing"},401);
  if(b.action==="mine") {
   const {data,error}=await db.from("pastoral_public_appointments").select(fields).eq("tenant_id",tenant.id).eq("email",check.email).gte("starts_at",new Date().toISOString()).order("starts_at").order("id").limit(20);
   if(error) throw error;
   return json({appointments:data||[]});
  }
  if(b.action==="cancel") {
   const {error}=await db.rpc("cancel_verified_pastoral_appointment",{_check:b.check,_secret:secretHash,_appointment:b.appointment});
   return error?json({error:error.message},400):json({cancelled:true});
  }
  const {data:id,error}=await db.rpc("reserve_public_pastoral_appointment",{_check:b.check,_secret:secretHash,_pastor:b.pastor,_start:b.start,_mode:b.mode,_reason:b.reason||null});
  if(error) return json({error:error.message},400);
  const {data:appointment,error:readError}=await db.from("pastoral_public_appointments").select(fields).eq("id",id).eq("tenant_id",tenant.id).single();
  if(readError) throw readError;
  return json({appointment});
 }catch(err){ console.error("[public-pastoral-booking] request failed",err instanceof Error?err.message:"error"); return json({error:"Booking could not be completed. Please try again."},500); }
});
