import { useState, useEffect, useCallback, type FormEvent } from 'react';
import { api, type Sale } from '../lib/api';
import StatusBadge from '../components/StatusBadge';
import styles from './Sales.module.css';

export default function Sales() {
  const [sales, setSales] = useState<Sale[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');
  const [selectedSale, setSelectedSale] = useState<Sale | null>(null);

  // Form state
  const [serviceCode, setServiceCode] = useState('0107');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [aliquotaIss, setAliquotaIss] = useState('0.05');
  const [tomadorDoc, setTomadorDoc] = useState('');
  const [tomadorName, setTomadorName] = useState('');
  const [tomadorEmail, setTomadorEmail] = useState('');

  const fetchSales = useCallback(async () => {
    try {
      const res = await api.listSales(page);
      setSales(res.data);
      setTotal(res.pagination.total);
    } catch {
      setError('Erro ao carregar notas');
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => { fetchSales(); }, [fetchSales]);

  // Poll for status updates every 3 seconds if any sale is PENDING/PROCESSING
  useEffect(() => {
    const hasPending = sales.some((s) => s.status === 'PENDING' || s.status === 'PROCESSING');
    if (!hasPending) return;
    const interval = setInterval(fetchSales, 3000);
    return () => clearInterval(interval);
  }, [sales, fetchSales]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setError('');
    try {
      await api.createSale({
        serviceCode,
        description,
        amount: parseFloat(amount),
        aliquotaIss: parseFloat(aliquotaIss),
        tomador: {
          document: tomadorDoc.replace(/\D/g, ''),
          name: tomadorName,
          email: tomadorEmail || undefined,
        },
      });
      setShowForm(false);
      setDescription('');
      setAmount('');
      setTomadorDoc('');
      setTomadorName('');
      setTomadorEmail('');
      fetchSales();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao criar venda');
    } finally {
      setCreating(false);
    }
  };

  const totalPages = Math.ceil(total / 20);

  return (
    <div>
      <div className={styles.header}>
        <div>
          <h1>Notas Fiscais</h1>
          <p className={styles.subtitle}>{total} nota{total !== 1 ? 's' : ''} emitida{total !== 1 ? 's' : ''}</p>
        </div>
        <button className={styles.primaryBtn} onClick={() => setShowForm(!showForm)}>
          {showForm ? 'Cancelar' : '+ Nova Venda'}
        </button>
      </div>

      {error && <div className={styles.alertError}>{error}</div>}

      {showForm && (
        <form className={styles.form} onSubmit={handleCreate}>
          <h2>Nova Venda / Emissao NFS-e</h2>
          <div className={styles.formGrid}>
            <label className={styles.field}>
              <span>Codigo do servico</span>
              <input value={serviceCode} onChange={(e) => setServiceCode(e.target.value)} required />
            </label>
            <label className={styles.field}>
              <span>Valor (R$)</span>
              <input type="number" step="0.01" min="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} required placeholder="15000.00" />
            </label>
            <label className={styles.field}>
              <span>Aliquota ISS</span>
              <input type="number" step="0.0001" min="0" max="1" value={aliquotaIss} onChange={(e) => setAliquotaIss(e.target.value)} required />
            </label>
          </div>
          <label className={styles.field}>
            <span>Descricao do servico</span>
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} required rows={2} placeholder="Desenvolvimento de software sob encomenda" />
          </label>
          <div className={styles.formGrid}>
            <label className={styles.field}>
              <span>CPF/CNPJ do tomador</span>
              <input value={tomadorDoc} onChange={(e) => setTomadorDoc(e.target.value)} required placeholder="12345678000199" />
            </label>
            <label className={styles.field}>
              <span>Nome/Razao Social</span>
              <input value={tomadorName} onChange={(e) => setTomadorName(e.target.value)} required placeholder="Empresa Ltda" />
            </label>
            <label className={styles.field}>
              <span>Email (opcional)</span>
              <input type="email" value={tomadorEmail} onChange={(e) => setTomadorEmail(e.target.value)} placeholder="email@empresa.com" />
            </label>
          </div>
          <button type="submit" className={styles.primaryBtn} disabled={creating}>
            {creating ? 'Enviando...' : 'Emitir NFS-e'}
          </button>
        </form>
      )}

      {loading ? (
        <p className={styles.muted}>Carregando...</p>
      ) : sales.length === 0 ? (
        <div className={styles.emptyState}>
          <p>Nenhuma nota fiscal emitida.</p>
          <p className={styles.subtitle}>Clique em "+ Nova Venda" para emitir sua primeira NFS-e.</p>
        </div>
      ) : (
        <>
          <div className={styles.table}>
            <div className={styles.tableHeader}>
              <span>Data</span>
              <span>Descricao</span>
              <span>Tomador</span>
              <span>Valor</span>
              <span>Status</span>
              <span>Protocolo</span>
            </div>
            {sales.map((s) => (
              <div key={s.id} className={styles.tableRow} onClick={() => setSelectedSale(s)}>
                <span>{new Date(s.createdAt).toLocaleDateString('pt-BR')}</span>
                <span className={styles.ellipsis}>{s.description}</span>
                <span className={styles.ellipsis}>{s.tomador.name}</span>
                <span>R$ {s.amount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</span>
                <span><StatusBadge status={s.status} /></span>
                <span className={styles.mono}>{s.nfse?.protocol || '—'}</span>
              </div>
            ))}
          </div>
          {totalPages > 1 && (
            <div className={styles.pagination}>
              <button disabled={page <= 1} onClick={() => setPage(page - 1)}>Anterior</button>
              <span>Pagina {page} de {totalPages}</span>
              <button disabled={page >= totalPages} onClick={() => setPage(page + 1)}>Proxima</button>
            </div>
          )}
        </>
      )}

      {selectedSale && (
        <div className={styles.overlay} onClick={() => setSelectedSale(null)}>
          <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h2>Detalhe da Nota</h2>
              <button className={styles.closeBtn} onClick={() => setSelectedSale(null)}>X</button>
            </div>
            <div className={styles.modalBody}>
              <div className={styles.detailRow}>
                <span>Status</span>
                <StatusBadge status={selectedSale.status} />
              </div>
              <div className={styles.detailRow}>
                <span>ID</span>
                <span className={styles.mono}>{selectedSale.id}</span>
              </div>
              <div className={styles.detailRow}>
                <span>Servico</span>
                <span>{selectedSale.serviceCode} — {selectedSale.description}</span>
              </div>
              <div className={styles.detailRow}>
                <span>Valor</span>
                <span>R$ {selectedSale.amount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</span>
              </div>
              <div className={styles.detailRow}>
                <span>ISS</span>
                <span>{(selectedSale.aliquotaIss * 100).toFixed(2)}% = R$ {selectedSale.valorIss.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</span>
              </div>
              <div className={styles.detailRow}>
                <span>Tomador</span>
                <span>{selectedSale.tomador.name} ({selectedSale.tomador.document})</span>
              </div>
              {selectedSale.nfse && (
                <>
                  <hr className={styles.divider} />
                  <div className={styles.detailRow}>
                    <span>Numero NFS-e</span>
                    <span className={styles.mono}>{selectedSale.nfse.numero}</span>
                  </div>
                  <div className={styles.detailRow}>
                    <span>Codigo Verificacao</span>
                    <span className={styles.mono}>{selectedSale.nfse.codigoVerificacao}</span>
                  </div>
                  <div className={styles.detailRow}>
                    <span>Protocolo</span>
                    <span className={styles.mono}>{selectedSale.nfse.protocol}</span>
                  </div>
                </>
              )}
              {selectedSale.errorMessage && (
                <>
                  <hr className={styles.divider} />
                  <div className={styles.detailRow}>
                    <span>Erro</span>
                    <span className={styles.errorText}>{selectedSale.errorMessage}</span>
                  </div>
                </>
              )}
              <div className={styles.detailRow}>
                <span>Tentativas</span>
                <span>{selectedSale.attempts}</span>
              </div>
              {selectedSale.processedAt && (
                <div className={styles.detailRow}>
                  <span>Processado em</span>
                  <span>{new Date(selectedSale.processedAt).toLocaleString('pt-BR')}</span>
                </div>
              )}
              <div className={styles.detailRow}>
                <span>Criado em</span>
                <span>{new Date(selectedSale.createdAt).toLocaleString('pt-BR')}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
