/** Local development API. Email stays disabled unless CEOTR_SEND_EMAIL=1. */
import http from "node:http";
import handler from "../api/index.js";

const port = Number(process.env.CEOTR_API_PORT || 4341);
const host = "127.0.0.1";

if (!process.env.CEOTR_ADMIN_TOKEN) {
  console.error("Set CEOTR_ADMIN_TOKEN before starting the local API.");
  process.exit(1);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch (error) {
        reject(error);
      }
    });
    req.on("error", reject);
  });
}

const server = http.createServer(async (req, res) => {
  const site = req.headers["sec-fetch-site"];
  if (site && site !== "same-origin" && site !== "none" && !["GET", "HEAD", "OPTIONS"].includes(req.method || "")) {
    res.statusCode = 403;
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ success: false, message: "Cross-site writes are refused." }));
    return;
  }

  try {
    req.body = ["POST", "PUT", "PATCH"].includes(req.method || "") ? await readBody(req) : {};
  } catch {
    res.statusCode = 400;
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ success: false, message: "Request body must be JSON." }));
    return;
  }

  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.json = (body) => {
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify(body));
  };
  res.send = (body) => {
    res.end(body);
  };

  try {
    await handler(req, res);
  } catch (error) {
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({
        success: false,
        message: error instanceof Error ? error.message : "Request failed",
      }));
    }
  }
});

server.listen(port, host, () => {
  console.log(`CEOTR local API listening on http://${host}:${port}`);
});
