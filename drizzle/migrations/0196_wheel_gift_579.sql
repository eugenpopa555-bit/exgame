ALTER TABLE public.wheel_gifts DROP CONSTRAINT wheel_gifts_diamonds_check;
ALTER TABLE public.wheel_gifts ADD CONSTRAINT wheel_gifts_diamonds_check CHECK (diamonds IN (110,500,572,579));
ALTER TABLE public.lucky_wheel_spins DROP CONSTRAINT lucky_wheel_spins_gift_diamonds_check;
ALTER TABLE public.lucky_wheel_spins ADD CONSTRAINT lucky_wheel_spins_gift_diamonds_check CHECK (gift_diamonds IN (110,500,572,579));