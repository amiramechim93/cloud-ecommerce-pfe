BEGIN;

ALTER TABLE public.orders
    ADD COLUMN IF NOT EXISTS customer_first_name varchar(80),
    ADD COLUMN IF NOT EXISTS customer_last_name varchar(80),
    ADD COLUMN IF NOT EXISTS customer_phone varchar(32),
    ADD COLUMN IF NOT EXISTS customer_address varchar(500);

COMMIT;
