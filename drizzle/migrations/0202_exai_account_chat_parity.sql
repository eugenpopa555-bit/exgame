ALTER TABLE public.exai_chats
  ADD COLUMN pinned boolean NOT NULL DEFAULT false,
  ADD COLUMN archived boolean NOT NULL DEFAULT false;
ALTER TABLE public.exai_messages
  ADD COLUMN attachments jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN liked boolean NOT NULL DEFAULT false;