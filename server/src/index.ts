import Fastify from "fastify";
import cors from "@fastify/cors";
import { ZodError } from "zod";
import { Store, StoreError } from "./store.js";
import { tagRoutes } from "./routes/tags.js";
import { noteRoutes } from "./routes/notes.js";
import { edgeRoutes } from "./routes/edges.js";
import { graphRoutes } from "./routes/graph.js";

const PORT = Number(process.env.KM_SERVER_PORT ?? 4000);
const HOST = process.env.KM_SERVER_HOST ?? "0.0.0.0";
const DATA_DIR = process.env.KM_DATA_DIR ?? "/app/data";

async function main(): Promise<void> {
  const store = new Store({ dataDir: DATA_DIR });
  await store.init();

  const app = Fastify({ logger: true }).withTypeProvider();
  await app.register(cors, { origin: true });

  app.setErrorHandler((err, _req, reply) => {
    if (err instanceof StoreError) {
      reply.code(err.statusCode).send({ error: err.message, details: err.details });
      return;
    }
    if (err instanceof ZodError) {
      reply.code(400).send({ error: "Invalid request body", issues: err.issues });
      return;
    }
    app.log.error(err);
    reply.code(500).send({ error: err.message ?? "Internal Server Error" });
  });

  app.get("/api/health", async () => ({ ok: true }));

  await tagRoutes(app, store);
  await noteRoutes(app, store);
  await edgeRoutes(app, store);
  await graphRoutes(app, store);

  const shutdown = async (signal: string) => {
    app.log.info({ signal }, "shutting down");
    await app.close();
    await store.close();
    process.exit(0);
  };
  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));

  await app.listen({ host: HOST, port: PORT });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
