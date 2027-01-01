# De inrichting en een Wmo-zaak voor een proef, met een rij in elke tabel. Gedeeld door scripts/ci/test-herstel-zaken.sh, dat bewaakt
# dat geen tabel ontbreekt, en scripts/ci/test-volume.sh, dat de zaken vermenigvuldigt. De Jeugdzaak staat in
# scripts/cluster/herstelzaken.sh. Elke functie geeft alleen SQL. Alleen synthetische gegevens, personen zonder BSN.
# shellcheck shell=bash

# De inrichting waar de zaken naar verwijzen. Kleine letters: een voorziening en een aanbieder mogen niet anders.
inrichting_sql() { # merkteken
  local m="$1"
  cat <<SQL
insert into aanbieder (id, naam, agb_code) values ('$m-ab', 'Proefaanbieder', '00000009');
insert into voorziening (id, naam) values ('$m-vz', 'Proefvoorziening');
insert into voorziening_product (voorziening, aanbieder, categorie, code) values ('$m-vz', '$m-ab', '02', 'PROEF');
insert into jeugdproduct (voorziening, aanbieder, categorie, code) values ('jeugdhulp-ambulant', '$m-ab', '45', 'PROEF');
insert into team (id, naam) values ('$m-T', 'Proefteam Wmo'), ('$m-T0', 'Proefteam Wmo van eerst');
insert into medewerker (id, weergavenaam) values ('$m-U1', 'Proefmedewerker Synthetisch');
insert into beheerdernaam (id, weergavenaam) values ('$m-B1', 'Proefbeheerder Synthetisch');
insert into teamlid (team, medewerker, rol) values ('$m-T', '$m-U1', 'consulent');
insert into ooit_ingelogd (medewerker) values ('$m-U1');
insert into afwezigheid (medewerker, van, tot_en_met) values ('$m-U1', '2027-01-04', '2027-01-08');
-- Versie 1 is uit de tijd dat een team één consulent per wijk had (R-082): oude rijen blijven staan, nieuwe weigert de trigger.
alter table verdeelregel disable trigger verdeelregel_niet_op_wijk;
insert into verdeelregel (id, versie, team, soort) values ('$m-R', 1, '$m-T', 'wijk'), ('$m-R', 2, '$m-T', 'caseload');
alter table verdeelregel enable trigger verdeelregel_niet_op_wijk;
insert into verdeelregel_wijk (regel, versie, wijkcode, consulent) values ('$m-R', 1, 'WK051801', '$m-U1');
insert into wijkteam (wijkcode, team) values ('051801', '$m-T');
insert into gemeente_instelling (wmo_team) values ('$m-T');
insert into controle (controle, aan) values ('toets', true);
insert into ondertekening (domein, functie) values ('wmo', '$m-functie');
-- Wie een voorstel doet, wijst het niet zelf af (R-079): de beheerder is de proefmedewerker, wie afwijst de beheerrol.
set uitvoeringsplatform.actor = '$m-U1';
insert into voorstel (controle, soort, geldt_van, waarom, versie) values ('andere-vaststeller', 'uitzetten', '2099-01-01', '$m-waarom', 0);
set uitvoeringsplatform.actor = '';
insert into voorstel_afhandeling (voorstel, uitkomst, reden) select id, 'afgewezen', '$m-reden' from voorstel where waarom = '$m-waarom';
insert into signaalgrens (termijn, dagen) values ('wmo-onderzoek', 21);
insert into wijk (code, naam) values ('051801', 'Proefwijk');
insert into adreswijk (postcode, huisnummer, wijkcode, buurtcode) values ('9998ZX', 1, '051801', '05180101');
insert into wijktabel (peildatum, adressen) values ('2026-08-01', 1);
insert into gebruiksteller (week, soort, onderwerp, bij, aantal) values ('2027-01-04', 'begonnen', '$m-formulier', '', 3);
insert into nagebootste_gezagsbron_aanwijzing (kind, antwoord, gezagsdragers) values ('Lg01_1', 'niet te bepalen', '{$m-X}');
SQL
}

