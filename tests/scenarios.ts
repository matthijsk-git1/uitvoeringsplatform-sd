// Welke scenario's uit tests/specificaties/ Cucumber uitvoert, en welke bewust zijn uitgesteld
// (ADR-0016). Een uitgesteld scenario heeft altijd een reden. controleer-scenarios.ts bewaakt
// dat elk scenario in precies een van beide lijsten staat.

export const UITGEVOERD: readonly string[] = [
  'Een consulent ziet alleen de meldingen die aan haar zijn toegewezen',
  'Meldingen staan op volgorde van de onderzoekstermijn',
  'Een melding dicht bij het einde van de termijn krijgt een signaal',
  'Een consulent pakt een taak op',
  'Een consulent van een andere gemeente ziet niets',
  // teamwerkvoorraad.feature (ADR-0020)
  'Een teamleider ziet de meldingen van het eigen team, ook als ze nog niet zijn toegewezen',
  'Een teamleider ziet geen meldingen van een ander team',
  'Lid zijn van een ander team maakt een teamleider niet de teamleider van dat team',
  'De teamwerkvoorraad staat op volgorde van de onderzoekstermijn',
  'Ook in de teamwerkvoorraad krijgt een melding dicht bij het einde van de termijn een signaal',
  'Elke melding die een teamleider te zien krijgt, staat in de audittrail met doel en tijdstip',
  'Een teamleider zonder team heeft een lege teamwerkvoorraad en er wordt niets geraadpleegd',
  'Een teamleider ziet in de teamwerkvoorraad niets van een andere gemeente',
  'Een teamleider van een andere gemeente kan een melding niet bekijken',
  'Een teamleider kan een melding van het eigen team niet inzien',
  'Een teamleider kan een melding niet oppakken',
  'Een teamleider die ook consulent is, kan een melding van het team niet inzien zonder toewijzing',
  'Een teamleider die ook consulent is, ziet in haar eigen werkvoorraad alleen haar eigen toewijzingen',
  'Een consulent ziet ook met teams niet de meldingen van een teamgenoot',
  'Een consulent ziet geen melding van het eigen team die aan niemand is toegewezen',
  'Een consulent kan een melding van een teamgenoot niet inzien',
  'Een teamleider blijft een melding zien nadat de toegewezen consulent het team heeft verlaten',
  'Een consulent die het team heeft verlaten, houdt de melding die aan hem is toegewezen',
  // melden-in-het-portaal.feature (herstelplan 3.3)
  'De bevestiging noemt de uiterste datums en de cliëntondersteuning',
  'Wie instemt met berichten via het portaal, vindt de bevestiging bij de berichten',
  'Wie niet instemt met berichten via het portaal, krijgt de bevestiging niet als bericht',
  'Een nieuwe melding staat bij de eigen zaken, met status en uiterste datum',
  'Een inwoner ziet alleen de eigen meldingen',
  'Het melden staat in de audittrail, met doel en tijdstip',
  'In Heuvelstad komt een melding bij de consulent met de minste openstaande meldingen',
  'In Vlietdorp komt een melding zonder bekende wijk bij het team, niet bij een consulent',
  'Een inwoner van een andere gemeente ziet een melding niet, ook niet met het nummer',
  'Een medewerker kan zich niet melden in het portaal',
];

// Goedgekeurd op 2026-10-28 (herstelplan 3.2); de DSL, drivers en stappen volgen per bestand in 3.3.
const PLAN_3_3 = 'goedgekeurd, nog niet gebouwd: herstelplan 3.3';

export const UITGESTELD: Readonly<Record<string, string>> = {
  // verslag-en-correctie.feature
  'De consulent verstrekt een volledig verslag en de inwoner leest het in het portaal': PLAN_3_3,
  'Een verslag met een leeg onderwerp kan niet worden verstrekt': PLAN_3_3,
  'Zonder instemming met berichten via het portaal wordt het verslag niet verstrekt': PLAN_3_3,
  'Alleen de cliënt leest het verslag': PLAN_3_3,
  'Een correctieverzoek wordt een taak voor de consulent': PLAN_3_3,
  'De consulent past het verslag aan en de inwoner ziet de nieuwe versie': PLAN_3_3,
  'De consulent neemt de correctie niet over en de inwoner leest waarom': PLAN_3_3,
  'Een correctieverzoek wordt maar één keer afgehandeld': PLAN_3_3,
  'Een andere consulent kan een correctie op een melding van een collega niet afhandelen': PLAN_3_3,
  // herverdelen.feature
  'Een teamleider herverdeelt een melding met een reden': PLAN_3_3,
  'Herverdelen zonder reden kan niet': PLAN_3_3,
  'Met de reden "anders" is een toelichting nodig': PLAN_3_3,
  'Herverdelen naar een consulent buiten het team kan niet': PLAN_3_3,
  'Een teamleider kan een melding van een ander team niet herverdelen': PLAN_3_3,
  'Een consulent kan een melding niet herverdelen': PLAN_3_3,
};

