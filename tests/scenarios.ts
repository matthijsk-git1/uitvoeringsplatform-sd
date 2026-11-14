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
// Sinds T2 herverdeelt de teamleider op de teamwerkvoorraad. Wat dat scherm niet aanbiedt, toetst alleen de API-run
// (plan-werkplek-herverdelen-en-overdragen.md, "De scenario's naar de browser"); die reden keurt Matthijs goed.
const HERVERDELEN_NIET_AANGEBODEN =
  'het scherm biedt deze poging niet aan; de weigering van de API toetst alleen de API-run (T2)';
// Het eerste scenario herverdeelt via het scherm, maar de stap daarna leest de taak van de overdracht met "van mij":
// `takenBij` in de browserdriver en "van jou" op de zaak komen met stap 4 van het verslag (V4,
// plan-werkplek-zaak-en-verslag.md).
const TAAK_NOG_NIET_IN_DE_BROWSER =
  'de werkplek toont nog niet van wie een taak is; takenBij in de browser komt met V4 (plan zaak en verslag, stap 4)';
const TEAMLEIDER_ZONDER_OPPAKKEN =
  'de teamwerkvoorraad biedt de teamleider geen oppakken; de weigering van de API toetst alleen de API-run (T1)';
// Sinds V3 kan de werkplek het verslag invullen en delen, en leest de portaal-driver het verslag: scenario 1 tot en met
// 4 lopen ook via de browser. Een correctie vragen, de taak ervan en het afhandelen komen met stap 4
// (plan-werkplek-zaak-en-verslag.md; review #247, K1).
const VERSLAG_ZONDER_SCHERM =
  'een correctie vragen, de taak ervan en het afhandelen lopen nog niet via de browser (drivers vraagCorrectie, takenBij, verwerkCorrectie; plan stap 4)';
// Daan komt in de werkplek niet bij een knop om af te handelen: het verslagscherm geeft hem "niet gevonden", en dat
// schrijft `raadplegen geweigerd`, niet de `corrigeren geweigerd` die de stap eist. Besluit 3 in
// plan-werkplek-zaak-en-verslag.md; de reden keurt Matthijs goed.
const CORRECTIE_VAN_EEN_COLLEGA =
  'het scherm biedt een collega geen knop om af te handelen; de weigering van de API zelf toetst alleen de API-run (besluit 3)';

export const ALLEEN_VIA_DE_API: Readonly<Record<string, string>> = {
  // teamwerkvoorraad.feature. De andere elf, en het scenario over Vlietdorp in melden-in-het-portaal.feature, lopen
  // ook via de browser: het scherm teamwerkvoorraad en het adres van de zaak (T1; plan van aanpak, keuze 6).
  'Een teamleider kan een melding niet oppakken': TEAMLEIDER_ZONDER_OPPAKKEN,
  // verslag-en-correctie.feature. De vier over verstrekken en lezen lopen ook via de browser (V3).
  'Een correctieverzoek wordt een taak voor de consulent': VERSLAG_ZONDER_SCHERM,
  'De consulent past het verslag aan en de inwoner ziet de nieuwe versie': VERSLAG_ZONDER_SCHERM,
  'De consulent neemt de correctie niet over en de inwoner leest waarom': VERSLAG_ZONDER_SCHERM,
  'Een correctieverzoek wordt maar één keer afgehandeld': VERSLAG_ZONDER_SCHERM,
  'Een andere consulent kan een correctie op een melding van een collega niet afhandelen': CORRECTIE_VAN_EEN_COLLEGA,
  // herverdelen.feature. "Herverdelen zonder reden kan niet" en 'Met de reden "anders" is een toelichting nodig'
  // lopen ook via de browser: het scherm toetst de reden niet zelf (T2, beslispunt D).
  'Een teamleider herverdeelt een melding met een reden': TAAK_NOG_NIET_IN_DE_BROWSER,
  // De keuzelijst biedt alleen de consulenten van het team van de melding.
  'Herverdelen naar een consulent buiten het team kan niet': HERVERDELEN_NIET_AANGEBODEN,
  // De teamwerkvoorraad toont geen melding van een ander team.
  'Een teamleider kan een melding van een ander team niet herverdelen': HERVERDELEN_NIET_AANGEBODEN,
  // De werkplek biedt een consulent geen herverdelen.
  'Een consulent kan een melding niet herverdelen': HERVERDELEN_NIET_AANGEBODEN,
};
