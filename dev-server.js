// Local development server that loads .env.local, serves static files, and runs /api/* Vercel handlers
const http = require("http");
const fs = require("fs");
const path = require("path");

const ROOT = __dirname;
const PORT = Number(process.env.PORT || 8765);

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (key && !(process.env[key] || "").trim()) {
      process.env[key] = val;
    }
  }
}

loadEnvFile(path.join(ROOT, ".env.local"));
loadEnvFile(path.join(ROOT, ".env"));

const createCheckoutHandler = require("./api/create-checkout-session");
const verifyCheckoutHandler = require("./api/verify-checkout");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
};

function enhanceRes(res) {
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.json = (data) => {
    if (!res.headersSent) {
      res.setHeader("Content-Type", "application/json; charset=utf-8");
    }
    res.end(JSON.stringify(data));
    return res;
  };
  return res;
}

const server = http.createServer(async (req, res) => {
  const urlObj = new URL(req.url, `http://${req.headers.host || "127.0.0.1"}`);
  const pathname = urlObj.pathname;

  if (pathname === "/api/create-checkout-session") {
    if (!(process.env.STRIPE_SECRET_KEY || "").trim()) loadEnvFile(path.join(ROOT, ".env.local"));
    return createCheckoutHandler(req, enhanceRes(res));
  }
  if (pathname === "/api/verify-checkout") {
    if (!(process.env.STRIPE_SECRET_KEY || "").trim()) loadEnvFile(path.join(ROOT, ".env.local"));
    return verifyCheckoutHandler(req, enhanceRes(res));
  }

  let relPath = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
  const safePath = path.normalize(relPath).replace(/^(\.\.[/\\])+/, "");
  const fullPath = path.join(ROOT, safePath);

  if (!fullPath.startsWith(ROOT)) {
    res.statusCode = 403;
    return res.end("Forbidden");
  }

  fs.readFile(fullPath, (err, content) => {
    if (err) {
      res.statusCode = 404;
      return res.end("Not Found");
    }
    const ext = path.extname(fullPath).toLowerCase();
    res.setHeader("Content-Type", MIME_TYPES[ext] || "application/octet-stream");
    res.end(content);
  });
});

server.listen(PORT, "127.0.0.1", () => {
  const configured = Boolean((process.env.STRIPE_SECRET_KEY || "").trim());
  console.log(`Starfall Chronicle server running at http://127.0.0.1:${PORT}/`);
  console.log(`STRIPE_SECRET_KEY loaded from .env.local: ${configured ? "YES" : "NO (waiting for key)"}`);
});
