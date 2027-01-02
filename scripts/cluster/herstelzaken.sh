# Een Jeugdzaak en een zaak van Inkomen voor een herstelproef, en de controle dat een proef geen tabel mist (AUD-040, LES-0010). Gedeeld door
# scripts/ci/test-herstel-zaken.sh en scripts/cluster/oefen-herstel.sh. Elke functie geeft alleen SQL; wie haar aanroept,
# voert die uit als beheerrol. Alleen synthetische gegevens, personen zonder BSN.
#
# Komt er een tabel onder `jeugdaanvraag` of `inkomensaanvraag` bij, dan faalt de controle. Zet dan hier een rij in die tabel neer.
# shellcheck shell=bash

# Eén afgesloten Jeugdzaak met een rij in elke tabel die aan jeugdaanvraag hangt. In elke rij staat het merkteken. Het bericht
# aan de aanbieder heeft een retour en het besluitbericht een kennisgeving: de ketenverzender en de kennisgever, die in het
# cluster doordraaien, hebben er dus niets mee te doen. Een echte zaak heeft een bericht in het portaal of een verzending per
# post, en na een besluit geen intrekking; hier staan ze er allemaal, omdat elke tabel een rij krijgt.
jeugdzaak_sql() { # merkteken, aanbieder die al bestaat
  local m="$1" aanbieder="$2"
  cat <<SQL
insert into team (id, naam, domein) values ('$m-JT', 'Proefteam Jeugd', 'jeugd'), ('$m-JT0', 'Proefteam Jeugd van eerst', 'jeugd');
insert into herkomst (id, soort) values ('$m-JH', 'brp');
insert into persoon (id, voornamen, achternaam, geboortedatum, gegevens_herkomst) values
  ('$m-KIND', 'Kai', 'Synthetisch', '2019-05-01', '$m-JH'), ('$m-OUDER', 'Olga', 'Synthetisch', '1990-01-01', '$m-JH');
insert into jeugdaanvraag (id, team, weg, ontvangen_op, datum_van_ontvangst, voorziening, hulpvraag, instemming_portaal_op,
    inzending)
  values ('$m-JA', '$m-JT', 'portaal', '2027-02-08T09:15:00Z', '2027-02-08', 'jeugdhulp-ambulant', 'Synthetische hulpvraag',
    '2027-02-08T09:15:00Z', gen_random_uuid());
insert into jeugdbetrokkenheid (aanvraag, rol, persoon, koppelgrond, koppelherkomst) values
  ('$m-JA', 'jeugdige', '$m-KIND', 'bsn', '$m-JH'), ('$m-JA', 'aanvrager', '$m-OUDER', 'bsn', '$m-JH');
insert into jeugdbevoegdheid (id, ouder, jeugdige, aanvraag, handeling, bron, antwoord, uitkomst, tijdstip, in_onderzoek) values
  ('$m-JV1', '$m-OUDER', '$m-KIND', '$m-JA', 'aanvragen', 'nagebootste gezagsbron', 'gezamenlijk ouderlijk gezag', 'bevoegd',
    '2027-02-08T09:15:00Z', false),
  ('$m-JV2', '$m-OUDER', '$m-KIND', '$m-JA', 'raadplegen', 'nagebootste gezagsbron', 'gezamenlijk ouderlijk gezag',
    'niet bevoegd', '2027-02-09T09:15:00Z', true);
insert into jeugdinstemming (aanvraag, ouder, tijdstip) values ('$m-JA', '$m-OUDER', '2027-02-09T09:20:00Z');
insert into jeugdtoewijzing (aanvraag, nummer, consulent, van_team, naar_team, reden, toelichting, actor, tijdstip) values
  ('$m-JA', 1, '$m-U1', null, null, null, null, '$m-U0', '2027-02-08T10:00:00Z'),
  ('$m-JA', 2, null, '$m-JT0', '$m-JT', 'anders', 'Synthetische toelichting', '$m-U0', '2027-02-09T09:30:00Z'),
  ('$m-JA', 3, '$m-U2', null, null, null, null, '$m-U0', '2027-02-09T10:00:00Z');
insert into jeugdoppakking (aanvraag, nummer, tijdstip) values ('$m-JA', 3, '2027-02-09T11:00:00Z');
insert into jeugdblokkade (ouder, jeugdige, nummer, soort, reden, aanvraag, actor, tijdstip) values
  ('$m-OUDER', '$m-KIND', 1, 'geblokkeerd', 'uitspraak nog niet in de bron', '$m-JA', '$m-U2', '2027-02-09T12:00:00Z'),
  ('$m-OUDER', '$m-KIND', 2, 'opgeheven', null, '$m-JA', '$m-U2', '2027-02-10T12:00:00Z');
insert into jeugdandereouder (aanvraag, nummer, uitkomst, dag, manier, actor, tijdstip)
  values ('$m-JA', 1, 'geen bezwaar gebleken', '2027-02-10', 'telefoon', '$m-U2', '2027-02-10T13:00:00Z');
insert into jeugddocument (id, aanvraag, soort, mediatype, grootte, sha256, objectsleutel, objectversie, actor, tijdstip)
  values ('$m-JD', '$m-JA', 'stuk van de ouder', 'application/pdf', 10, repeat('a', 64), '$m-JD-sleutel', 'v1', '$m-U2',
    '2027-02-11T09:00:00Z');
insert into jeugddocumentvrijgave (document, actor, tijdstip) values ('$m-JD', '$m-U2', '2027-02-11T10:00:00Z');
insert into jeugdbeoordeling (aanvraag, versie, hulpvraag, problemen, nodige_hulp, eigen_mogelijkheden, andere_wet,
    betrokkenheid_kind, verantwoordelijke, actor, tijdstip)
  values ('$m-JA', 1, 'Synthetisch', 'Synthetisch', 'Synthetisch', 'Synthetisch', 'Synthetisch', 'Synthetisch',
    'Proefdeskundige', '$m-U2', '2027-02-12T09:00:00Z');
insert into jeugdwoonplaats (aanvraag, nummer, uitkomst, grond, actor, tijdstip)
  values ('$m-JA', 1, 'in deze gemeente', 'woonadres', '$m-U2', '2027-02-12T10:00:00Z');
insert into jeugdreactieverzoek (aanvraag, volgnummer, afwijking, gevraagd_op, uiterlijk, kanaal, actor, tijdstip)
  values ('$m-JA', 1, 'Synthetisch', '2027-02-12', '2027-02-19', 'portaal', '$m-U2', '2027-02-12T11:00:00Z');
insert into jeugdreactie (aanvraag, volgnummer, gereageerd_op, weg, inhoud, actor, tijdstip)
  values ('$m-JA', 1, '2027-02-13', 'telefoon', 'Synthetisch', '$m-U2', '2027-02-13T09:00:00Z');
insert into jeugdaanvulverzoek (aanvraag, volgnummer, stukken, gevraagd_op, uiterlijk, kanaal, actor, tijdstip)
  values ('$m-JA', 1, array['Synthetisch'], '2027-02-12', '2027-02-26', 'portaal', '$m-U2', '2027-02-12T11:30:00Z');
insert into jeugdaanvulontvangst (aanvraag, volgnummer, stuk, ontvangen_op, weg, actor, tijdstip)
  values ('$m-JA', 1, 1, '2027-02-13', 'telefoon', '$m-U2', '2027-02-13T09:30:00Z');
insert into jeugdbeslisuitstel (aanvraag, volgnummer, ingestemd_op, weg, eerste_dag, laatste_dag, actor, tijdstip)
  values ('$m-JA', 1, '2027-02-12', 'e-mail', '2027-02-15', '2027-02-19', '$m-U2', '2027-02-12T12:00:00Z');
insert into jeugdbesluitconcept (aanvraag, versie, aanbieder, motivering, ingangsdatum, einddatum, omvang_volume, omvang_eenheid,
    omvang_frequentie, actor, tijdstip)
  values ('$m-JA', 1, '$aanbieder', 'Synthetisch', '2027-04-01', '2028-03-31', 120, 'minuut', 'per week', '$m-U2',
    '2027-02-15T09:00:00Z');
insert into jeugdaanbieding (aanvraag, concept, beoordeling, actor, tijdstip)
  values ('$m-JA', 1, 1, '$m-U2', '2027-02-15T10:00:00Z');
insert into jeugdterugsturing (aanvraag, concept, beoordeling, reden, actor, tijdstip)
  values ('$m-JA', 1, 1, 'Synthetische reden', '$m-U3', '2027-02-15T11:00:00Z');
insert into jeugdbesluit (aanvraag, concept, inhoud, dagtekening, bekendgemaakt_op, vastgesteld_door)
  values ('$m-JA', 1, '{"synthetisch": true}', '2027-02-16', '2027-02-16T10:00:00Z', '$m-U3');
insert into jeugdbesluit_verzending (aanvraag, verzonden_op, actor, tijdstip)
  values ('$m-JA', '2027-02-16', '$m-U2', '2027-02-16T10:00:00Z');
insert into jeugdbericht (id, aanvraag, persoon, soort, inhoud, datum, toegankelijk_op) values
  ('$m-JB', '$m-JA', '$m-OUDER', 'besluit', '{"synthetisch": true}', '2027-02-16', '2027-02-16T10:00:00Z');
insert into kennisgevingvoorkeur (id, persoon, adres, wil_kennisgeving, tijdstip)
  values ('$m-JVK', '$m-OUDER', 'proef-jeugd@example.org', true, '2027-02-08T09:15:00Z');
insert into jeugdkennisgeving (bericht, tijdstip, uitkomst, voorkeur)
  values ('$m-JB', '2027-02-16T10:01:00Z', 'verstuurd', '$m-JVK');
insert into jeugdketen_aanwijzing (aanvraag, gedrag) values ('$m-JA', 'afkeuren');
insert into jeugdaanbiedertoewijzing (id, aanvraag, toewijzingsnummer, aanbieder, categorie, code, toegewezen_op, ingangsdatum,
    einddatum, omvang_volume, omvang_eenheid, omvang_frequentie)
  values ('$m-JAT', '$m-JA', nextval('jeugdtoewijzingsnummer_reeks'), '$aanbieder', '45', 'PROEF', '2027-02-16T10:00:00Z',
    '2027-04-01', '2028-03-31', 120, 'minuut', 'per week');
insert into jeugduitgaandbericht (id, toewijzing, identificatie, dagtekening, aanleiding, inhoud, gemaakt_op)
  values ('$m-JU', '$m-JAT', nextval('jeugdberichtidentificatie_reeks')::text, '2027-02-16', 'bekendmaking', '<proef/>',
    '2027-02-16T10:00:00Z');
insert into jeugdverzendpoging (bericht, volgnummer, tijdstip, uitkomst)
  values ('$m-JU', 1, '2027-02-16T10:02:00Z', 'aangenomen');
insert into jeugdretourbericht (bericht, uitkomst, retourcodes, identificatie_retour, dagtekening_retour, ontvangen_op)
  values ('$m-JU', 'afgekeurd', '{PROEF}', 'PROEF', '2027-02-16', '2027-02-16T10:03:00Z');
insert into jeugdtoewijzingstaak (id, toewijzing, bericht, reden, tijdstip)
  values ('$m-JTT', '$m-JAT', '$m-JU', 'afgekeurd', '2027-02-16T10:03:00Z');
insert into jeugdtaakafsluiting (aanvraag, taak, tijdstip, actor, toewijzingstaak, uitkomst, toelichting)
  values ('$m-JA', 'toewijzing', '2027-02-17T09:00:00Z', '$m-U2', '$m-JTT', 'anders', 'Synthetische toelichting $m');
insert into jeugdintrekking (aanvraag, ingetrokken_op, weg, actor, tijdstip)
  values ('$m-JA', '2027-02-18', 'telefoon', '$m-U2', '2027-02-18T09:00:00Z');
insert into jeugddoorsturing (aanvraag, soort, naar, doorgestuurd_op, reden, actor, tijdstip)
  values ('$m-JA', 'andere gemeente', 'Proefgemeente', '2027-02-17', 'Synthetisch', '$m-U2', '2027-02-17T11:00:00Z');
insert into jeugdzaaksluiting (aanvraag, volgnummer, handeling, reden, actor, tijdstip) values
  ('$m-JA', 1, 'gesloten', 'overleden', '$m-U2', '2027-02-09T12:30:00Z'),
  ('$m-JA', 2, 'heropend', null, '$m-U2', '2027-02-09T12:40:00Z');
insert into jeugdsluiting (aanvraag, actor, tijdstip, retouren_gezien) values ('$m-JA', '$m-U2', '2027-02-18T09:00:00Z', 1);
insert into jeugdontvangenbericht (id, soort, afzender, identificatie, dagtekening, inhoud, uitkomst, ontvangen_op)
  values ('$m-JO', 'JW315', '00000000', (('x' || left(md5('$m-JO'), 6))::bit(24)::int % 9000000 + 1000000)::text, '2027-02-08', '<proef/>', 'goedgekeurd', '2027-02-08T09:15:00Z');
insert into jeugdverzoek (id, bericht, volgnummer, aanvraag, aanbieder, referentie, verwijzer_type, ingangsdatum, verwerkt_op)
  values ('$m-JVZ', '$m-JO', 1, '$m-JA', '$aanbieder', 'PROEF', 'huisarts', '2027-04-01', '2027-02-08T09:16:00Z');
insert into jeugdverwijzingstoets (aanvraag, versie, verwijzing, contract) values ('$m-JA', 1, true, true);
insert into jeugdgezagsvraag (id, aanvraag, handeling, bron, antwoord, in_onderzoek, uitkomst, tijdstip)
  values ('$m-JG', '$m-JA', 'vaststellen', 'proef', 'eenhoofdig ouderlijk gezag', false, 'vastgesteld', '2027-02-16T10:00:00Z');
insert into jeugdgezagsdrager (vraag, ouder) values ('$m-JG', '$m-OUDER');
insert into jeugdbriefopening (vraag, ouder, aanvraag, actor, tijdstip) values ('$m-JG', '$m-OUDER', '$m-JA', '$m-U2', '2027-02-16T10:01:00Z');
SQL
}

