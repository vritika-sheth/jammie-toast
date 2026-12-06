const { createServer } = require("node:http");
const { createReadStream } = require("node:fs");
const { basename, extname, resolve } = require("node:path");
const morning = require("../api/morning.js");

const publicTypes = { ".html": "text/html", ".css": "text/css", ".mjs": "text/javascript", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".webp": "image/webp" };
const root = resolve(__dirname, "..");
const server = createServer((req, res) => {
  const path = new URL(req.url, "http://localhost").pathname;
  if (path === "/api/morning") return void morning(req, res);
  const file = path === "/" ? "index.html" : basename(path);
  const type = publicTypes[extname(file)];
  if (!type || (path !== "/" && path !== "/" + file)) {
    res.writeHead(404).end();
    return;
  }
  const stream = createReadStream(resolve(root, file));
  stream.once("open", () => { res.setHeader("Content-Type", type.startsWith("image/") ? type : type + "; charset=utf-8"); stream.pipe(res); });
  stream.once("error", () => res.writeHead(404).end());
});
server.listen(Number(process.env.PORT ?? 8000), "127.0.0.1", () => {
  console.log("First Morning listening at http://127.0.0.1:" + server.address().port);
});
