import http from "node:http";
import { server as wisp } from "@mercuryworkshop/wisp-js/server";

const port = Number(process.env.PORT) || 5001;
const activeSockets = new Set();
const MAX_SOCKETS = 128;

const server = http.createServer((req, res) => {
  if (req.url === "/health") {
    const mem = process.memoryUsage();
    res.writeHead(200, { "Content-Type": "application/json" });
    return res.end(
      JSON.stringify({
        ok: true,
        sockets: activeSockets.size,
        rssMB: Math.round(mem.rss / 1024 / 1024),
        heapUsedMB: Math.round(mem.heapUsed / 1024 / 1024),
      })
    );
  }
  res.writeHead(200, { "Content-Type": "text/plain" });
  res.end("OK");
});

server.requestTimeout = 30_000;
server.headersTimeout = 15_000;
server.keepAliveTimeout = 65_000;

server.on("clientError", (err, socket) => {
  if (socket.writable) {
    socket.end("HTTP/1.1 400 Bad Request\r\n\r\n");
  }
  socket.destroy();
});

server.on("upgrade", (req, socket, head) => {
  const upgradeHeader = (req.headers.upgrade || "").toLowerCase();
  if (upgradeHeader !== "websocket") {
    socket.write("HTTP/1.1 426 Upgrade Required\r\n\r\n");
    socket.destroy();
    return;
  }

  if (activeSockets.size >= MAX_SOCKETS) {
    socket.write("HTTP/1.1 503 Service Unavailable\r\n\r\n");
    socket.destroy();
    return;
  }

  activeSockets.add(socket);
  socket.setTimeout(120_000);
  socket.setKeepAlive(true, 15_000);

  const cleanup = () => activeSockets.delete(socket);
  socket.once("close", cleanup);
  socket.once("error", cleanup);
  socket.once("timeout", () => {
    cleanup();
    socket.destroy();
  });

  console.log("Upgrade request:", req.url, req.headers["sec-websocket-protocol"]);

  try {
    wisp.routeRequest(req, socket, head);
  } catch (err) {
    console.error("Wisp route error:", err);
    cleanup();
    socket.destroy();
  }
});

setInterval(() => {
  const mem = process.memoryUsage();
  console.log(
    `[stats] sockets=${activeSockets.size} rss=${Math.round(mem.rss / 1024 / 1024)}MB heap=${Math.round(mem.heapUsed / 1024 / 1024)}MB`
  );
}, 15_000).unref();

server.listen(port, "0.0.0.0", () => {
  console.log(`Listening on port ${port}`);
});
