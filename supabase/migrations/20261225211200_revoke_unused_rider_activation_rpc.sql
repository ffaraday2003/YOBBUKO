-- Retire the legacy combined activation/location RPC.
-- The current client uses set_rider_availability() and update_rider_location()
-- as separate, state-checked operations. Keep the function definition for
-- compatibility with database history, but remove it from client API roles.
REVOKE EXECUTE ON FUNCTION public.activate_rider_with_location(double precision, double precision)
  FROM PUBLIC, anon, authenticated;
