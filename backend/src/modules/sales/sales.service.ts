import { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';
import { getNfseQueue } from '../../lib/queue.js';
import { CreateSaleInput, SalesQuery } from './sales.schemas.js';

export async function createSale(input: CreateSaleInput, userId: string, idempotencyKey: string) {
  // Check idempotency - return existing if found
  const existing = await prisma.sale.findUnique({
    where: { idempotencyKey },
  });

  if (existing) {
    return { sale: formatSale(existing), isNew: false };
  }

  const valorIss = new Prisma.Decimal(input.amount).mul(new Prisma.Decimal(input.aliquotaIss));

  try {
    const sale = await prisma.sale.create({
      data: {
        userId,
        idempotencyKey,
        serviceCode: input.serviceCode,
        description: input.description,
        amount: input.amount,
        aliquotaIss: input.aliquotaIss,
        valorIss,
        tomadorDocument: input.tomador.document,
        tomadorName: input.tomador.name,
        tomadorEmail: input.tomador.email,
      },
    });

    // Enqueue job for async processing
    const queue = getNfseQueue();
    await queue.add('process-nfse', { saleId: sale.id }, {
      jobId: sale.id, // Use saleId as jobId for idempotency
    });

    return { sale: formatSale(sale), isNew: true };
  } catch (error: unknown) {
    // Handle race condition: if another request created with same idempotency key
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      const existing = await prisma.sale.findUnique({
        where: { idempotencyKey },
      });
      if (existing) {
        return { sale: formatSale(existing), isNew: false };
      }
    }
    throw error;
  }
}

export async function getSaleById(saleId: string, userId: string) {
  const sale = await prisma.sale.findFirst({
    where: { id: saleId, userId },
  });

  if (!sale) return null;
  return formatSale(sale);
}

export async function listSales(userId: string, query: SalesQuery) {
  const where: Prisma.SaleWhereInput = { userId };
  if (query.status) {
    where.status = query.status;
  }

  const [sales, total] = await Promise.all([
    prisma.sale.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.sale.count({ where }),
  ]);

  return {
    data: sales.map(formatSale),
    pagination: {
      page: query.page,
      pageSize: query.pageSize,
      total,
    },
  };
}

function formatSale(sale: {
  id: string;
  idempotencyKey: string;
  status: string;
  serviceCode: string;
  description: string;
  amount: Prisma.Decimal;
  aliquotaIss: Prisma.Decimal;
  valorIss: Prisma.Decimal;
  tomadorDocument: string;
  tomadorName: string;
  tomadorEmail: string | null;
  nfseNumero: string | null;
  nfseCodigoVerif: string | null;
  protocol: string | null;
  errorMessage: string | null;
  attempts: number;
  processedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: sale.id,
    idempotencyKey: sale.idempotencyKey,
    status: sale.status,
    serviceCode: sale.serviceCode,
    description: sale.description,
    amount: Number(sale.amount),
    aliquotaIss: Number(sale.aliquotaIss),
    valorIss: Number(sale.valorIss),
    tomador: {
      document: sale.tomadorDocument,
      name: sale.tomadorName,
      email: sale.tomadorEmail,
    },
    nfse: sale.nfseNumero
      ? {
          numero: sale.nfseNumero,
          codigoVerificacao: sale.nfseCodigoVerif,
          protocol: sale.protocol,
        }
      : null,
    errorMessage: sale.errorMessage,
    attempts: sale.attempts,
    processedAt: sale.processedAt?.toISOString() ?? null,
    createdAt: sale.createdAt.toISOString(),
    updatedAt: sale.updatedAt.toISOString(),
  };
}
