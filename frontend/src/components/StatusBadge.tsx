import styles from './StatusBadge.module.css';

const STATUS_MAP: Record<string, { label: string; className: string }> = {
  PENDING: { label: 'Pendente', className: styles.pending },
  PROCESSING: { label: 'Processando', className: styles.processing },
  SUCCESS: { label: 'Autorizada', className: styles.success },
  ERROR: { label: 'Erro', className: styles.error },
};

export default function StatusBadge({ status }: { status: string }) {
  const info = STATUS_MAP[status] || { label: status, className: '' };
  return <span className={`${styles.badge} ${info.className}`}>{info.label}</span>;
}
