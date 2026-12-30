-- Afgeronde demozaken met een verleden, voor de terugblik op "Waar ligt het werk" (R-086 van wmo-melding, ADR-0053). `scripts/lokaal.sh` voert dit
-- uit als beheerrol, in een gemeente met de teams `demo-noord`, `jeugd` en `inkomen`; ontbreekt een team, dan blijven die zaken weg.
-- Alles is verzonnen: geen persoonsgegevens, geen echte tekst in een besluit, en een consulent die niet bestaat, zodat de zaken op niemands lijst komen.
-- De datums tellen terug vanaf vandaag. Een besluit gaat nooit weg, dus een nieuwe start zet er niets bij zolang de laatste reeks jonger dan dertig
-- dagen is; daarna komt er een verse reeks naast. `apps/api/src/demozaken.integratie.test.ts` bewaakt dat dit bestand bij het datamodel past.
do $demo$
declare
  reeks constant text := 'DEMOKLAAR-' || to_char(current_date, 'YYYYMMDD') || '-';
  aanbieder_van_de_demo constant text := (select id from aanbieder order by id limit 1);
  z record;
  ontvangen date;
  aanbod date;
  besluit date;
  bekend date;
  m text;
  -- Tien uur 's ochtends in Nederland.
  tien constant time := '10:00';
  zone constant text := 'Europe/Amsterdam';
