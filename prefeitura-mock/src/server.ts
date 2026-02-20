import Fastify from 'fastify';
import { randomBytes } from 'node:crypto';

const app = Fastify({
  logger: true,
});

// Possible rejection errors (simulated business rules)
const REJECTION_ERRORS = [
  { code: 'E001', message: 'CNPJ do prestador nao cadastrado na prefeitura' },
  { code: 'E002', message: 'Inscricao municipal invalida ou nao encontrada' },
  { code: 'E003', message: 'Servico nao permitido para o municipio informado' },
  { code: 'E004', message: 'Dados do tomador incompletos ou invalidos' },
];

const TRANSIENT_ERRORS = [
  { code: 'E500', message: 'Erro interno no sistema da prefeitura' },
  { code: 'E503', message: 'Sistema da prefeitura temporariamente indisponivel' },
];

app.post('/nfse', async (request, reply) => {
  const body = request.body as { xml?: string; certificateSerial?: string };

  if (!body.xml) {
    return reply.status(400).send({
      success: false,
      error: { code: 'E400', message: 'XML is required' },
    });
  }

  // Simulate processing delay (1.5s to 2.5s)
  await new Promise((resolve) => setTimeout(resolve, 1500 + Math.random() * 1000));

  const roll = Math.random();

  if (roll < 0.70) {
    // 70% success
    const numero = String(Date.now()).slice(-10);
    const codigoVerificacao = randomBytes(4).toString('hex').toUpperCase();

    return reply.status(200).send({
      success: true,
      data: {
        numero,
        codigoVerificacao,
        dataEmissao: new Date().toISOString(),
      },
    });
  }

  if (roll < 0.90) {
    // 20% business rejection (definitive - no retry)
    const error = REJECTION_ERRORS[Math.floor(Math.random() * REJECTION_ERRORS.length)];
    return reply.status(422).send({
      success: false,
      error,
    });
  }

  // 10% transient error (should retry)
  const error = TRANSIENT_ERRORS[Math.floor(Math.random() * TRANSIENT_ERRORS.length)];
  return reply.status(500).send({
    success: false,
    error,
  });
});

app.get('/health', async () => ({
  status: 'ok',
  service: 'prefeitura-mock',
  timestamp: new Date().toISOString(),
}));

const start = async () => {
  try {
    await app.listen({ port: 4000, host: '0.0.0.0' });
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
};

start();
