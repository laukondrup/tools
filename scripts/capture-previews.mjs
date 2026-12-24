import { createReadStream } from "node:fs";
import { mkdir } from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { findTools } from "./build.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const siteDir = path.resolve(__dirname, "..", "_site");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".ico": "image/x-icon",
};

function contentTypeFor(filename) {
  return (
    MIME_TYPES[path.extname(filename).toLowerCase()] ||
    "application/octet-stream"
  );
}

function createStaticServer(root) {
  return http.createServer((req, res) => {
    const requestPath = decodeURIComponent((req.url || "/").split("?")[0]);
    const cleanPath = requestPath.replace(/\/+$/, "") || "/";
    const fsPath = path.normalize(path.join(root, cleanPath));

    if (!fsPath.startsWith(root)) {
      res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Forbidden");
      return;
    }

    let finalPath = fsPath;
    if (requestPath.endsWith("/")) {
      finalPath = path.join(fsPath, "index.html");
    }

    createReadStream(finalPath)
      .on("error", () => {
        res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
        res.end("Not found");
      })
      .once("open", () => {
        res.writeHead(200, { "Content-Type": contentTypeFor(finalPath) });
      })
      .pipe(res);
  });
}

async function main() {
  const tools = await findTools();
  await mkdir(path.join(siteDir, "previews"), { recursive: true });
  const server = createStaticServer(siteDir);
  await new Promise((resolve) => server.listen(4173, "127.0.0.1", resolve));

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
  });

  try {
    for (const tool of tools) {
      const page = await context.newPage();
      try {
        await page.goto(`http://127.0.0.1:4173/${tool.href}?preview=1`, {
          waitUntil: "networkidle",
        });
        await page.waitForTimeout(500);
        await page.screenshot({
          path: path.join(siteDir, "previews", `${tool.slug}.jpg`),
          quality: 80,
        });
        console.log(`Captured ${tool.slug}`);
      } catch (error) {
        // The index shows the tool's name instead, so the rest can go live.
        console.warn(`No preview of ${tool.slug}: ${error.message}`);
      } finally {
        await page.close();
      }
    }
  } finally {
    await context.close();
    await browser.close();
    await new Promise((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve())),
    );
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
