import React, { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { CalendarClock, CheckCircle2, Loader2, MapPin, Video } from "lucide-react";
import { addDays, churchToday, formatDay, formatAppointmentTime, slotsForChoice, safeMeetingLink } from "@/lib/pastoral-appointments";

async function callBooking(body) {
 const { data, error }=await supabase.functions.invoke("public-pastoral-booking", {body});
 if(error) { let message=error.message; try {const detail=await error.context?.json(); message=detail?.error || message;} catch {} throw new Error(message); }
 if(data?.error) throw new Error(data.error);
 return data;
}
export default function PublicPastoralBooking() {
 const {tenantSlug:slug}=useParams();
 const qc=useQueryClient();
 const [week,setWeek]=useState(0),[mode,setMode]=useState("video"),[chosen,setChosen]=useState(null);
 const [form,setForm]=useState({name:"",email:"",phone:"",consent:false,website:""});
 const [session,setSession]=useState(null),[verified,setVerified]=useState(false),[codes,setCodes]=useState({email_code:"",phone_code:""});
 const [reason,setReason]=useState(""),[confirmation,setConfirmation]=useState(null),[timeZone,setTimeZone]=useState("Europe/London");
 const from=addDays(churchToday(timeZone),week*7),to=addDays(from,6);
 const slotsQuery=useQuery({queryKey:["public-pastoral-slots",slug,from,to],enabled:!!slug,queryFn:async()=>{const data=await callBooking({action:"slots",slug,from,to}); if(data.tenant.timezone!==timeZone) setTimeZone(data.tenant.timezone); return data;},retry:false});
 const tenant=slotsQuery.data?.tenant;
 const slots=slotsForChoice(slotsQuery.data?.slots || [],{mode});
 const selected=slots.find(s=>s.starts_at===chosen?.starts_at && s.pastor_user_id===chosen?.pastor_user_id);
 const mine=useQuery({queryKey:["public-pastoral-mine",slug,session?.check,verified],enabled:verified,queryFn:()=>callBooking({action:"mine",slug,check:session.check,secret:session.secret}),retry:false});
 const start=useMutation({mutationFn:()=>callBooking({action:"start",slug,...form}),onSuccess:s=>{setSession(s);setCodes({email_code:"",phone_code:""});}});
 const verify=useMutation({mutationFn:()=>callBooking({action:"verify",slug,check:session.check,secret:session.secret,email_code:codes.email_code,...(session.phone_required?{phone_code:codes.phone_code}:{})}),onSuccess:()=>setVerified(true)});
 const book=useMutation({mutationFn:()=>callBooking({action:"book",slug,check:session.check,secret:session.secret,pastor:selected.pastor_user_id,start:selected.starts_at,mode,reason}),onSuccess:data=>{setConfirmation(data.appointment);setChosen(null);qc.invalidateQueries({queryKey:["public-pastoral-slots"]});qc.invalidateQueries({queryKey:["public-pastoral-mine"]});},onError:()=>qc.invalidateQueries({queryKey:["public-pastoral-slots"]})});
 const cancel=useMutation({mutationFn:id=>callBooking({action:"cancel",slug,check:session.check,secret:session.secret,appointment:id}),onSuccess:()=>{setConfirmation(null);qc.invalidateQueries({queryKey:["public-pastoral-slots"]});qc.invalidateQueries({queryKey:["public-pastoral-mine"]});}});
 const reset=()=>{setSession(null);setVerified(false);setCodes({email_code:"",phone_code:""});start.reset();verify.reset();book.reset();cancel.reset();};
 const error= start.error || verify.error || book.error || cancel.error;
 const appointmentCard=(a)=> <div key={a.id} className="rounded-xl border border-border p-4 space-y-2">
  <p className="font-semibold">{formatAppointmentTime(a.starts_at,timeZone)}</p><p className="text-sm">With {a.pastor_name} · {a.mode==="video"?"Video call":"In person"} · {a.status}</p>
  {a.status==="Scheduled" && a.mode==="video" && safeMeetingLink(a.video_link) && <Button asChild size="sm"><a href={safeMeetingLink(a.video_link)} target="_blank" rel="noopener noreferrer">Join video call</a></Button>}
  {a.status==="Scheduled" && a.location && <p className="text-sm">Meeting place: {a.location}</p>}
  {a.status==="Scheduled" && <Button size="sm" variant="outline" disabled={cancel.isPending} onClick={()=>cancel.mutate(a.id)}>Cancel appointment</Button>}
 </div>;
 return <main className="min-h-screen bg-background px-4 py-8 sm:py-14"><div className="mx-auto max-w-xl space-y-6">
  <header className="text-center space-y-3"><CalendarClock className="h-10 w-10 mx-auto text-primary"/>
   <p className="text-sm font-semibold text-primary">{tenant?.name || "Pastoral Care"}</p><h1 className="font-display text-3xl font-bold">Book a pastoral appointment</h1>
   <p className="text-sm text-muted-foreground">A confidential conversation, in person or by video. Members and visitors are welcome — no app account needed.</p>
  </header>
  {slotsQuery.isLoading ? <div className="text-center py-8"><Loader2 className="animate-spin h-6 w-6 mx-auto"/><p>Loading available times…</p></div> : slotsQuery.error ? <Card><CardContent className="p-6"><p role="alert" className="text-destructive">{slotsQuery.error.message}</p><Button variant="outline" onClick={()=>slotsQuery.refetch()} className="mt-3">Try again</Button></CardContent></Card> : <>
  {confirmation && <Card><CardContent className="p-6 space-y-4"><CheckCircle2 className="h-8 w-8 text-primary"/><h2 className="text-xl font-display font-bold">Appointment confirmed</h2>{appointmentCard(confirmation)}
   <p className="text-sm text-muted-foreground">Confirmation and reminders are sent to your verified email{session?.phone_required?" and phone":""}, subject to the church's messaging allowance. Save your meeting details. Scan the QR again and verify your email to view or cancel your booking.</p>
   <div className="border-t pt-4 space-y-2"><p className="text-sm">Would you also like to register with the church? This is optional and separate from your appointment.</p><Button asChild variant="outline"><Link to={`/t/${slug}/register`}>Register with the church</Link></Button></div>
  </CardContent></Card>}
  <Card><CardContent className="p-6 space-y-4">
   <h2 className="font-display text-xl font-bold">1. Verify your contact details</h2>
   {!session ? <form className="space-y-4" onSubmit={e=>{e.preventDefault();start.mutate();}}>
    <div><Label htmlFor="guest-name">Full name</Label><Input id="guest-name" autoComplete="name" required minLength={2} maxLength={100} value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></div>
    <div><Label htmlFor="guest-email">Email</Label><Input id="guest-email" type="email" autoComplete="email" required maxLength={255} value={form.email} onChange={e=>setForm({...form,email:e.target.value})}/></div>
    <div><Label htmlFor="guest-phone">Phone for text reminders (optional)</Label><Input id="guest-phone" type="tel" autoComplete="tel" maxLength={30} value={form.phone} placeholder="+44…" onChange={e=>setForm({...form,phone:e.target.value})}/><p className="text-xs text-muted-foreground mt-1">If you add a phone number, we send a separate code by text to verify it.</p></div>
    <div className="hidden" aria-hidden="true"><input name="website" tabIndex={-1} autoComplete="off" value={form.website} onChange={e=>setForm({...form,website:e.target.value})}/></div>
    <div className="flex items-start gap-3"><Checkbox id="guest-consent" checked={form.consent} onCheckedChange={v=>setForm({...form,consent:v===true})}/><Label htmlFor="guest-consent" className="text-sm leading-relaxed">I agree that the church can use these details to arrange my appointment and send confirmations and reminders. <Link to={`/t/${slug}/privacy`} className="underline">Privacy notice</Link></Label></div>
    <Button type="submit" className="w-full" disabled={!form.consent||start.isPending}>{start.isPending?<Loader2 className="mr-2 h-4 w-4 animate-spin"/>:null}Send verification codes</Button>
   </form> : !verified ? <form className="space-y-4" onSubmit={e=>{e.preventDefault();verify.mutate();}}>
    <p className="text-sm">Check {form.email} for your six-digit code. Codes expire after 15 minutes.</p>
    <div><Label htmlFor="email-code">Email verification code</Label><Input id="email-code" inputMode="numeric" autoComplete="one-time-code" required pattern="[0-9]{6}" maxLength={6} value={codes.email_code} onChange={e=>setCodes({...codes,email_code:e.target.value})}/></div>
    {session.phone_required && <div><Label htmlFor="phone-code">Text verification code</Label><Input id="phone-code" inputMode="numeric" required pattern="[0-9]{6}" maxLength={6} value={codes.phone_code} onChange={e=>setCodes({...codes,phone_code:e.target.value})}/></div>}
    <Button type="submit" className="w-full" disabled={verify.isPending}>Verify and continue</Button><Button type="button" variant="ghost" onClick={reset}>Change contact details</Button>
   </form> : <div className="space-y-2"><p className="text-sm flex gap-2 items-center"><CheckCircle2 className="text-primary h-5 w-5"/> Contact details verified</p><Button size="sm" variant="ghost" onClick={reset}>Verify again / change details</Button></div>}
   {error && <p role="alert" className="text-sm text-destructive">{error.message}</p>}
  </CardContent></Card>
  {verified && !confirmation && <Card><CardContent className="p-6 space-y-4">
   <h2 className="font-display text-xl font-bold">2. Choose your appointment</h2>
   <div className="grid grid-cols-2 gap-2"><Button variant={mode==="video"?"default":"outline"} aria-pressed={mode==="video"} onClick={()=>{setMode("video");setChosen(null);}}><Video className="mr-2 h-4 w-4"/>Video call</Button><Button variant={mode==="physical"?"default":"outline"} aria-pressed={mode==="physical"} onClick={()=>{setMode("physical");setChosen(null);}}><MapPin className="mr-2 h-4 w-4"/>In person</Button></div>
   <div className="flex justify-between gap-2 items-center"><Button size="sm" variant="outline" disabled={week===0} onClick={()=>{setWeek(week-1);setChosen(null);}}>Earlier</Button><p className="text-xs text-center">{formatDay(from)} – {formatDay(to)}</p><Button size="sm" variant="outline" disabled={week>=8} onClick={()=>{setWeek(week+1);setChosen(null);}}>Later</Button></div>
   <p className="text-xs text-muted-foreground">Times are in {timeZone}. Book at least two hours ahead, up to 60 days in advance.</p>
   {slots.length===0 ? <p className="rounded-lg bg-muted p-4 text-sm">No {mode==="video"?"video":"in-person"} times available this week. Try a later week or another meeting type.</p> : <div className="grid grid-cols-2 gap-2" role="group" aria-label="Available appointments">{slots.map(s=><Button key={`${s.pastor_user_id}-${s.starts_at}`} variant={selected===s?"default":"outline"} aria-pressed={selected===s} className="h-auto py-3 flex-col whitespace-normal text-center" onClick={()=>setChosen(s)}><span>{formatDay(s.slot_date)} · {s.slot_time}</span><span className="text-xs">{s.pastor_name}</span></Button>)}</div>}
   <div><Label htmlFor="guest-reason">What would you like to discuss? (optional)</Label><Textarea id="guest-reason" rows={3} maxLength={1000} value={reason} onChange={e=>setReason(e.target.value)}/><p className="text-xs text-muted-foreground mt-1">Only your pastor and church admins can read this.</p></div>
   <Button className="w-full" disabled={!selected||book.isPending} onClick={()=>book.mutate()}>{book.isPending?<Loader2 className="h-4 w-4 mr-2 animate-spin"/>:null}Confirm appointment</Button>
  </CardContent></Card>}
  {verified && !confirmation && <section className="space-y-3"><h2 className="font-display text-xl font-bold">Your QR bookings</h2>{mine.isLoading?<p>Loading your bookings…</p>:mine.error?<p role="alert" className="text-destructive text-sm">{mine.error.message}</p>:mine.data?.appointments?.length?mine.data.appointments.map(appointmentCard):<p className="text-sm text-muted-foreground">No upcoming QR bookings for your verified email.</p>}</section>}
  </>}
  <p className="text-xs text-center text-muted-foreground">For urgent support, please contact the church directly. This booking form is not an emergency service.</p>
 </div></main>;
}
