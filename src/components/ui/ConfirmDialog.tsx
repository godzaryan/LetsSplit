import { Busy } from './Brand';
import Sheet from './Sheet';

interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  message: string;
  onConfirm: () => void;
  onCancel: () => void;
  confirmText?: string;
  cancelText?: string;
  type?: 'danger' | 'info';
  isAlert?: boolean;
  pending?: string;
}

export default function ConfirmDialog({
  isOpen,
  title,
  message,
  onConfirm,
  onCancel,
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  type = 'info',
  isAlert = false,
  pending,
}: ConfirmDialogProps) {
  if (!isOpen) return null;

  return <Sheet title={title} onClose={onCancel} busy={!!pending} className="confirmation">
    <div className="stack">
      <p>{message}</p>
      <div className="actions" style={{ justifyContent: 'flex-end' }}>
        {!isAlert && <button className="btn-secondary" disabled={!!pending} onClick={onCancel}>{cancelText}</button>}
        <button className={type === 'danger' ? 'btn-secondary danger' : 'btn-primary'}
          disabled={!!pending} onClick={onConfirm}>
          {pending ? <Busy>{pending}</Busy> : confirmText}
        </button>
      </div>
    </div>
  </Sheet>;
}
