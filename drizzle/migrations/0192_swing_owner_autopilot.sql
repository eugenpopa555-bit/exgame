ALTER TABLE public.swing_sessions ADD COLUMN IF NOT EXISTS autopilot boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN public.swing_sessions.autopilot IS 'Set only by the superadmin-checked server function; such wins stay out of public winner lists.';
CREATE INDEX IF NOT EXISTS swing_sessions_autopilot_idx ON public.swing_sessions (id) WHERE autopilot;