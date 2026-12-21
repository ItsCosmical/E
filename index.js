import http from "node:http";
import { server as wisp } from "@mercuryworkshop/wisp-js/server";

const port = process.env.PORT || 5001;

const server = http.createServer((req, res) => {
  res.writeHead(200, { "Content-Type": "text/plain" });
  res.end("OK");
});

server.on("upgrade", (req, socket, head) => {
  console.log("Upgrade request:", req.url, req.headers["sec-websocket-protocol"]);
  wisp.routeRequest(req, socket, head);
});

server.listen(port, "0.0.0.0", () => {
  console.log(`Listening on port ${port}`);
});
