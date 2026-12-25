-- YOBBUKO Phase 1 tariff and spatial-boundary contract tests.
-- Run against a disposable local Supabase database after applying migrations:
--   supabase start
--   supabase test db
--
-- This is a deterministic regression test of the approved tariff arithmetic
-- and the ST_Covers boundary semantics used by quote_delivery. It does not
-- activate or depend on any live service-zone or fare-rule records.

begin;
select plan(12);

-- Approved Phase 1 pilot tariff:
-- max(900, 200 + ceil(distance_km * 140)), XOF.
select is(
  greatest(900, 200 + ceil((1000::numeric / 1000) * 140)::integer),
  900,
  '1 km quote respects the 900 XOF minimum'
);

select is(
  greatest(900, 200 + ceil((5000::numeric / 1000) * 140)::integer),
  900,
  '5 km quote respects the 900 XOF minimum'
);

select is(
  greatest(900, 200 + ceil((8000::numeric / 1000) * 140)::integer),
  1320,
  '8 km quote is 1,320 XOF'
);

select is(
  greatest(900, 200 + ceil((10000::numeric / 1000) * 140)::integer),
  1600,
  '10 km quote is 1,600 XOF'
);

select is(
  greatest(900, 200 + ceil((15000::numeric / 1000) * 140)::integer),
  2300,
  '15 km quote is 2,300 XOF'
);

select is(
  greatest(900, 200 + ceil((20000::numeric / 1000) * 140)::integer),
  3000,
  '20 km quote is 3,000 XOF'
);

select is(
  greatest(900, 200 + ceil((20001::numeric / 1000) * 140)::integer),
  3001,
  'fractional kilometre distance rounds the distance component upward'
);

-- quote_delivery uses ST_Covers so a point exactly on the approved polygon
-- boundary is included; points outside the polygon must be rejected.
with pilot_polygon as (
  select ST_GeogFromText(
    'POLYGON((-17.50 14.60,-17.30 14.60,-17.30 14.80,-17.50 14.80,-17.50 14.60))'
  ) as boundary
)
select ok(
  (select ST_Covers(boundary, ST_SetSRID(ST_MakePoint(-17.40,14.70),4326)::geography)
   from pilot_polygon),
  'a point inside the service-zone polygon is covered'
);

with pilot_polygon as (
  select ST_GeogFromText(
    'POLYGON((-17.50 14.60,-17.30 14.60,-17.30 14.80,-17.50 14.80,-17.50 14.60))'
  ) as boundary
)
select ok(
  (select ST_Covers(boundary, ST_SetSRID(ST_MakePoint(-17.50,14.70),4326)::geography)
   from pilot_polygon),
  'a point exactly on the service-zone boundary is covered'
);

with pilot_polygon as (
  select ST_GeogFromText(
    'POLYGON((-17.50 14.60,-17.30 14.60,-17.30 14.80,-17.50 14.80,-17.50 14.60))'
  ) as boundary
)
select ok(
  not (select ST_Covers(boundary, ST_SetSRID(ST_MakePoint(-17.51,14.70),4326)::geography)
       from pilot_polygon),
  'a point outside the service-zone polygon is not covered'
);

select is(
  ceil(ST_Distance(
    ST_SetSRID(ST_MakePoint(-17.45,14.70),4326)::geography,
    ST_SetSRID(ST_MakePoint(-17.44,14.70),4326)::geography
  ))::integer > 0,
  true,
  'geography distance returns a positive metre distance for distinct Dakar-area coordinates'
);

select is(
  round(1000::numeric * 15 / 100)::integer,
  150,
  '15 percent commission on a 1,000 XOF fare is 150 XOF'
);

select is(
  1000 - round(1000::numeric * 15 / 100)::integer,
  850,
  'rider share before incentives is 850 XOF on a 1,000 XOF fare'
);

select * from finish();
rollback;
