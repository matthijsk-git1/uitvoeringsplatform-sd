-- Verzonnen aantallen voor "Gebruik van schermen" (R-087 van wmo-melding, ADR-0054). `scripts/lokaal.sh` voert dit uit als beheerrol in Vlietdorp, bij elke
-- start opnieuw. Een echte gemeente begint met het tellen uit. De drie consulenten bestaan niet en kunnen niet inloggen: samen met Fatima en Daan zijn het er
-- vijf, en pas dan telt een rol mee. `apps/api/src/demozaken.integratie.test.ts` bewaakt dat dit bestand bij het datamodel past.
insert into team (id, naam) values ('demo-zuid', 'Team Zuid') on conflict (id) do nothing;
insert into medewerker (id, weergavenaam) values
  ('demo-noor', 'Noor Synthetisch'), ('demo-sam', 'Sam Synthetisch'), ('demo-yara', 'Yara Synthetisch')
  on conflict (id) do nothing;
insert into ooit_ingelogd (medewerker) values ('demo-noor'), ('demo-sam'), ('demo-yara') on conflict do nothing;
insert into teamlid (team, medewerker, rol) values
  ('demo-zuid', 'demo-noor', 'consulent'), ('demo-zuid', 'demo-sam', 'consulent'), ('demo-zuid', 'demo-yara', 'consulent')
  on conflict do nothing;

update gemeente_instelling set gebruik_tellen = true where not gebruik_tellen;
delete from gebruiksteller;
-- De acht weken vóór deze week, elke week een paar meer of minder.
insert into gebruiksteller (week, soort, onderwerp, bij, aantal)
  select date_trunc('week', current_date)::date - 7 * w, soort, onderwerp, bij, aantal + (w * 3 + length(onderwerp)) % 4
  from generate_series(1, 8) w, (values
    ('geopend', '/', '', 160),
    ('geopend', '/afgerond', '', 9),
    ('geopend', '/contactmoment', '', 14),
    ('geopend', '/meldingen/:id', '', 118),
    ('geopend', '/meldingen/:id/verslag', '', 47),
    ('geopend', '/meldingen/:id/documenten', '', 21),
    ('geopend', '/meldingen/:id/besluit', '', 30),
    ('begonnen', 'verslag', '', 26),
    ('opgeslagen', 'verslag', '', 23),
    ('gestopt', 'verslag', 'inhoud', 2),
    ('begonnen', 'besluit', '', 24),
    ('opgeslagen', 'besluit', '', 13),
    ('gestopt', 'besluit', 'motivering', 7),
    ('gestopt', 'besluit', 'einddatum', 2),
    ('tegengehouden', 'besluit', 'niet compleet', 5),
    ('begonnen', 'contactmoment', '', 11),
    ('opgeslagen', 'contactmoment', '', 10),
    ('begonnen', 'document', '', 8),
    ('opgeslagen', 'document', '', 5),
    ('gestopt', 'document', 'herkomst', 2)
  ) as demo (soort, onderwerp, bij, aantal);
