// Runs every minute (pg_cron). Sends a push notification for each checklist
// item whose reminder time matches the current minute in the user's timezone
// and that hasn't been checked off yet for that slot today.
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);

function localNow(tz: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date());
  const g = (t: string) => parts.find((p) => p.type === t)!.value;
  return { day: `${g("year")}-${g("month")}-${g("day")}`, hm: `${g("hour")}:${g("minute")}` };
}

Deno.serve(async (req) => {
  const { data: secrets, error: sErr } = await supabase.rpc("get_reminder_secrets");
  if (sErr) return new Response(sErr.message, { status: 500 });
  const s = Object.fromEntries(secrets.map((r: any) => [r.name, r.secret]));
  const cors = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  };
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  const url = new URL(req.url);
  const test = url.searchParams.get("test") === "1";
  let onlyUser: string | null = null;

  if (test) {
    // "Send test notification" button in the app: signed-in user, only to themselves.
    const token = (req.headers.get("authorization") ?? "").replace("Bearer ", "");
    const { data: u } = await supabase.auth.getUser(token);
    if (!u?.user) return new Response("unauthorized", { status: 401, headers: cors });
    onlyUser = u.user.id;
  } else if (req.headers.get("x-cron-secret") !== s.cron_secret) {
    return new Response("unauthorized", { status: 401 });
  }

  webpush.setVapidDetails("mailto:reminders@daily-checkin.app", s.vapid_public, s.vapid_private);

  let q = supabase.from("push_subscriptions").select("*");
  if (onlyUser) q = q.eq("user_id", onlyUser);
  const { data: subs } = await q;
  if (!subs?.length) return Response.json({ sent: 0, note: "no subscriptions" }, { headers: cors });

  const userIds = [...new Set(subs.map((x: any) => x.user_id))];
  const { data: settings } = await supabase.from("settings").select("*").in("user_id", userIds);
  const tzOf = (u: string) => settings?.find((x: any) => x.user_id === u)?.timezone ?? "America/New_York";

  let sent = 0;
  const results: any[] = [];
  for (const userId of userIds) {
    const { day, hm } = localNow(tzOf(userId));
    let due: { title: string; body: string; tag: string }[] = [];

    if (test) {
      due = [{ title: "Daily Check-in", body: "Test reminder — notifications are working 💚", tag: "test" }];
    } else {
      const { data: items } = await supabase.from("items")
        .select("id,title,times").eq("user_id", userId).eq("active", true).contains("times", [hm]);
      for (const it of items ?? []) {
        const slot = Math.max(0, [...it.times].sort().indexOf(hm));
        const { data: done } = await supabase.from("completions")
          .select("id").eq("item_id", it.id).eq("day", day).eq("slot", slot).maybeSingle();
        if (done) continue;
        const { error: dupe } = await supabase.from("reminder_log")
          .insert({ item_id: it.id, day, at_time: hm });
        if (dupe) continue; // already sent this minute
        due.push({ title: "Daily Check-in", body: `Time for: ${it.title}`, tag: `${it.id}-${slot}` });
      }

      // Evening mood check-in, skipped if today's mood is already logged
      const moodTime = settings?.find((x: any) => x.user_id === userId)?.mood_time ?? "20:30";
      if (moodTime === hm) {
        const { data: logged } = await supabase.from("mood_logs")
          .select("id").eq("user_id", userId).eq("day", day).maybeSingle();
        if (!logged) {
          const { error: dupe } = await supabase.from("mood_reminders_sent").insert({ user_id: userId, day });
          if (!dupe) due.push({ title: "How was today?", body: "Take a moment for your evening check-in 🌙", tag: `mood-${day}` });
        }
      }
    }

    for (const n of due) {
      for (const sub of subs.filter((x: any) => x.user_id === userId)) {
        try {
          await webpush.sendNotification(
            { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
            JSON.stringify(n),
            // "high" urgency makes Android deliver right away instead of waiting
            // until the phone wakes; TTL drops reminders that are over an hour stale.
            { urgency: "high", TTL: 3600 },
          );
          sent++;
        } catch (e: any) {
          results.push({ status: e?.statusCode, msg: String(e?.body ?? e) });
          if (e?.statusCode === 404 || e?.statusCode === 410) {
            await supabase.from("push_subscriptions").delete().eq("id", sub.id);
          }
        }
      }
    }
  }
  return Response.json({ sent, errors: results }, { headers: cors });
});