# Haalt de Jeugdzaak van dit merkteken weer weg, en verder niets.
jeugdzaak_weg_sql() { # merkteken
  local m="$1" tabel
  echo "delete from jeugdbriefopening where aanvraag = '$m-JA'; delete from jeugdgezagsdrager where vraag = '$m-JG';
    delete from jeugdgezagsvraag where id = '$m-JG'; delete from jeugdverwijzingstoets where aanvraag = '$m-JA';
    delete from jeugdverzoek where id = '$m-JVZ'; delete from jeugdontvangenbericht where id = '$m-JO';
    delete from jeugdsluiting where aanvraag = '$m-JA'; delete from jeugdintrekking where aanvraag = '$m-JA';
    delete from jeugdtaakafsluiting where aanvraag = '$m-JA';
    delete from jeugdtoewijzingstaak where id = '$m-JTT'; delete from jeugdretourbericht where bericht = '$m-JU';
    delete from jeugdverzendpoging where bericht = '$m-JU'; delete from jeugduitgaandbericht where id = '$m-JU';
    delete from jeugdkennisgeving where bericht = '$m-JB'; delete from jeugddocumentvrijgave where document = '$m-JD';"
  for tabel in jeugdzaaksluiting jeugddoorsturing jeugdaanvulontvangst jeugdaanvulverzoek jeugdreactie jeugdreactieverzoek jeugdbeslisuitstel jeugdaanbiedertoewijzing jeugdketen_aanwijzing jeugdbericht jeugdbesluit_verzending jeugdbesluit \
    jeugdterugsturing jeugdaanbieding jeugdbesluitconcept jeugdwoonplaats jeugdbeoordeling jeugddocument \
    jeugdandereouder jeugdblokkade \
    jeugdoppakking jeugdtoewijzing jeugdinstemming jeugdbevoegdheid jeugdbetrokkenheid; do
    echo "delete from $tabel where aanvraag = '$m-JA';"
  done
  echo "delete from jeugdaanvraag where id = '$m-JA'; delete from kennisgevingvoorkeur where id = '$m-JVK';
    delete from persoon where id in ('$m-KIND', '$m-OUDER'); delete from herkomst where id = '$m-JH';
    delete from team where id in ('$m-JT', '$m-JT0')"
}

