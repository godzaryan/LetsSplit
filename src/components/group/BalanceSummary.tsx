'use client';

import { money } from '@/lib/display';
import AnimatedIcon from '../ui/AnimatedIcon';
import { CheckCircle2 } from 'lucide-react';

interface BalanceSummaryProps {
  members: any[];
  netBalances: Record<string, number>;
  simplifiedDebts: { from: string; to: string; amount: number }[];
  currencySymbol: string;
  getMemberName: (id: string) => string;
  currentMemberId: string;
  onSettleUp: () => void;
}

export default function BalanceSummary({
  members,
  netBalances,
  simplifiedDebts,
  currencySymbol,
  getMemberName,
  currentMemberId,
  onSettleUp,
}: BalanceSummaryProps) {
  const outstanding = simplifiedDebts.reduce((sum, debt) => sum + debt.amount, 0);

  // Sort members by balance
  const sortedMembers = [...members].sort((a, b) => {
    return (netBalances[b.id] || 0) - (netBalances[a.id] || 0);
  });

  const maxAbsBalance = Math.max(
    ...Object.values(netBalances).map(Math.abs),
    1
  );

  return (
    <div className="animate-fade-in" style={{ maxWidth: '700px' }}>
      {/* Simplified Debts */}
      <div style={{ marginBottom: '24px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
          <div>
            <h3 style={{ fontWeight: 800, fontSize: '15px', marginBottom: '2px', color: 'var(--text-primary)' }}>
              Simplified Debts
            </h3>
            <p style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
              {outstanding ? money(currencySymbol, outstanding) + ' outstanding' : 'All settled'}
            </p>
          </div>
          {members.length > 0 && (
            <button className="btn-primary" onClick={onSettleUp} style={{ fontSize: '12px', padding: '6px 12px' }}>
              Settle Up
            </button>
          )}
        </div>

        {simplifiedDebts.length === 0 ? (
          <div style={{
            textAlign: 'center',
            padding: '24px',
            background: 'rgba(0, 204, 102, 0.05)',
            borderRadius: '16px',
            border: '1px solid rgba(0, 204, 102, 0.15)',
          }}>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '12px', color: 'var(--accent-success)' }}>
              <AnimatedIcon animationType="hover-bounce"><CheckCircle2 size={36} color="currentColor" /></AnimatedIcon>
            </div>
            <p style={{ fontWeight: 700, color: 'var(--accent-success)', fontSize: '15px' }}>All settled up!</p>
            <p style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '4px' }}>
              No outstanding debts.
            </p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {simplifiedDebts.map((debt, i) => (
              <div key={i} style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '16px',
                background: 'var(--bg-hover)',
                borderRadius: '16px',
                border: '1px solid var(--border-subtle)',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', position: 'relative', width: '56px', height: '36px', flexShrink: 0 }}>
                    <div style={{
                      position: 'absolute',
                      left: 0,
                      zIndex: 2,
                      width: '36px',
                      height: '36px',
                      borderRadius: '50%',
                      background: 'rgba(255, 26, 26, 0.15)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '14px',
                      fontWeight: 800,
                      color: 'var(--accent-danger)',
                      border: '2px solid var(--bg-hover)',
                    }}>
                      {getMemberName(debt.from).charAt(0)}
                    </div>
                    <div style={{
                      position: 'absolute',
                      left: '20px',
                      zIndex: 1,
                      width: '36px',
                      height: '36px',
                      borderRadius: '50%',
                      background: 'rgba(0, 204, 102, 0.15)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '14px',
                      fontWeight: 800,
                      color: 'var(--accent-success)',
                      border: '2px solid var(--bg-hover)',
                    }}>
                      {getMemberName(debt.to).charAt(0)}
                    </div>
                  </div>
                  
                  <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                    <span style={{
                      fontWeight: debt.from === currentMemberId ? 800 : 600,
                      fontSize: '14px',
                      color: 'var(--text-primary)',
                      overflowWrap: 'break-word',
                      lineHeight: '1.4',
                    }}>
                      {getMemberName(debt.from)}
                    </span>
                    <span style={{
                      fontSize: '13px',
                      color: 'var(--text-muted)',
                      marginTop: '2px',
                    }}>
                      owes <span style={{ color: 'var(--text-secondary)', fontWeight: 600, overflowWrap: 'break-word' }}>{getMemberName(debt.to)}</span>
                    </span>
                  </div>
                </div>

                <div style={{
                  fontWeight: 800,
                  fontSize: '16px',
                  color: 'var(--text-primary)',
                  marginLeft: '12px',
                  flexShrink: 0,
                }}>
                  {currencySymbol}{debt.amount.toFixed(2)}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Individual Balances */}
      <div>
        <h3 style={{ fontWeight: 800, fontSize: '15px', marginBottom: '16px', color: 'var(--text-primary)' }}>
          Individual Balances
        </h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {sortedMembers.map((member: any) => {
            const balance = netBalances[member.id] || 0;
            const barWidth = (Math.abs(balance) / maxAbsBalance) * 100;
            const isPositive = balance > 0.01;
            const isNegative = balance < -0.01;

            return (
              <div key={member.id} style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{
                  width: '120px',
                  flexShrink: 0,
                  fontSize: '13px',
                  fontWeight: member.id === currentMemberId ? 800 : 600,
                  color: member.id === currentMemberId ? 'var(--text-primary)' : 'var(--text-secondary)',
                  overflowWrap: 'break-word',
                }}>
                  {getMemberName(member.id)}
                  {member.roster_state === 'archived' && ' (archived)'}
                </div>
                <div style={{ flex: 1, height: '24px', position: 'relative', display: 'flex', alignItems: 'center' }}>
                  {/* Center line */}
                  <div style={{
                    position: 'absolute',
                    left: '50%',
                    width: '1px',
                    height: '100%',
                    background: 'var(--border-subtle)',
                  }} />
                  {/* Bar */}
                  {(isPositive || isNegative) && (
                    <div style={{
                      position: 'absolute',
                      left: isNegative ? `${50 - barWidth / 2}%` : '50%',
                      width: `${barWidth / 2}%`,
                      height: '12px',
                      borderRadius: '6px',
                      background: isPositive ? 'rgba(0, 204, 102, 0.4)' : 'rgba(255, 26, 26, 0.4)',
                      transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                    }} />
                  )}
                </div>
                <div style={{
                  width: '90px',
                  textAlign: 'right',
                  fontSize: '13px',
                  fontWeight: 800,
                  flexShrink: 0,
                  color: isPositive ? 'var(--accent-success)' :
                         isNegative ? 'var(--accent-danger)' :
                         'var(--text-muted)',
                }}>
                  {isPositive && '+'}{currencySymbol}{Math.abs(balance).toFixed(2)}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
