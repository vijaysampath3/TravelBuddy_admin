CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS set_traveller_profiles_updated_at ON public.traveller_profiles;
CREATE TRIGGER set_traveller_profiles_updated_at
BEFORE UPDATE ON public.traveller_profiles
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS set_buddy_preferences_updated_at ON public.buddy_preferences;
CREATE TRIGGER set_buddy_preferences_updated_at
BEFORE UPDATE ON public.buddy_preferences
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS set_travel_plans_updated_at ON public.travel_plans;
CREATE TRIGGER set_travel_plans_updated_at
BEFORE UPDATE ON public.travel_plans
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();

DROP POLICY IF EXISTS "Users manage own profile" ON public.traveller_profiles;
CREATE POLICY "Users or admins manage profiles"
ON public.traveller_profiles
FOR ALL
TO authenticated
USING (
    (SELECT auth.uid()) = user_id
    OR (SELECT (auth.jwt() -> 'app_metadata' ->> 'role')) = 'admin'
)
WITH CHECK (
    (SELECT auth.uid()) = user_id
    OR (SELECT (auth.jwt() -> 'app_metadata' ->> 'role')) = 'admin'
);

DROP POLICY IF EXISTS "Users manage own preferences" ON public.buddy_preferences;
CREATE POLICY "Users or admins manage preferences"
ON public.buddy_preferences
FOR ALL
TO authenticated
USING (
    (SELECT auth.uid()) = user_id
    OR (SELECT (auth.jwt() -> 'app_metadata' ->> 'role')) = 'admin'
)
WITH CHECK (
    (SELECT auth.uid()) = user_id
    OR (SELECT (auth.jwt() -> 'app_metadata' ->> 'role')) = 'admin'
);

DROP POLICY IF EXISTS "Users manage own travel plans" ON public.travel_plans;
CREATE POLICY "Users or admins manage travel plans"
ON public.travel_plans
FOR ALL
TO authenticated
USING (
    (SELECT auth.uid()) = user_id
    OR (SELECT (auth.jwt() -> 'app_metadata' ->> 'role')) = 'admin'
)
WITH CHECK (
    (SELECT auth.uid()) = user_id
    OR (SELECT (auth.jwt() -> 'app_metadata' ->> 'role')) = 'admin'
);;
