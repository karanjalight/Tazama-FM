import { finishAdUpload, startAdUpload, type FinishAdUploadResult } from "@/app/business/advertisements/actions";
import { createClient } from "@/lib/supabase/client";

/** Reads a video or audio file's length. Null for images and unreadable files. */
function probeDuration(file: File): Promise<number | null> {
  if (!/^(video|audio)\//.test(file.type)) return Promise.resolve(null);
  return new Promise((resolve) => {
    const el = document.createElement(file.type.startsWith("video/") ? "video" : "audio");
    const url = URL.createObjectURL(file);
    const done = (seconds: number | null) => {
      URL.revokeObjectURL(url);
      resolve(seconds);
    };
    el.preload = "metadata";
    el.onloadedmetadata = () => done(Number.isFinite(el.duration) && el.duration > 0 ? el.duration : null);
    el.onerror = () => done(null);
    el.src = url;
  });
}

/** Uploads an ad straight from the browser to storage and adds it to the Ad Library. */
export async function uploadAd(file: File, title: string): Promise<FinishAdUploadResult> {
  const slot = await startAdUpload({ type: file.type, size: file.size });
  if (!slot.ok) return slot;
  const [durationSeconds, { error }] = await Promise.all([
    probeDuration(file),
    createClient().storage.from("business-content").uploadToSignedUrl(slot.path, slot.token, file),
  ]);
  if (error) return { ok: false, error: "The upload didn't finish. Check your connection and try again." };
  return finishAdUpload({ path: slot.path, title: title.trim().slice(0, 120) || file.name.slice(0, 120), durationSeconds });
}
