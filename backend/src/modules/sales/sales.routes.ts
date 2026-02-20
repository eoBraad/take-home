import { FastifyInstance } from 'fastify';
import { randomUUID } from 'node:crypto';
import { createSaleSchema, salesQuerySchema } from './sales.schemas.js';
import { createSale, getSaleById, listSales } from './sales.service.js';

export async function salesRoutes(app: FastifyInstance) {
  app.addHook('onRequest', app.authenticate);

  app.post('/', async (request, reply) => {
    const parsed = createSaleSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: 'Validation Error',
        details: parsed.error.flatten().fieldErrors,
      });
    }

    // Idempotency key from header or auto-generate
    const idempotencyKey =
      (request.headers['idempotency-key'] as string) || randomUUID();

    const user = request.user;
    const { sale, isNew } = await createSale(parsed.data, user.sub, idempotencyKey);

    return reply.status(isNew ? 202 : 200).send(sale);
  });

  app.get('/', async (request) => {
    const parsed = salesQuerySchema.safeParse(request.query);
    const query = parsed.success ? parsed.data : { page: 1, pageSize: 20 };

    const user = request.user;
    return listSales(user.sub, query);
  });

  app.get('/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const user = request.user;

    const sale = await getSaleById(id, user.sub);
    if (!sale) {
      return reply.status(404).send({ error: 'Not Found', message: 'Sale not found' });
    }

    return sale;
  });
}
