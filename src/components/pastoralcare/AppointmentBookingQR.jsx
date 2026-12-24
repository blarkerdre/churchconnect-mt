import React, { useRef } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Dialog, DialogContent, DialogDescription } from "@/components/ui/dialog";
import TenantDialogHeader from "@/components/ui/TenantDialogHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useTenant } from "@/contexts/TenantContext";
import { toast } from "@/components/ui/use-toast";

export default function AppointmentBookingQR({ open, onOpenChange }) {
 const { tenantSlug, currentTenant } = useTenant();
 const qr = useRef(null);
 const url = `https://app.churchmanagementsuite.org/t/${encodeURIComponent(tenantSlug || "")}/book-appointment`;
 const download = (png) => {
  const svg = qr.current?.querySelector("svg");
  if (!svg) return;
  const blob = new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml" });
  const objectUrl = URL.createObjectURL(blob);
  const save = (href, ext) => { const a=document.createElement("a"); a.href=href; a.download=`${tenantSlug}-pastoral-booking-qr.${ext}`; a.click(); };
  if (!png) { save(objectUrl,"svg"); URL.revokeObjectURL(objectUrl); return; }
  const img=new Image();
  img.onload=()=>{ const canvas=document.createElement("canvas"); canvas.width=720; canvas.height=820; const ctx=canvas.getContext("2d"); ctx.fillStyle="#ffffff"; ctx.fillRect(0,0,720,820); ctx.drawImage(img,40,20,640,640); ctx.fillStyle="#1a2d4d"; ctx.font="bold 24px Arial"; ctx.textAlign="center"; ctx.fillText("Book a pastoral appointment",360,720); ctx.font="18px Arial"; ctx.fillText(currentTenant?.name || "Your church",360,762,680); save(canvas.toDataURL("image/png"),"png"); URL.revokeObjectURL(objectUrl); };
  img.onerror=()=>{URL.revokeObjectURL(objectUrl); toast({title:"Could not download QR code",variant:"destructive"});};
  img.src=objectUrl;
 };
 return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-w-sm max-h-[90vh] overflow-y-auto">
  <TenantDialogHeader>Booking QR Code</TenantDialogHeader>
  <DialogDescription>Members and visitors can scan this code to book without an app account.</DialogDescription>
  {tenantSlug && <><p className="text-center text-sm font-semibold">{currentTenant?.name}</p>
  <div ref={qr} className="bg-white flex justify-center p-3 rounded-xl"><QRCodeSVG value={url} size={240} level="H" includeMargin /></div>
  <Input aria-label="Appointment booking link" readOnly value={url} className="text-xs" />
  <Button variant="outline" onClick={async()=>{try{await navigator.clipboard.writeText(url);toast({title:"Booking link copied"});}catch{toast({title:"Copy the link from the field above"});}}}>Copy booking link</Button>
  <Button onClick={()=>download(true)}>Download printable QR</Button><Button variant="outline" onClick={()=>download(false)}>Download SVG</Button>
  <p className="text-xs text-muted-foreground text-center">Print the downloaded image for your welcome desk or church noticeboard. Email and phone ownership are checked before booking.</p></>}
 </DialogContent></Dialog>;
}
