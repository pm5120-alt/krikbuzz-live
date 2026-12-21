import { generateVAPIDKeys, sendNotification } from "web-push";
import { z } from "zod";
import { query } from "./db";
import type { Ball } from "./cricket";

export const subscription = z.object({
  endpoint: z
    .string()
    .url()
    .max(1700)
    .refine((value) => {
      const url = new URL(value);
      return (
        url.protocol === "https:" &&
        !url.username &&
        !url.password &&
        !url.port &&
        /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|(?:[a-z0-9-]+\.)*push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)$/.test(
          url.hostname,
        )
      );
    }),
  keys: z.object({
    auth: z.string().regex(/^[\w-]{22}$/),
    p256dh: z.string().regex(/^[\w-]{87}$/),
  }),
});
let keys: ReturnType<typeof generateVAPIDKeys>;
export async function pushKey() {
  if (!keys) {
    await query("insert into wicket_keys values(1,$1) on conflict do nothing", [
      JSON.stringify(generateVAPIDKeys()),
    ]);
    keys = (await query("select keys from wicket_keys where id=1"))[0].keys;
  }
  return keys.publicKey;
}
export async function notifyWicket(ball: Ball) {
  const rows = await query("select subscription from wicket_subscriptions");
  if (!rows.length) return;
  await pushKey();
  for (let i = 0; i < rows.length; i += 10) {
    await Promise.all(
      rows.slice(i, i + 10).map(async ({ subscription: sub }) => {
        try {
          await sendNotification(
            sub,
            JSON.stringify({
              body:
                ball.striker +
                " is out (" +
                ball.wicket +
                ") off " +
                ball.bowler +
                ".",
              seq: ball.seq,
            }),
            {
              TTL: 60,
              timeout: 5000,
              vapidDetails: {
                ...keys,
                subject: "https://github.com/pm5120-alt/krikbuzz-live",
              },
            },
          );
        } catch (error) {
          if ([404, 410].includes((error as { statusCode: number }).statusCode))
            await query("delete from wicket_subscriptions where endpoint=$1", [
              sub.endpoint,
            ]);
          else console.warn("Wicket alert delivery failed");
        }
      }),
    );
  }
}
