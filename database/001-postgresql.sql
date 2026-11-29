BEGIN;

ALTER TABLE public.products ADD COLUMN IF NOT EXISTS description text;

ALTER TABLE public.orders
    ADD COLUMN IF NOT EXISTS email text,
    ADD COLUMN IF NOT EXISTS request_key text,
    ADD COLUMN IF NOT EXISTS event_id text,
    ADD COLUMN IF NOT EXISTS requested_items jsonb,
    ADD COLUMN IF NOT EXISTS notification_pending boolean NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS error_message text,
    ADD COLUMN IF NOT EXISTS error_status integer,
    ADD COLUMN IF NOT EXISTS legacy_single_line boolean NOT NULL DEFAULT false;

ALTER TABLE public.orders ALTER COLUMN email DROP NOT NULL;

ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS product_name text;

ALTER TABLE public.notifications
    ADD COLUMN IF NOT EXISTS email text,
    ADD COLUMN IF NOT EXISTS event_id text,
    ADD COLUMN IF NOT EXISTS message text,
    ADD COLUMN IF NOT EXISTS status varchar(30) NOT NULL DEFAULT 'legacy-unknown',
    ADD COLUMN IF NOT EXISTS sent_at timestamptz,
    ADD COLUMN IF NOT EXISTS failed_attempts integer,
    ADD COLUMN IF NOT EXISTS retry_at timestamptz;

ALTER TABLE public.notifications ALTER COLUMN email DROP NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS noria_orders_request_key ON public.orders(request_key);
CREATE UNIQUE INDEX IF NOT EXISTS noria_orders_event_id ON public.orders(event_id);
CREATE UNIQUE INDEX IF NOT EXISTS noria_order_items_order_product ON public.order_items(order_id, product_id);
CREATE UNIQUE INDEX IF NOT EXISTS noria_notifications_event_id ON public.notifications(event_id);

CREATE TABLE IF NOT EXISTS public.stock_reservations (
    id text PRIMARY KEY,
    items jsonb NOT NULL CHECK (jsonb_typeof(items) = 'array' AND jsonb_array_length(items) > 0),
    created_at timestamptz DEFAULT now()
);
ALTER TABLE public.stock_reservations ENABLE ROW LEVEL SECURITY;

COMMIT;
