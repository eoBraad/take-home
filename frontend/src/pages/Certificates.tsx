import { useState, useEffect, useCallback, type FormEvent } from 'react';
import { api, type Certificate } from '../lib/api';
import styles from './Certificates.module.css';

export default function Certificates() {
  const [certs, setCerts] = useState<Certificate[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [label, setLabel] = useState('');
  const [password, setPassword] = useState('');
  const [file, setFile] = useState<File | null>(null);

  const fetchCerts = useCallback(async () => {
    try {
      const res = await api.listCertificates();
      setCerts(res.data);
    } catch {
      setError('Erro ao carregar certificados');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchCerts(); }, [fetchCerts]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!file) return;
    setUploading(true);
    setError('');
    setSuccess('');
    try {
      await api.uploadCertificate(file, label, password);
      setSuccess('Certificado enviado com sucesso!');
      setShowForm(false);
      setLabel('');
      setPassword('');
      setFile(null);
      fetchCerts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao enviar certificado');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div>
      <div className={styles.header}>
        <div>
          <h1>Certificados Digitais</h1>
          <p className={styles.subtitle}>Gerencie seus certificados A1 (.pfx)</p>
        </div>
        <button className={styles.primaryBtn} onClick={() => setShowForm(!showForm)}>
          {showForm ? 'Cancelar' : '+ Novo Certificado'}
        </button>
      </div>

      {error && <div className={styles.alert + ' ' + styles.alertError}>{error}</div>}
      {success && <div className={styles.alert + ' ' + styles.alertSuccess}>{success}</div>}

      {showForm && (
        <form className={styles.form} onSubmit={handleSubmit}>
          <label className={styles.field}>
            <span>Nome do certificado</span>
            <input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Ex: Certificado Produção 2026"
              required
            />
          </label>
          <label className={styles.field}>
            <span>Arquivo .pfx / .p12</span>
            <input
              type="file"
              accept=".pfx,.p12"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              required
            />
          </label>
          <label className={styles.field}>
            <span>Senha do certificado</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Senha do arquivo .pfx"
              required
            />
          </label>
          <button type="submit" className={styles.primaryBtn} disabled={uploading}>
            {uploading ? 'Enviando...' : 'Enviar Certificado'}
          </button>
        </form>
      )}

      {loading ? (
        <p className={styles.empty}>Carregando...</p>
      ) : certs.length === 0 ? (
        <div className={styles.emptyState}>
          <p>Nenhum certificado cadastrado.</p>
          <p className={styles.subtitle}>Envie um certificado A1 (.pfx) para emitir notas fiscais.</p>
        </div>
      ) : (
        <div className={styles.grid}>
          {certs.map((c) => (
            <div key={c.id} className={styles.card}>
              <div className={styles.cardHeader}>
                <strong>{c.label}</strong>
                <span className={`${styles.badge} ${c.status === 'ACTIVE' ? styles.badgeActive : styles.badgeExpired}`}>
                  {c.status === 'ACTIVE' ? 'Ativo' : c.status}
                </span>
              </div>
              {c.serialNumber && (
                <p className={styles.meta}>Serial: {c.serialNumber}</p>
              )}
              {c.expiresAt && (
                <p className={styles.meta}>Expira: {new Date(c.expiresAt).toLocaleDateString('pt-BR')}</p>
              )}
              <p className={styles.meta}>Criado: {new Date(c.createdAt).toLocaleDateString('pt-BR')}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
