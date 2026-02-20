import { z } from 'zod';

export const createSaleSchema = z.object({
  serviceCode: z.string().min(1).max(10),
  description: z.string().min(1).max(2000),
  amount: z.number().positive(),
  aliquotaIss: z.number().min(0).max(1),
  tomador: z.object({
    document: z.string().min(11).max(14),
    name: z.string().min(1).max(255),
    email: z.string().email().optional(),
  }),
});

export type CreateSaleInput = z.infer<typeof createSaleSchema>;

export const salesQuerySchema = z.object({
  status: z.enum(['PENDING', 'PROCESSING', 'SUCCESS', 'ERROR']).optional(),
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export type SalesQuery = z.infer<typeof salesQuerySchema>;
