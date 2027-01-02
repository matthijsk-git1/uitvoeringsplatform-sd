import { TOELICHTING_MAX } from './bff/jeugd';
import type { Jeugdhandeling } from './bff/jeugdhandeling';

// Wat het scherm zegt als de API een handeling op een aanvraag voor jeugdhulp weigert: bij het veld (422), of boven de zaak (409,
// 503, geen duidelijk antwoord). De API geeft een vaste `reden` (ADR-0028, aanvulling 2026-12-04); een reden die hier niet
// staat, wordt een algemene zin, geen verkeerde.

export type Veldnaam = 'uitkomst' | 'dag' | 'manier' | 'reden' | 'grond' | 'telefoon' | 'toelichting';
export interface Veldfout {
  veld: Veldnaam;
  tekst: string;
}

/** Ook bij het besluit, waar hetzelfde nummer wordt gevraagd. */
export const TELEFOON_FOUT = 'Vul een Nederlands telefoonnummer in van tien cijfers, zoals 0612345678.';

const VELDFOUTEN: Readonly<Record<string, Veldfout>> = {
  'uitkomst ontbreekt': { veld: 'uitkomst', tekst: 'Kies een uitkomst.' },
  'onbekende uitkomst': { veld: 'uitkomst', tekst: 'Kies een uitkomst uit de lijst.' },
  'dag ontbreekt': { veld: 'dag', tekst: 'Vul de dag van het contact in.' },
  'dag ongeldig': { veld: 'dag', tekst: 'Vul een bestaande dag in.' },
  'dag in de toekomst': { veld: 'dag', tekst: 'De dag ligt in de toekomst. Vul de dag in waarop het contact was.' },
  'dag voor de aanvraag': {
    veld: 'dag',
    tekst: 'De dag ligt voor de aanvraag. Contact van daarvoor ging niet over deze aanvraag.',
  },
  'verzenddag is geen datum': { veld: 'dag', tekst: 'Vul de dag in waarop de brief op de post ging.' },
  'verzenddag in de toekomst': {
    veld: 'dag',
    tekst: 'De dag ligt in de toekomst. Leg de verzending pas vast als de brief op de post is.',
  },
  'verzenddag voor het vaststellen': { veld: 'dag', tekst: 'Op die dag was het besluit nog niet vastgesteld.' },
  'brief nog niet geopend': {
    veld: 'dag',
    tekst: 'Op die dag was de brief nog niet geopend. Open de brief eerst, en druk hem dan af.',
  },
  'manier ontbreekt': { veld: 'manier', tekst: 'Kies hoe het contact was.' },
  'onbekende manier': { veld: 'manier', tekst: 'Kies een manier uit de lijst.' },
  'grond ontbreekt': { veld: 'grond', tekst: 'Kies waarop dat rust.' },
  'onbekende grond': { veld: 'grond', tekst: 'Kies een grond uit de lijst.' },
  'reden ontbreekt': { veld: 'reden', tekst: 'Kies een reden.' },
  'onbekende reden': { veld: 'reden', tekst: 'Kies een reden uit de lijst.' },
  'toelichting ontbreekt': { veld: 'toelichting', tekst: 'Schrijf kort hoe het is geregeld.' },
  'toelichting te lang': {
    veld: 'toelichting',
    tekst: `De toelichting is te lang. Gebruik hoogstens ${TOELICHTING_MAX} tekens.`,
  },
  'geen Nederlands telefoonnummer': { veld: 'telefoon', tekst: TELEFOON_FOUT },
};

const uit = <W>(tabel: Readonly<Record<string, W>>, reden: string): W | undefined =>
  Object.hasOwn(tabel, reden) ? tabel[reden] : undefined;

export const veldfoutBij = (reden: string): Veldfout | undefined => uit(VELDFOUTEN, reden);

