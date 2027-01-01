import { Interaction, Question } from '@serenity-js/core';
import { dagErna, hoortBij, meldingVan } from './portaal.ts';
import {
  BeheerTestgegevens,
  type BeschikkingVoorDeInwoner,
  type BesluitInDeLijst,
  type BesluitVoorDeToets,
  type BevestigingVanDeAanvraag,
  type Conceptstand,
  GebruikHetPortaal,
  type UitkomstAanvragen,
  type UitkomstBesluit,
  WerkMetHetPlatform,
} from './poorten.ts';
import { vandaag } from './raadplegingen.ts';

// Taken en vragen voor aanvragen en beschikken (R-025 tot en met R-030; ADR-0037), in domeintaal (screenplay). Een
// aanvraag en een beschikking horen bij de melding van een inwoner; de taken noemen die inwoner. Geen HTTP-, browser-
// of databasedetails (.claude/rules/testen.md).

/** De motivering die de consulent in het concept schrijft: synthetisch, zonder naam of voorziening (testen.md). */
export const MOTIVERING =
  'Synthetisch: uit het onderzoek blijkt dat ondersteuning nodig is om zelfstandig te blijven wonen.';

/** Waarom de gemeente afwijst (R-088), wat er afwijkt en wat de inwoner daarop zegt (R-089): synthetisch, zonder naam of voorziening. */
export const MOTIVERING_AFWIJZING = 'Synthetisch: iemand uit uw omgeving helpt u hiermee en wil dat blijven doen.';
export const AFWIJKING = 'Synthetisch: u schreef dat niemand u helpt. Wij hoorden dat er elke week iemand helpt.';
export const REACTIE = 'Synthetisch: dat klopt, maar ik had het niet als hulp gezien.';
/** Wat er bij de aanvraag ontbreekt, en waarom de gemeente haar daarom niet behandelt (R-090). */
export const STUK = 'Synthetisch: een offerte van de leverancier';
export const MOTIVERING_NIET_BEHANDELEN = 'Synthetisch: zonder offerte kunnen wij niet bepalen wat u nodig heeft.';

/** Waarom de gemeente doorstuurt, en naar wie (R-091). */
export const DOORGESTUURD = {
  naar: 'Gemeente Duinrade (synthetisch)',
  reden: 'Synthetisch: u woont sinds deze maand in die gemeente.',
};

interface Aangevraagd {
  readonly aanvraag: string;
  readonly voorziening: string;
  readonly aanvraagdatum: string;
  readonly uitersteDatum: string;
  /** De dag in Nederland vlak voor en vlak na het aanvragen: de aanvraagdatum is een van de twee. */
  readonly dagVoor: string;
  readonly dagNa: string;
}

// Per scenario: de aanvraag bij de melding van elke inwoner, de laatste poging per actor en wat elke actor zag.
const aanvragen = new Map<string, Aangevraagd>();
const aanvraagpogingen = new Map<string, UitkomstAanvragen>();
const besluitpogingen = new Map<string, UitkomstBesluit>();
const verstuurdPerPost = new Map<string, { readonly dag: string; readonly brief: string }>();
const lijsten = new Map<string, readonly BesluitInDeLijst[]>();
const bekeken = new Map<string, BesluitVoorDeToets>();
export function nieuwScenario(): void {
  aanvragen.clear();
  aanvraagpogingen.clear();
  besluitpogingen.clear();
  verstuurdPerPost.clear();
  lijsten.clear();
  bekeken.clear();
}

const aanvraagBij = (inwoner: string): Aangevraagd => {
  const aanvraag = aanvragen.get(inwoner);
  if (!aanvraag) throw new Error(`Bij de melding van ${inwoner} is in dit scenario geen aanvraag vastgelegd`);
  return aanvraag;
};

/** Het ID van de aanvraag bij de melding van de inwoner; de beschikking heet in de audittrail bij dat ID (ADR-0037). */
export const aanvraagVan = (inwoner: string): string => aanvraagBij(inwoner).aanvraag;

