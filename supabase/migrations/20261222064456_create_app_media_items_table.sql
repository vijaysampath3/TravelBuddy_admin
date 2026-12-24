CREATE TABLE public.app_media_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    placement TEXT NOT NULL CHECK (
        placement IN ('hero_banner', 'featured_experience', 'destination')
    ),
    title TEXT NOT NULL,
    subtitle TEXT,
    badge_text TEXT,
    caption TEXT,
    distance_label TEXT,
    rating_label TEXT,
    price_label TEXT,
    image_url TEXT NOT NULL,
    storage_path TEXT,
    sort_order INT NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX app_media_items_placement_order_idx
ON public.app_media_items (placement, sort_order, created_at DESC);

CREATE INDEX app_media_items_created_by_idx
ON public.app_media_items (created_by);

CREATE TRIGGER set_app_media_items_updated_at
BEFORE UPDATE ON public.app_media_items
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.app_media_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public reads active media or admin reads all"
ON public.app_media_items
FOR SELECT
TO anon, authenticated
USING (
    is_active = TRUE
    OR ((SELECT auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'
);

CREATE POLICY "Admins insert app media"
ON public.app_media_items
FOR INSERT
TO authenticated
WITH CHECK (
    ((SELECT auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'
);

CREATE POLICY "Admins update app media"
ON public.app_media_items
FOR UPDATE
TO authenticated
USING (
    ((SELECT auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'
)
WITH CHECK (
    ((SELECT auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'
);

CREATE POLICY "Admins delete app media"
ON public.app_media_items
FOR DELETE
TO authenticated
USING (
    ((SELECT auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'
);;