# Eén aanvraag bijzondere bijstand met een rij in elke tabel die aan inkomensaanvraag hangt. In elke rij staat het merkteken. Het bericht heeft een
# kennisgeving, dus heeft de kennisgever er niets mee te doen. De betaling is uitgevoerd: het betaalproces vraagt haar na, het nagebootste systeem kent haar niet,
# en dan legt het proces niets vast en staat er een fout in zijn log.
inkomenszaak_sql() { # merkteken
  local m="$1"
  cat <<SQL
insert into team (id, naam, domein) values ('$m-IT', 'Proefteam Inkomen', 'inkomen');
insert into herkomst (id, soort) values ('$m-IH', 'brp');
insert into persoon (id, voornamen, achternaam, geboortedatum, gegevens_herkomst) values
  ('$m-NORA', 'Nora', 'Synthetisch', '1985-03-01', '$m-IH');
insert into inkomensaanvraag (id, team, weg, kostensoort, ontvangen_op, datum_van_ontvangst, persoon, koppelgrond, koppelherkomst,
    buiten_de_route, instemming_portaal_op, inzending)
  values ('$m-IA', '$m-IT', 'portaal', 'eigen bijdrage rechtsbijstand', '2027-02-08T09:15:00Z', '2027-02-08', '$m-NORA', 'gelijk BSN',
    '$m-IH', '{"niet alleenstaand"}', '2027-02-08T09:15:00Z', gen_random_uuid());
insert into inkomensfeit (aanvraag, volgnummer, soort, bedrag, getoonde_grens, leefvorm, geldt_vanaf, bekend_op, vervangt, herkomst,
    vastgelegd_door, vastgelegd_op) values
  ('$m-IA', 1, 'inkomen', 144805, null, null, '2027-01-01', '2027-02-08', null, 'inwoner', '$m-NORA', '2027-02-08T09:15:00Z'),
  ('$m-IA', 2, 'vermogen', null, 826500, null, '2027-02-08', '2027-02-08', null, 'inwoner', '$m-NORA', '2027-02-08T09:15:00Z'),
  ('$m-IA', 3, 'leefvorm', null, null, 'met partner', '2027-02-08', '2027-02-08', null, 'inwoner', '$m-NORA', '2027-02-08T09:15:00Z'),
  ('$m-IA', 4, 'inkomen', 150000, null, null, '2027-01-01', '2027-02-10', 1, 'medewerker', '$m-U4', '2027-02-10T09:15:00Z'),
  ('$m-IA', 5, 'eigen bijdrage', 19600, null, null, '2027-02-01', '2027-02-10', null, 'medewerker', '$m-U4', '2027-02-10T09:20:00Z');
insert into inkomensraadsbesluit (aanvraag, volgnummer, datum, kenmerk, toevoeging, verlaging) values
  ('$m-IA', 5, '2027-02-01', '$m-RB', 'gewone toevoeging', true);
insert into inkomensfeit (aanvraag, volgnummer, soort, bedrag, betaald_door, stuk, geldt_vanaf, bekend_op, herkomst, vastgelegd_door, vastgelegd_op) values
  ('$m-IA', 6, 'teruggave', 100, 'Raad', 'Synthetisch', '2027-05-03', '2027-05-10', 'medewerker', '$m-U4', '2027-05-10T09:00:00Z');
insert into inkomensafhandeling (aanvraag, feit, toelichting, actor, tijdstip) values ('$m-IA', 6, 'Synthetisch', '$m-U4', '2027-05-10T09:05:00Z');
insert into inkomensmelding (aanvraag, volgnummer, gemeld_op, reden, actor, tijdstip) values
  ('$m-IA', 1, '2027-02-01', 'Synthetisch', '$m-U4', '2027-02-10T09:25:00Z');
insert into inkomensaanvulling (aanvraag, stukken, gevraagd_op, uiterlijk, actor, tijdstip) values
  ('$m-IA', '{"besluit van de Raad","bewijs van inkomen"}', '2027-02-10', '2027-02-24', '$m-U4', '2027-02-10T09:26:00Z');
insert into inkomensontvangst (aanvraag, soort, ontvangen_op, actor, tijdstip) values
  ('$m-IA', 'bewijs van inkomen', '2027-02-12', '$m-U4', '2027-02-12T09:00:00Z');
insert into inkomensbeoordeling (aanvraag, versie, kosten, kosten_toelichting, noodzaak_toelichting, omstandigheden_toelichting,
    uitzondering_toelichting, actor, tijdstip) values ('$m-IA', 1, 'ja', 'Synthetisch', '', '', '', '$m-U4', '2027-02-10T09:30:00Z');
insert into inkomensberekening (aanvraag, volgnummer, regels, eerdere_kosten, eerdere_kosten_herkomst, uit_vermogen,
    vrijgesteld_inkomen_tienduizendsten, inkomen_daarboven_tienduizendsten, uit_inkomen_voor_afronden, uit_inkomen, draagkracht,
    draagkracht_nog_over, zelf_te_dragen, bijstand, drempel, drempelbedrag, actor, tijdstip) values
  ('$m-IA', 1, '2027-01-01, uitgave 1', 0, 'Synthetisch', 0, 1737660000, 0, '0', 0, 0, 0, 0, 19600, 'erboven', 18100, '$m-U4',
    '2027-02-10T09:35:00Z');
insert into inkomensberekening_feit (aanvraag, berekening, feit) values ('$m-IA', 1, 2), ('$m-IA', 1, 4), ('$m-IA', 1, 5);
-- Een berekening rust op een parameter. Is er nog geen, dan komt er een voor een dag waarop niemand aanvraagt: een parameter gaat nooit meer weg.
insert into parameter (naam, niveau, eenheid, waarde, geldt_van, geldt_tot_en_met, bron)
  select 'norm alleenstaande', 'landelijk', 'centen', 0, '1999-01-01', '1999-01-01', 'Proef (synthetisch)' where not exists (select 1 from parameter);
insert into inkomensberekening_parameter (aanvraag, berekening, parameter) select '$m-IA', 1, min(id) from parameter;
insert into inkomensberekening_andere_kosten (aanvraag, berekening, nummer, bedrag, herkomst) values ('$m-IA', 1, 1, 0, 'Synthetisch');
insert into inkomensbesluitconcept (aanvraag, volgnummer, versie, soort, bedrag, beoordeling, berekening, feit, motivering, actor, tijdstip) values
  ('$m-IA', 1, 1, 'toekenning', 19600, 1, 1, 5, 'Synthetisch', '$m-U4', '2027-02-11T09:00:00Z'),
  ('$m-IA', 1, 2, 'toekenning', 19600, 1, 1, 5, 'Synthetisch', '$m-U4', '2027-02-12T09:00:00Z');
insert into inkomensaanbieding (aanvraag, volgnummer, versie, functie, mandaatbesluit, actor, tijdstip) values
  ('$m-IA', 1, 1, 'Synthetisch', 'Synthetisch', '$m-U4', '2027-02-11T09:00:00Z'),
  ('$m-IA', 1, 2, 'Synthetisch', 'Synthetisch', '$m-U4', '2027-02-12T09:00:00Z');
insert into inkomensterugsturing (aanvraag, volgnummer, versie, reden, actor, tijdstip) values
  ('$m-IA', 1, 1, 'Synthetisch', '$m-U5', '2027-02-11T10:00:00Z');
insert into inkomensbesluit (aanvraag, volgnummer, versie, soort, bedrag, kenmerk, dagtekening, tekst, vastgesteld_door, vastgesteld_op,
    programmaversie, rol) select '$m-IA', 1, 2, 'toekenning', 19600,
  'B-2027-' || lpad(nextval('inkomensbesluitkenmerk_reeks')::text, 6, '0'), '2027-02-12', '{"synthetisch": true}', '$m-U5', '2027-02-12T10:00:00Z',
  'proef', 'inkomensbesluitvormer';
insert into draagkrachtperiode (persoon, vanaf, tot_en_met) values ('$m-NORA', '2027-02-01', '2028-01-31');
insert into draagkrachtvaststelling (persoon, vanaf, volgnummer, bedrag, reden, aanvraag, berekening, actor, tijdstip) values
  ('$m-NORA', '2027-02-01', 1, 100, null, '$m-IA', 1, '$m-U5', '2027-02-12T10:00:00Z'),
  ('$m-NORA', '2027-02-01', 2, 0, 'Synthetisch', '$m-IA', 1, '$m-U5', '2027-02-12T10:00:00Z');
insert into draagkrachtverbruik (aanvraag, besluit, nummer, persoon, vanaf, bedrag, herkomst) values
  ('$m-IA', 1, 1, '$m-NORA', '2027-02-01', 0, 'Synthetisch'), ('$m-IA', 1, 0, '$m-NORA', '2027-02-01', 0, null);
insert into inkomensberekening_draagkracht (aanvraag, berekening, persoon, vanaf, vaststelling, verbruikt, verlaging)
  values ('$m-IA', 1, '$m-NORA', '2027-02-01', 1, 0, 'Synthetisch');
insert into inkomensrekening (aanvraag, volgnummer, rekeningnummer, herkomst, vastgelegd_door, vastgelegd_op) values
  ('$m-IA', 1, 'NL91ABNA0417164300', 'inwoner', '$m-NORA', '2027-02-08T09:15:00Z');
insert into inkomensdocument (id, aanvraag, soort, mediatype, grootte, sha256, objectsleutel, objectversie, herkomst, toegevoegd_door,
    toegevoegd_op, inzending) values
  ('$m-ID', '$m-IA', 'besluit van de Raad', 'application/pdf', 9, repeat('0', 64), '$m-ID', 'v1', 'inwoner', '$m-NORA',
    '2027-02-08T09:16:00Z', gen_random_uuid());
insert into inkomensstukafhandeling (aanvraag, document, toelichting, actor, tijdstip) values ('$m-IA', '$m-ID', 'Synthetisch', '$m-U4', '2027-05-10T09:06:00Z');
insert into inkomenstoewijzing (aanvraag, nummer, consulent, reden, actor, tijdstip) values
  ('$m-IA', 1, '$m-U4', null, '$m-U5', '2027-02-09T09:00:00Z'), ('$m-IA', 2, '$m-U5', 'afwezig', '$m-U5', '2027-02-10T09:00:00Z');
insert into inkomensoppakking (aanvraag, nummer, tijdstip) values ('$m-IA', 2, '2027-02-10T09:15:00Z');
insert into inkomensbericht (id, aanvraag, soort, inhoud, datum, toegankelijk_op) values
  ('$m-IB', '$m-IA', 'ontvangstbevestiging', '{"synthetisch": true}', '2027-04-05', '2027-02-08T09:15:00Z');
insert into inkomensinstemming (aanvraag, tijdstip) values ('$m-IA', '2027-02-09T09:15:00Z');
insert into inkomensbekendmaking (aanvraag, volgnummer, kanaal, bekendgemaakt_op, bezwaar_tot, actor, tijdstip) values
  ('$m-IA', 1, 'portaal', '2027-02-12', '2027-03-26', '$m-U5', '2027-02-12T10:00:00Z');
-- Het tweede besluit in de reeks: het rust op het eerste, dat al is bekendgemaakt.
insert into inkomensbesluitconcept (aanvraag, volgnummer, versie, soort, bedrag, hoogstens, berekening, feit, motivering, actor, tijdstip) values
  ('$m-IA', 2, 1, 'terugvordering', 100, 100, 1, 6, 'Synthetisch', '$m-U4', '2027-05-10T09:10:00Z');
insert into inkomensaanbieding (aanvraag, volgnummer, versie, functie, mandaatbesluit, actor, tijdstip) values
  ('$m-IA', 2, 1, 'Synthetisch', 'Synthetisch', '$m-U4', '2027-05-10T09:10:00Z');
insert into inkomensbesluit (aanvraag, volgnummer, vorig, versie, soort, bedrag, kenmerk, dagtekening, tekst, vastgesteld_door, vastgesteld_op,
    programmaversie, rol) select '$m-IA', 2, 1, 1, 'terugvordering', 100,
  'B-2027-' || lpad(nextval('inkomensbesluitkenmerk_reeks')::text, 6, '0'), '2027-05-10', '{"synthetisch": true}', '$m-U5', '2027-05-10T10:00:00Z',
  'proef', 'inkomensbesluitvormer';
insert into inkomensbekendmaking (aanvraag, volgnummer, kanaal, bekendgemaakt_op, bezwaar_tot, actor, tijdstip) values
  ('$m-IA', 2, 'post', '2027-05-11', '2027-06-22', '$m-U4', '2027-05-11T10:00:00Z');
insert into inkomensbekendmaking_verbetering (aanvraag, volgnummer, nummer, bekendgemaakt_op, bezwaar_tot, reden, actor, tijdstip) values
  ('$m-IA', 2, 1, '2027-05-10', '2027-06-21', 'Synthetisch', '$m-U4', '2027-05-12T10:00:00Z');
insert into betaalopdracht (kenmerk, aanvraag, besluit, bedrag, naam, actor, klaargezet_op) values
  (md5('$m'), '$m-IA', 1, 19600, '$m Synthetisch', '$m-U5', '2027-02-12T10:00:00Z');
insert into betaalrekening (kenmerk, volgnummer, rekeningnummer, actor, tijdstip) values
  (md5('$m'), 1, 'NL91ABNA0417164300', '$m-U5', '2027-02-12T10:00:00Z');
insert into betaalvrijgave (kenmerk, rekening, actor, rol, tijdstip) values
  (md5('$m'), 1, '$m-U6', 'uitkeringsadministrateur', '2027-02-13T10:00:00Z');
insert into betaalpoging (kenmerk, nummer, rekening, tijdstip) values (md5('$m'), 1, 1, '2027-02-15T10:00:00Z');
insert into betaalantwoord (kenmerk, volgnummer, poging, soort, reden, ontvangen_op) values
  (md5('$m'), 1, 1, 'niet bekend', null, '2027-02-15T10:05:00Z');
insert into betaalbeslissing (kenmerk, poging, actor, rol, tijdstip) values
  (md5('$m'), 1, '$m-U6', 'uitkeringsadministrateur', '2027-02-16T10:00:00Z');
insert into betaalantwoord (kenmerk, volgnummer, poging, soort, reden, ontvangen_op) values
  (md5('$m'), 2, null, 'uitgevoerd', null, '2027-02-16T10:05:00Z');
insert into inkomensbericht (id, aanvraag, soort, besluit, inhoud, datum, toegankelijk_op) values
  ('$m-IB2', '$m-IA', 'besluit', 1, '{"synthetisch": true}', '2027-02-12', '2027-02-12T10:00:00Z');
insert into inkomenssluiting (aanvraag, volgnummer, feit, betaling, actor, tijdstip) values
  ('$m-IA', 1, 6, md5('$m'), '$m-U4', '2027-06-10T09:00:00Z');
insert into inkomensvernietigingsoordeel (aanvraag, oordeel, gesloten_op, geen_bezwaar, reden, einddatum, actor, tijdstip) values
  ('$m-IA', 'uitzondering', '2027-06-10T09:00:00Z', false, 'Synthetisch', '2037-12-31', '$m-U5', '2037-06-11T09:00:00Z');
insert into kennisgevingvoorkeur (id, persoon, adres, wil_kennisgeving, tijdstip)
  values ('$m-IVK', '$m-NORA', 'proef-inkomen@example.org', true, '2027-02-08T09:15:00Z');
insert into inkomenskennisgeving (bericht, tijdstip, uitkomst, voorkeur)
  values ('$m-IB', '2027-02-08T09:16:00Z', 'verstuurd', '$m-IVK');
SQL
}

