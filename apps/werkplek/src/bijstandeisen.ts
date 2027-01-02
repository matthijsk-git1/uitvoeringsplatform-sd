import { MAX_HERKOMST, MAX_TOELICHTING } from './bff/bijstandsbeoordeling';
import type { Handeling } from './bff/handeling';
import { GEEN_TEAM, MAX_KANTOOR } from './bff/papierenaanvraag';

// Wat het scherm zegt als de API iets bij een aanvraag voor bijzondere bijstand weigert: bij het veld (422), of boven het formulier (409, 503, geen
// duidelijk antwoord). De API geeft een vaste `reden` (ADR-0028, aanvulling 2026-12-04; `Invoerreden` en `Standreden` in bijstand-beoordelen.ts).
// `bijstandeisen.test.ts` bewaakt dat elke reden van de API hier een tekst heeft.

export interface Veldfout {
  veld: string;
  tekst: string;
}

const VELDFOUTEN: Readonly<Record<string, Veldfout>> = {
  // De vragen (R-063). De API zegt niet welke vraag; het scherm toetst dat zelf vooraf.
  'nee zonder toelichting': { veld: 'vragen', tekst: 'Schrijf bij een nee altijd waarom.' },
  'uitzondering zonder toelichting': { veld: 'uitzondering', tekst: 'Schrijf waarom wel of geen uitzondering past.' },
  'andere volgorde': {
    veld: 'vragen',
    tekst: 'Beantwoord de vragen in de vaste volgorde. Na een nee stopt de beoordeling.',
  },
  'toelichting te lang': { veld: 'vragen', tekst: `Een toelichting heeft hoogstens ${MAX_TOELICHTING} tekens.` },
  // Een gegeven vastleggen (R-060 en R-065).
  'bekend op in de toekomst': { veld: 'bekendOp', tekst: 'Deze dag ligt in de toekomst.' },
  'correctie van een onbekend feit': {
    veld: 'vervangt',
    tekst: 'Het gegeven dat je verbetert, is er niet. Vernieuw de pagina.',
  },
  'feit is al vervangen': { veld: 'vervangt', tekst: 'Dit gegeven is al verbeterd. Vernieuw de pagina.' },
  'inkomen niet vanaf de eerste dag van een maand': { veld: 'bedrag', tekst: 'Een inkomen gaat over hele maanden.' },
  'grens gewijzigd': { veld: 'bedrag', tekst: 'De vermogensgrens is intussen veranderd. Vernieuw de pagina.' },
  'geen vermogensgrens bekend': {
    veld: 'bedrag',
    tekst: 'Voor de maand van aanvraag is geen vermogensgrens vastgelegd. Neem contact op met beheer.',
  },
  'vermogen niet boven de grens': {
    veld: 'bedrag',
    tekst: 'Dit bedrag ligt niet boven de grens. Kies dan dat het vermogen er niet boven ligt.',
  },
  // Het besluit van de Raad (R-060 en R-064).
  'datum in de toekomst': { veld: 'datum', tekst: 'Een dag bij dit stuk ligt in de toekomst.' },
  'ontvangen vóór het besluit': {
    veld: 'ontvangen',
    tekst: 'De advocaat kan het besluit niet ontvangen hebben voordat het er was.',
  },
  'geen kenmerk': { veld: 'kenmerk', tekst: 'Vul het kenmerk in.' },
  'kenmerk te lang': { veld: 'kenmerk', tekst: 'Een kenmerk heeft hoogstens 40 tekens.' },
  // De eerdere melding (R-060).
  'melding niet vóór de aanvraag': { veld: 'gemeldOp', tekst: 'Deze dag ligt niet vóór de aanvraag.' },
  // Na de toekenning (R-070).
  'feit hoort bij het besluit': {
    veld: 'vervangt',
    tekst: 'Dit gegeven hoort bij het eerste besluit en verandert niet meer.',
  },
  'geen bedrag': { veld: 'bedrag', tekst: 'Vul het bedrag in dat de inwoner terugkreeg.' },
  'geen stuk': { veld: 'stuk', tekst: 'Schrijf uit welk stuk de teruggave blijkt.' },
  'stuk te lang': { veld: 'stuk', tekst: 'Deze tekst is te lang.' },
  'betaald vóór het besluit': { veld: 'betaaldOp', tekst: 'Deze dag ligt vóór de bekendmaking van het besluit.' },
  'geen toelichting': { veld: 'toelichting', tekst: 'Schrijf wat je hebt gedaan.' },
  'geen reden': { veld: 'reden', tekst: 'Schrijf waar dat uit blijkt.' },
  'reden te lang': { veld: 'reden', tekst: 'Deze tekst is te lang.' },
  // Rekenen (R-065 tot en met R-067).
  'bedrag zonder herkomst': { veld: 'opgave', tekst: 'Schrijf bij elk bedrag waar het uit blijkt.' },
  'herkomst te lang': { veld: 'opgave', tekst: `Waar een bedrag uit blijkt, heeft hoogstens ${MAX_HERKOMST} tekens.` },
  'eerdere kosten nodig': {
    veld: 'eerdere',
    tekst: 'Vul de eerdere noodzakelijke kosten in. Vul 0 in als die er niet zijn.',
  },
  'eerdere kosten niet nodig': { veld: 'eerdere', tekst: 'De eerdere kosten zijn hier niet nodig. Reken opnieuw.' },
  'draagkracht wordt niet lager': {
    veld: 'verlaging',
    tekst: 'Met deze gegevens wordt de draagkracht niet lager. Maak dit veld leeg.',
  },
  'verlaging zonder reden': { veld: 'verlaging', tekst: 'Schrijf waarom de draagkracht omlaag gaat.' },
  'reden voor verlaging te lang': { veld: 'verlaging', tekst: 'Deze tekst is te lang.' },
  // Om stukken vragen (R-063).
  'geen stuk gekozen': { veld: 'stukken', tekst: 'Kies minstens één stuk.' },
  'stuk dubbel': { veld: 'stukken', tekst: 'Kies elk stuk één keer.' },
  'stuk is er al': {
    veld: 'stukken',
    tekst: 'Een van deze stukken heb je niet meer nodig: het gegeven is al bekend. Vernieuw de pagina.',
  },
  'uiterste dag niet na vandaag': { veld: 'uiterlijk', tekst: 'Kies een dag na vandaag.' },
  'uiterste dag te ver weg': { veld: 'uiterlijk', tekst: 'Kies een dag binnen acht weken.' },
  'stuk niet gevraagd': { veld: 'datum', tekst: 'Om dit stuk is niet gevraagd. Vernieuw de pagina.' },
  'ontvangen vóór de vraag': { veld: 'datum', tekst: 'Deze dag ligt vóór de vraag om stukken.' },
  // Het besluit voorbereiden (R-068).
  onvolledig: { veld: 'aanbieden', tekst: 'Er ontbreekt nog iets aan het besluit.' },
  'gemeente niet ingesteld': {
    veld: 'aanbieden',
    tekst:
      'De inrichting van de gemeente is niet af, zoals de functie of het mandaatbesluit voor de ondertekening. Neem contact op met beheer.',
  },
  'eigen zaak': { veld: 'aanbieden', tekst: 'Je werkte zelf aan deze aanvraag. Een ander moet dit doen.' },
  // Een aanvraag op papier aannemen (R-097).
  'bsn klopt niet': { veld: 'bsn', tekst: 'Dit BSN klopt niet. Kijk het na in de brief en typ het opnieuw.' },
  'bsn onbekend': {
    veld: 'bsn',
    tekst: 'Bij dit BSN is niemand gevonden. Kijk het na in de brief, of vraag het na bij de inwoner.',
  },
  'bsn partner klopt niet': {
    veld: 'bsnPartner',
    tekst: 'Het BSN van de partner klopt niet. Kijk het na in de brief en typ het opnieuw.',
  },
  'bsn partner onbekend': {
    veld: 'bsnPartner',
    tekst: 'Bij het BSN van de partner is niemand gevonden. Kijk het na in de brief, of vraag het na bij de inwoner.',
  },
  'partner is de aanvrager': { veld: 'bsnPartner', tekst: 'Dit is het BSN van de inwoner zelf.' },
  'partner past niet bij de leefvorm': {
    veld: 'leefvorm',
    tekst: 'Een partner hoort alleen bij de aanvraag van wie met een partner woont.',
  },
  'geen partner bij de aanvraag': { veld: 'keuze', tekst: 'Er staat geen partner bij deze aanvraag.' },
  'geen naam van het kantoor': { veld: 'kantoor', tekst: 'Vul de naam van het kantoor in.' },
  'naam van het kantoor te lang': {
    veld: 'kantoor',
    tekst: `De naam van het kantoor heeft hoogstens ${MAX_KANTOOR} tekens.`,
  },
  [GEEN_TEAM]: {
    veld: 'team',
    tekst: 'Alleen wie in een team van Inkomen zit, kan een aanvraag op papier aannemen. Vraag de beheerder.',
  },
  // Het besluit versturen (R-068).
  'verzenddag is geen datum': { veld: 'dag', tekst: 'Vul de dag in waarop de brief op de post ging.' },
  'verzenddag in de toekomst': {
    veld: 'dag',
    tekst: 'De dag ligt in de toekomst. Leg de verzending pas vast als de brief op de post is.',
  },
  'verzenddag niet veranderd': { veld: 'dag', tekst: 'Deze dag staat er al.' },
  'verzenddag voor het vaststellen': {
    veld: 'dag',
    tekst: 'Op die dag was het besluit nog niet vastgesteld.',
  },
  'motivering te lang': { veld: 'motivering', tekst: 'Deze motivering is te lang.' },
  'bedrag past niet': {
    veld: 'bedrag',
    tekst: 'Kies een bedrag boven nul, en niet hoger dan wat er hoogstens terug te vorderen is.',
  },
  'niet behandelen past niet': {
    veld: 'nietBehandelen',
    tekst: 'Niet behandelen kan nu niet meer. Vernieuw de pagina.',
  },
  'geen keuze over het drempelbedrag nodig': {
    veld: 'drempel',
    tekst: 'Over het drempelbedrag valt hier niets te kiezen. Vernieuw de pagina.',
  },
  'afwijken past niet': { veld: 'afwijkbedrag', tekst: 'Bij dit besluit kun je geen ander bedrag toekennen.' },
  'afwijkend bedrag past niet': {
    veld: 'afwijkbedrag',
    tekst: 'Kies een bedrag dat hoger is dan berekend, en niet hoger dan de noodzakelijke kosten.',
  },
  'afwijken zonder reden': { veld: 'afwijkreden', tekst: 'Schrijf waarom de gemeente hier meer toekent.' },
  'reden voor afwijken te lang': { veld: 'afwijkreden', tekst: 'Deze tekst is te lang.' },
  // Een stuk na het besluit (R-070).
  'het document is leeg': { veld: 'bestand', tekst: 'Het bestand is leeg.' },
  'het document is groter dan 5 MB': { veld: 'bestand', tekst: 'Het bestand is groter dan 5 MB.' },
  'alleen PDF, JPEG of PNG': { veld: 'bestand', tekst: 'De inhoud van dit bestand is geen PDF, JPEG of PNG.' },
  // Een ander rekeningnummer (R-069).
  'rekeningnummer klopt niet': {
    veld: 'rekeningnummer',
    tekst: 'Dit rekeningnummer klopt niet. Vraag de inwoner het nummer na, bijvoorbeeld op een bankpas.',
  },
  'rekeningnummer niet veranderd': { veld: 'rekeningnummer', tekst: 'Dit rekeningnummer staat er al.' },
  'rekeningnummer al geweigerd': {
    veld: 'rekeningnummer',
    tekst: 'Een betaling naar dit rekeningnummer is geweigerd. Vraag de inwoner om een ander nummer.',
  },
  // De vernietigingslijst (R-073).
  'bezwaar niet nagegaan': {
    veld: 'geenBezwaar',
    tekst: 'Ga eerst na dat er geen bezwaar of beroep loopt, en vink dat aan.',
  },
  'reden ontbreekt': { veld: 'reden', tekst: 'Schrijf waarom het dossier langer moet blijven.' },
  'einddatum ontbreekt': { veld: 'einddatum', tekst: 'Vul in tot en met welke dag het dossier blijft.' },
  'einddatum niet in de toekomst': { veld: 'einddatum', tekst: 'Kies een dag na vandaag.' },
};

