-- The admin helper resides in a private schema without USAGE for authenticated.
-- Keep the explicit auth.uid()/admin authorization in the function, restrict grants,
-- and do not expand private-schema privileges.
alter function public.admin_orders_page(text,text,text,text,boolean,integer) security definer;
