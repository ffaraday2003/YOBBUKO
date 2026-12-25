ALTER FUNCTION public.assign_nearest_rider(uuid) SET search_path = public, extensions;
ALTER FUNCTION public.get_delivery_tracking(uuid) SET search_path = public, extensions;
ALTER FUNCTION public.quote_delivery(double precision, double precision, double precision, double precision) SET search_path = public, extensions;
ALTER FUNCTION public.update_rider_location(double precision, double precision) SET search_path = public, extensions;