/** De uiterste datum van de beslissing uit de bevestiging van de aanvraag (R-026). */
export const uitersteDatumVan = (inwoner: string): string => aanvraagBij(inwoner).uitersteDatum;

/** De voorziening die bij de melding van de inwoner is aangevraagd, op naam. */
export const voorzieningVan = (inwoner: string): string => aanvraagBij(inwoner).voorziening;

const gelukt = (uitkomst: UitkomstBesluit, wat: string): string => {
  if ('geweigerd' in uitkomst) throw new Error(`${wat} is geweigerd: ${uitkomst.geweigerd}`);
  return uitkomst.stand;
};

// Taken: de aanvraag (R-025)

async function legVast(
  inwoner: string,
  voorziening: string,
  werk: () => Promise<UitkomstAanvragen>,
  wat: string,
): Promise<UitkomstAanvragen> {
  const dagVoor = vandaag();
  const uitkomst = await werk();
  const dagNa = vandaag();
  if ('geweigerd' in uitkomst) throw new Error(`${wat} is geweigerd: ${uitkomst.geweigerd}`);
  aanvragen.set(inwoner, { ...uitkomst, voorziening, dagVoor, dagNa });
  return uitkomst;
}

export const VraagAan = (voorziening: string) =>
  Interaction.where(`#actor doet een aanvraag voor ${voorziening}`, async (actor) => {
    await legVast(
      actor.name,
      voorziening,
      () => GebruikHetPortaal.as(actor).vraagAan(meldingVan(actor.name), voorziening),
      'De aanvraag',
    );
  });

/** Een poging bij de melding van een inwoner: de eigen melding, of die van een ander. */
export const ProbeerAanTeVragen = (inwoner: string, voorziening: string) =>
  Interaction.where(`#actor probeert een aanvraag te doen bij de melding van ${inwoner}`, async (actor) => {
    aanvraagpogingen.set(actor.name, await GebruikHetPortaal.as(actor).vraagAan(meldingVan(inwoner), voorziening));
  });

export const RegistreerEenAanvraagVan = (inwoner: string, voorziening: string) =>
  Interaction.where(`#actor registreert een aanvraag van ${inwoner} voor ${voorziening}`, async (actor) => {
    await legVast(
      inwoner,
      voorziening,
      () => WerkMetHetPlatform.as(actor).registreerAanvraag(meldingVan(inwoner), voorziening, 'vandaag'),
      'De registratie',
    );
  });

export const ProbeerEenAanvraagTeRegistrerenDieMorgenKomt = (inwoner: string, voorziening: string) =>
  Interaction.where(`#actor probeert een aanvraag van ${inwoner} te registreren, ontvangen morgen`, async (actor) => {
    aanvraagpogingen.set(
      actor.name,
      await WerkMetHetPlatform.as(actor).registreerAanvraag(meldingVan(inwoner), voorziening, 'morgen'),
    );
  });

/** Testgegeven: de onderzoekstermijn is verstreken zonder verslag, zodat aanvragen kan (R-016). */
export const LaatDeOnderzoekstermijnVerstrijken = (inwoner: string) =>
  Interaction.where(`#actor laat de onderzoekstermijn bij de melding van ${inwoner} verstrijken`, (actor) =>
    BeheerTestgegevens.as(actor).laatOnderzoekstermijnVerstrijken(meldingVan(inwoner)),
  );

// Taken: voorbereiden en toetsen (R-028, R-029)

export const BereidEenToekenningVoor = (inwoner: string, metMotivering: boolean) =>
  Interaction.where(
    `#actor bereidt een toekenning voor bij de aanvraag van ${inwoner}${metMotivering ? '' : ', zonder motivering'}`,
    (actor) =>
      WerkMetHetPlatform.as(actor).bereidToekenningVoor(meldingVan(inwoner), metMotivering ? MOTIVERING : null),
  );