const STAND_PAST_NIET: Readonly<Record<string, string>> = {
  'al ontvangen':
    'Met dit formulier is al een aanvraag aangenomen, met andere gegevens. Zoek haar eerst op bij de teamleider voordat je het opnieuw probeert.',
  'nog niet opgepakt': 'Pak de aanvraag eerst op.',
  'buiten de route': 'De aanvraag past niet in de route. Behandel haar buiten dit systeem.',
  'beoordeling veranderd':
    'De beoordeling is intussen in een ander scherm opgeslagen. Kopieer wat je hier schreef en vernieuw de pagina.',
  'feiten veranderd': 'Er is intussen een gegeven bij gekomen. Vernieuw de pagina en kijk wat er staat.',
  'beoordeling niet klaar':
    'Beantwoord eerst alle vragen van de beoordeling met ja en neem het besluit van de Raad over.',
  'berekening veranderd': 'Er is intussen een andere berekening vastgelegd. Vernieuw de pagina.',
  'uitkomst veranderd': 'Er komt nu een ander bedrag uit. Reken opnieuw en kijk wat er staat.',
  'draagkracht veranderd': 'Een ander besluit verbruikte intussen draagkracht van deze inwoner. Reken opnieuw.',
  'aanvulling al gevraagd': 'Er is al om stukken gevraagd. Dat kan één keer.',
  'besluit veranderd': 'Het besluit is intussen in een ander scherm opgeslagen. Vernieuw de pagina.',
  'onderbouwing veranderd':
    'De beoordeling, de berekening of een gegeven is intussen veranderd. Vernieuw de pagina en kijk het besluit na.',
  'inrichting veranderd':
    'De gemeente veranderde de ondertekening van besluiten. De consulent biedt het besluit opnieuw aan.',
  teruggestuurd: 'Het besluit is al teruggestuurd naar de consulent.',
  'besluit vastgesteld': 'Het besluit is al vastgesteld.',
  'nog niet vastgesteld': 'Het besluit is nog niet vastgesteld. Daarna kan de brief op de post.',
  'al bekendgemaakt': 'Het besluit is al bekendgemaakt.',
  'nog niet bekendgemaakt': 'Er is nog geen dag van verzending vastgelegd. Vernieuw de pagina.',
  'via het portaal bekendgemaakt':
    'Dit besluit staat in het portaal. De dag waarop het bekend werd, staat vast en is niet te verbeteren.',
  'besluit ontbreekt':
    'Het besluit bij deze betaling is er niet meer. Vraag de beheerder of er een back-up is teruggezet.',
  'geen toekenning': 'Bij deze aanvraag is geen bijstand toegekend. Dan is er na het besluit niets vast te leggen.',
  'vorig besluit nog niet bekendgemaakt':
    'Het vorige besluit bij deze aanvraag is nog niet bekendgemaakt. Leg eerst vast wanneer de brief op de post ging.',
  'betaling niet uitgevoerd':
    'De inwoner heeft het geld van de toekenning nog niet. Er is dan niets terug te vorderen.',
  'niets terug te vorderen': 'Er is niets (meer) terug te vorderen. Vernieuw de pagina.',
  'niets af te handelen': 'Dit is al afgehandeld. Vernieuw de pagina.',
  'stuk al beoordeeld': 'Dit stuk is al beoordeeld. Vernieuw de pagina.',
  'stuk nog niet beoordeeld':
    'Er kwam na de toekenning een stuk binnen dat nog niet is beoordeeld. Kijk eerst bij "Na het besluit" wat erin staat.',
  'eerst een besluit':
    'De inwoner kreeg geld terug. Bereid eerst een besluit voor: terugvorderen of daarvan afzien. Daarna kun je dit afhandelen.',
  'rekeningnummer veranderd': 'Er is intussen een ander rekeningnummer. Bekijk de betaling opnieuw.',
  'al vrijgegeven': 'De betaling is al vrijgegeven.',
  'betaling loopt al': 'De betaling is al aangeboden. Het rekeningnummer kan nu niet meer veranderen.',
  'betalen staat niet stil': 'Het betalen staat niet meer stil. Vernieuw de pagina.',
  'betalingen niet bekend':
    'Welke betalingen er na de back-up waren, is hier niet bekend. Het betalen kan nog niet aan.',
  'betalingen nog koppelen': 'Zeg eerst van elke gevonden betaling bij welke aanvraag ze hoort.',
  'nog niet vergeleken': 'Nog niet elke betaling is met het financiële systeem vergeleken. Probeer het later opnieuw.',
  'betalingen nog nagaan': 'Ga eerst elke betaling zonder besluit na.',
  'niets na te gaan': 'Deze betaling hoef je niet na te gaan. Vernieuw de pagina.',
  'zaaknummer onbekend': 'Er is geen aanvraag met dit zaaknummer.',
  'andere inwoner': 'Deze aanvraag is van iemand met een andere naam dan bij de betaling staat.',
  'eerst de oudere betaling': 'Er is een oudere betaling aan deze inwoner. Koppel die eerst.',
  'er staat nog iets open':
    'Het dossier kan nog niet dicht: er staat nog iets open. Vernieuw de pagina om te zien wat.',
  'dossier al gesloten': 'Dit dossier is al gesloten. Vernieuw de pagina.',
  'heeft al een betaling':
    'Bij deze aanvraag hoort al een andere betaling. Zoek met de consulent uit wat er is betaald.',
  'betaling niet af te handelen': 'Deze betaling is nu niet zelf af te handelen. Vernieuw de pagina.',
  'niets te vervangen': 'Er is nu geen betaling om te vervangen. Vernieuw de pagina.',
  'niet opnieuw aan te bieden': 'Deze betaling kan nu niet opnieuw worden aangeboden. Bekijk haar opnieuw.',
  'nog te vroeg om opnieuw aan te bieden':
    'Wacht minstens een werkdag na de vorige poging. Het financiële systeem heeft haar misschien nog niet verwerkt.',
  'berekening nodig': 'Leg eerst een berekening vast.',
  'berekening verouderd': 'De berekening is verouderd. Reken opnieuw en leg de nieuwe vast.',
  'feiten ontbreken': 'Er ontbreken gegevens. Reken opnieuw om te zien welke.',
  'parameters ontbreken': 'Er ontbreken bedragen of regels van de gemeente. Reken opnieuw om te zien welke.',
  'eigen drempelbedrag te hoog': 'Het drempelbedrag van de gemeente klopt niet. Neem contact op met beheer.',
  'geen rekenregels': 'Voor deze maand zijn er geen rekenregels.',
  'niet op de lijst':
    'Dit dossier staat niet meer op de vernietigingslijst. Het is misschien weer opengegaan. Vernieuw de pagina.',
  'uitzondering geldt niet meer':
    'Deze uitzondering is intussen gewijzigd of voorbij, of het dossier ging weer open. Vernieuw de pagina.',
  'al akkoord': 'Er is al akkoord gegeven op het vernietigen van dit dossier. Vernieuw de pagina.',
  'andere draagkrachtperiode':
    'De inwoner of de partner heeft al een draagkrachtperiode die nog loopt, alleen of met iemand anders. Behandel de aanvraag buiten dit systeem.',
  'vermogen opnieuw vragen': 'De inwoner zag een andere vermogensgrens. Leg het vermogen opnieuw vast.',
};

