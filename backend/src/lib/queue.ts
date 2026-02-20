import { Queue } from 'bullmq';
import { getRedisConfig } from './redis.js';

export const NFSE_QUEUE = 'nfse-emission';

let _queue: Queue | null = null;

export function getNfseQueue(): Queue {
  if (_queue) return _queue;

  _queue = new Queue(NFSE_QUEUE, {
    connection: getRedisConfig(),
    defaultJobOptions: {
      attempts: 5,
      backoff: {
        type: 'exponential',
        delay: 3000,
      },
      removeOnComplete: { count: 1000 },
      removeOnFail: { count: 5000 },
    },
  });

  return _queue;
}
