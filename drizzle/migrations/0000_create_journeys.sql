CREATE TABLE public.journeys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  ambulance_id text NOT NULL,
  start_name text NOT NULL,
  hospital_name text NOT NULL,
  scenario smallint NOT NULL,
  priority text NOT NULL,
  hour smallint NOT NULL,
  weather text NOT NULL,
  route_label text,
  rerouted boolean NOT NULL DEFAULT false,
  distance_km numeric NOT NULL,
  travel_sec numeric NOT NULL,
  normal_sec numeric NOT NULL,
  saved_sec numeric NOT NULL,
  reduction_pct numeric NOT NULL,
  stops integer NOT NULL,
  coordinated integer NOT NULL,
  avg_congestion numeric NOT NULL
);
CREATE INDEX journeys_created_at_idx ON public.journeys (created_at DESC);
GRANT SELECT, INSERT ON public.journeys TO anon, authenticated;
GRANT ALL ON public.journeys TO service_role;
ALTER TABLE public.journeys ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read journeys" ON public.journeys FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Anyone can save journeys" ON public.journeys FOR INSERT TO anon, authenticated WITH CHECK (scenario BETWEEN 1 AND 3 AND length(ambulance_id) <= 40);