/** Waarom een besluit nu niet kan worden aangeboden of vastgesteld (R-043; `RedenNietVaststellen` in de API). */
const NIET_VASTSTELLEN: Readonly<Record<string, string>> = {
  'eigen zaak': 'Je hebt dit besluit zelf voorbereid. Een ander stelt het vast.',
  'gemeente niet ingesteld':
    'Voor Jeugd is in deze gemeente nog niet ingesteld wie namens het college besluit, of met welk mandaatbesluit.',
  'aanvrager niet bevoegd':
    'De ouder die aanvroeg heeft volgens de gezagsbron nu geen gezag over het kind, het gezag is in onderzoek, of de ouder is geblokkeerd.',
  'gezagsbron niet bereikbaar':
    'De gezagsbron antwoordt niet. Zonder antwoord kan niet worden vastgesteld wie het gezag heeft; probeer het later opnieuw.',
  'andere ouder niet vastgelegd': 'Er is nog niets vastgelegd over de andere ouder met gezag.',
  'andere ouder niet bereikt': 'De andere ouder met gezag is niet bereikt. Geen antwoord is geen instemming.',
  'bezwaar van de andere ouder': 'De andere ouder met gezag heeft bezwaar.',
  'woonplaats niet vastgelegd': 'Er is nog niet vastgelegd in welke gemeente het kind zijn woonplaats heeft.',
  'woonplaats in een andere gemeente':
    'Het kind heeft zijn woonplaats in een andere gemeente. Toekennen kan dan niet; afwijzen op die grond wel.',
  'gezag niet vastgesteld':
    'Het staat niet vast wie het gezag heeft. De consulent vraagt het opnieuw op, of zoekt het uit.',
  'blokkade bij een ouder': 'Voor een ouder met gezag geldt een blokkade. De consulent zoekt uit of die nog klopt.',
  'geen geldige verwijzing': 'Er is geen verwijzing van een arts die mag verwijzen. Toekennen kan dan niet.',
  'past niet binnen het contract':
    'Het verzoek past niet binnen het contract of de verordening. Toekennen kan dan niet.',
  'grond past niet bij de woonplaats':
    'De gronden van de afwijzing passen niet bij de vastgelegde woonplaats van het kind. Kies de grond over een andere gemeente als het kind daar woont, en anders niet.',
  'artikel verordening ontbreekt':
    'De gemeente vulde het artikel uit haar verordening over eigen mogelijkheden niet in. Zonder dat artikel kan die grond niet.',
  'reactie nog niet gevraagd':
    'De afwijzing steunt op gegevens die afwijken van wat de ouder zelf gaf. Vraag de ouder eerst om een reactie.',
  'reactiebrief nog niet geopend': 'De vraag om een reactie gaat per post, en de brief is nog niet geopend.',
  'reactie afwachten': 'De ouder kan nog reageren. Leg de reactie vast, of wacht tot de laatste dag voorbij is.',
  'geen afwijzing op afwijkende gegevens':
    'In het opgeslagen concept staat geen afwijzing die steunt op afwijkende gegevens. Sla het concept eerst op.',
};

export const waaromNietVaststellen = (reden: string): string =>
  uit(NIET_VASTSTELLEN, reden) ?? 'Het besluit kan nu niet worden vastgesteld.';

/** Na een verwijzing kan het systeem nog alleen toekennen (ADR-0058, stap 2). */
const NOG_NIET_AFWIJZEN =
  'Een verzoek van een aanbieder afwijzen kan nog niet in dit systeem: regel het antwoord aan de aanbieder erbuiten.';

/** Hetzelfde na een verwijzing, waar afwijzen nog niet kan. */
export const waaromNietNaVerwijzing = (reden: string): string => {
  const waarom =
    reden === 'woonplaats in een andere gemeente'
      ? 'Het kind heeft zijn woonplaats in een andere gemeente. Toekennen kan dan niet.'
      : waaromNietVaststellen(reden);
  return `${waarom} ${NOG_NIET_AFWIJZEN}`;
};

/** Waarom de ouder een aanvraag nu niet kan intrekken (R-049; `RedenNietIntrekken` in de API). */
const NIET_INTREKKEN: Readonly<Record<string, string>> = {
  'aanvrager niet bevoegd': NIET_VASTSTELLEN['aanvrager niet bevoegd'] ?? '',
  'gezagsbron niet bereikbaar': NIET_VASTSTELLEN['gezagsbron niet bereikbaar'] ?? '',
  'andere ouder heeft ook het gezag':
    'Een andere ouder heeft ook het gezag. Of één ouder dan alleen mag intrekken, is nog niet beslist; de aanvraag loopt door.',
};

