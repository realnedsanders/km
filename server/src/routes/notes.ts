import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { Store } from "../store.js";

const createSchema = z.object({
  id: z.string().min(1),
  title: z.string().optional(),
  tags: z.array(z.string()).optional(),
  body: z.string().optional(),
});

const updateSchema = z.object({
  title: z.string().optional(),
  tags: z.array(z.string()).optional(),
  body: z.string().optional(),
});

const renameSchema = z.object({
  id: z.string().min(1),
});

export async function noteRoutes(app: FastifyInstance, store: Store): Promise<void> {
  app.get<{ Params: { id: string } }>("/api/notes/:id", async (req) => {
    return store.getNote(req.params.id);
  });

  app.post("/api/notes", async (req) => {
    return store.createNote(createSchema.parse(req.body));
  });

  app.put<{ Params: { id: string } }>("/api/notes/:id", async (req) => {
    return store.updateNote(req.params.id, updateSchema.parse(req.body));
  });

  app.post<{ Params: { id: string } }>("/api/notes/:id/rename", async (req) => {
    const { id: newId } = renameSchema.parse(req.body);
    return store.renameNote(req.params.id, newId);
  });

  app.delete<{ Params: { id: string } }>("/api/notes/:id", async (req, reply) => {
    await store.deleteNote(req.params.id);
    reply.code(204);
  });
}
