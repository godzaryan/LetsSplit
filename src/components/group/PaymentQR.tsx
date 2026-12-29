'use client';

import { Busy } from '../ui/Brand';
import { WalletIcon } from '../ui/Icons';
import { Check, Copy, Share2 } from 'lucide-react';

import { useState } from 'react';
import { generateQRCodeURL, generateUPILink, generatePaymentText } from '@/lib/payments';

interface PaymentQRProps {
  fromName: string;
  toName: string;
  toUpiId?: string;
  amount: number;
  currencySymbol: string;
  groupName: string;
}

export default function PaymentQR({
  fromName,
  toName,
  toUpiId,
  amount,
  currencySymbol,
  groupName,
}: PaymentQRProps) {
  const [upiId, setUpiId] = useState(toUpiId || '');
  const [showQR, setShowQR] = useState(!!toUpiId);
  const [action, setAction] = useState('');
  const busy = action === 'copy' || action === 'share';

  const paymentNote = `LetsSplit: ${fromName} → ${toName} (${groupName})`;
  const upiLink = upiId ? generateUPILink(toName, upiId, amount, paymentNote) : '';
  const qrUrl = upiLink ? generateQRCodeURL(upiLink, 250) : '';

  const shareText = generatePaymentText(fromName, toName, amount, currencySymbol, groupName);

  const handleCopy = async () => {
    setAction('copy');
    try {
      await navigator.clipboard.writeText(shareText);
      setAction('copied');
      setTimeout(() => setAction(current => current === 'copied' ? '' : current), 2000);
    } catch {
      setAction('blocked');
    }
  };

  const handleShare = async () => {
    if (!navigator.share) return handleCopy();
    setAction('share');
    try {
      await navigator.share({ title: 'LetsSplit Settlement', text: shareText });
      setAction('');
    } catch (err) {
      setAction(err instanceof Error && err.name === 'AbortError' ? '' : 'blocked');
    }
  };

  return (
    <div style={{
      padding: '20px',
      borderRadius: '16px',
      background: 'var(--bg-secondary)',
      border: '1px solid var(--border-subtle)',
    }}>
      <div style={{ textAlign: 'center', marginBottom: '16px' }}>
        <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '4px' }}>
          {fromName} pays {toName}
        </p>
        <p style={{
          fontSize: '28px',
          fontWeight: 800,
          background: 'var(--gradient-primary)',
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
          backgroundClip: 'text',
        }}>
          {currencySymbol}{amount.toFixed(2)}
        </p>
      </div>

      {/* UPI input for QR (only show if not auto-populated) */}
      {!toUpiId && (
        <div style={{ marginBottom: '16px' }}>
          <label style={{
            display: 'block',
            fontSize: '12px',
            fontWeight: 500,
            marginBottom: '6px',
            color: 'var(--text-secondary)',
          }}>
            Payee UPI ID (for QR code)
          </label>
          <div style={{ display: 'flex', gap: '8px' }}>
            <input
              type="text"
              className="input-field"
              placeholder="user@upi"
              value={upiId}
              onChange={(e) => { setShowQR(false); setUpiId(e.target.value); }}
              style={{ flex: 1, fontSize: '13px' }}
            />
            <button
              className="btn-primary"
              onClick={() => setShowQR(true)}
              disabled={!upiId.trim()}
              style={{
                fontSize: '12px',
                padding: '8px 14px',
                opacity: !upiId.trim() ? 0.5 : 1,
                whiteSpace: 'nowrap',
              }}
            >
              Generate QR
            </button>
          </div>
        </div>
      )}

      {/* QR Code display */}
      {showQR && upiLink && (
        <div style={{
          textAlign: 'center',
          padding: '20px',
          background: 'white',
          borderRadius: '12px',
          marginBottom: '16px',
        }}>
          <PaymentCode key={qrUrl} url={qrUrl} />
        </div>
      )}

      {action === 'blocked' && <p role="status" style={{ whiteSpace: 'pre-line', userSelect: 'all' }}>Select to copy manually<br/>{shareText}</p>}
      {/* Action buttons */}
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
        <button
          className="btn-secondary"
          onClick={handleCopy} disabled={busy}
          style={{ flex: 1, fontSize: '12px' }}
        >
          {action === 'copy' ? <Busy>Copying…</Busy> : action === 'copied' ? <><Check size={16} />Copied</> : <><Copy size={16} />Copy details</>}
        </button>
        <button
          className="btn-secondary"
          onClick={handleShare} disabled={busy}
          style={{ flex: 1, fontSize: '12px' }}
        >
          {action === 'share' ? <Busy>Sharing…</Busy> : <><Share2 size={16} />Share</>}
        </button>
        {upiLink && (
          <a
            href={upiLink}
            className="btn-primary"
            style={{
              flex: 1,
              fontSize: '12px',
              textDecoration: 'none',
              textAlign: 'center',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <WalletIcon size={17} />Pay via UPI
          </a>
        )}
      </div>
    </div>
  );
}

function PaymentCode({ url }: { url: string }) {
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  if (state === 'failed') return <div className="stack">
    <p role="alert">The QR code could not load.</p>
    <button className="btn-secondary" onClick={() => setState('loading')}>Try again</button>
  </div>;

  return <>
    <div style={{ display: 'grid', placeItems: 'center', minHeight: 200 }}>
      {state === 'loading' && <div style={{gridArea:'1 / 1'}}><Busy>Loading QR code…</Busy></div>}
      <img src={url} alt="UPI QR Code" width={200} height={200} referrerPolicy="no-referrer"
        style={{ gridArea: '1 / 1', visibility: state === 'ready' ? 'visible' : 'hidden' }}
        onLoad={() => setState('ready')} onError={() => setState('failed')} />
    </div>
    {state === 'ready' && <small>Scan with any UPI app</small>}
  </>;
}
