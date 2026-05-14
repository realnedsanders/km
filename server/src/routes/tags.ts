import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { Store } from "../store.js";

const createSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1).optional(),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .optional(),
});

const patchSchema = z.object({
  label: z.string().min(1).optional(),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .optional(),
});

export async function tagRoutes(app: FastifyInstance, store: Store): Promise<void> {
  app.get("/api/tags", async () => ({ tags: store.listTags() }));

  app.post("/api/tags", async (req) => {
    const input = createSchema.parse(req.body);
    return store.createTag(input);
  });

  app.patch<{ Params: { id: string } }>("/api/tags/:id", async (req) => {
    const patch = patchSchema.parse(req.body);
    return store.updateTag(req.params.id, patch);
  });

  app.delete<{ Params: { id: string } }>("/api/tags/:id", async (req, reply) => {
    await store.deleteTag(req.params.id);
    reply.code(204);
  });
}
