# NFS-e Emissor Simplificado

Sistema full stack containerizado para simular a emissão de Notas Fiscais de Serviço eletrônicas (NFS-e), com processamento assíncrono via fila e Prefeitura mockada.

## Como Rodar

### Pré-requisitos
- Docker e Docker Compose instalados

### Subir o sistema

```bash
# 1. Clone o repositório
git clone <repo-url> && cd take-home

# 2. Copie o arquivo de variáveis de ambiente
cp .env.example .env

# 3. Suba todos os serviços
docker compose up --build
```

Aguarde até ver nos logs:
- `api-1 | Server listening at http://...`
- `worker-1 | [Worker] Ready and waiting for jobs...`

### Acessar

| Serviço | URL | Descrição |
|---------|-----|-----------|
| **App (Nginx)** | http://localhost | Reverse proxy — ponto único de acesso |
| **Frontend** | http://localhost:5173 | Acesso direto ao frontend |
| **API** | http://localhost:3001 | Acesso direto à API |
| **Prefeitura Mock** | http://localhost:4001 | Mock da prefeitura |

> **Recomendado:** Acesse via `http://localhost` (Nginx proxy). O proxy roteia `/auth/*`, `/certificates*`, `/sales*`, `/health` para a API e todo o resto para o frontend.

### Credenciais de demo

| Campo | Valor |
|-------|-------|
| Email | `admin@admin.com` |
| Senha | `admin123` |

O usuário é criado automaticamente via seed na primeira execução.

---

## Variáveis de Ambiente

Todas configuradas via `.env` (copie de `.env.example`):

| Variável | Descrição | Default |
|----------|-----------|---------|
| `DATABASE_URL` | Connection string do PostgreSQL | `postgresql://nfse:nfse_secret@db:5432/nfse_db` |
| `DB_USER` / `DB_PASSWORD` / `DB_NAME` | Credenciais do Postgres | `nfse` / `nfse_secret` / `nfse_db` |
| `REDIS_HOST` / `REDIS_PORT` / `REDIS_PASSWORD` | Conexão Redis | `redis` / `6379` / `redis_secret` |
| `JWT_SECRET` | Chave para assinar tokens JWT (min 32 chars) | Definido no .env.example |
| `CERT_ENCRYPTION_KEY` | Chave AES-256 (64 chars hex = 32 bytes) para criptografar senhas de certificados | Definido no .env.example |
| `PREFEITURA_URL` | URL interna do serviço de prefeitura mock | `http://prefeitura-mock:4000` |
| `WEBHOOK_URL` | URL para receber callbacks de NFS-e emitidas (opcional) | vazio |
| `CORS_ORIGIN` | Origens permitidas no CORS | `http://localhost:5173` |

---

## Endpoints da API

### Autenticação

```
POST /auth/login
Body: { "email": "admin@admin.com", "password": "admin123" }
Response: { "accessToken": "eyJ...", "expiresIn": 3600 }
```

### Certificados (requer Bearer token)

```
POST /certificates
Content-Type: multipart/form-data
Fields: file (.pfx), label (string), password (string)
Response 201: { id, label, serialNumber, expiresAt, status, createdAt }

GET /certificates
Response: { data: [{ id, label, serialNumber, expiresAt, status, createdAt }] }
```

### Vendas / NFS-e (requer Bearer token)

```
POST /sales
Headers: Idempotency-Key (opcional, auto-gerado se ausente)
Body: {
  "serviceCode": "0107",
  "description": "Desenvolvimento de software",
  "amount": 15000.00,
  "aliquotaIss": 0.05,
  "tomador": {
    "document": "12345678000199",
    "name": "Empresa Tomadora Ltda",
    "email": "financeiro@empresa.com"
  }
}
Response 202: { id, idempotencyKey, status: "PENDING", ... }

GET /sales?page=1&pageSize=20&status=SUCCESS
Response: { data: [...], pagination: { page, pageSize, total } }

GET /sales/:id
Response: { id, status, nfse: { numero, codigoVerificacao, protocol }, ... }
```

### Health Check

```
GET /health
Response: { "status": "ok", "timestamp": "..." }
```

---

## Arquitetura

