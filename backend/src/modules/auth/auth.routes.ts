import { FastifyInstance } from 'fastify';
import { loginSchema } from './auth.schemas.js';
import { authenticateUser } from './auth.service.js';

export async function authRoutes(app: FastifyInstance) {
  app.post('/login', {
    config: {
      rateLimit: {
        max: 10,
        timeWindow: '1 minute',
      },
    },
  }, async (request, reply) => {
    const parsed = loginSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: 'Validation Error',
        details: parsed.error.flatten().fieldErrors,
      });
    }

    const user = await authenticateUser(parsed.data);
    if (!user) {
      return reply.status(401).send({
        error: 'Unauthorized',
        message: 'Invalid email or password',
      });
    }

    const payload = { sub: user.id, email: user.email, ip: request.ip };
    const token = app.jwt.sign(payload);

    return reply.send({
      accessToken: token,
      expiresIn: 3600,
    });
  });
}
