// A tiny stand-in for the Razorpay API, used only by the browser tests (never in production).
import { createServer } from "node:http";

let n = 0;
createServer((req, res) => {
  if (req.method === "POST" && req.url === "/v1/orders") {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const auth = req.headers.authorization ?? "";
      const ok = auth === `Basic ${Buffer.from("rzp_test_mock:mock_secret_for_tests").toString("base64")}`;
      if (!ok) {
        res.writeHead(401, { "Content-Type": "application/json" }).end(JSON.stringify({ error: "bad key" }));
        return;
      }
      const o = JSON.parse(body || "{}");
      n += 1;
      res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({ id: `order_mock_${Date.now()}_${n}`, amount: o.amount, currency: o.currency, status: "created" }));
    });
    return;
  }
  res.writeHead(404).end();
}).listen(3201, () => console.log("mock razorpay on 3201"));
