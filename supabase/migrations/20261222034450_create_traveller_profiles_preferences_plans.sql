-- =========================================
-- 1. TRAVELLER PROFILES
-- =========================================

CREATE TABLE public.traveller_profiles (
    user_id UUID PRIMARY KEY
        REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name TEXT NOT NULL,
    nationality TEXT,
    date_of_birth DATE,
    gender TEXT CHECK (
        gender IN ('male', 'female', 'other', 'prefer_not_to_say')
    ),
    phone_number TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- =========================================
-- 2. BUDDY PREFERENCES
-- =========================================

CREATE TABLE public.buddy_preferences (
    user_id UUID PRIMARY KEY
        REFERENCES auth.users(id) ON DELETE CASCADE,
    languages TEXT[] DEFAULT '{}',
    preferred_age_min INT DEFAULT 18,
    preferred_age_max INT DEFAULT 45,
    preferred_gender TEXT CHECK (
        preferred_gender IN ('male', 'female', 'any', 'other')
    ),
    preferred_backgrounds TEXT[] DEFAULT '{}',
    interests TEXT[] DEFAULT '{}',
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    CONSTRAINT valid_age_range CHECK (
        preferred_age_min >= 18
        AND preferred_age_max >= preferred_age_min
    )
);

-- =========================================
-- 3. TRAVEL PLANS
-- =========================================

CREATE TABLE public.travel_plans (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL
        REFERENCES auth.users(id) ON DELETE CASCADE,
    duration TEXT CHECK (
        duration IN (
            'few_hours',
            'half_day',
            'one_day',
            'two_three_days',
            'customizable'
        )
    ),
    travel_purposes TEXT[] DEFAULT '{}',
    flexible_dates BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX travel_plans_user_id_idx ON public.travel_plans (user_id);

-- =========================================
-- 4. AUTOMATIC PROFILE CREATION ON SIGNUP
-- =========================================

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    INSERT INTO public.traveller_profiles (
        user_id,
        full_name
    )
    VALUES (
        NEW.id,
        COALESCE(
            NULLIF(NEW.raw_user_meta_data ->> 'full_name', ''),
            'Traveller'
        )
    );

    INSERT INTO public.buddy_preferences (user_id)
    VALUES (NEW.id);

    RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW
EXECUTE FUNCTION public.handle_new_user();

-- =========================================
-- 5. ENABLE ROW LEVEL SECURITY
-- =========================================

ALTER TABLE public.traveller_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.buddy_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.travel_plans ENABLE ROW LEVEL SECURITY;

-- =========================================
-- 6. SECURITY POLICIES
-- =========================================

CREATE POLICY "Users manage own profile"
ON public.traveller_profiles
FOR ALL
TO authenticated
USING ((SELECT auth.uid()) = user_id)
WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users manage own preferences"
ON public.buddy_preferences
FOR ALL
TO authenticated
USING ((SELECT auth.uid()) = user_id)
WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users manage own travel plans"
ON public.travel_plans
FOR ALL
TO authenticated
USING ((SELECT auth.uid()) = user_id)
WITH CHECK ((SELECT auth.uid()) = user_id);;
