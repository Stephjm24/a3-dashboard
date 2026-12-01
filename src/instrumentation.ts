/** The production container enables retention cleanup only at runtime. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.A3_PURGE_EXPIRED !== "1") return;
  const { db } = await import("./lib/db");
  const { purgeExpired } = await import("./lib/privacy/user-data");
  async function run() {
    try {
      await purgeExpired(db);
    } catch {
      console.error("Expired sign-in record cleanup failed. Check database connectivity and run user-data purge.");
    } finally {
      setTimeout(run, 24 * 60 * 60 * 1000).unref();
    }
  }
  void run();
}
