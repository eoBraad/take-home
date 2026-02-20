import { getEnv } from '../config/env.js';

interface PrefeituraSuccessResponse {
  success: true;
  data: {
    numero: string;
    codigoVerificacao: string;
    dataEmissao: string;
  };
}

interface PrefeituraErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
  };
}

type PrefeituraResponse = PrefeituraSuccessResponse | PrefeituraErrorResponse;

export class PrefeituraRejectionError extends Error {
  constructor(
    public code: string,
    message: string,
  ) {
    super(message);
    this.name = 'PrefeituraRejectionError';
  }
}

export class PrefeituraTransientError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PrefeituraTransientError';
  }
}

export async function sendToPrefeitura(
  xml: string,
  certificateSerial: string,
): Promise<PrefeituraSuccessResponse['data']> {
  const env = getEnv();
  const url = `${env.PREFEITURA_URL}/nfse`;

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ xml, certificateSerial }),
      signal: AbortSignal.timeout(30_000),
    });
  } catch (error) {
    throw new PrefeituraTransientError(
      `Network error calling prefeitura: ${error instanceof Error ? error.message : 'Unknown'}`,
    );
  }

  const body = (await response.json()) as PrefeituraResponse;

  if (response.ok && body.success) {
    return body.data;
  }

  if (response.status === 422 && !body.success) {
    // Definitive rejection - should NOT retry
    throw new PrefeituraRejectionError(body.error.code, body.error.message);
  }

  // Transient error - SHOULD retry
  throw new PrefeituraTransientError(
    !body.success ? body.error.message : `Unexpected status ${response.status}`,
  );
}