const uit = <W>(tabel: Readonly<Record<string, W>>, reden: string): W | undefined =>
  Object.hasOwn(tabel, reden) ? tabel[reden] : undefined;

export const bijstandsfout = (reden: string): Veldfout | undefined => uit(VELDFOUTEN, reden);
export const bijstandsstand = (reden: string): string | undefined => uit(STAND_PAST_NIET, reden);

/** Wat er bij een weigering niet gedaan is, zoals "De beoordeling is niet opgeslagen". */
export function bijstandsweigering(
  uitkomst: Exclude<Handeling<unknown>, { soort: 'gedaan' } | { soort: 'ongeldig' }>,
  nietGedaan: string,
  nietGevonden = 'Deze aanvraag is niet (meer) aan jou toegewezen',
): string {
  switch (uitkomst.soort) {
    case 'niet gevonden':
      return `${nietGevonden}. ${nietGedaan}.`;
    case 'past niet':
      return `${nietGedaan}. ${bijstandsstand(uitkomst.reden) ?? 'De aanvraag is intussen veranderd. Vernieuw de pagina.'}`;
    case 'bezet':
      return `${nietGedaan}: de aanvraag is even bezet. Probeer het zo opnieuw.`;
    case 'onzeker':
      return 'Het is niet zeker of het is gelukt: er kwam geen duidelijk antwoord. Vernieuw de pagina en kijk wat er staat voordat je het opnieuw probeert.';
  }
}