# Eén Wmo-zaak met een rij in elke tabel die aan melding hangt.
wmozaak_sql() { # merkteken
  local m="$1"
  cat <<SQL
insert into herkomst (id, soort) values ('$m-H', 'invoer');
insert into persoon (id, achternaam, gegevens_herkomst) values ('$m-P', 'Proefpersoon', '$m-H'), ('$m-P2', 'Proefpersoon', '$m-H');
insert into melding (id, meldingsdatum, toegewezen_aan, status, team, hulpvraag, inzending)
  values ('$m-M', '2027-01-11', '$m-U1', 'afgerond', '$m-T', 'Synthetische hulpvraag', gen_random_uuid());
insert into betrokkenheid (melding, persoon, rol, koppelgrond, koppelherkomst) values ('$m-M', '$m-P', 'cliënt', 'zonder BSN', '$m-H');
insert into toewijzing (melding, consulent, tijdstip, soort, verdeelregel, verdeelregel_versie, actor)
  values ('$m-M', '$m-U1', '2027-01-11T09:00:00Z', 'verdeelregel', '$m-R', 1, 'verdeling');
insert into toewijzing (melding, tijdstip, soort, van_team, naar_team, reden, actor)
  values ('$m-M', '2027-01-11T08:45:00Z', 'ander team', '$m-T0', '$m-T', 'hoort bij een ander team', '$m-U0');
insert into signaal (melding, team, reden, tijdstip) values ('$m-M', '$m-T', 'niemand beschikbaar', '2027-01-11T09:00:00Z');
insert into contactmoment (id, kanaal, onderwerp, tijdstip, persoon, vastgelegd_door)
  values ('$m-C', 'telefoon', 'algemene voorziening', '2027-01-11T08:00:00Z', '$m-P', '$m-U1');
insert into contactmomentmelding (contactmoment, melding, geregistreerd_door, tijdstip)
  values ('$m-C', '$m-M', '$m-U1', '2027-01-11T08:30:00Z');
insert into instemming_portaal (persoon, tijdstip, herkomst) values ('$m-P', '2027-01-11T09:00:00Z', 'melden in het portaal');
insert into kennisgevingvoorkeur (id, persoon, adres, wil_kennisgeving, tijdstip)
  values ('$m-VK', '$m-P', 'proef@example.org', true, '2027-01-11T09:00:00Z');
insert into document (id, melding, soort, herkomst, onderwerp, mediatype, grootte, sha256, objectsleutel, objectversie,
    toegevoegd_door, toegevoegd_op, inzending)
  values ('$m-D', '$m-M', 'offerte', 'consulent', 'Synthetische offerte', 'application/pdf', 10, repeat('a', 64), '$m-sleutel',
    'v1', '$m-U1', '2027-01-12T09:00:00Z', gen_random_uuid());
insert into documentvrijgave (document, vrijgegeven_door, tijdstip) values ('$m-D', '$m-U1', '2027-01-12T10:00:00Z');
insert into verslag (id, melding) values ('$m-V', '$m-M');
insert into verslagconcept (verslag, bijgewerkt, bijgewerkt_door) values ('$m-V', '2027-01-20T09:00:00Z', '$m-U1');
insert into conceptonderwerp (verslag, letter, inhoud) values ('$m-V', 'a', 'Synthetisch');
insert into verslagversie (verslag, versie, verstrekt_op, verstrekt_aan, verstrekt_door) values
  ('$m-V', 1, '2027-01-21T09:00:00Z', '$m-P', '$m-U1'), ('$m-V', 2, '2027-01-25T09:00:00Z', '$m-P', '$m-U1');
insert into versieonderwerp (verslag, versie, letter, inhoud) values ('$m-V', 1, 'a', 'Synthetisch'), ('$m-V', 2, 'a', 'Anders');
insert into reactie (verslag, versie, persoon, tijdstip, over_verslag, over_oplossing, over_aanvraag)
  values ('$m-V', 2, '$m-P', '2027-01-26T09:00:00Z', 'klopt', 'eens', 'wil aanvragen');
insert into correctieverzoek (id, verslag, versie, persoon, tekst, ingediend_op, inzending)
  values ('$m-CV', '$m-V', 1, '$m-P', 'Synthetisch', '2027-01-22T09:00:00Z', gen_random_uuid());
insert into correctieafhandeling (correctieverzoek, verslag, uitkomst, nieuwe_versie, afgehandeld_door, tijdstip)
  values ('$m-CV', '$m-V', 'verwerkt', 2, '$m-U1', '2027-01-25T09:00:00Z');
insert into taak (id, soort, melding, persoon, kandidaat) values ('$m-TK', 'mogelijke dubbele persoon', '$m-M', '$m-P', '$m-P2');
insert into taakafhandeling (taak, afgehandeld_door, tijdstip, reden)
  values ('$m-TK', '$m-U1', '2027-01-13T09:00:00Z', 'identiteit vastgesteld');
insert into aanvraag (id, melding, voorziening, aanvraagdatum, weg, ontvangen_op)
  values ('$m-A', '$m-M', '$m-vz', '2027-02-08', 'portaal', '2027-02-08T09:15:00Z');
insert into conceptbeschikking (aanvraag, volgnummer, motivering, ingangsdatum, einddatum, omvang_volume, omvang_eenheid,
    omvang_frequentie, opgeslagen_door, opgeslagen_op)
  values ('$m-A', 1, 'Synthetisch', '2027-03-01', '2028-02-29', 120, 'minuut', 'per week', '$m-U1', '2027-02-09T09:00:00Z');
insert into aanbieding (aanvraag, volgnummer, verslagversie, aangeboden_door, aangeboden_op)
  values ('$m-A', 1, 2, '$m-U1', '2027-02-09T10:00:00Z');
insert into toets (aanvraag, volgnummer, uitkomst, getoetst_door, getoetst_op)
  values ('$m-A', 1, 'goedgekeurd', '$m-U2', '2027-02-10T09:00:00Z');
insert into beschikking (aanvraag, volgnummer, inhoud, sjabloonversie, toets, kanaal, dagtekening, vastgesteld_op, vastgesteld_door)
  values ('$m-A', 1, '{"synthetisch": true}', 'proef', 'altijd', 'post', '2027-02-15', '2027-02-15T10:00:00Z', '$m-U3');
insert into beschikking_verzending (aanvraag, verzonden_op, actor, tijdstip)
  values ('$m-A', '2027-02-16', '$m-U1', '2027-02-17T10:00:00Z');
insert into aanvraagintrekking (aanvraag, ingetrokken_op, weg, actor, tijdstip)
  values ('$m-A', '2027-02-10', 'brief', '$m-U1', '2027-02-17T10:00:00Z');
insert into reactieverzoek (aanvraag, volgnummer, afwijking, gevraagd_op, uiterlijk, kanaal, actor, tijdstip)
  values ('$m-A', 1, 'Synthetisch', '2027-02-09', '2027-02-16', 'portaal', '$m-U1', '2027-02-09T09:30:00Z');
insert into reactie_op_verzoek (aanvraag, volgnummer, gereageerd_op, weg, inhoud, actor, tijdstip)
  values ('$m-A', 1, '2027-02-10', 'telefoon', 'Synthetisch', '$m-U1', '2027-02-10T08:00:00Z');
insert into beslisuitstel (aanvraag, volgnummer, ingestemd_op, weg, eerste_dag, laatste_dag, actor, tijdstip)
  values ('$m-A', 1, '2027-02-09', 'e-mail', '2027-02-10', '2027-02-12', '$m-U1', '2027-02-09T11:00:00Z');
insert into aanvulverzoek (aanvraag, stukken, gevraagd_op, uiterlijk, kanaal, actor, tijdstip)
  values ('$m-A', array['Synthetische offerte'], '2027-02-09', '2027-02-16', 'post', '$m-U1', '2027-02-09T08:30:00Z');
insert into aanvulontvangst (aanvraag, stuk, ontvangen_op, weg, actor, tijdstip)
  values ('$m-A', 1, '2027-02-09', 'balie', '$m-U1', '2027-02-09T08:45:00Z');
insert into doorsturing (melding, soort, naar, doorgestuurd_op, reden, actor, tijdstip)
  values ('$m-M', 'andere gemeente', 'Proefgemeente', '2027-02-10', 'Synthetisch', '$m-U1', '2027-02-10T11:00:00Z');
insert into zaaksluiting (melding, volgnummer, handeling, reden, laten_weten_op, weg, actor, tijdstip) values
  ('$m-M', 1, 'gesloten', 'cliënt wil niet verder', '2027-02-01', 'telefoon', '$m-U1', '2027-02-01T09:00:00Z'),
  ('$m-M', 2, 'heropend', null, null, null, '$m-U1', '2027-02-02T09:00:00Z');
insert into bericht (id, persoon, melding, soort, inhoud, toegankelijk_op, bezwaar_tot) values
  ('$m-B', '$m-P', '$m-M', 'beschikking', '{"synthetisch": true}', '2027-02-15T10:00:00Z', '2027-03-29'),
  ('$m-B2', '$m-P', null, 'voorkeur opnieuw instellen', '{"synthetisch": true}', '2027-02-15T10:00:00Z', null);
insert into kennisgevingverzending (bericht, tijdstip, uitkomst, voorkeur)
  values ('$m-B', '2027-02-15T10:01:00Z', 'verstuurd', '$m-VK');
insert into kennisgeving_opnieuw_instellen (persoon, voorkeur, bericht, tijdstip)
  values ('$m-P', '$m-VK', '$m-B2', '2027-02-15T10:00:00Z');
insert into nagebootste_keten_aanwijzing (aanvraag, gedrag) values ('$m-A', 'goedkeuren');
insert into toewijzing_aanbieder (id, aanvraag, melding, toewijzingsnummer, aanbieder, categorie, code, toegewezen_op, ingangsdatum,
    einddatum, omvang_volume, omvang_eenheid, omvang_frequentie)
  values ('$m-TA', '$m-A', '$m-M', nextval('toewijzingsnummer_reeks'), '$m-ab', '02', 'PROEF', '2027-02-15T10:00:00Z',
    '2027-03-01', '2028-02-29', 120, 'minuut', 'per week');
insert into uitgaand_bericht (id, toewijzing, soort, identificatie, dagtekening, aanleiding, inhoud, gemaakt_op)
  values ('$m-UB', '$m-TA', 'WMO301', nextval('berichtidentificatie_reeks')::text, '2027-02-15', 'bekendmaking', '<proef/>',
    '2027-02-15T10:00:00Z');
insert into verzendpoging (bericht, volgnummer, tijdstip, uitkomst) values ('$m-UB', 1, '2027-02-15T10:02:00Z', 'aangenomen');
insert into retourbericht (bericht, uitkomst, identificatie_retour, dagtekening_retour, ontvangen_op)
  values ('$m-UB', 'goedgekeurd', 'PROEF', '2027-02-15', '2027-02-15T10:03:00Z');
SQL
}
