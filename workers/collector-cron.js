/**
 * Cloudflare Worker Cron Trigger for 24/7 Sampaloc Lake history collection (every 15 seconds) on Vercel + Turso.
 * Runs once per minute (* * * * *) and fires 4 collection calls spaced 15s apart (0s, 15s, 30s, 45s).
 *
 * Setup in Cloudflare Dashboard:
 * 1. Workers & Pages -> sampaloc-lake-collector -> Edit code -> paste this file -> Deploy.
 * 2. Settings -> Variables and Secrets:
 *      APP_URL          = https://sampaloc-lake-water-quality-dss-mon.vercel.app (no trailing slash)
 *      COLLECTOR_SECRET = <same secret set in Vercel env vars>                   (Encrypt as Secret)
 * 3. Settings -> Trigger Events -> Cron Triggers -> * * * * * (every 1 minute)
 */
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export default {
  async scheduled(_event, env, ctx) {
    if (!env.APP_URL || !env.COLLECTOR_SECRET) return;
    ctx.waitUntil(
      (async () => {
        const start = Date.now();
        for (let i = 0; i < 4; i++) {
          const wait = start + i * 15_000 - Date.now();
          if (wait > 0) await sleep(wait);
          try {
            await fetch(`${env.APP_URL}/api/collect`, {
              method: "POST",
              headers: { Authorization: `Bearer ${env.COLLECTOR_SECRET}` },
            });
          } catch {
            // Continue remaining ticks in this minute even if one call fails.
          }
        }
      })(),
    );
  },
};