```
┌─────────────┐     ┌──────────┐     ┌─────────────────┐
│   Frontend   │────▶│   API    │────▶│      Redis      │
│  (React/NG)  │     │ (Fastify)│     │    (BullMQ)     │
└─────────────┘     └────┬─────┘     └───────┬─────────┘
                         │                    │
                    ┌────▼─────┐         ┌────▼──────────┐
                    │ Postgres │         │    Worker      │
                    │   (DB)   │◀────────│  (BullMQ)     │
                    └──────────┘         └────┬──────────┘
                                              │
                                         ┌────▼──────────┐
                                         │  Prefeitura   │
                                         │    Mock       │
                                         └──────────────┘
```

### Serviços Docker Compose

| Serviço | Imagem | Descrição |
|---------|--------|-----------|
| `db` | postgres:16-alpine | Banco de dados principal |
| `redis` | redis:7-alpine | Fila de mensagens (BullMQ) |
| `api` | Node 20 + Fastify | API REST, roda migrations + seed no startup |
| `worker` | Node 20 + BullMQ | Processa emissão de NFS-e em background |
| `prefeitura-mock` | Node 20 + Fastify | Simula webservice da prefeitura |
| `frontend` | Nginx + React | Dashboard SPA |

A API e o Worker compartilham o **mesmo codebase e imagem Docker**, com entrypoints diferentes (`server.js` vs `worker.js`).

---

## Decisões de Arquitetura e Trade-offs

### 1. Assinatura XML (simplificada)

**O que foi feito:** A "assinatura" usa HMAC-SHA256 com o conteúdo do arquivo .pfx como material de chave, gerando um digest SHA-256 do XML e inserindo um elemento `<Signature>` no padrão XMLDsig.

**Em produção:** Seria necessário usar `xml-crypto` ou `xml-dsig` para criar uma assinatura enveloped real com RSA-SHA256, usando o certificado X.509 extraído do .pfx. O padrão segue W3C XML Signature com canonicalização C14N.

**Trade-off:** Simplificação que demonstra o conceito sem adicionar dependências pesadas de PKI.

### 2. Criptografia da senha do certificado (AES-256-GCM)

**O que foi feito:** A senha do .pfx é criptografada com AES-256-GCM usando uma chave mestra de 32 bytes (`CERT_ENCRYPTION_KEY` via env). Cada senha tem IV (12 bytes) e auth tag (16 bytes) únicos, armazenados em colunas separadas no banco (BYTEA).

**Por que AES-256-GCM:** Fornece confidencialidade + autenticidade. O auth tag garante que o ciphertext não foi adulterado. Isso é significativamente mais seguro que base64 (que é encoding, não criptografia) e atende ao requisito OWASP de não armazenar segredos em plaintext.

**Detalhe:** Após decriptar a senha para uso no worker, o buffer é zerado na memória (`Buffer.fill(0)`).

### 3. Idempotência

**O que foi feito:** O endpoint POST /sales aceita um header `Idempotency-Key`. A chave é armazenada com constraint UNIQUE no banco. Se a mesma chave for enviada duas vezes, o sistema retorna a sale existente (HTTP 200) em vez de criar uma duplicata (HTTP 202).

**Race condition:** Se duas requests simultâneas passam pelo `findUnique`, a segunda falha no `INSERT` com erro P2002 (unique constraint violation) e faz fallback para retornar o registro existente.

### 4. Retry com backoff exponencial

**O que foi feito:** BullMQ configurado com 5 tentativas e backoff exponencial (3s, 6s, 12s, 24s, 48s). O worker distingue entre:
- **Rejeição definitiva (422):** Marca como ERROR, não retenta
- **Erro transiente (500/timeout):** Retenta com backoff
- **Retries exauridos:** Marca como ERROR e dispara webhook de falha

### 5. Optimistic locking no worker

**O que foi feito:** O worker usa `UPDATE ... WHERE status = 'PENDING'` para adquirir o lock. Se `rowCount = 0`, outro worker já pegou o job. Isso previne processamento duplicado mesmo com concorrência de 5 workers.

### 6. Separação API vs Worker

**O que foi feito:** Mesma imagem Docker, entrypoints diferentes. Isso permite escalar workers independentemente da API (`docker compose up --scale worker=3`).

**Trade-off:** Compartilhar a imagem evita duplicação de build, mas acopla deploy. Em produção com Kubernetes, seriam Deployments separados da mesma imagem.

### 7. Prefeitura Mock como serviço separado

**O que foi feito:** Serviço Fastify independente com seu próprio Dockerfile. Comunicação via HTTP interno (`http://prefeitura-mock:4000/nfse`).

**Comportamento:** Delay de 1.5-2.5s, 70% sucesso, 20% rejeição (4 tipos de erro de negócio), 10% erro transiente. Simula condições reais de integração.

