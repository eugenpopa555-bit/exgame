import { useState } from 'react';
import { Heart } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { aiThanks } from '@/lib/ex-ai';

/** Heart under an answer. The like is saved for the caller's own answer only; the thank-you is app text, not a paid AI reply. */
export function AiLikeButton({ id, liked, ru, onChange }: { id: string; liked: boolean; ru: boolean; onChange: (liked: boolean) => void }) {
  const [saving, setSaving] = useState(false);
  const toggle = async () => {
    if (saving) return;
    const next = !liked;
    setSaving(true);
    onChange(next);
    const { data, error } = await supabase.rpc('ai_message_like', { p_message: id, p_liked: next });
    setSaving(false);
    if (error || data !== true) {
      onChange(!next);
      toast.error(ru ? 'Не удалось сохранить оценку. Попробуй ещё раз.' : 'Aprecierea nu a putut fi salvată. Încearcă din nou.');
    }
  };
  const label = liked ? (ru ? 'Убрать «нравится»' : 'Retrage aprecierea') : (ru ? 'Нравится ответ' : 'Apreciază răspunsul');
  return <button type="button" className="exai-copy exai-like" data-liked={liked} aria-pressed={liked} aria-label={label} title={label} onClick={() => void toggle()}>
    <Heart aria-hidden="true" fill={liked ? 'currentColor' : 'none'} />
    <span>{liked ? (ru ? 'Нравится' : 'Apreciat') : (ru ? 'Нравится' : 'Apreciază')}</span>
  </button>;
}

export function AiThanks({ id, ru }: { id: string; ru: boolean }) {
  return <p className="exai-thanks" role="status">{aiThanks(id, ru)}</p>;
}
