import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  sendToPrefeitura,
  PrefeituraRejectionError,
  PrefeituraTransientError,
} from '../services/prefeitura.client.js';

describe('prefeitura.client', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('returns data on success response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve({
        success: true,
        data: {
          numero: '12345',
          codigoVerificacao: 'ABC123',
          dataEmissao: '2026-02-20T10:00:00Z',
        },
      }),
    }));

    const result = await sendToPrefeitura('<xml/>', 'serial-123');
    expect(result.numero).toBe('12345');
    expect(result.codigoVerificacao).toBe('ABC123');
  });

  it('throws PrefeituraRejectionError on 422', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false,
      status: 422,
      json: () => Promise.resolve({
        success: false,
        error: { code: 'E001', message: 'CNPJ invalido' },
      }),
    }));

    await expect(sendToPrefeitura('<xml/>', 'serial'))
      .rejects.toThrow(PrefeituraRejectionError);
  });

  it('throws PrefeituraTransientError on 500', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
      json: () => Promise.resolve({
        success: false,
        error: { code: 'E500', message: 'Erro interno' },
      }),
    }));

    await expect(sendToPrefeitura('<xml/>', 'serial'))
      .rejects.toThrow(PrefeituraTransientError);
  });

  it('throws PrefeituraTransientError on network failure', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('ECONNREFUSED')));

    await expect(sendToPrefeitura('<xml/>', 'serial'))
      .rejects.toThrow(PrefeituraTransientError);
  });

  it('rejection error contains code and message', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false,
      status: 422,
      json: () => Promise.resolve({
        success: false,
        error: { code: 'E002', message: 'Inscricao invalida' },
      }),
    }));

    try {
      await sendToPrefeitura('<xml/>', 'serial');
      expect.unreachable('Should have thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(PrefeituraRejectionError);
      expect((err as PrefeituraRejectionError).code).toBe('E002');
      expect((err as PrefeituraRejectionError).message).toBe('Inscricao invalida');
    }
  });
});