/** Een afwijzing omdat de inwoner het zelf of met anderen oplost (R-088). */
export const BereidEenAfwijzingVoor = (
  inwoner: string,
  {
    metGrond = true,
    steuntOpAfwijkendeGegevens = false,
  }: { metGrond?: boolean; steuntOpAfwijkendeGegevens?: boolean } = {},
) =>
  Interaction.where(
    `#actor bereidt een afwijzing voor bij de aanvraag van ${inwoner}${metGrond ? '' : ', zonder grond'}`,
    (actor) =>
      WerkMetHetPlatform.as(actor).bereidAfwijzingVoor(meldingVan(inwoner), {
        motivering: MOTIVERING_AFWIJZING,
        metGrond,
        steuntOpAfwijkendeGegevens,
      }),
  );

/** De inwoner krijgt tot en met morgen (R-089: na vandaag). */
export const VraagOmEenReactie = (inwoner: string) =>
  Interaction.where(`#actor vraagt ${inwoner} om uiterlijk morgen te reageren`, (actor) =>
    WerkMetHetPlatform.as(actor).vraagReactie(meldingVan(inwoner), {
      afwijking: AFWIJKING,
      uiterlijk: dagErna(vandaag(), 1),
    }),
  );

export const LegDeReactieVast = (inwoner: string) =>
  Interaction.where(`#actor legt vast wat ${inwoner} vandaag per telefoon zei`, (actor) =>
    WerkMetHetPlatform.as(actor).legReactieVast(meldingVan(inwoner), vandaag(), REACTIE),
  );

/** De zeven dagen vanaf vandaag tellen niet mee in de beslistermijn (R-089). De nieuwe uiterste datum geldt daarna voor elke vraag. */
export const LegEenWeekUitstelVast = (inwoner: string) =>
  Interaction.where(`#actor legt vast dat ${inwoner} instemde met een week uitstel`, async (actor) => {
    const eersteDag = vandaag();
    const uitersteDatum = await WerkMetHetPlatform.as(actor).legUitstelVast(
      meldingVan(inwoner),
      eersteDag,
      dagErna(eersteDag, 6),
    );
    aanvragen.set(inwoner, { ...aanvraagBij(inwoner), uitersteDatum });
  });

/** De inwoner krijgt een week (R-090). */
export const aanvulvraag = () => ({ stukken: [STUK], uiterlijk: dagErna(vandaag(), 7) });

export const VraagOmEenAanvulling = (inwoner: string) =>
  Interaction.where(`#actor vraagt ${inwoner} om de aanvraag binnen een week aan te vullen`, (actor) =>
    WerkMetHetPlatform.as(actor).vraagAanvulling(meldingVan(inwoner), aanvulvraag()),
  );

/** Testgegeven: de laatste dag om aan te vullen was gisteren (R-090). */
export const LaatDeAanvultermijnVerstrijken = (inwoner: string) =>
  Interaction.where(`#actor laat de tijd om aan te vullen van ${inwoner} verstrijken`, (actor) =>
    BeheerTestgegevens.as(actor).laatAanvultermijnVerstrijken(meldingVan(inwoner)),
  );

export const LegDeAanvullingVast = (inwoner: string) =>
  Interaction.where(`#actor legt vast dat de aanvulling van ${inwoner} vandaag binnenkwam`, (actor) =>
    WerkMetHetPlatform.as(actor).legAanvullingVast(meldingVan(inwoner), vandaag()),
  );

export const BereidNietBehandelenVoor = (inwoner: string) =>
  Interaction.where(`#actor bereidt voor om de aanvraag van ${inwoner} niet te behandelen`, async (actor) => {
    const platform = WerkMetHetPlatform.as(actor);
    gelukt(await platform.bereidNietBehandelenVoor(meldingVan(inwoner), MOTIVERING_NIET_BEHANDELEN), 'Voorbereiden');
  });

