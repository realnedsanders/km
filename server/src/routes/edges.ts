import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { Store } from "../store.js";

const createSchema = z.object({
  id: z.string().optional(),
  source: z.string().min(1),
  target: z.string().min(1),
  tag: z.string().min(1),
  weight: z.number().positive().optional(),
  directed: z.boolean().optional(),
});

const patchSchema = z.object({
  source: z.string().min(1).optional(),
  target: z.string().min(1).optional(),
  tag: z.string().min(1).optional(),
  weight: z.number().positive().optional(),
  directed: z.boolean().optional(),
});

export async function edgeRoutes(app: FastifyInstance, store: Store): Promise<void> {
  app.get("/api/edges", async () => ({ edges: store.listEdges() }));

  app.post("/api/edges", async (req) => {
    return store.createEdge(createSchema.parse(req.body));
  });

  app.patch<{ Params: { id: string } }>("/api/edges/:id", async (req) => {
    return store.updateEdge(req.params.id, patchSchema.parse(req.body));
  });

  app.delete<{ Params: { id: string } }>("/api/edges/:id", async (req, reply) => {
    await store.deleteEdge(req.params.id);
    reply.code(204);
  });
}
