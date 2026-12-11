import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AiCopyButton } from '@/components/exai/AiCopyButton';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

describe('EX AI answer copying', () => {
  it('copies the complete answer and confirms the successful action', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    const answer = 'Prima propoziție.\n\nA doua propoziție cu **detalii**.';
    render(<AiCopyButton body={answer} ru={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Copiază mesajul' }));
    expect(await screen.findByRole('button', { name: 'Mesaj copiat' })).toBeTruthy();
    expect(writeText).toHaveBeenCalledExactlyOnceWith(answer);
  });
});
