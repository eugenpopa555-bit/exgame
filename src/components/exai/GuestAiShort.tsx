import type { ReactNode } from 'react';
import { Navigate } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { guestAiShortLink } from '@/lib/guest-translate.functions';

/** exgame.app/AI for someone without an account: opens the account-free EX AI page while the owner has it switched on. */
export function GuestAiShort({ fallback }: { fallback: ReactNode }) {
  const read = useServerFn(guestAiShortLink);
  const link = useQuery({ queryKey: ['guest-ai-short'], queryFn: () => read(), staleTime: 0, retry: 1 });
  if (link.isPending) return <div className="exai" />;
  if (link.data?.key) return <Navigate to="/ex-ai/$key" params={{ key: link.data.key }} replace />;
  return fallback;
}