export const ProbeerNietBehandelenVoorTeBereiden = (inwoner: string) =>
  Interaction.where(
    `#actor probeert voor te bereiden om de aanvraag van ${inwoner} niet te behandelen`,
    async (actor) => {
      const platform = WerkMetHetPlatform.as(actor);
      besluitpogingen.set(
        actor.name,
        await platform.bereidNietBehandelenVoor(meldingVan(inwoner), MOTIVERING_NIET_BEHANDELEN),
      );
    },
  );

export const BiedDeConceptbeschikkingAan = (inwoner: string) =>
  Interaction.where(`#actor biedt de conceptbeschikking voor ${inwoner} aan`, async (actor) => {
    gelukt(await WerkMetHetPlatform.as(actor).biedConceptAan(meldingVan(inwoner)), 'Aanbieden');
  });

export const ProbeerDeConceptbeschikkingAanTeBieden = (inwoner: string) =>
  Interaction.where(`#actor probeert de conceptbeschikking voor ${inwoner} aan te bieden`, async (actor) => {
    besluitpogingen.set(actor.name, await WerkMetHetPlatform.as(actor).biedConceptAan(meldingVan(inwoner)));
  });

export const BekijkDeLijstBesluiten = () =>
  Interaction.where('#actor bekijkt de lijst Besluiten', async (actor) => {
    lijsten.set(actor.name, await WerkMetHetPlatform.as(actor).besluiten());
  });

export const BekijkDeConceptbeschikkingVan = (inwoner: string) =>
  Interaction.where(`#actor bekijkt de conceptbeschikking voor ${inwoner}`, async (actor) => {
    const besluit = await WerkMetHetPlatform.as(actor).bekijkBesluit(aanvraagVan(inwoner));
    if (besluit === 'geweigerd') throw new Error(`${actor.name} kon de conceptbeschikking niet bekijken`);
    bekeken.set(actor.name, besluit);
  });

export const KeurDeConceptbeschikkingGoed = (inwoner: string) =>
  Interaction.where(`#actor keurt de conceptbeschikking voor ${inwoner} goed`, async (actor) => {
    gelukt(await WerkMetHetPlatform.as(actor).keurGoed(aanvraagVan(inwoner)), 'Goedkeuren');
  });

export const ProbeerDeConceptbeschikkingGoedTeKeuren = (inwoner: string) =>
  Interaction.where(`#actor probeert de conceptbeschikking voor ${inwoner} goed te keuren`, async (actor) => {
    besluitpogingen.set(actor.name, await WerkMetHetPlatform.as(actor).keurGoed(aanvraagVan(inwoner)));
  });

export const StuurDeConceptbeschikkingTerug = (inwoner: string, reden: string) =>
  Interaction.where(`#actor stuurt de conceptbeschikking voor ${inwoner} terug`, async (actor) => {
    gelukt(await WerkMetHetPlatform.as(actor).stuurTerug(aanvraagVan(inwoner), reden), 'Terugsturen');
  });

export const ProbeerTerugTeSturenZonderReden = (inwoner: string) =>
  Interaction.where(
    `#actor probeert de conceptbeschikking voor ${inwoner} terug te sturen zonder reden`,
    async (actor) => {
      besluitpogingen.set(actor.name, await WerkMetHetPlatform.as(actor).stuurTerug(aanvraagVan(inwoner), null));
    },
  );

// Taken: vaststellen en bekendmaken (R-030)

export const StelVastEnMaakBekend = (inwoner: string) =>
  Interaction.where(`#actor stelt de beschikking voor ${inwoner} vast en maakt haar bekend`, async (actor) => {
    vastgesteldAls('bekendgemaakt', await WerkMetHetPlatform.as(actor).stelVast(aanvraagVan(inwoner)));
  });

/** Zonder instemming met het portaal: vastgesteld, en de brief moet nog op de post. */
export const StelVastVoorDePost = (inwoner: string) =>
  Interaction.where(`#actor stelt de beschikking voor ${inwoner} vast voor verzending per post`, async (actor) => {
    vastgesteldAls('vastgesteld, nog te versturen', await WerkMetHetPlatform.as(actor).stelVast(aanvraagVan(inwoner)));
  });