# Hetzelfde dossier zestien jaar eerder en zonder terugvordering, met een akkoord: het commando mag het vernietigen, en dat toetst op de echte klok. Zet eerst de
# bewaartermijn klaar (bewaartermijn_inkomen_sql).
oud_inkomensdossier_sql() { # merkteken
  local tabel
  # Alleen een datum: een merkteken kan zelf ook op 2027 eindigen (oefen-herstel.sh zet er de tijd in).
  inkomenszaak_sql "$1" | sed -e 's/2037-\([01][0-9]-\)/2021-\1/g' -e 's/2028-\([01][0-9]-\)/2012-\1/g' -e 's/2027-\([01][0-9]-\)/2011-\1/g'
  for tabel in inkomensbekendmaking_verbetering inkomensbekendmaking inkomensbesluit inkomensaanbieding inkomensbesluitconcept; do
    echo "delete from $tabel where aanvraag = '$1-IA' and volgnummer = 2;"
  done
  echo "delete from inkomensvernietigingsoordeel where aanvraag = '$1-IA';
    insert into inkomensvernietigingsoordeel (aanvraag, oordeel, gesloten_op, geen_bezwaar, reden, einddatum, actor, tijdstip) values
      ('$1-IA', 'akkoord', '2011-06-10T09:00:00Z', true, null, null, '$1-U5', now());"
}

