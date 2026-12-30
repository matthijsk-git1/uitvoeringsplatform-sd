import { Interaction, Question } from '@serenity-js/core';
import { meldingVan } from './portaal.ts';
import {
  BeheerTestgegevens,
  GebruikHetPortaal,
  type Raadplegingen,
  type RaadplegingVoorDeInwoner,
  WerkMetHetPlatform,
} from './poorten.ts';

// Taken en vragen voor "Wie zag mijn gegevens" (R-024; ADR-0036), in domeintaal (screenplay). Geen HTTP- of
// browserdetails (.claude/rules/testen.md).
//
// De regels noemen geen melding, alleen haar meldingsdatum, en de testinwoners zijn gedeeld (LES-0011): Kees heeft
// meldingen uit eerdere scenario's en runs, ook van vandaag. Daarom onthoudt elke inwoner aan het begin van het
// scenario wat hij al zag (de basislijn), en tellen de vragen alleen wat er sindsdien bij kwam: per dag, rol, wat,
// doel en meldingsdatum het aantal keer nu min het aantal keer toen. Binnen een scenario doet niemand anders iets met
// de gegevens van deze inwoners.

/** Waar een vraag naar telt; een veld dat ontbreekt, telt niet mee. */
export type Regelfilter = Partial<Omit<RaadplegingVoorDeInwoner, 'aantal'>>;

// Per scenario: de basislijn en wat de inwoner zag, per inwoner, en het merkteken in de audittrail per gemeente.
const basislijn = new Map<string, readonly RaadplegingVoorDeInwoner[]>();
const gezien = new Map<string, Raadplegingen>();
const merktekens = new Map<string, string>();
export function nieuwScenario(): void {
  basislijn.clear();
  gezien.clear();
  merktekens.clear();
}

/**
 * De dag in Nederland van nu (R-001). Een bewuste uitzondering op "nooit de systeemklok" (testen.md), zoals bij het
 * melden in het portaal: de API leest de echte klok (ADR-0015), en de specificatie zegt "vandaag".
 */
export const vandaag = (): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam' }).format(new Date());

const past = (r: RaadplegingVoorDeInwoner, filter: Regelfilter): boolean =>
  (Object.entries(filter) as [keyof Regelfilter, unknown][]).every(([veld, waarde]) => r[veld] === waarde);

const som = (regels: readonly RaadplegingVoorDeInwoner[], filter: Regelfilter): number =>
  regels.filter((r) => past(r, filter)).reduce((totaal, r) => totaal + r.aantal, 0);

const wasAlBekend = (inwoner: string): readonly RaadplegingVoorDeInwoner[] => {
  const regels = basislijn.get(inwoner);
  if (!regels) throw new Error(`${inwoner} heeft aan het begin van het scenario niet gekeken wie zijn gegevens zag`);
  return regels;
};

const zag = (inwoner: string): Raadplegingen => {
  const lijst = gezien.get(inwoner);
  if (!lijst) throw new Error(`${inwoner} heeft nog niet bekeken wie zijn gegevens zag`);
  return lijst;
};

// Taken

/** Aan het begin van het scenario: de inwoner bekijkt de lijst al eens; wat erin staat, telt niet mee. */
export const OnthoudWatAlBekendWas = () =>
  Interaction.where('#actor onthoudt wie zijn gegevens al zag', async (actor) => {
    basislijn.set(actor.name, (await GebruikHetPortaal.as(actor).raadplegingen()).regels);
  });

/** Met Testbeheer, na de basislijn: wat de inwoner daarna in de audittrail van de gemeente schrijft, komt na dit merkteken. */
export const MerkDeAudittrailVoorDeRaadplegingen = (gemeente: string) =>
  Interaction.where(`#actor merkt de audittrail van ${gemeente}`, async (actor) => {
    merktekens.set(gemeente.toLowerCase(), await BeheerTestgegevens.as(actor).merkAudittrail(gemeente));
  });

export const BekijkWieMijnGegevensZag = () =>
  Interaction.where('#actor bekijkt wie zijn gegevens zag', async (actor) => {
    gezien.set(actor.name, await GebruikHetPortaal.as(actor).raadplegingen());
  });