function vastgesteldAls(verwacht: string, uitkomst: UitkomstBesluit): void {
  const stand = gelukt(uitkomst, 'Vaststellen');
  if (stand !== verwacht) throw new Error(`Na het vaststellen is de stand ${stand}, niet ${verwacht}`);
}

export const VerstuurDeBeschikkingPerPost = (inwoner: string) =>
  Interaction.where(`#actor opent de brief voor ${inwoner} en legt vast dat hij is verstuurd`, async (actor) => {
    const dag = vandaag();
    const brief = await WerkMetHetPlatform.as(actor).verstuurBeschikkingPerPost(meldingVan(inwoner), dag);
    verstuurdPerPost.set(inwoner, { dag, brief });
  });

/** Wat er per post naar de inwoner ging: de dag en de tekst van de brief. */
export function deVerstuurdeBeschikking(inwoner: string): { readonly dag: string; readonly brief: string } {
  const verstuurd = verstuurdPerPost.get(inwoner);
  if (verstuurd === undefined) throw new Error(`Er is geen beschikking per post verstuurd naar ${inwoner}`);
  return verstuurd;
}

/** De inwoner belt dat hij niet verder wil; de medewerker legt dat vast (R-048). */
export const LegVastDatDeAanvraagIsIngetrokken = (inwoner: string) =>
  Interaction.where(`#actor legt vast dat ${inwoner} de aanvraag vandaag per telefoon introk`, (actor) =>
    WerkMetHetPlatform.as(actor).trekAanvraagIn(meldingVan(inwoner), vandaag()),
  );

// --- Doorsturen, sluiten en weer openen (R-091 en R-092) ---

/** Wat de consulent vandaag vastlegt, en de inwoner hoort te lezen. */
export const deDoorsturing = () => ({ ...DOORGESTUURD, op: vandaag() });

export const LegHetDoorsturenVast = (inwoner: string) =>
  Interaction.where(`#actor legt vast dat de zaak van ${inwoner} vandaag is doorgestuurd`, async (actor) => {
    gelukt(await WerkMetHetPlatform.as(actor).stuurDoor(meldingVan(inwoner), deDoorsturing()), 'Doorsturen');
  });

export const ProbeerHetDoorsturenVastTeLeggen = (inwoner: string) =>
  Interaction.where(`#actor probeert de zaak van ${inwoner} door te sturen`, async (actor) => {
    besluitpogingen.set(actor.name, await WerkMetHetPlatform.as(actor).stuurDoor(meldingVan(inwoner), deDoorsturing()));
  });

export const SluitDeZaakOmdatDeInwonerNietVerderWil = (inwoner: string) =>
  Interaction.where(`#actor sluit de zaak van ${inwoner}, die vandaag per telefoon afzag`, (actor) =>
    WerkMetHetPlatform.as(actor).sluitZaak(meldingVan(inwoner), { reden: 'wil niet verder', dag: vandaag() }),
  );

export const SluitDeZaakNaOverlijden = (inwoner: string) =>
  Interaction.where(`#actor sluit de zaak van ${inwoner}, die is overleden`, (actor) =>
    WerkMetHetPlatform.as(actor).sluitZaak(meldingVan(inwoner), { reden: 'overleden' }),
  );

export const OpenDeZaakWeer = (inwoner: string) =>
  Interaction.where(`#actor opent de zaak van ${inwoner} weer`, (actor) =>
    WerkMetHetPlatform.as(actor).heropenZaak(meldingVan(inwoner)),
  );

export const DeDoorsturingBijDeBerichten = () =>
  Question.about('het bericht dat de zaak is doorgestuurd', (actor) =>
    GebruikHetPortaal.as(actor).doorsturingBij(meldingVan(actor.name)),
  );