export const waaromNietIntrekken = (reden: string): string =>
  uit(NIET_INTREKKEN, reden) ?? 'De aanvraag kan nu niet worden ingetrokken.';

/** Waarom het systeem geen bericht voor de aanbieder kan maken (R-044; `BERICHTGEBREKEN` in de API). */
const GEEN_BERICHT: Readonly<Record<string, string>> = {
  'gemeente niet ingesteld': 'Voor deze gemeente is de code voor het berichtenverkeer nog niet ingesteld.',
  'kind niet in de BRP': 'De BRP kent het kind niet.',
  'naam van het kind': 'De BRP geeft geen achternaam van het kind.',
  'adres van het kind': 'De BRP geeft geen volledig adres van het kind.',
  'ouder zonder BSN': 'Van de ouder is geen BSN bekend.',
  'ouder niet in de BRP': 'De BRP kent de ouder niet.',
  'naam van de ouder': 'De BRP geeft geen achternaam van de ouder.',
  'contactgegeven van de ouder':
    'De ouder deelt volgens de BRP geen adres met het kind. Bepaal welk telefoonnummer nodig en veilig is, en vul het in.',
  'gezagsdrager kiezen':
    'De ouders wonen allebei bij het kind, of geen van beiden. Kies welke ouder als gezagsdrager meegaat naar de aanbieder.',
  'bericht niet geldig': 'Met deze gegevens is geen geldig bericht te maken. Neem contact op met beheer.',
};

/** De delen die de API korter noemt dan het scherm (R-093). */
const DEELNAMEN: Readonly<Record<string, string>> = {
  gevraagd: 'wat de gemeente vroeg',
  gevraagdOp: 'wanneer de gemeente dat vroeg',
  'toets woonplaats': 'waar het kind zijn woonplaats heeft',
  'toets verwijzing': 'of er een geldige verwijzing is',
  'toets contract': 'of het verzoek binnen het contract past',
  steuntOpAfwijkendeGegevens: 'of de afwijzing steunt op gegevens die afwijken van wat de ouder zelf gaf',
};

/** Wat er mist: eerst wat nog niet is ingevuld, dan waarom er geen bericht voor de aanbieder te maken is. */
export function watOntbreekt(ontbreekt: readonly string[]): string {
  const velden = ontbreekt.filter((o) => uit(GEEN_BERICHT, o) === undefined).map((o) => uit(DEELNAMEN, o) ?? o);
  const zinnen = velden.length === 0 ? [] : [`Nog niet ingevuld: ${velden.join(', ')}.`];
  return [...zinnen, ...ontbreekt.flatMap((o) => uit(GEEN_BERICHT, o) ?? [])].join(' ');
}

