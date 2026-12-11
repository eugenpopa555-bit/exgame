import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useState } from 'react';

const rpc = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: (...args: unknown[]) => rpc(...args) } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { AiLikeButton, AiThanks } from '@/components/exai/AiLikeButton';
import { AiCopyButton } from '@/components/exai/AiCopyButton';
import { aiThanks } from '@/lib/ex-ai';

function Answer() {
  const [liked, setLiked] = useState(false);
  return <><AiLikeButton id="a1" liked={liked} ru={false} onChange={setLiked} />{liked && <AiThanks id="a1" ru={false} />}</>;
}

describe('EX AI answer likes', () => {
  beforeEach(() => rpc.mockReset());

  it('saves the like for that answer and EX AI says thank you', async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    render(<Answer />);
    fireEvent.click(screen.getByRole('button', { name: 'Apreciază răspunsul' }));
    expect(await screen.findByRole('status')).toHaveProperty('textContent', aiThanks('a1', false));
    expect(screen.getByRole('status').textContent).toMatch(/mulțumesc|mersi/i);
    expect(rpc).toHaveBeenCalledExactlyOnceWith('ai_message_like', { p_message: 'a1', p_liked: true });
  });

  it('takes the like back when it could not be saved', async () => {
    rpc.mockResolvedValue({ data: false, error: null });
    render(<Answer />);
    fireEvent.click(screen.getByRole('button', { name: 'Apreciază răspunsul' }));
    await waitFor(() => expect(screen.queryByRole('status')).toBeNull());
    expect(screen.getByRole('button', { name: 'Apreciază răspunsul' }).getAttribute('aria-pressed')).toBe('false');
  });

  it('thanks in Russian for Russian players', () => {
    expect(aiThanks('a1', true)).toMatch(/спасибо/i);
  });
});

describe('EX AI own message copying', () => {
  it('copies the player’s own message text', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    render(<AiCopyButton own body="Întrebarea mea" ru={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Copiază mesajul meu' }));
    expect(await screen.findByRole('button', { name: 'Mesajul meu copiat' })).toBeTruthy();
    expect(writeText).toHaveBeenCalledExactlyOnceWith('Întrebarea mea');
  });
});
