import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";

const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
};
const root = new URL("../dist/", import.meta.url);
const port = Number(process.env.PORT ?? 4173);

createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, "http://localhost").pathname;
    const file = new URL(pathname === "/" ? "index.html" : pathname.slice(1), root);
    const type = types[extname(file.pathname)];
    if (!file.href.startsWith(root.href) || !type) throw new Error("Unknown path");
    const data = await readFile(file);
    response.writeHead(200, { "Content-Type": type }).end(data);
  } catch {
    response.writeHead(404).end("Not Found");
  }
}).listen(port, "127.0.0.1", () => console.log("http://127.0.0.1:" + port));
