// R-021 Berichten en de kennisgeving (docs/context/wmo-melding/regels.md; R-VB1; ADR-0031).
// - Een bericht in het portaal geldt als verzonden zodra het toegankelijk wordt (B-007 art. 2:19 onder b);
//   alleen als de inwoner instemde met berichten via het portaal (art. 2:8) [F]. Het bestuursorgaan moet
//   kunnen bewijzen wanneer (art. 2:25) [F]: daarom een momentopname met het tijdstip.
// - Binnen 48 uur een elektronische kennisgeving, tenzij de inwoner liet weten die niet te willen
//   (art. 2:10 lid 1) [F]. Per e-mail, op het adres dat de inwoner opgaf: eigen productregel [P] R-VB1.
// - R-014, R-017: verstrekken van het verslag is elektronisch verzenden (art. 2:8, 2:19 onder b). Bij elke verstrekte
//   versie ontstaat daarom een bericht `verslag` dat naar die versie verwijst, zonder de inhoud [P] (voorstel van
//   2026-12-06, akkoord Matthijs 2026-12-06; ADR-0031 en ADR-0028, aanvullingen 2026-12-06).

// - R-025: de ontvangst van een aanvraag wordt bevestigd (art. 2:17 lid 1 en 2) [F]; met instemming ontstaat de
//   bevestiging ook als bericht `ontvangstbevestiging aanvraag` [P] (besluit 1 van briefing E; ADR-0037). De inhoud
//   maakt de context wmo-aanvraag; hier staat alleen de soort.
// - R-030: de beschikking wordt bekendgemaakt door toezending aan de aanvrager (art. 3:41 lid 1) [F]; met instemming
//   is het bericht `beschikking` die toezending (art. 2:8, 2:19 onder b) [A] (besluit 9 van briefing E; ADR-0037). De
//   inhoud maakt de context wmo-aanvraag.
// - R-089: voordat de gemeente afwijst op gegevens die afwijken, kan de cliënt reageren (art. 4:7) [F]; met instemming vraagt het bericht
//   `reactie gevraagd` daarom [P] (ADR-0055).
// - R-090: is de aanvraag niet compleet, dan krijgt de cliënt een termijn om haar aan te vullen (art. 4:5 lid 1) [F]; met instemming vraagt het bericht
//   `aanvulling gevraagd` daarom [P] (ADR-0055).
// - R-048: trok de cliënt de aanvraag in, dan bevestigt het bericht `aanvraag ingetrokken` dat [P] (ADR-0045).
// - R-091: stuurt de gemeente de melding of aanvraag door, dan krijgt de afzender daar bericht van (art. 2:3 lid 1) [F]: `doorgestuurd`.
// - R-092: sluit de consulent de zaak zonder besluit, dan zegt het bericht `zaak gesloten` waarom, en wat de cliënt kan doen [P] (ADR-0055).

export const BERICHTSOORTEN = [
  'ontvangstbevestiging',
  'voorkeur opnieuw instellen',
  'verslag',
  'ontvangstbevestiging aanvraag',
  'beschikking',
  'aanvraag ingetrokken',
  'reactie gevraagd',
  'aanvulling gevraagd',
  'doorgestuurd',
  'zaak gesloten',
] as const;
export type Berichtsoort = (typeof BERICHTSOORTEN)[number];

/**
 * R-014, R-017: de momentopname van een bericht `verslag`: welke versie van welk verslag toegankelijk werd, en
 * wanneer. Nooit de onderwerpen; die staan alleen in de versie zelf (ADR-0028).
 */
export interface Verslagbericht {
  readonly verslag: string;
  readonly versie: number;
  /** ISO-tijdstip van verstrekken; gelijk aan het tijdstip waarop het bericht toegankelijk werd. */
  readonly verstrektOp: string;
}

/** Leest de momentopname van een bericht `verslag` terug; undefined als ze die vorm niet heeft. */
export function alsVerslagbericht(inhoud: unknown): Verslagbericht | undefined {
  if (typeof inhoud !== 'object' || inhoud === null) return undefined;
  const { verslag, versie, verstrektOp } = inhoud as Record<string, unknown>;
  if (typeof verslag !== 'string' || typeof versie !== 'number' || typeof verstrektOp !== 'string') return undefined;
  return { verslag, versie, verstrektOp };
}

/**
 * R-014, R-021: is er een nieuwere versie dan die van het bericht? Afgeleid bij het openen (ADR-0029); het bericht zelf
 * verandert niet (B-007 art. 2:25). De inwoner ziet in het portaal alleen de laatste versie.
 */
export function nieuwereVersie(bericht: Verslagbericht, laatsteVersie: number | undefined): boolean {
  return laatsteVersie !== undefined && laatsteVersie > bericht.versie;
}

/**
 * R-021, KG9: na een herstel uit een back-up krijgt elke inwoner van wie de voorkeur na de back-up veranderde dit
 * bericht, met een vaste tekst als momentopname (B-007 art. 2:25). Eigen productregel [P]: ADR-0031, aanvulling
 * 2026-11-14 (besluit van de eigenaar 2026-11-13). Bewust zonder wettelijke claim: alleen wat er gebeurde en
 * wat de inwoner kan doen. Het bericht hoort bij geen melding.
 */
export const VOORKEUR_OPNIEUW_INSTELLEN = {
  tekst:
    'We hebben een back-up teruggezet. Uw keuze voor e-mail is daardoor misschien niet meer juist. ' +
    'Stel die opnieuw in onder Berichten, bij "E-mail als er een bericht klaarstaat". ' +
    'Tot u dat doet, sturen we u geen e-mail als er een nieuw bericht voor u klaarstaat.',
} as const;