export const DeSluitingBijDeBerichten = () =>
  Question.about('het bericht dat de zaak is gesloten', (actor) =>
    GebruikHetPortaal.as(actor).sluitingBij(meldingVan(actor.name)),
  );

/** De dag van intrekken in het bericht aan de inwoner, of null als dat bericht er niet is. */
export const IngetrokkenVolgensHetBericht = () =>
  Question.about('de dag van intrekken in het bericht', (actor) =>
    GebruikHetPortaal.as(actor).ingetrokkenVolgensHetBericht(meldingVan(actor.name)),
  );

export const TakenBijDeMeldingVan = (inwoner: string) =>
  Question.about(`de open taken bij de melding van ${inwoner}`, async (actor) =>
    (await WerkMetHetPlatform.as(actor).takenBij(meldingVan(inwoner)))
      .filter((t) => t.status === 'open' && t.vanMij)
      .map((t) => t.soort),
  );

export const ProbeerVastTeStellen = (inwoner: string) =>
  Interaction.where(`#actor probeert de beschikking voor ${inwoner} vast te stellen`, async (actor) => {
    besluitpogingen.set(actor.name, await WerkMetHetPlatform.as(actor).stelVast(aanvraagVan(inwoner)));
  });

export const OpenDeBeschikkingOmVastTeStellen = (inwoner: string) =>
  Interaction.where(`#actor opent de beschikking voor ${inwoner} om haar vast te stellen`, (actor) =>
    WerkMetHetPlatform.as(actor).openOmVastTeStellen(aanvraagVan(inwoner)),
  );

/** Vanaf het scherm dat al open stond: wat er intussen veranderde, ziet de besluitvormer daar niet. */
export const ProbeerVastTeStellenVanafHetOpenScherm = (inwoner: string) =>
  Interaction.where(
    `#actor probeert vanaf het open scherm de beschikking voor ${inwoner} vast te stellen`,
    async (actor) => {
      besluitpogingen.set(
        actor.name,
        await WerkMetHetPlatform.as(actor).stelVastVanafHetOpenScherm(aanvraagVan(inwoner)),
      );
    },
  );

// Vragen: de aanvraag

/** Of de aanvraagdatum de dag van het aanvragen is, in Nederlandse tijd (R-025). */
export const AanvraagdatumIsVandaag = (inwoner: string) =>
  Question.about(`of de aanvraagdatum bij de melding van ${inwoner} vandaag is`, () => {
    const { aanvraagdatum, dagVoor, dagNa } = aanvraagBij(inwoner);
    return aanvraagdatum === dagVoor || aanvraagdatum === dagNa;
  });

/**
 * Een ruime toets of de uiterste datum van de beslissing bij de aanvraagdatum hoort (R-026): twee weken, of de eerste
 * werkdag daarna. Welke dag precies, staat in de concept-cases GC-137 tot en met GC-140.
 */
export const UitersteDatumHoortBijDeAanvraagdatum = (inwoner: string) =>
  Question.about(`of de uiterste datum van de beslissing bij de aanvraagdatum van ${inwoner} hoort`, () => {
    const { aanvraagdatum, uitersteDatum } = aanvraagBij(inwoner);
    return hoortBij(aanvraagdatum, uitersteDatum, 14);
  });

/** Met een week uitstel: drie weken na de aanvraag, of de eerste werkdag daarna (R-089; de vaste dagen staan in GC-309). */
export const UitersteDatumIsEenWeekLater = (inwoner: string) =>
  Question.about(`of de uiterste datum van de beslissing voor ${inwoner} een week opschoof`, () => {
    const { aanvraagdatum, uitersteDatum } = aanvraagBij(inwoner);
    return hoortBij(aanvraagdatum, uitersteDatum, 21);
  });

/** De vraag om een reactie zoals de inwoner haar bij de berichten leest, of null als die er niet is (R-089). */
export const DeReactievraagBijDeBerichten = () =>
  Question.about('de vraag om een reactie bij de berichten', (actor) =>
    GebruikHetPortaal.as(actor).reactievraagBij(meldingVan(actor.name)),
  );