/** De consulent bekijkt de melding van de inwoner zo vaak; elke keer moet dat lukken (ADR-0015). */
export const BekijkDeMeldingVan = (inwoner: string, keer: number) =>
  Interaction.where(`#actor bekijkt de melding van ${inwoner} ${keer} keer`, async (actor) => {
    for (let i = 0; i < keer; i++) {
      const uitkomst = await WerkMetHetPlatform.as(actor).bekijkMelding(meldingVan(inwoner));
      if (uitkomst !== 'getoond') throw new Error(`${actor.name} kon de melding van ${inwoner} niet bekijken`);
    }
  });

/** De medewerker opent de werkplek (in de browser: inloggen, met de werkvoorraad als startscherm). */
export const OpentDeWerkplek = () =>
  Interaction.where('#actor opent de werkplek', (actor) => WerkMetHetPlatform.as(actor).meldAan());

// Vragen

/** Hoeveel keer er sinds het begin van het scenario bij kwam, over de regels die bij het filter passen. */
export const ErBijGekomen = (filter: Regelfilter) =>
  Question.about(`hoeveel keer er bij kwam bij ${JSON.stringify(filter)}`, (actor) => {
    return som(zag(actor.name).regels, filter) - som(wasAlBekend(actor.name), filter);
  });

/** Hoeveel keer er nu in de lijst staat, ook van vóór het scenario: voor wat er helemaal niet in mag staan. */
export const StaatInDeLijst = (filter: Regelfilter) =>
  Question.about(`hoeveel keer er in de lijst staat bij ${JSON.stringify(filter)}`, (actor) =>
    som(zag(actor.name).regels, filter),
  );

/** Alle tekst die de inwoner kreeg, voor wat er níet in mag staan (een naam, een tijdstip, inhoud). */
export const TekstDieDeInwonerKreeg = () =>
  Question.about('de tekst die de inwoner kreeg', (actor) => zag(actor.name).tekst);

/**
 * Of elke regel alleen de vaste velden heeft: datum, rol, wat, doel, aantal en meldingsdatum (R-024, BE: geen ID). Bij
 * een verstrekking aan de aanbieder hoort ook diens naam: een organisatie, geen medewerker (R-031 van wmo-aanvraag;
 * ADR-0036, aanvulling 2026-12-12). Bij bijzondere bijstand hoort de datum van de aanvraag (R-072 van inkomen), bij jeugdhulp ook de
 * voornaam van het kind (R-037 van jeugd). De inwoner is gedeeld tussen scenario's (LES-0011), dus zulke regels kunnen er staan.
 */
export const HeeftElkeRegelAlleenDeVasteVelden = () =>
  Question.about('of elke regel alleen de vaste velden heeft', (actor) =>
    zag(actor.name).regels.every((r) => {
      const erbij = [
        ...(r.wat === 'verstrekt' ? ['aanbieder'] : []),
        ...(r.bijstandsaanvraagdatum === undefined ? [] : ['bijstandsaanvraagdatum']),
        ...(r.jeugdaanvraagdatum === undefined ? [] : ['jeugdaanvraagdatum', 'voornaam']),
      ];
      const vast = ['aantal', 'datum', 'doel', 'meldingsdatum', 'rol', 'wat'];
      return Object.keys(r).sort().join(',') === [...vast, ...erbij].sort().join(',');
    }),
  );

/** De handelingen en doelen die de inwoner na het merkteken over zijn eigen raadplegingen in de audittrail zette. */
export const AuditOverDeEigenRaadplegingen = (
  gemeente: string,
  inwoner: string,
  domein: 'wmo' | 'inkomen' | 'jeugd' = 'wmo',
) =>
  Question.about(`de auditregels van ${inwoner} in ${gemeente} over de eigen raadplegingen`, (actor) => {
    const merkteken = merktekens.get(gemeente.toLowerCase());
    if (merkteken === undefined) throw new Error(`De audittrail van ${gemeente} is aan het begin niet gemerkt`);
    return BeheerTestgegevens.as(actor).raadplegingenAuditSinds(gemeente, merkteken, inwoner, domein);
  });