# De bewaartermijn van een verstrekte voorziening, als de gemeente haar nog niet heeft (B-052, 8.1). Geeft het nummer als de rij erbij kwam.
bewaartermijn_inkomen_sql() {
  echo "insert into bewaarcategorie (nummer, omschrijving, bewaartermijn_jaren, bewaartermijn_weken, grondslag, resultaat, domein)
    select '8.1', 'Uitkering of inkomensvoorziening verstrekt', 10, null, 'Selectielijst gemeenten 2020, 8.1', 'verstrekt', 'inkomen'
    where not exists (select 1 from bewaarcategorie where domein = 'inkomen' and resultaat = 'verstrekt') returning nummer"
}

# Haalt de zaak van Inkomen van dit merkteken weer weg, en verder niets.
inkomenszaak_weg_sql() { # merkteken
  local m="$1"
  echo "delete from betaalbeslissing where kenmerk = md5('$m'); delete from betaalantwoord where kenmerk = md5('$m');
    delete from betaalpoging where kenmerk = md5('$m'); delete from betaalvrijgave where kenmerk = md5('$m'); delete from betaalrekening where kenmerk = md5('$m');
    delete from betaalopdracht where kenmerk = md5('$m'); delete from inkomenskennisgeving where bericht = '$m-IB'; delete from inkomensbericht where aanvraag = '$m-IA';
    delete from inkomensbekendmaking_verbetering where aanvraag = '$m-IA'; delete from inkomensbekendmaking where aanvraag = '$m-IA'; delete from inkomensinstemming where aanvraag = '$m-IA';
    delete from kennisgevingvoorkeur where id = '$m-IVK'; delete from inkomensrekening where aanvraag = '$m-IA';
    delete from inkomensberekening_draagkracht where aanvraag = '$m-IA'; delete from draagkrachtverbruik where aanvraag = '$m-IA';
    delete from draagkrachtvaststelling where aanvraag = '$m-IA'; delete from draagkrachtperiode where persoon = '$m-NORA';
    delete from inkomensbesluit where aanvraag = '$m-IA'; delete from inkomensterugsturing where aanvraag = '$m-IA';
    delete from inkomensaanbieding where aanvraag = '$m-IA'; delete from inkomensbesluitconcept where aanvraag = '$m-IA';
    delete from inkomensberekening_andere_kosten where aanvraag = '$m-IA'; delete from inkomensberekening_parameter where aanvraag = '$m-IA';
    delete from inkomensberekening_feit where aanvraag = '$m-IA'; delete from inkomensberekening where aanvraag = '$m-IA';
    delete from inkomensontvangst where aanvraag = '$m-IA'; delete from inkomensaanvulling where aanvraag = '$m-IA';
    delete from inkomensbeoordeling where aanvraag = '$m-IA'; delete from inkomensmelding where aanvraag = '$m-IA';
    delete from inkomensvernietigingsoordeel where aanvraag = '$m-IA'; delete from inkomenssluiting where aanvraag = '$m-IA'; delete from inkomensafhandeling where aanvraag = '$m-IA'; delete from inkomensstukafhandeling where aanvraag = '$m-IA';
    delete from inkomensraadsbesluit where aanvraag = '$m-IA'; delete from inkomensfeit where aanvraag = '$m-IA';
    delete from inkomensdocument where aanvraag = '$m-IA'; delete from inkomensoppakking where aanvraag = '$m-IA';
    delete from inkomenstoewijzing where aanvraag = '$m-IA';
    delete from inkomensaanvraag where id = '$m-IA'; delete from persoon where id = '$m-NORA';
    delete from herkomst where id = '$m-IH'; delete from team where id = '$m-IT'"
}

