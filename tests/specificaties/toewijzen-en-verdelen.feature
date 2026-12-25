# language: nl
# Goedgekeurd door Matthijs, 2026-12-08.
# Bron: docs/context/wmo-melding/regels.md (R-001, R-005, R-009, R-010, R-022); besluiten-briefing-c.md (C-R01 tot en
#   met C-R04); ADR-0020, ADR-0027. De code: de use cases apps/api/src/wmo-melding/application/melding-verdelen.ts (na
#   POST /portaal/meldingen) en melding-herverdelen.ts (POST /meldingen/:id/herverdelen, ook voor een melding zonder
#   consulent); de regel in domain/verdelen.ts. De keten staat al in keten-melden-verdelen.integratie.test.ts.
# Wat melden-in-het-portaal.feature al dekt, staat hier niet nog eens: verdelen op caseload naar de consulent met de
#   minste openstaande meldingen (GC-039) en een melding zonder bekende wijk bij het team (GC-041).
# Testgegevens: verdeelregels, lidmaatschap van het team dat de meldingen uit het portaal krijgt, openstaande meldingen,
#   eerdere toewijzingen en afwezigheid hebben geen route. De database-driver zet ze als beheerrol, voor de duur van het
#   scenario, zoals heeftDeMinsteInHetPortaalteam en verdeelPortaalmeldingen nu (testgegevens-via-de-database.ts), en
#   ruimt ze daarna op (LES-0011). Een nieuwe verdeelregel krijgt een versie boven de hoogste: die geldt dan, ook naast
#   de regel uit de demo van pnpm lokaal.
# [F] Na pnpm lokaal zijn Fatima en Daan al consulent in het standaardteam van Vlietdorp, en Iris in dat van Heuvelstad
#   (scripts/lokaal.sh). heeftDeMinsteInHetPortaalteam weigert nu een team met een andere consulent; de stappen hieronder
#   accepteren precies de genoemde consulenten, en geen andere.
# [F] De API leest bij het melden en verdelen de echte klok (ADR-0015, keuze B uit de README). "Vandaag" in een
#   afwezigheid is dus de dag van het scenario in Nederland.
# Voorstel voor de bouw: via de API en via het portaal en de werkplek in de browser, zoals de twee scenario's over
#   verdelen in melden-in-het-portaal.feature (die staan niet in ALLEEN_VIA_DE_API). Toewijzen door de teamleider kan
#   in de werkplek: de knop "Toewijzen" op de teamwerkvoorraad (HerverdeelFormulier.tsx, T2).
# Nieuwe stappen bij de bouw (nog niet in tests/stappen/): "is consulent in het team dat die meldingen krijgt",
#   "hebben in dat team evenveel openstaande meldingen", "kreeg … haar laatste toewijzing later dan …", "heeft in dat
#   team minder openstaande meldingen dan …", "is vandaag afwezig", "alle consulenten in dat team zijn vandaag afwezig",
#   "het systeem de melding zonder consulent heeft toegewezen" en het toewijzen door de teamleider.
# Elk scenario noemt in een commentaarregel de regels en golden cases waarop het rust. Ontbreekt een golden case,
#   dan staat er [Q].

