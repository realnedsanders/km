import type { FastifyInstance } from "fastify";
import type { Store } from "../store.js";

export async function graphRoutes(app: FastifyInstance, store: Store): Promise<void> {
  app.get("/api/graph", async () => store.snapshot());

  app.get("/api/events", (req, reply) => {
    reply.raw.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    });
    const send = (msg: string) => reply.raw.write(`data: ${msg}\n\n`);
    const dispose = store.onChange(() => send("change"));
    send("hello");
    const keepalive = setInterval(() => reply.raw.write(": ping\n\n"), 15_000);
    req.raw.on("close", () => {
      clearInterval(keepalive);
      dispose();
    });
  });
}