/** De vraag om een aanvulling zoals de inwoner haar bij de berichten leest, of null als die er niet is (R-090). */
export const DeAanvulvraagBijDeBerichten = () =>
  Question.about('de vraag om een aanvulling bij de berichten', (actor) =>
    GebruikHetPortaal.as(actor).aanvulvraagBij(meldingVan(actor.name)),
  );

/** Waarom de laatste aanvraag van deze actor werd geweigerd, of `(niet geweigerd)`. */
export const RedenVanDeGeweigerdeAanvraag = () =>
  Question.about('waarom de aanvraag werd geweigerd', (actor) => {
    const poging = aanvraagpogingen.get(actor.name);
    if (!poging) throw new Error(`${actor.name} heeft geen aanvraag geprobeerd`);
    return 'geweigerd' in poging ? poging.geweigerd : '(niet geweigerd)';
  });

/** De aanvraag zoals de cliënt haar nu bij de eigen zaak ziet. */
export const DeEigenAanvraag = () =>
  Question.about('de aanvraag bij de eigen zaak', (actor) =>
    GebruikHetPortaal.as(actor).eigenAanvraag(meldingVan(actor.name)),
  );

export const HeeftNooitIngestemd = (inwoner: string) =>
  Interaction.where(`#actor zorgt dat ${inwoner} nog nooit instemde met het portaal`, (actor) =>
    BeheerTestgegevens.as(actor).heeftNooitIngestemd(inwoner),
  );

export const KiesAlsnogVoorHetPortaal = () =>
  Interaction.where(`#actor kiest bij de eigen aanvraag alsnog voor berichten in het portaal`, (actor) =>
    GebruikHetPortaal.as(actor).stemAlsnogIn(meldingVan(actor.name)),
  );

export const aanvraagdatumVan = (inwoner: string): string => aanvraagBij(inwoner).aanvraagdatum;

export const BevestigingVanDeAanvraagBijDeBerichten = () =>
  Question.about(
    'de ontvangstbevestiging van de aanvraag bij de berichten',
    async (actor): Promise<Omit<BevestigingVanDeAanvraag, 'bericht'> | null> => {
      const bericht = await GebruikHetPortaal.as(actor).bevestigingVanDeAanvraag(meldingVan(actor.name));
      return bericht === null ? null : { voorziening: bericht.voorziening, uitersteDatum: bericht.uitersteDatum };
    },
  );

// Vragen: het concept en de toets

export const StandVanDeConceptbeschikking = (inwoner: string) =>
  Question.about(`de stand van de conceptbeschikking voor ${inwoner}`, (actor): Promise<Conceptstand> =>
    WerkMetHetPlatform.as(actor).conceptbeschikking(meldingVan(inwoner)),
  );

/** Hoe de zaak van de inwoner in de lijst Besluiten staat, of null. */
export const InDeLijstBesluiten = (inwoner: string) =>
  Question.about(`de zaak van ${inwoner} in de lijst Besluiten`, (actor) => {
    const lijst = lijsten.get(actor.name);
    if (!lijst) throw new Error(`${actor.name} heeft de lijst Besluiten niet bekeken`);
    const regel = lijst.find((b) => b.melding === meldingVan(inwoner));
    return regel ? { uitersteDatum: regel.uitersteDatum, stand: regel.stand } : null;
  });

export const HetBekekenBesluit = () =>
  Question.about('het besluit dat de toetser bekeek', (actor) => {
    const besluit = bekeken.get(actor.name);
    if (!besluit) throw new Error(`${actor.name} heeft geen conceptbeschikking bekeken`);
    return besluit;
  });

/** De uitkomst van de laatste poging op een conceptbeschikking: de reden van de weigering, of `(niet geweigerd)`. */
export const RedenVanDeGeweigerdeHandeling = () =>
  Question.about('waarom de handeling op de conceptbeschikking werd geweigerd', (actor) => {
    const poging = besluitpogingen.get(actor.name);
    if (!poging) throw new Error(`${actor.name} heeft niets geprobeerd op een conceptbeschikking`);
    return 'geweigerd' in poging ? poging.geweigerd : '(niet geweigerd)';
  });

