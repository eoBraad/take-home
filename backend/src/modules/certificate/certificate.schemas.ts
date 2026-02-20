import { z } from 'zod';

export const certificateResponseSchema = z.object({
  id: z.string().uuid(),
  label: z.string(),
  serialNumber: z.string().nullable(),
  expiresAt: z.string().nullable(),
  status: z.enum(['ACTIVE', 'EXPIRED', 'REVOKED']),
  createdAt: z.string(),
});

export type CertificateResponse = z.infer<typeof certificateResponseSchema>;
