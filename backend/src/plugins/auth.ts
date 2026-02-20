import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import jwt from '@fastify/jwt';
import { getEnv } from '../config/env.js';

export async function registerAuth(app: FastifyInstance) {
  const env = getEnv();

  await app.register(jwt, {
    secret: env.JWT_SECRET,
    sign: { expiresIn: '1h' },
  });

  app.decorate('authenticate', async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      await request.jwtVerify();

      if (request.user.ip !== request.ip) {
        reply.status(401).send({ error: 'Unauthorized', message: 'Token bound to a different IP address' });
        return;
      }
    } catch {
      reply.status(401).send({ error: 'Unauthorized', message: 'Invalid or expired token' });
    }
  });
}

declare module 'fastify' {
  interface FastifyInstance {
    authenticate: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
}

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: { sub: string; email: string; ip: string };
    user: { sub: string; email: string; ip: string };
  }
}
