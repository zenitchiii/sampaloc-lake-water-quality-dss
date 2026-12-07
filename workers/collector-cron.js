/**
 * Cloudflare Worker Cron Trigger for 24/7 Sampaloc Lake history collection on Vercel + Turso.
 *
 * Setup in Cloudflare Dashboard:
 * 1. Workers & Pages -> Create -> Start with Hello World! -> paste this file -> Deploy.
 * 2. Settings -> Variables and Secrets:
 *      APP_URL          = https://your-vercel-domain.vercel.app   (no trailing slash)
 *      COLLECTOR_SECRET = <same secret set in Vercel env vars>    (Encrypt as Secret)
 * 3. Settings -> Trigger Events -> Cron Triggers -> Add: * * * * *  (every 1 minute)
 */
export default {
  async scheduled(_event, env, ctx) {
    if (!env.APP_URL || !env.COLLECTOR_SECRET) return;
    ctx.waitUntil(
      fetch(`${env.APP_URL}/api/collect`, {
        method: "POST",
        headers: { Authorization: `Bearer ${env.COLLECTOR_SECRET}` },
      }),
    );
  },
};
