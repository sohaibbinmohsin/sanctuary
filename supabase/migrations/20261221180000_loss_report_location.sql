-- Structured place details for loss reports: area, landmark, and coordinates.
-- Typed or voice answers stay on place_text and place_audio_key.

alter table public.loss_reports
  add column if not exists location_landmark text,
  add column if not exists latitude double precision,
  add column if not exists longitude double precision,
  add column if not exists place_text text,
  add column if not exists share_acknowledged boolean not null default false;