Functionaliteit: Toewijzen en verdelen
  Als teamleider wil ik dat een nieuwe melding volgens de verdeelregel van het team bij een beschikbare consulent komt,
  en dat ik een melding die niemand kreeg zelf toewijs, zodat het onderzoek meteen kan beginnen en geen melding blijft
  liggen.

  Achtergrond:
    Gegeven gemeente "Vlietdorp" en gemeente "Heuvelstad"
    En inwoner "Kees" woont in gemeente "Vlietdorp"
    En inwoner "Anita" woont in gemeente "Heuvelstad"
    En consulent "Fatima" werkt voor gemeente "Vlietdorp"
    En consulent "Daan" werkt voor gemeente "Vlietdorp"
    En consulent "Iris" werkt voor gemeente "Heuvelstad"
    En teamleider "Tara" werkt voor gemeente "Vlietdorp"
    En teamleider "Hanna" werkt voor gemeente "Heuvelstad"

  # --- De verdeelregel na een melding -----------------------------------------------

  # R-009, C-R02 (bij gelijke stand wint wie het langst geen toewijzing kreeg), C-R04; GC-040. GC-040 speelt in
  # Heuvelstad met twee consulenten; daar staat alleen Iris in de realm. Dit scenario speelt daarom in Vlietdorp, met
  # Fatima en Daan, en dezelfde regel. Voor de bouw: de driver maakt de stand gelijk met hulpmeldingen bij wie er minder
  # heeft, en legt voor Fatima een toewijzing vast met het tijdstip van nu, zodat die de laatste is, wat eerdere
  # scenario's ook aan Daan toewezen (LES-0011). Zoals in GC-040 wint Daan dan niet op de volgorde van het ID, maar op de
  # tijd. Dat de toewijzing regel en versie vastlegt (C-R04), toetst de ketentest in de database; geen stap leest dat.
  Scenario: Bij een gelijke stand krijgt de consulent die het langst geen melding kreeg de nieuwe melding
    Gegeven meldingen uit het portaal in gemeente "Vlietdorp" worden verdeeld op caseload
    En "Fatima" is consulent in het team dat die meldingen krijgt
    En "Daan" is consulent in het team dat die meldingen krijgt
    En "Fatima" en "Daan" hebben in dat team evenveel openstaande meldingen
    En "Fatima" kreeg haar laatste toewijzing later dan "Daan"
    Als "Kees" zich meldt voor zichzelf
    Dan staat de melding in de werkvoorraad van "Daan"
    En staat in de audittrail van gemeente "Vlietdorp" dat het systeem de melding heeft toegewezen, met doel "werk verdelen"

  # R-009 (alleen consulenten in het team die op de peildatum niet afwezig zijn, doen mee; T3), C-R02. Fatima zou op
  # caseload winnen, maar is afwezig. [Q] Geen golden case: GC-042 toetst alleen dat niemand overblijft. Voor de bouw:
  # de afwezigheid geldt alleen vandaag en gaat na het scenario weg.
  Scenario: Een afwezige consulent krijgt geen melding, ook niet met de minste openstaande meldingen
    Gegeven meldingen uit het portaal in gemeente "Vlietdorp" worden verdeeld op caseload
    En "Fatima" is consulent in het team dat die meldingen krijgt
    En "Daan" is consulent in het team dat die meldingen krijgt
    En "Fatima" heeft in dat team minder openstaande meldingen dan "Daan"
    En "Fatima" is vandaag afwezig
    Als "Kees" zich meldt voor zichzelf
    Dan staat de melding in de werkvoorraad van "Daan"

  # R-009 (alleen wie ooit inlogde, doet mee); GC-228. Akkoord van Matthijs op 2026-12-24 (AUD-018). Een beheerder typt het ID van
  # een account over; met een typefout zou "Fatima" hier een account zijn dat niemand heeft. De driver zet het voor de duur van
  # het scenario.
  Scenario: Een consulent die nog nooit inlogde, krijgt geen melding, ook niet met de minste openstaande meldingen
    Gegeven meldingen uit het portaal in gemeente "Vlietdorp" worden verdeeld op caseload
    En "Fatima" is consulent in het team dat die meldingen krijgt
    En "Daan" is consulent in het team dat die meldingen krijgt
    En "Fatima" heeft in dat team minder openstaande meldingen dan "Daan"
    En "Fatima" logde nog nooit in
    Als "Kees" zich meldt voor zichzelf
    Dan staat de melding in de werkvoorraad van "Daan"

  # R-009, C-R02, C-R03 (optie A: de melding blijft bij het team, zonder consulent), C-R04; GC-042. Eén auditregel
  # "toewijzen zonder consulent" van de systeemactor, met doel "werk verdelen". Het signaal voor de teamleider met de
  # reden "niemand beschikbaar" wordt geschreven, maar lezen is nog niet gebouwd (ADR-0027); geen stap toetst het, zoals
  # bij "wijk onbekend" in melden-in-het-portaal.feature. Via de applicatie ziet Hanna de melding in de
  # teamwerkvoorraad (T4).
  Scenario: Is niemand in het team beschikbaar, dan blijft de melding bij het team, zonder consulent
    Gegeven meldingen uit het portaal in gemeente "Heuvelstad" worden verdeeld op caseload
    En "Iris" is consulent in het team dat die meldingen krijgt
    En "Hanna" is teamleider van het team dat die meldingen krijgt
    En alle consulenten in dat team zijn vandaag afwezig
    Als "Anita" zich meldt voor zichzelf
    Dan is de melding aan niemand toegewezen
    En ziet "Hanna" de melding in de teamwerkvoorraad
    En staat in de audittrail van gemeente "Heuvelstad" dat het systeem de melding zonder consulent heeft toegewezen, met doel "werk verdelen"

  # --- De teamleider wijst toe --------------------------------------------------------

  # R-010 (de teamleider van het team wijst toe aan een consulent in dat team, met een reden uit de vaste lijst; de
  # regel "naar de huidige consulent" geldt niet voor een melding zonder toewijzing), R-022. [F] De API kent geen eigen
  # handeling: toewijzen is herverdelen van een melding zonder consulent (melding-herverdelen.ts; de unittest "een
  # melding zonder toewijzing valt niet onder die toets"). Daarom een taak "overdracht" voor Fatima en een auditregel
  # "herverdelen". De termijn: R-001 en R-010 (meldingsdatum en onderzoekstermijn blijven gelijk); dezelfde datums als
  # GC-043 (melding 2026-11-02, uiterste datum 2026-12-14). GC-043 toetst het bij de toewijzing door de verdeelregel; die
  # gebeurt in de keten op de dag van de melding zelf, zodat een scenario daar niets kan onderscheiden (zie onder). Hier
  # valt het toewijzen ruim na de meldingsdatum. [Q] Geen golden case voor toewijzen door de teamleider. [Q] Welke reden
  # past bij een eerste toewijzing? De vaste lijst (afwezig, uit dienst, te hoge belasting, anders) is gemaakt voor
  # herverdelen; dit scenario neemt "anders" met een toelichting.
  Scenario: Een teamleider wijst een melding zonder consulent toe, en de termijn verandert niet
    Gegeven de peildatum is 2026-11-16
    En "Team Noord" is een team van gemeente "Vlietdorp"
    En "Tara" is teamleider van "Team Noord"
    En "Fatima" is consulent in "Team Noord"
    En melding "M-3" van 2026-11-02 bij "Team Noord" is aan niemand toegewezen
    Als "Tara" melding "M-3" toewijst aan "Fatima" met reden "anders" en toelichting "nog aan niemand toegewezen"
    Dan is melding "M-3" toegewezen aan "Fatima"
    En heeft "Fatima" een open taak voor de overdracht van melding "M-3"
    En is de uiterste datum van het onderzoek van melding "M-3" nog steeds 2026-12-14
    En staat in de audittrail van gemeente "Vlietdorp" dat "Tara" melding "M-3" heeft herverdeeld, met doel "werk verdelen" en tijdstip