const STAND_PAST_NIET: Readonly<Record<string, string>> = {
  'nog niet opgepakt': 'Pak de aanvraag eerst op.',
  'al geblokkeerd': 'De aanvrager was al geblokkeerd.',
  'geen blokkade': 'Er was geen blokkade meer.',
  'beoordeling veranderd':
    'De beoordeling is intussen in een ander scherm opgeslagen. Kopieer wat je hier schreef en vernieuw de pagina.',
  'concept veranderd':
    'Het concept is intussen veranderd. Kopieer wat je hier schreef en vernieuw de pagina om de laatste versie te zien.',
  'al aangeboden': 'Deze versie was al aangeboden.',
  'al vastgesteld': 'Het besluit is al vastgesteld. Het moet nog per post worden verstuurd.',
  'nog niet vastgesteld': 'Het besluit is nog niet vastgesteld.',
  'al bekendgemaakt': 'Het besluit is al vastgesteld en bekendgemaakt.',
  ingetrokken: 'De ouder heeft de aanvraag ingetrokken. Er komt geen besluit.',
  'niet ingetrokken': 'De aanvraag is niet ingetrokken.',
  doorgestuurd: 'De aanvraag is doorgestuurd. Er komt geen besluit.',
  'zaak gesloten': 'De zaak is gesloten zonder besluit.',
  'zaak niet gesloten': 'De zaak is al weer open.',
  'besluit aangeboden': 'Het besluit ligt bij een ander om vast te stellen.',
  'niet in deze stand': 'Bij deze zaak hoort nu geen brief. Vernieuw de pagina om de stand te zien.',
  'staat in het portaal': 'De ouder kreeg dit als bericht in het portaal.',
  'reactie al gevraagd': 'De ouder is al om een reactie gevraagd.',
  'geen reactie gevraagd': 'Er is nog geen reactie gevraagd.',
  'geen reactie verwacht': 'De reactie is al vastgelegd.',
  'er is een nieuwere vraag':
    'Er is intussen een nieuwe vraag aan de ouder gesteld. Vernieuw de pagina om haar te zien.',
  'termijn om te reageren voorbij': 'De laatste dag om te reageren is voorbij. Vraag zo nodig opnieuw om een reactie.',
  'aanvulling al gevraagd': 'De ouder is al om een aanvulling gevraagd. Vernieuw de pagina om de vraag te zien.',
  'geen aanvulling gevraagd': 'Er is geen aanvulling gevraagd.',
  'aanvulbrief nog niet geopend': 'De brief met de vraag is nog niet geopend. De ouder kent de vraag dus nog niet.',
  'termijn om aan te vullen voorbij': 'De laatste dag om aan te vullen is te dichtbij of voorbij.',
  'stuk is er al': 'Dit is al vastgelegd. Vernieuw de pagina om de stand te zien.',
  'niet behandelen kan niet meer':
    'De aanvraag niet behandelen kan niet meer: alles is er, of de vier weken na de laatste dag zijn voorbij. De consulent kiest een ander besluit.',
  'aanvulling ontvangen':
    'Na het aanbieden kwam er een aanvulling van de aanvraag binnen. De consulent controleert het concept en biedt het opnieuw aan.',
  'geen zaak na een verwijzing': 'Deze zaak begon met een aanvraag van een ouder, niet met een verwijzing.',
  'geen aanvraag van een ouder': 'Deze zaak begon met een verwijzing. Er is geen ouder die de aanvraag deed.',
  'gezag veranderd':
    'Deze ouder heeft volgens de gezagsbron nu geen gezag meer over het kind, en krijgt geen brief. Hieronder staat wie wel.',
  'buiten het platform afhandelen': 'Deze zaak kan niet in dit systeem worden beoordeeld. Handel haar erbuiten af.',
  'taak staat niet open': 'De taak was al afgehandeld of is niet meer nodig.',
  'taak verdwijnt vanzelf':
    'Het bericht staat nog klaar. De taak verdwijnt vanzelf zodra het bericht bij de aanbieder is.',
  'bericht nog niet verzonden': 'Er staat al een bericht klaar. Het systeem verstuurt het zelf.',
  'niets te versturen': 'Er is nu niets om opnieuw te versturen.',
  'bericht al verzonden': 'De aanbieder heeft het bericht al; het is niet meer in te trekken.',
  'niets af te ronden': 'Er staat geen bericht meer te wachten.',
  'dossier gesloten': 'Het dossier is gesloten. Er kan niets meer bij.',
  'er staat nog iets open': 'Er staat nog iets open. Bij Dossier en bewaren staat wat.',
};

/** Wat er bij een weigering niet gedaan is, zoals "De uitkomst is niet vastgelegd". */
export function weigering(
  uitkomst: Exclude<Jeugdhandeling<unknown>, { soort: 'gedaan' } | { soort: 'ongeldig' }>,
  nietGedaan: string,
): string {
  switch (uitkomst.soort) {
    case 'niet gevonden':
      return `Deze aanvraag is niet (meer) aan jou toegewezen. ${nietGedaan}.`;
    case 'past niet':
      return `${nietGedaan}. ${uit(STAND_PAST_NIET, uitkomst.reden) ?? 'De aanvraag is intussen veranderd.'}`;
    case 'bezet':
      return `${nietGedaan}: de aanvraag is even bezet. Probeer het ${
        uitkomst.opnieuwNa === null
          ? 'zo'
          : `over ${uitkomst.opnieuwNa} ${uitkomst.opnieuwNa === 1 ? 'seconde' : 'seconden'}`
      } opnieuw.`;
    case 'onzeker':
      return 'Het is niet zeker of het is gelukt: er kwam geen duidelijk antwoord. Kijk eerst wat er bij de aanvraag staat voordat je het opnieuw probeert.';
  }
}