begin
  if exists (select from (select id from melding union all select id from jeugdaanvraag union all select id from inkomensaanvraag) alle
      where id like 'DEMOKLAAR-%' and to_date(substring(id from 11 for 8), 'YYYYMMDD') > current_date - 30) then
    return;
  end if;
  if not exists (select from team where id in ('demo-noord', 'jeugd', 'inkomen')) then
    return;
  end if;
  insert into herkomst (id, soort) values (reeks || 'H', 'invoer');
  insert into persoon (id, achternaam, gegevens_herkomst) values (reeks || 'P', 'Synthetisch', reeks || 'H');

  -- Wmo: dagen per stap, en hoeveel dagen geleden het besluit bekend werd. `post` 0 is een besluit in het portaal; `antwoord` leeg is geen aanbieder.
  if exists (select from team where id = 'demo-noord') then
    for z in select * from (values
      (1, 4, 1, 24, 6, 5, 2, 1, 0, 2), (2, 9, 2, 31, 12, 4, 1, 3, 0, 3), (3, 16, 1, 19, 3, 8, 3, 2, 2, 5), (4, 25, 0, 22, 9, 3, 1, 1, 0, 1),
      (5, 34, 4, 38, 27, 6, 2, 6, 1, 6), (6, 43, 1, 26, 5, 5, 4, 2, 0, 3), (7, 57, 3, 29, 15, 11, 2, 4, 3, null), (8, 71, 1, 17, 2, 4, 1, 1, 0, 2)
    ) as t (nr, geleden, toewijzen, onderzoek, aanvraag, voorbereiden, toetsen, vaststellen, post, antwoord)
    loop
      m := reeks || 'W' || z.nr;
      bekend := current_date - z.geleden;
      besluit := bekend - z.post;
      aanbod := besluit - z.vaststellen - z.toetsen;
      ontvangen := aanbod - z.voorbereiden - z.aanvraag - z.onderzoek - z.toewijzen;
      insert into melding (id, meldingsdatum, toegewezen_aan, status, team) values (m, ontvangen, null, 'afgerond', 'demo-noord');
      insert into toewijzing (melding, consulent, tijdstip, soort, actor)
        values (m, 'demo-consulent', (ontvangen + z.toewijzen + tien) at time zone zone, 'herverdelen', 'demo-teamleider');
      insert into verslag (id, melding) values (m, m);
      insert into verslagversie (verslag, versie, verstrekt_op, verstrekt_door, verstrekt_aan)
        values (m, 1, (ontvangen + z.toewijzen + z.onderzoek + tien) at time zone zone, 'demo-consulent', reeks || 'P');
      insert into aanvraag (id, melding, voorziening, aanvraagdatum, weg, ontvangen_op)
        values (m, m, 'hulp-bij-het-huishouden', aanbod - z.voorbereiden, 'portaal', (aanbod - z.voorbereiden + tien) at time zone zone);
      insert into conceptbeschikking (aanvraag, volgnummer, motivering, ingangsdatum, einddatum, omvang_volume, omvang_eenheid, omvang_frequentie,
          opgeslagen_door, opgeslagen_op)
        values (m, 1, 'Synthetisch', bekend, bekend + 365, 3, 'uur', 'per week', 'demo-consulent', (aanbod + tien) at time zone zone);
      insert into aanbieding (aanvraag, volgnummer, verslagversie, aangeboden_door, aangeboden_op)
        values (m, 1, 1, 'demo-consulent', (aanbod + tien) at time zone zone);
      insert into toets (aanvraag, volgnummer, uitkomst, getoetst_door, getoetst_op)
        values (m, 1, 'goedgekeurd', 'demo-toetser', (aanbod + z.toetsen + tien) at time zone zone);
      insert into beschikking (aanvraag, volgnummer, inhoud, sjabloonversie, toets, kanaal, dagtekening, vastgesteld_op, bekendgemaakt_op,
          vastgesteld_door)
        values (m, 1, '{"synthetisch": true}', 'demo', 'altijd', case when z.post = 0 then 'portaal' else 'post' end, besluit,
          (besluit + tien) at time zone zone, case when z.post = 0 then (besluit + tien) at time zone zone end, 'demo-besluitvormer');
      if z.post > 0 then
        insert into beschikking_verzending (aanvraag, verzonden_op, actor, tijdstip)
          values (m, bekend, 'demo-consulent', (bekend + tien) at time zone zone);
      end if;
      continue when z.antwoord is null;
      insert into toewijzing_aanbieder (id, aanvraag, melding, toewijzingsnummer, aanbieder, categorie, code, toegewezen_op, ingangsdatum, einddatum,
          omvang_volume, omvang_eenheid, omvang_frequentie)
        values (m, m, m, nextval('toewijzingsnummer_reeks'), aanbieder_van_de_demo, '01', 'VH01', (bekend + tien) at time zone zone, bekend,
          bekend + 365, 3, 'uur', 'per week');
      insert into uitgaand_bericht (id, toewijzing, soort, identificatie, dagtekening, aanleiding, inhoud, gemaakt_op)
        values (m, m, 'WMO301', nextval('berichtidentificatie_reeks')::text, bekend, 'bekendmaking', '<synthetisch/>',
          (bekend + tien) at time zone zone);
      -- Aangenomen en beantwoord: de ketenverzender heeft er niets mee te doen.
      insert into verzendpoging (bericht, volgnummer, tijdstip, uitkomst) values (m, 1, (bekend + tien) at time zone zone, 'aangenomen');
      insert into retourbericht (bericht, uitkomst, identificatie_retour, dagtekening_retour, ontvangen_op)
        values (m, 'goedgekeurd', 'DEMO', bekend + z.antwoord, (bekend + z.antwoord + tien) at time zone zone);
    end loop;
  end if;

  -- Jeugd: na het toewijzen meteen het besluit voorbereiden (R-084 van jeugd).
  if exists (select from team where id = 'jeugd') then
    for z in select * from (values
      (1, 6, 1, 21, 2, 0, 3), (2, 14, 2, 34, 4, 0, 5), (3, 23, 1, 18, 1, 2, 2), (4, 37, 5, 27, 3, 0, 4), (5, 52, 2, 41, 6, 1, 8), (6, 66, 1, 24, 2, 0, 3)
    ) as t (nr, geleden, toewijzen, voorbereiden, vaststellen, post, antwoord)
    loop
      m := reeks || 'J' || z.nr;
      bekend := current_date - z.geleden;
      besluit := bekend - z.post;
      aanbod := besluit - z.vaststellen;
      ontvangen := aanbod - z.voorbereiden - z.toewijzen;
      insert into jeugdaanvraag (id, team, weg, ontvangen_op, datum_van_ontvangst, voorziening, hulpvraag)
        values (m, 'jeugd', 'portaal', (ontvangen + tien) at time zone zone, ontvangen, 'jeugdhulp-ambulant', 'Synthetische hulpvraag');
      insert into jeugdtoewijzing (aanvraag, nummer, consulent, actor, tijdstip)
        values (m, 1, 'demo-consulent', 'demo-teamleider', (ontvangen + z.toewijzen + tien) at time zone zone);
      insert into jeugdbeoordeling (aanvraag, versie, hulpvraag, problemen, nodige_hulp, eigen_mogelijkheden, andere_wet, betrokkenheid_kind,
          verantwoordelijke, actor, tijdstip)
        values (m, 1, 'Synthetisch', 'Synthetisch', 'Synthetisch', 'Synthetisch', 'Synthetisch', 'Synthetisch', 'Synthetisch', 'demo-consulent',
          (aanbod + tien) at time zone zone);
      insert into jeugdbesluitconcept (aanvraag, versie, aanbieder, motivering, ingangsdatum, einddatum, omvang_volume, omvang_eenheid,
          omvang_frequentie, actor, tijdstip)
        values (m, 1, aanbieder_van_de_demo, 'Synthetisch', bekend, bekend + 365, 120, 'minuut', 'per week', 'demo-consulent',
          (aanbod + tien) at time zone zone);
      insert into jeugdaanbieding (aanvraag, concept, beoordeling, actor, tijdstip)
        values (m, 1, 1, 'demo-consulent', (aanbod + tien) at time zone zone);
      insert into jeugdbesluit (aanvraag, concept, inhoud, dagtekening, bekendgemaakt_op, kanaal, vastgesteld_door)
        values (m, 1, '{"synthetisch": true}', besluit, case when z.post = 0 then (besluit + tien) at time zone zone end,
          case when z.post = 0 then 'portaal' else 'post' end, 'demo-besluitvormer');
      if z.post > 0 then
        insert into jeugdbesluit_verzending (aanvraag, verzonden_op, actor, tijdstip)
          values (m, bekend, 'demo-consulent', (bekend + tien) at time zone zone);
      end if;
      insert into jeugdaanbiedertoewijzing (id, aanvraag, toewijzingsnummer, aanbieder, categorie, code, toegewezen_op, ingangsdatum, einddatum,
          omvang_volume, omvang_eenheid, omvang_frequentie)
        values (m, m, nextval('jeugdtoewijzingsnummer_reeks'), aanbieder_van_de_demo, '45', 'VJ45', (bekend + tien) at time zone zone, bekend,
          bekend + 365, 120, 'minuut', 'per week');
      insert into jeugduitgaandbericht (id, toewijzing, identificatie, dagtekening, aanleiding, inhoud, gemaakt_op)
        values (m, m, nextval('jeugdberichtidentificatie_reeks')::text, bekend, 'bekendmaking', '<synthetisch/>', (bekend + tien) at time zone zone);
      insert into jeugdverzendpoging (bericht, volgnummer, tijdstip, uitkomst) values (m, 1, (bekend + tien) at time zone zone, 'aangenomen');
      insert into jeugdretourbericht (bericht, uitkomst, identificatie_retour, dagtekening_retour, ontvangen_op)
        values (m, 'goedgekeurd', 'DEMO', bekend + z.antwoord, (bekend + z.antwoord + tien) at time zone zone);
      insert into jeugdsluiting (aanvraag, actor, tijdstip, retouren_gezien)
        values (m, 'demo-consulent', (bekend + z.antwoord + tien) at time zone zone, 1);
    end loop;
  end if;

  -- Inkomen: afwijzingen, want bij een toekenning vraagt het betaalproces naar een betaling die het nagebootste systeem niet kent. "Betalen" heeft in de
  -- demo dus te weinig zaken. `stukken` 0 is een aanvraag die meteen compleet was.
  if exists (select from team where id = 'inkomen') then
    for z in select * from (values
      (1, 3, 1, 9, 0, 2, 0), (2, 11, 2, 12, 9, 3, 1), (3, 20, 1, 7, 13, 1, 0), (4, 33, 3, 14, 0, 4, 0), (5, 48, 1, 10, 14, 2, 2), (6, 62, 2, 16, 6, 5, 1)
    ) as t (nr, geleden, toewijzen, voorbereiden, stukken, vaststellen, post)
    loop
      m := reeks || 'I' || z.nr;
      bekend := current_date - z.geleden;
      besluit := bekend - z.post;
      aanbod := besluit - z.vaststellen;
      ontvangen := aanbod - z.voorbereiden - z.stukken - z.toewijzen;
      insert into inkomensaanvraag (id, team, weg, kostensoort, ontvangen_op, datum_van_ontvangst, persoon, koppelgrond, koppelherkomst, buiten_de_route,
          instemming_portaal_op)
        values (m, 'inkomen', 'portaal', 'eigen bijdrage rechtsbijstand', (ontvangen + tien) at time zone zone, ontvangen, reeks || 'P', 'gelijk BSN',
          reeks || 'H', '{}', (ontvangen + tien) at time zone zone);
      insert into inkomenstoewijzing (aanvraag, nummer, consulent, actor, tijdstip)
        values (m, 1, 'demo-consulent', 'demo-teamleider', (ontvangen + z.toewijzen + tien) at time zone zone);
      if z.stukken > 0 then
        insert into inkomensaanvulling (aanvraag, stukken, gevraagd_op, uiterlijk, actor, tijdstip)
          values (m, '{"bewijs van inkomen"}', ontvangen + z.toewijzen, ontvangen + z.toewijzen + 14, 'demo-consulent',
            (ontvangen + z.toewijzen + tien) at time zone zone);
        insert into inkomensontvangst (aanvraag, soort, ontvangen_op, actor, tijdstip)
          values (m, 'bewijs van inkomen', ontvangen + z.toewijzen + z.stukken, 'demo-consulent',
            (ontvangen + z.toewijzen + z.stukken + tien) at time zone zone);
      end if;
      insert into inkomensfeit (aanvraag, volgnummer, soort, bedrag, geldt_vanaf, bekend_op, herkomst, vastgelegd_door, vastgelegd_op)
        values (m, 1, 'inkomen', 100000, ontvangen, ontvangen, 'inwoner', reeks || 'P', (ontvangen + tien) at time zone zone);
      insert into inkomensbeoordeling (aanvraag, versie, kosten, kosten_toelichting, noodzaak_toelichting, omstandigheden_toelichting,
          uitzondering_toelichting, actor, tijdstip)
        values (m, 1, 'nee', 'Synthetisch', '', '', '', 'demo-consulent', (aanbod + tien) at time zone zone);
      insert into inkomensbesluitconcept (aanvraag, volgnummer, versie, soort, grond, beoordeling, feit, motivering, actor, tijdstip)
        values (m, 1, 1, 'afwijzing', 'kosten', 1, 1, 'Synthetisch', 'demo-consulent', (aanbod + tien) at time zone zone);
      insert into inkomensaanbieding (aanvraag, volgnummer, versie, functie, mandaatbesluit, actor, tijdstip)
        values (m, 1, 1, 'Synthetisch', 'Synthetisch', 'demo-consulent', (aanbod + tien) at time zone zone);
      insert into inkomensbesluit (aanvraag, volgnummer, versie, soort, kenmerk, dagtekening, tekst, vastgesteld_door, vastgesteld_op, programmaversie, rol)
        values (m, 1, 1, 'afwijzing', 'B-' || to_char(besluit, 'YYYY') || '-' || lpad(nextval('inkomensbesluitkenmerk_reeks')::text, 6, '0'), besluit,
          '{"synthetisch": true}', 'demo-besluitvormer', (besluit + tien) at time zone zone, 'demo', 'inkomensbesluitvormer');
      insert into inkomensbekendmaking (aanvraag, volgnummer, kanaal, bekendgemaakt_op, bezwaar_tot, actor, tijdstip)
        values (m, 1, case when z.post = 0 then 'portaal' else 'post' end, bekend, bekend + 42, 'demo-consulent', (bekend + tien) at time zone zone);
      insert into inkomenssluiting (aanvraag, volgnummer, feit, actor, tijdstip)
        values (m, 1, 1, 'demo-consulent', (bekend + tien) at time zone zone);
    end loop;
  end if;
end
$demo$;
