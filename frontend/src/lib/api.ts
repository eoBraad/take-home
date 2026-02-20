const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem('token');
  const headers: Record<string, string> = {
    ...((options.headers as Record<string, string>) || {}),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  if (!(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(`${API_URL}${path}`, { ...options, headers });

  if (res.status === 401) {
    localStorage.removeItem('token');
    window.location.href = '/login';
    throw new Error('Unauthorized');
  }

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message || body.error || `HTTP ${res.status}`);
  }

  return res.json();
}

export interface LoginResponse {
  accessToken: string;
  expiresIn: number;
}

export interface Certificate {
  id: string;
  label: string;
  serialNumber: string | null;
  expiresAt: string | null;
  status: string;
  createdAt: string;
}

export interface Tomador {
  document: string;
  name: string;
  email: string | null;
}

export interface Nfse {
  numero: string;
  codigoVerificacao: string;
  protocol: string;
}

export interface Sale {
  id: string;
  idempotencyKey: string;
  status: 'PENDING' | 'PROCESSING' | 'SUCCESS' | 'ERROR';
  serviceCode: string;
  description: string;
  amount: number;
  aliquotaIss: number;
  valorIss: number;
  tomador: Tomador;
  nfse: Nfse | null;
  errorMessage: string | null;
  attempts: number;
  processedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SalesResponse {
  data: Sale[];
  pagination: { page: number; pageSize: number; total: number };
}

export const api = {
  login: (email: string, password: string) =>
    request<LoginResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  uploadCertificate: (file: File, label: string, password: string) => {
    const form = new FormData();
    form.append('file', file);
    form.append('label', label);
    form.append('password', password);
    return request<Certificate>('/certificates', { method: 'POST', body: form });
  },

  listCertificates: () =>
    request<{ data: Certificate[] }>('/certificates'),

  createSale: (data: {
    serviceCode: string;
    description: string;
    amount: number;
    aliquotaIss: number;
    tomador: { document: string; name: string; email?: string };
  }) =>
    request<Sale>('/sales', {
      method: 'POST',
      body: JSON.stringify(data),
      headers: { 'Idempotency-Key': crypto.randomUUID() },
    }),

  listSales: (page = 1, pageSize = 20, status?: string) => {
    const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
    if (status) params.set('status', status);
    return request<SalesResponse>(`/sales?${params}`);
  },

  getSale: (id: string) => request<Sale>(`/sales/${id}`),
};