export const WatErOntbreekt = () =>
  Question.about('wat er volgens de weigering ontbreekt', (actor) => {
    const poging = besluitpogingen.get(actor.name);
    if (!poging) throw new Error(`${actor.name} heeft niets geprobeerd op een conceptbeschikking`);
    return 'geweigerd' in poging ? poging.ontbreekt : [];
  });

// Vragen: de beschikking

/** De beschikking zoals de inwoner haar bij de berichten leest, of null als er geen is. */
export const DeBeschikkingBijDeBerichten = () =>
  Question.about('de beschikking bij de berichten', (actor): Promise<BeschikkingVoorDeInwoner | null> =>
    GebruikHetPortaal.as(actor).beschikkingBij(meldingVan(actor.name)),
  );

/** Met Testbeheer: het ID van het bericht `beschikking` bij de melding van de inwoner. */
export const BerichtMetDeBeschikkingVan = (gemeente: string, inwoner: string) =>
  Question.about(`het bericht met de beschikking van ${inwoner}`, async (actor) => {
    const bericht = await BeheerTestgegevens.as(actor).berichtBij(gemeente, meldingVan(inwoner), 'beschikking');
    if (bericht === null) throw new Error(`Geen bericht met de beschikking bij de melding van ${inwoner}`);
    return bericht;
  });

/** Met Testbeheer: welke toets er gold toen de beschikking werd vastgesteld. */
export const ToetsBijDeBeschikkingVan = (gemeente: string, inwoner: string) =>
  Question.about(`welke toets er gold bij de beschikking voor ${inwoner}`, (actor) =>
    BeheerTestgegevens.as(actor).toetsBijDeBeschikking(gemeente, aanvraagVan(inwoner)),
  );

/** Met Testbeheer: welke versie van het verslag de beschikking noemt. */
export const VerslagversieInDeBeschikkingVan = (gemeente: string, inwoner: string) =>
  Question.about(`welke versie van het verslag de beschikking voor ${inwoner} noemt`, (actor) =>
    BeheerTestgegevens.as(actor).verslagversieInDeBeschikking(gemeente, aanvraagVan(inwoner)),
  );

/** Met Testbeheer: wat de kennisgever over het bericht met de beschikking schreef; wacht op een ronde. */
export const KennisgeverOverDeBeschikking = (gemeente: string, inwoner: string, wachtMs: number) =>
  Question.about(`wat de kennisgever schreef over de beschikking van ${inwoner}`, async (actor) => {
    const beheer = BeheerTestgegevens.as(actor);
    const bericht = await beheer.berichtBij(gemeente, meldingVan(inwoner), 'beschikking');
    if (bericht === null) throw new Error(`Geen bericht met de beschikking bij de melding van ${inwoner}`);
    return beheer.kennisgeverOverHetBericht(gemeente, bericht, wachtMs);
  });

/** Met Testbeheer: de auditregels over de aanvraag of de beschikking (hetzelfde ID) bij de melding van de inwoner. */
export const AuditOverDeAanvraagVan = (gemeente: string, inwoner: string) =>
  Question.about(`de auditregels in ${gemeente} over de aanvraag van ${inwoner}`, async (actor) =>
    (await BeheerTestgegevens.as(actor).auditOverDocument(gemeente, meldingVan(inwoner), aanvraagVan(inwoner))).map(
      ({ handeling, doel, door }) => ({ handeling, doel, door }),
    ),
  );

/** Met Testbeheer: de gemeente (als code) waar een medewerker of inwoner uit de achtergrond bij hoort. */
export const GemeenteVan = (naam: string) =>
  Question.about(`de gemeente van ${naam}`, (actor) => BeheerTestgegevens.as(actor).gemeenteVan(naam));
