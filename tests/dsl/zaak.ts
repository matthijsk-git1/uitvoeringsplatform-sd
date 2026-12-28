import { Interaction, Question } from '@serenity-js/core';
import {
  BeheerTestgegevens,
  type RedenGeenDubbele,
  type VergelekenPersonen,
  WerkMetHetPlatform,
  type ZaakVoorDeConsulent,
} from './poorten.ts';
import { scenario } from './werkvoorraad.ts';

// Taken en vragen voor het voorbereiden van een zaak (R-011, R-013), in domeintaal (screenplay): de consulent bekijkt
// één melding met de hulpvraag en ziet of het onderzoek is uitgevoerd. Geen HTTP- of browserdetails
// (.claude/rules/testen.md). Een melding heet zoals in de specificatie ("M-1"), of bij haar ID als een inwoner haar in
// het portaal deed.

// Per scenario: de zaak die elke consulent het laatst bekeek, met de melding erbij.
const bekeken = new Map<string, { readonly melding: string; readonly zaak: ZaakVoorDeConsulent }>();
const vergeleken = new Map<string, VergelekenPersonen>();
export function nieuwScenario(): void {
  bekeken.clear();
  vergeleken.clear();
}

// Taken (testgegevens)

export const LegMeldingVanInwonerVast = (
  melding: string,
  inwoner: string,
  consulent: string,
  opties: { readonly hulpvraag: boolean; readonly afgerond: boolean },
) =>
  Interaction.where(`#actor legt ${melding} van ${inwoner} vast, toegewezen aan ${consulent}`, (actor) =>
    BeheerTestgegevens.as(actor).meldingVanInwoner(melding, inwoner, consulent, opties),
  );

export const VerstrekHetVerslagOp = (melding: string, dag: string) =>
  Interaction.where(`#actor legt vast dat het verslag van ${melding} op ${dag} is verstrekt`, (actor) =>
    BeheerTestgegevens.as(actor).verslagVerstrektOp(melding, dag),
  );

export const LaatDeCliëntOpEenBekendeLijken = (melding: string) =>
  Interaction.where(`#actor legt vast dat de cliënt van ${melding} lijkt op iemand die de gemeente kent`, (actor) =>
    BeheerTestgegevens.as(actor).cliëntLijktOpEenBekende(melding),
  );

// Taken

/** Vergelijkt en legt vast dat het iemand anders is (R-006, AUD-076). */
export const LegVastDatHetIemandAndersIs = (melding: string, reden: RedenGeenDubbele) =>
  Interaction.where(`#actor legt vast dat de cliënt van ${melding} iemand anders is`, async (actor) => {
    vergeleken.set(actor.name, await WerkMetHetPlatform.as(actor).legGeenDubbeleVast(melding, reden));
  });

export const BekijkDeZaak = (melding: string) =>
  Interaction.where(`#actor bekijkt ${melding}`, async (actor) => {
    const zaak = await WerkMetHetPlatform.as(actor).zaak(melding, scenario.peildatum);
    if (zaak === 'geweigerd') throw new Error(`${actor.name} kon ${melding} niet bekijken`);
    bekeken.set(actor.name, { melding, zaak });
  });

// Vragen

const zaakVan = (actor: { readonly name: string }, melding?: string): ZaakVoorDeConsulent => {
  const gevonden = bekeken.get(actor.name);
  if (!gevonden) throw new Error(`${actor.name} heeft geen melding bekeken`);
  if (melding !== undefined && gevonden.melding !== melding)
    throw new Error(`${actor.name} bekeek ${gevonden.melding}, niet ${melding}`);
  return gevonden.zaak;
};

/** Wat de consulent van de andere persoon zag bij het beoordelen (R-006). */
export const WatVergelekenIs = () =>
  Question.about('de vergelijking met de andere persoon', (actor) => {
    const gezien = vergeleken.get(actor.name);
    if (gezien === undefined) throw new Error(`${actor.name} heeft niets vergeleken`);
    return gezien;
  });

export const MogelijkeDubbelen = (melding: string) =>
  Question.about(`de open taken over een mogelijke dubbele persoon bij ${melding}`, (actor) =>
    WerkMetHetPlatform.as(actor).mogelijkeDubbelen(melding),
  );

export const HulpvraagInDeZaak = (melding: string) =>
  Question.about(`de hulpvraag bij ${melding}`, (actor) => zaakVan(actor, melding).hulpvraag);

/** Van wie de bekeken zaak is (R-052). */
export const CliëntInDeZaak = (melding: string) =>
  Question.about(`de cliënt bij ${melding}`, (actor) => zaakVan(actor, melding).cliënt);

/** De cliënt van de melding, zoals de gemeente die kent (buiten de gebruiker om). */
export const CliëntVolgensDeGemeente = (melding: string) =>
  Question.about(`de cliënt van ${melding} volgens de gemeente`, (actor) =>
    BeheerTestgegevens.as(actor).cliëntVan(melding),
  );

/** Of de bekeken zaak iets noemt waaraan een andere melding te herkennen is (GC-052). */
export const NoemtDeZaak = (kenmerken: readonly string[]) =>
  Question.about('of de zaak een andere melding noemt', (actor) =>
    kenmerken.some((k) => zaakVan(actor).tekst.includes(k)),
  );

export const OnderzoekInDeZaak = () =>
  Question.about('of het onderzoek is uitgevoerd, volgens de zaak', (actor) => zaakVan(actor).onderzoek);

/** De kaart "Bewaren en vernietigen" van de bekeken zaak (R-034): null als de zaak geen categorie heeft. */
export const BewaringInDeZaak = () => Question.about('de bewaring van de zaak', (actor) => zaakVan(actor).bewaring);

export const UitersteDatumInDeZaak = (melding: string) =>
  Question.about(`de uiterste datum van het onderzoek van ${melding}`, (actor) => zaakVan(actor, melding).einddatum);

/** De hulpvraag van de melding en haar ID, zoals de gemeente ze kent (buiten de gebruiker om). */
export const KenmerkenVan = (melding: string) =>
  Question.about(`wat ${melding} herkenbaar maakt`, (actor) => BeheerTestgegevens.as(actor).kenmerkenVan(melding));

export const HulpvraagVolgensDeGemeente = (melding: string) =>
  Question.about(`de hulpvraag van ${melding} volgens de gemeente`, async (actor) => {
    const [, hulpvraag] = await BeheerTestgegevens.as(actor).kenmerkenVan(melding);
    return hulpvraag ?? null;
  });
