-- Bakery freshness fields: optional Made Today & Sell By Date on items
ALTER TABLE public.items
  ADD COLUMN IF NOT EXISTS made_on date,
  ADD COLUMN IF NOT EXISTS sell_by_date date;
