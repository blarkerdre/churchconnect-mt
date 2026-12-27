import React, { useRef, useState } from "react";
import { Camera, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/components/ui/use-toast";
import { MemberAvatar } from "@/components/members/MemberAvatar";
import { useConfirmDelete } from "@/components/shared/DeleteConfirmProvider";
import { useQueryClient } from "@tanstack/react-query";
import {
  uploadProfilePhoto,
  removeOldProfilePhoto,
  friendlyUploadError,
  ACCEPTED_PHOTO_TYPES,
} from "@/lib/image-upload";

/**
 * Admin-facing avatar uploader used in the member edit dialog.
 * Photos live in a `member-<id>` folder, which storage RLS scopes to the
 * member's church for admin writes and church-wide reads.
 */
export default function MemberPhotoUploader({ member, tenantId, photoUrl, onChange }) {
  const fileRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const confirmPassword = useConfirmDelete();
  const queryClient = useQueryClient();

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !member?.id || !tenantId || uploading) return;
    setUploading(true);
    try {
      const confirmed = await confirmPassword({
        title: "Change member profile photo",
        description: `Re-enter your own admin account password to change the profile photo for ${member.first_name || ""} ${member.last_name || ""}.`,
        confirmLabel: "Change photo",
      });
      if (!confirmed) return;
      const previousPath = photoUrl || member.photo_url || null;
      // Always use the tenant-scoped `member-<id>` folder: storage RLS only
      // lets admins write there (a member's own uid folder is writable by that
      // member alone).
      const folder = `member-${member.id}`;
      const path = await uploadProfilePhoto({ file, folder, previousPath, tenantId });

      const { error } = await supabase
        .from("members")
        .update({ photo_url: path })
        .eq("id", member.id)
        .eq("tenant_id", tenantId);
      if (error) throw error;

      await removeOldProfilePhoto(previousPath, path);
      onChange?.(path);
      queryClient.invalidateQueries({ queryKey: ["members"] });
      queryClient.invalidateQueries({ queryKey: ["my-member-profile"] });
      toast({ title: "Member photo updated" });
    } catch (err) {
      console.error("Member photo upload error:", err);
      toast({ title: "Upload failed", description: friendlyUploadError(err), variant: "destructive" });
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        aria-label="Change member profile photo"
        disabled={uploading}
        className="relative shrink-0 cursor-pointer group disabled:cursor-wait"
        onClick={() => !uploading && fileRef.current?.click()}
      >
        <MemberAvatar
          enlargeOnClick={false}
          photoUrl={photoUrl || member?.photo_url || null}
          member={member}
          alt=""
          className="h-14 w-14 rounded-full object-cover"
          fallback={
            <div className="h-14 w-14 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold">
              {(member?.first_name?.[0] || "").toUpperCase()}
              {(member?.last_name?.[0] || "").toUpperCase()}
            </div>
          }
        />
        <div className="absolute inset-0 rounded-full bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
          {uploading ? (
            <Loader2 className="h-4 w-4 animate-spin text-primary-foreground" />
          ) : (
            <Camera className="h-4 w-4 text-primary-foreground" />
          )}
        </div>
      </button>
      <div className="text-xs text-muted-foreground">
        <p className="font-medium text-foreground">Profile photo</p>
        <p>Tap the avatar to upload a JPG, PNG or WEBP (max 5MB).</p>
        <p>Your admin account password is required before the photo changes.</p>
      </div>
      <input
        ref={fileRef}
        type="file"
        aria-label="Choose member profile photo"
        accept={ACCEPTED_PHOTO_TYPES}
        className="hidden"
        onChange={handleUpload}
      />
    </div>
  );
}
