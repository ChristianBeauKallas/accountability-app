import type { SupabaseClient } from "@supabase/supabase-js";
import { AVATAR_PHOTO, compressImage, imageExtension } from "@/lib/image-compress";

// Shared by the create-a-group and join-a-group flows.

// Signs the user up, or reuses the current session when it already belongs to
// this email. The latter covers retrying after a failed create/join, and coming
// back after confirming the email address.
export async function ensureAccount(
  supabase: SupabaseClient,
  email: string,
  password: string,
): Promise<{ userId: string; error: null } | { userId: null; error: string }> {
  const address = email.trim();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user?.email && user.email.toLowerCase() === address.toLowerCase()) {
    return { userId: user.id, error: null };
  }

  const { data, error } = await supabase.auth.signUp({ email: address, password });
  if (error) return { userId: null, error: error.message };
  if (!data.session || !data.user) {
    return {
      userId: null,
      error: "Check your email to confirm your account, log in, then come back here to finish.",
    };
  }
  return { userId: data.user.id, error: null };
}

// Best effort: a failed avatar upload shouldn't block onboarding.
export async function uploadAvatar(
  supabase: SupabaseClient,
  userId: string,
  photo: File | null,
): Promise<string | null> {
  if (!photo) return null;
  const file = await compressImage(photo, AVATAR_PHOTO);
  const path = `${userId}/avatars/${Date.now()}${imageExtension(file)}`;
  const bucket = supabase.storage.from("wellness");
  const { error } = await bucket.upload(path, file, { upsert: true, contentType: file.type });
  return error ? null : bucket.getPublicUrl(path).data.publicUrl;
}
