ALTER TABLE public.traveller_profiles
ADD COLUMN IF NOT EXISTS passport_number TEXT,
ADD COLUMN IF NOT EXISTS passport_expiration DATE;;