/**
 * Uitgevoerde scenario's die de browserrun (DRIVER=browser) overslaat, elk met een reden. Ze
 * draaien wel via de API-driver. Aanvulling op ADR-0006: een kernhandeling zonder scherm in de
 * werkplek kan nog niet via de browser.
 */
const TEAMLEIDER_ZONDER_SCHERM = 'in week 3 geen scherm voor de teamleider in de werkplek (besluiten-teamleider T7)';
const PORTAAL_NOG_NIET_IN_DE_BROWSER =
  'de browserdriver voor het portaal volgt in de volgende stap van herstelplan 3.3';

export const ALLEEN_VIA_DE_API: Readonly<Record<string, string>> = {
  'Een teamleider ziet de meldingen van het eigen team, ook als ze nog niet zijn toegewezen': TEAMLEIDER_ZONDER_SCHERM,
  'Een teamleider ziet geen meldingen van een ander team': TEAMLEIDER_ZONDER_SCHERM,
  'Lid zijn van een ander team maakt een teamleider niet de teamleider van dat team': TEAMLEIDER_ZONDER_SCHERM,
  'De teamwerkvoorraad staat op volgorde van de onderzoekstermijn': TEAMLEIDER_ZONDER_SCHERM,
  'Ook in de teamwerkvoorraad krijgt een melding dicht bij het einde van de termijn een signaal':
    TEAMLEIDER_ZONDER_SCHERM,
  'Elke melding die een teamleider te zien krijgt, staat in de audittrail met doel en tijdstip':
    TEAMLEIDER_ZONDER_SCHERM,
  'Een teamleider zonder team heeft een lege teamwerkvoorraad en er wordt niets geraadpleegd': TEAMLEIDER_ZONDER_SCHERM,
  'Een teamleider ziet in de teamwerkvoorraad niets van een andere gemeente': TEAMLEIDER_ZONDER_SCHERM,
  'Een teamleider van een andere gemeente kan een melding niet bekijken': TEAMLEIDER_ZONDER_SCHERM,
  'Een teamleider kan een melding van het eigen team niet inzien': TEAMLEIDER_ZONDER_SCHERM,
  'Een teamleider kan een melding niet oppakken': TEAMLEIDER_ZONDER_SCHERM,
  'Een teamleider blijft een melding zien nadat de toegewezen consulent het team heeft verlaten':
    TEAMLEIDER_ZONDER_SCHERM,
  // melden-in-het-portaal.feature
  'De bevestiging noemt de uiterste datums en de cliëntondersteuning': PORTAAL_NOG_NIET_IN_DE_BROWSER,
  'Wie instemt met berichten via het portaal, vindt de bevestiging bij de berichten': PORTAAL_NOG_NIET_IN_DE_BROWSER,
  'Wie niet instemt met berichten via het portaal, krijgt de bevestiging niet als bericht':
    PORTAAL_NOG_NIET_IN_DE_BROWSER,
  'Een nieuwe melding staat bij de eigen zaken, met status en uiterste datum': PORTAAL_NOG_NIET_IN_DE_BROWSER,
  'Een inwoner ziet alleen de eigen meldingen': PORTAAL_NOG_NIET_IN_DE_BROWSER,
  'Het melden staat in de audittrail, met doel en tijdstip': PORTAAL_NOG_NIET_IN_DE_BROWSER,
  'In Heuvelstad komt een melding bij de consulent met de minste openstaande meldingen': PORTAAL_NOG_NIET_IN_DE_BROWSER,
  'In Vlietdorp komt een melding zonder bekende wijk bij het team, niet bij een consulent': TEAMLEIDER_ZONDER_SCHERM,
  'Een inwoner van een andere gemeente ziet een melding niet, ook niet met het nummer': PORTAAL_NOG_NIET_IN_DE_BROWSER,
  'Een medewerker kan zich niet melden in het portaal': PORTAAL_NOG_NIET_IN_DE_BROWSER,
};
