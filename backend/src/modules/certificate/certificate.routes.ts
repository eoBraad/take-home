import { FastifyInstance } from 'fastify';
import { uploadCertificate, listCertificates } from './certificate.service.js';

export async function certificateRoutes(app: FastifyInstance) {
  // All certificate routes require authentication
  app.addHook('onRequest', app.authenticate);

  app.post('/', async (request, reply) => {
    const data = await request.file();

    if (!data) {
      return reply.status(400).send({
        error: 'Validation Error',
        message: 'A .pfx file is required',
      });
    }

    const pfxBuffer = await data.toBuffer();
    const fields = data.fields as Record<string, { value?: string }>;

    const label = fields.label?.value;
    const password = fields.password?.value;

    if (!label || !password) {
      return reply.status(400).send({
        error: 'Validation Error',
        message: 'Fields "label" and "password" are required',
      });
    }

    const filename = data.filename?.toLowerCase() ?? '';
    if (!filename.endsWith('.pfx') && !filename.endsWith('.p12')) {
      return reply.status(400).send({
        error: 'Validation Error',
        message: 'File must be a .pfx or .p12 certificate',
      });
    }

    const user = request.user;
    const result = await uploadCertificate({
      userId: user.sub,
      label,
      pfxBuffer,
      password,
    });

    return reply.status(201).send(result);
  });

  app.get('/', async (request) => {
    const user = request.user;
    const certificates = await listCertificates(user.sub);
    return { data: certificates };
  });
}
