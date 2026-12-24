-- Add email column to traveller_profiles
ALTER TABLE public.traveller_profiles
ADD COLUMN IF NOT EXISTS email TEXT;

-- Keep email unique when provided (Postgres UNIQUE allows multiple NULLs)
ALTER TABLE public.traveller_profiles
ADD CONSTRAINT traveller_profiles_email_key UNIQUE (email);

-- Update signup trigger to populate email automatically
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    INSERT INTO public.traveller_profiles (
        user_id,
        full_name,
        email
    )
    VALUES (
        NEW.id,
        COALESCE(
            NULLIF(NEW.raw_user_meta_data ->> 'full_name', ''),
            'Traveller'
        ),
        NEW.email
    );

    INSERT INTO public.buddy_preferences (user_id)
    VALUES (NEW.id);

    RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;;