# Per tabel een regel `<tabel> <aantal> <vingerafdruk>` over de rijen waar het merkteken of de md5 ervan (het kenmerk van een betaling) in staat. Zonder tweede argument elke
# tabel van de gemeente; met een tabel als tweede argument alleen die, en alles wat er direct of via een andere tabel aan hangt.
rijen_per_tabel_sql() { # merkteken, [tabel]
  local welke="true"
  if [ -n "${2:-}" ]; then
    welke="c.oid in (with recursive onder(tabel) as (select 'public.$2'::regclass::oid
      union select k.conrelid from pg_constraint k join onder on k.confrelid = onder.tabel where k.contype = 'f')
      select tabel from onder)"
  fi
  # query_to_xml voert per tabel een eigen query uit: zo is er geen functie nodig in de database van de gemeente.
  echo "select naam || ' ' || (xpath('/row/n/text()', x))[1] || ' ' || (xpath('/row/v/text()', x))[1] from (
    select c.relname as naam, query_to_xml(format('select count(*) as n, md5(coalesce(string_agg(t::text, chr(10)
      order by t::text), %L)) as v from public.%I t where strpos(t::text, %L) > 0 or strpos(t::text, md5(%L)) > 0', '', c.relname, '$1', '$1'), false, true, '') as x
    from pg_class c where c.relkind in ('r', 'p') and c.relnamespace = 'public'::regnamespace and $welke) per_tabel order by naam"
}

# De tabellen zonder rij die niet zijn uitgezonderd, en de uitzonderingen die niet meer kloppen. Leeg is goed.
ongedekte_tabellen() { # uitvoer van rijen_per_tabel_sql, uitzonderingen als regels `<tabel>|<reden>`
  local naam aantal rest reden
  while read -r naam aantal rest; do
    [ -n "$naam" ] || continue
    if [ "$aantal" = 0 ]; then
      grep -q "^$naam|." <<<"${2:-}" || echo "$naam: geen rij in de proef en niet uitgezonderd"
    elif grep -q "^$naam|" <<<"${2:-}"; then
      echo "$naam: uitgezonderd, maar de proef raakt haar wel"
    fi
  done <<<"$1"
  while IFS='|' read -r naam reden; do
    [ -z "$naam" ] || grep -q "^$naam " <<<"$1" || echo "$naam: uitgezonderd, maar de tabel bestaat niet"
  done <<<"${2:-}"
}