### 8. Webhook

**O que foi feito:** Fire-and-forget com HMAC-SHA256 no header (`X-Webhook-Signature`). Inclui timestamp para proteção contra replay attacks. Configurável via `WEBHOOK_URL` no .env.

---

### 9. Reverse Proxy (Nginx)

**O que foi feito:** Nginx como ponto único de entrada na porta 80, roteando `/auth/*`, `/certificates*`, `/sales*`, `/health` para a API e todo o resto para o frontend. Headers `X-Real-IP` e `X-Forwarded-For` propagados.

### 10. N8n Workflow

**O que foi feito:** Exportado um workflow N8n (`n8n/nfse-webhook-workflow.json`) que recebe o webhook via `POST /nfse-webhook`, separa eventos de sucesso e erro, e extrai os campos relevantes. Para usar, importe no N8n e configure `WEBHOOK_URL` no .env apontando para a URL do webhook no N8n.

---

## Diferenciais Implementados

| Bônus | Status |
|-------|--------|
| Retries/backoff + idempotência | Implementado |
| Testes unitários do emissor | 25 testes (crypto, XML, prefeitura client) |
| CI (GitHub Actions) | Lint + test + build Docker images |
| Reverse proxy Nginx | Porta 80 unificando front + API |
| Export de workflow N8n | `n8n/nfse-webhook-workflow.json` |

---

## Stack Técnica

| Camada | Tecnologia |
|--------|-----------|
| **Backend** | Node.js 20 + Fastify 5 + TypeScript |
| **ORM** | Prisma 6 |
| **Banco** | PostgreSQL 16 |
| **Fila** | Redis 7 + BullMQ 5 |
| **Frontend** | React 19 + Vite + TypeScript + CSS Modules |
| **Infra** | Docker + Docker Compose + Nginx |
| **CI** | GitHub Actions |
| **Segurança** | @fastify/helmet, @fastify/cors, @fastify/rate-limit, @fastify/jwt, bcryptjs, AES-256-GCM |
| **Validação** | Zod |
| **XML** | fast-xml-parser |
| **Testes** | Vitest |

---

## Fluxo de Emissão

1. Usuário cria venda via `POST /sales` → API retorna **202 Accepted** imediatamente
2. Job é enfileirado no Redis (BullMQ)
3. Worker consome o job:
   - Carrega sale e certificado do banco
   - Decripta senha do .pfx com AES-256-GCM
   - Monta XML no formato ABRASF simplificado
   - "Assina" o XML
   - Envia para Prefeitura Mock via HTTP
4. Conforme resposta da prefeitura:
   - **Sucesso:** Status → SUCCESS, salva protocolo, dispara webhook
   - **Rejeição:** Status → ERROR, salva mensagem de erro
   - **Erro transiente:** Retenta com backoff exponencial (até 5x)
5. Frontend faz polling a cada 3s e atualiza o status em tempo real

---

## Estrutura do Projeto

```
take-home/
├── docker-compose.yml          # Orquestração dos 6 serviços
├── .env.example                # Template de variáveis de ambiente
├── backend/
│   ├── Dockerfile
│   ├── prisma/
│   │   ├── schema.prisma       # Modelos: User, Certificate, Sale
│   │   ├── migrations/         # Migration SQL
│   │   └── seed.ts             # Seed do usuário admin
│   └── src/
│       ├── server.ts           # Entrypoint API
│       ├── worker.ts           # Entrypoint Worker
│       ├── app.ts              # Fastify factory
│       ├── config/env.ts       # Validação de env com Zod
│       ├── plugins/            # JWT, Helmet, CORS, Rate Limit
│       ├── modules/
│       │   ├── auth/           # Login com JWT
│       │   ├── certificate/    # Upload .pfx + listagem
│       │   └── sales/          # CRUD vendas + fila
│       ├── jobs/               # Processor NFS-e
│       ├── services/           # Crypto, XML, Prefeitura client, Webhook
│       └── lib/                # Prisma, Redis, Queue, Logger
├── prefeitura-mock/
│   ├── Dockerfile
│   └── src/server.ts           # Mock com delay + respostas aleatórias
└── frontend/
    ├── Dockerfile
    ├── nginx.conf              # SPA routing
    └── src/
        ├── pages/              # Login, Sales, Certificates
        ├── components/         # Layout, StatusBadge
        ├── contexts/           # AuthContext
        └── lib/api.ts          # HTTP client tipado
```