# Niet opgenomen
# - Toewijzen op wijk naar een consulent (GC-038): een melding uit het portaal heeft geen wijkcode, en de wijkcode is na
#   het aanmaken niet te zetten (schema.ts: ColumnType met never voor update; 0008-verdelen.ts). Verdelen gebeurt alleen
#   direct na POST /portaal/meldingen. De weg is er dus niet; hoe de wijkcode op de melding komt is een [Q] in R-009.
#   De uitkomst zonder wijkcode (GC-041) staat al in melden-in-het-portaal.feature.
# - De termijn bij de toewijzing door de verdeelregel (GC-043): de systeemactor verdeelt direct na het melden, op de dag
#   van de melding. Rekenen vanaf de meldingsdatum en vanaf de toewijzing geeft dan dezelfde datum; een scenario kan de
#   fout niet vangen. De unittest van GC-043 (toewijzen.test.ts) doet dat wel. Het scenario met de teamleider hierboven
#   toetst dezelfde regel waar het verschil wel zichtbaar is.
# - Het signaal voor de teamleider (reden "wijk onbekend" of "niemand beschikbaar"): lezen is niet gebouwd (ADR-0027);
#   wie het opent en met welke audit is een [Q] in R-009.
# - Een team zonder verdeelregel (er gebeurt niets, ook geen auditregel): een scenario kan een verdeelregel niet
#   weghalen; de hoogste versie geldt, en de demo van pnpm lokaal zet er een. De ketentest toetst het alleen in een
#   omgeving zonder demogegevens.
# - Een melding die al is toegewezen, wordt niet opnieuw verdeeld: geen route of handeling leidt daar in de keten heen.
# - Afwezigheid vastleggen door de teamleider: staat in `afwezigheid.feature`; hier zijn het testgegevens.
