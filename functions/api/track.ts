// Port of src/app/api/track/route.ts. Always 202 so the browser stays quiet.
import { z } from "zod";

import { recordPageView } from "../_lib/analytics";
import type { Handler } from "../_lib/env";
import { clientIp, json } from "../_lib/http";

const bodySchema = z.object({
  path: z.string().min(1).max(512),
  referrer: z.string().max(2048).optional().default(""),
  utmSource: z.string().max(200).nullish(),
  utmMedium: z.string().max(200).nullish(),
  utmCampaign: z.string().max(200).nullish(),
  screenWidth: z.number().int().min(0).max(20000).nullish(),
});

const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 150;
const hits = new Map<string, number[]>();

function overCap(ip: string, now: number): boolean {
  const cutoff = now - WINDOW_MS;
  const list = (hits.get(ip) ?? []).filter((t) => t > cutoff);
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 5000) hits.clear();
  return list.length > MAX_PER_WINDOW;
}

export const onRequestPost: Handler = async ({ request, env }) => {
  try {
    const raw = await request.text();
    const parsed = bodySchema.safeParse(raw ? JSON.parse(raw) : {});
    if (!parsed.success) {
      return json({ ok: false, error: "invalid" }, { status: 400 });
    }
    const ip = clientIp(request, "anon");
    if (overCap(ip, Date.now())) {
      return json({ ok: false, error: "rate" }, { status: 202 });
    }
    const result = await recordPageView(env, request, parsed.data);
    return json({ ok: result.stored, reason: result.reason }, { status: 202 });
  } catch (err) {
    console.error("[track]", err instanceof Error ? err.message : "track failed");
    return json({ ok: false }, { status: 202 });
  }
};
