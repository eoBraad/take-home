import { Job } from 'bullmq';
import { SaleStatus } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { decrypt } from '../services/crypto.service.js';
import { buildNfseXml } from '../services/xml-builder.service.js';
import { signXml } from '../services/xml-signer.service.js';
import {
  sendToPrefeitura,
  PrefeituraRejectionError,
  PrefeituraTransientError,
} from '../services/prefeitura.client.js';
import { dispatchWebhook } from '../services/webhook.service.js';

interface NfseJobData {
  saleId: string;
}

export async function processNfseEmission(job: Job<NfseJobData>): Promise<void> {
  const { saleId } = job.data;
  const logger = console;

  logger.log(`[Worker] Processing sale ${saleId} (attempt ${job.attemptsMade + 1})`);

  // Step 1: Load sale and verify it's still PENDING
  const sale = await prisma.sale.findUnique({ where: { id: saleId } });
  if (!sale) {
    logger.warn(`[Worker] Sale ${saleId} not found, skipping`);
    return;
  }

  if (sale.status !== SaleStatus.PENDING && sale.status !== SaleStatus.PROCESSING) {
    logger.log(`[Worker] Sale ${saleId} status is ${sale.status}, skipping`);
    return;
  }

  // Step 2: Optimistic lock - set to PROCESSING
  const updated = await prisma.sale.updateMany({
    where: { id: saleId, status: SaleStatus.PENDING },
    data: { status: SaleStatus.PROCESSING, attempts: { increment: 1 } },
  });

  // If no rows updated, either already processing or another worker got it
  if (updated.count === 0 && sale.status === SaleStatus.PENDING) {
    logger.log(`[Worker] Sale ${saleId} already picked up by another worker`);
    return;
  }

  // Step 3: Load user's active certificate
  const certificate = await prisma.certificate.findFirst({
    where: { userId: sale.userId, status: 'ACTIVE' },
    orderBy: { createdAt: 'desc' },
  });

  if (!certificate) {
    await prisma.sale.update({
      where: { id: saleId },
      data: {
        status: SaleStatus.ERROR,
        errorMessage: 'No active certificate found for user',
        processedAt: new Date(),
      },
    });
    logger.error(`[Worker] No active certificate for user ${sale.userId}`);
    return;
  }

  // Decrypt certificate password (Prisma returns Uint8Array, crypto needs Buffer)
  const pfxPassword = decrypt({
    ciphertext: Buffer.from(certificate.passwordEncrypted),
    iv: Buffer.from(certificate.passwordIv),
    authTag: Buffer.from(certificate.passwordAuthTag),
  });

  // Step 4: Build XML
  const xml = buildNfseXml({
    saleId: sale.id,
    serviceCode: sale.serviceCode,
    description: sale.description,
    amount: Number(sale.amount),
    aliquotaIss: Number(sale.aliquotaIss),
    valorIss: Number(sale.valorIss),
    tomadorDocument: sale.tomadorDocument,
    tomadorName: sale.tomadorName,
    tomadorEmail: sale.tomadorEmail,
  });

  // Step 5: Sign XML
  const signedXml = signXml(xml, Buffer.from(certificate.pfxData), pfxPassword);

  // Step 6: Send to Prefeitura Mock
  try {
    const result = await sendToPrefeitura(
      signedXml,
      certificate.serialNumber ?? 'unknown',
    );

    // Step 7a: Success
    await prisma.sale.update({
      where: { id: saleId },
      data: {
        status: SaleStatus.SUCCESS,
        nfseNumero: result.numero,
        nfseCodigoVerif: result.codigoVerificacao,
        nfseXml: signedXml,
        protocol: result.numero,
        processedAt: new Date(),
      },
    });

    logger.log(`[Worker] Sale ${saleId} SUCCESS - NFS-e ${result.numero}`);

    // Dispatch webhook
    await dispatchWebhook({
      event: 'nfse.authorized',
      saleId,
      status: 'SUCCESS',
      nfse: {
        numero: result.numero,
        codigoVerificacao: result.codigoVerificacao,
        protocol: result.numero,
      },
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    if (error instanceof PrefeituraRejectionError) {
      // Step 7b: Definitive rejection - do NOT retry
      await prisma.sale.update({
        where: { id: saleId },
        data: {
          status: SaleStatus.ERROR,
          errorMessage: `[${error.code}] ${error.message}`,
          processedAt: new Date(),
        },
      });

      logger.warn(`[Worker] Sale ${saleId} REJECTED: ${error.message}`);

      await dispatchWebhook({
        event: 'nfse.rejected',
        saleId,
        status: 'ERROR',
        error: `[${error.code}] ${error.message}`,
        timestamp: new Date().toISOString(),
      });

      return; // Don't throw - no retry for rejections
    }

    if (error instanceof PrefeituraTransientError) {
      // Step 7c: Transient error - throw to trigger BullMQ retry
      await prisma.sale.update({
        where: { id: saleId },
        data: {
          status: SaleStatus.PENDING, // Reset to PENDING for retry
          errorMessage: error.message,
        },
      });

      logger.warn(`[Worker] Sale ${saleId} transient error: ${error.message}`);
      throw error; // BullMQ will retry
    }

    // Unknown error - treat as transient
    const msg = error instanceof Error ? error.message : 'Unknown error';
    await prisma.sale.update({
      where: { id: saleId },
      data: {
        status: SaleStatus.PENDING,
        errorMessage: msg,
      },
    });

    throw error;
  }
}
