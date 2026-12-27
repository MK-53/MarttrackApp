import app from "./app";
import { logger } from "./lib/logger";
import { db, joinTokensTable } from "@workspace/db";
import { lt } from "drizzle-orm";
import os from "node:os";

function lanUrls(port: number): string[] {
  return Object.values(os.networkInterfaces())
    .flat()
    .filter((i): i is os.NetworkInterfaceInfo => !!i && i.family === "IPv4" && !i.internal)
    .map(i => `http://${i.address}:${port}`);
}

const rawPort = process.env["PORT"] ?? "8080";

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

(async () => {
  await db.delete(joinTokensTable).where(lt(joinTokensTable.expiresAt, Date.now()));

  app.listen(port, (err) => {
    if (err) {
      logger.error({ err }, "Error listening on port");
      process.exit(1);
    }

    logger.info({ port }, "Server listening");
    const urls = lanUrls(port);
    if (urls.length) {
      console.log("\nPhones on the same network can connect to:");
      urls.forEach(u => console.log("  " + u));
      console.log("");
    }
  });
})();
