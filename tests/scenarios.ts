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
  // verslag-en-correctie.feature (herstelplan 3.3)
  'De consulent verstrekt een volledig verslag en de inwoner leest het in het portaal',
  'Een verslag met een leeg onderwerp kan niet worden verstrekt',
  'Zonder instemming met berichten via het portaal wordt het verslag niet verstrekt',
  'Alleen de cliënt leest het verslag',
  'Een correctieverzoek wordt een taak voor de consulent',
  'De consulent past het verslag aan en de inwoner ziet de nieuwe versie',
  'De consulent neemt de correctie niet over en de inwoner leest waarom',
  'Een correctieverzoek wordt maar één keer afgehandeld',
  'Een andere consulent kan een correctie op een melding van een collega niet afhandelen',
  // herverdelen.feature (herstelplan 3.3)
  'Een teamleider herverdeelt een melding met een reden',
  'Herverdelen zonder reden kan niet',
  'Met de reden "anders" is een toelichting nodig',
  'Herverdelen naar een consulent buiten het team kan niet',
  'Een teamleider kan een melding van een ander team niet herverdelen',
  'Een consulent kan een melding niet herverdelen',
];

export const UITGESTELD: Readonly<Record<string, string>> = {};

/**
 * Uitgevoerde scenario's die de browserrun (DRIVER=browser) overslaat, elk met een reden. Ze
 * draaien wel via de API-driver. Aanvulling op ADR-0006: een kernhandeling zonder scherm in de
 * werkplek kan nog niet via de browser.
 */
const TEAMLEIDER_ZONDER_SCHERM = 'in week 3 geen scherm voor de teamleider in de werkplek (besluiten-teamleider T7)';
const VERSLAG_ZONDER_SCHERM = 'de werkplek heeft nog geen scherm voor het verslag (R-012, R-014, R-017)';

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
  'In Vlietdorp komt een melding zonder bekende wijk bij het team, niet bij een consulent': TEAMLEIDER_ZONDER_SCHERM,
  // verslag-en-correctie.feature
  'De consulent verstrekt een volledig verslag en de inwoner leest het in het portaal': VERSLAG_ZONDER_SCHERM,
  'Een verslag met een leeg onderwerp kan niet worden verstrekt': VERSLAG_ZONDER_SCHERM,
  'Zonder instemming met berichten via het portaal wordt het verslag niet verstrekt': VERSLAG_ZONDER_SCHERM,
  'Alleen de cliënt leest het verslag': VERSLAG_ZONDER_SCHERM,
  'Een correctieverzoek wordt een taak voor de consulent': VERSLAG_ZONDER_SCHERM,
  'De consulent past het verslag aan en de inwoner ziet de nieuwe versie': VERSLAG_ZONDER_SCHERM,
  'De consulent neemt de correctie niet over en de inwoner leest waarom': VERSLAG_ZONDER_SCHERM,
  'Een correctieverzoek wordt maar één keer afgehandeld': VERSLAG_ZONDER_SCHERM,
  'Een andere consulent kan een correctie op een melding van een collega niet afhandelen': VERSLAG_ZONDER_SCHERM,
  // herverdelen.feature
  'Een teamleider herverdeelt een melding met een reden': TEAMLEIDER_ZONDER_SCHERM,
  'Herverdelen zonder reden kan niet': TEAMLEIDER_ZONDER_SCHERM,
  'Met de reden "anders" is een toelichting nodig': TEAMLEIDER_ZONDER_SCHERM,
  'Herverdelen naar een consulent buiten het team kan niet': TEAMLEIDER_ZONDER_SCHERM,
  'Een teamleider kan een melding van een ander team niet herverdelen': TEAMLEIDER_ZONDER_SCHERM,
  'Een consulent kan een melding niet herverdelen': TEAMLEIDER_ZONDER_SCHERM,
};
