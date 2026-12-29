import type { BillPrice } from '@/lib/bills';

export default function BillAmountFields({ price, onChange, symbol, label = 'Usual amount' }: {
  price: BillPrice;
  onChange: (price: BillPrice) => void;
  symbol: string;
  label?: string;
}) {
  return <div className="bill-amount">
    <div className="between">
      <span>Bill type</span>
      <div className="segments" role="group" aria-label="Bill type">
        <button type="button" aria-pressed={!price.variable} onClick={() => onChange({ ...price, variable: false })}>Fixed</button>
        <button type="button" aria-pressed={price.variable} onClick={() => onChange({ ...price, variable: true })}>Variable</button>
      </div>
    </div>
    {price.variable ? <small>Enter the amount each time you pay.</small> :
      <label>{label} ({symbol})
        <input className="input-field" type="number" inputMode="decimal" aria-label={label}
          min="0.01" max="9999999999.99" step="0.01" required value={price.amount} placeholder="0.00"
          onChange={e => onChange({ ...price, amount: e.target.value })} />
      </label>}
  </div>;
}
