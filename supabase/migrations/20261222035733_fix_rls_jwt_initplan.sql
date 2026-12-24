DROP POLICY IF EXISTS "Users or admins manage profiles" ON public.traveller_profiles;
CREATE POLICY "Users or admins manage profiles"
ON public.traveller_profiles
FOR ALL
TO authenticated
USING (
    (SELECT auth.uid()) = user_id
    OR ((SELECT auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'
)
WITH CHECK (
    (SELECT auth.uid()) = user_id
    OR ((SELECT auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'
);

DROP POLICY IF EXISTS "Users or admins manage preferences" ON public.buddy_preferences;
CREATE POLICY "Users or admins manage preferences"
ON public.buddy_preferences
FOR ALL
TO authenticated
USING (
    (SELECT auth.uid()) = user_id
    OR ((SELECT auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'
)
WITH CHECK (
    (SELECT auth.uid()) = user_id
    OR ((SELECT auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'
);

DROP POLICY IF EXISTS "Users or admins manage travel plans" ON public.travel_plans;
CREATE POLICY "Users or admins manage travel plans"
ON public.travel_plans
FOR ALL
TO authenticated
USING (
    (SELECT auth.uid()) = user_id
    OR ((SELECT auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'
)
WITH CHECK (
    (SELECT auth.uid()) = user_id
    OR ((SELECT auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'
);;
