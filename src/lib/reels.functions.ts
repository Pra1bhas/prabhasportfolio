import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const BUCKET = "insta-reels";
const VIDEO_EXT = /\.(mp4|mov|webm|m4v)$/i;
const ALLOWED_ASSETS = new Set(["assets/spiderman-video.webm"]);

/** Lists root-level portfolio reels and returns short-lived signed URLs. */
export const listPortfolioReels = createServerFn({ method: "GET" }).handler(async () => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.storage
    .from(BUCKET)
    .list("", { limit: 100, sortBy: { column: "created_at", order: "desc" } });
  if (error) {
    console.error("listPortfolioReels", error);
    return { reels: [] as { path: string; signedUrl: string }[], error: "Unavailable" };
  }
  const names = (data ?? []).map((f) => f.name).filter((n) => VIDEO_EXT.test(n));
  if (!names.length) return { reels: [], error: null };
  const { data: signed, error: signErr } = await supabaseAdmin.storage
    .from(BUCKET)
    .createSignedUrls(names, 60 * 60 * 6);
  if (signErr) {
    console.error("listPortfolioReels sign", signErr);
    return { reels: [], error: "Unavailable" };
  }
  return {
    reels: (signed ?? [])
      .filter((s) => s.signedUrl && s.path)
      .map((s) => ({ path: s.path as string, signedUrl: s.signedUrl as string })),
    error: null,
  };
});

/** Signs one allow-listed decorative asset. */
export const getPortfolioAssetUrl = createServerFn({ method: "GET" })
  .inputValidator((d) =>
    z.object({ path: z.string().refine((p) => ALLOWED_ASSETS.has(p)) }).parse(d),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: s } = await supabaseAdmin.storage
      .from(BUCKET)
      .createSignedUrl(data.path, 60 * 60 * 6);
    return { url: s?.signedUrl ?? null };
  });
