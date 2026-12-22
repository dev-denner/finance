import { describe, expect, it } from 'vitest';
import { suggestAccountName } from './account-name';

describe('suggestAccountName', () => {
  it('monta CC para cartão de crédito e CD para corrente e poupança', () => {
    expect(suggestAccountName({ accountType: 'credit_card', institution: 'Nubank', holder: 'Jéssica' })).toBe('CC Nubank Jéssica');
    expect(suggestAccountName({ accountType: 'checking', institution: 'Inter', holder: 'DJC' })).toBe('CD Inter DJC');
    expect(suggestAccountName({ accountType: 'savings', institution: 'Nubank', holder: null })).toBe('CD Nubank');
  });

  it('não sugere para outros tipos nem sem instituição', () => {
    expect(suggestAccountName({ accountType: 'cash', institution: 'Carteira', holder: 'Denner' })).toBeNull();
    expect(suggestAccountName({ accountType: 'credit_card', institution: null, holder: 'Denner' })).toBeNull();
  });

  it('apara espaços extras', () => {
    expect(suggestAccountName({ accountType: 'checking', institution: '  Inter ', holder: ' Denner  ' })).toBe('CD Inter Denner');
  });
});
