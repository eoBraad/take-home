import { loadEnv } from './config/env.js';

loadEnv();

import { Worker } from 'bullmq';
import { getRedisConfig } from './lib/redis.js';
import { prisma } from './lib/prisma.js';
import { NFSE_QUEUE } from './lib/queue.js';
import { processNfseEmission } from './jobs/nfse-emission.processor.js';
import { SaleStatus } from '@prisma/client';
import { dispatchWebhook } from './services/webhook.service.js';

const worker = new Worker(
  NFSE_QUEUE,
  processNfseEmission,
  {
    connection: getRedisConfig(),
    concurrency: 5,
  },
);

worker.on('ready', () => {
  console.log('[Worker] Ready and waiting for jobs...');
});

worker.on('completed', (job) => {
  console.log(`[Worker] Job ${job.id} completed`);
});

worker.on('failed', async (job, err) => {
  if (!job) return;

  console.error(`[Worker] Job ${job.id} failed (attempt ${job.attemptsMade}):`, err.message);

  // If all retries exhausted, mark sale as ERROR
  const maxAttempts = job.opts.attempts ?? 5;
  if (job.attemptsMade >= maxAttempts) {
    console.error(`[Worker] Job ${job.id} exhausted all ${maxAttempts} retries`);

    try {
      await prisma.sale.update({
        where: { id: job.data.saleId },
        data: {
          status: SaleStatus.ERROR,
          errorMessage: `Exhausted ${maxAttempts} retries. Last error: ${err.message}`,
          processedAt: new Date(),
        },
      });

      await dispatchWebhook({
        event: 'nfse.failed',
        saleId: job.data.saleId,
        status: 'ERROR',
        error: err.message,
        timestamp: new Date().toISOString(),
      });
    } catch (updateError) {
      console.error('[Worker] Failed to update sale status after exhausting retries:', updateError);
    }
  }
});

// Graceful shutdown
const shutdown = async () => {
  console.log('[Worker] Shutting down...');
  await worker.close();
  await prisma.$disconnect();
  process.exit(0);
};

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
