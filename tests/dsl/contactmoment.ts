import { Interaction, Question } from '@serenity-js/core';
import {
  type AuditregelOverMelding,
  BeheerTestgegevens,
  type Contactkanaal,
  type ContactmomentBij,
  type NieuweAuditregel,
  type UitkomstRegistreren,
  type UitkomstVastleggen,
  WerkMetHetPlatform,
} from './poorten.ts';
import { legPogingVast } from './werkvoorraad.ts';

// Taken en vragen voor het contactmoment (R-019, R-VB2; ADR-0032), in domeintaal (screenplay). Een scenario heeft één
// contactmoment: "het contactmoment" is het laatste dat in het scenario is vastgelegd. Geen HTTP- of browserdetails
// en geen BSN (.claude/rules/testen.md; CM5): een inwoner heet bij zijn naam, een onbekende is "een onbekende".

/** Het enige onderwerp dat een contactmoment kan hebben (R-VB2). */
const ONDERWERP = 'algemene voorziening';

type Vastgelegd = Exclude<UitkomstVastleggen, 'geweigerd'>;
type Geregistreerd = Exclude<UitkomstRegistreren, 'geweigerd'>;

/** Het contactmoment, met het kanaal waarmee het is vastgelegd en wie dat deed. */
type Contactmoment = Vastgelegd & { readonly gevraagdKanaal: Contactkanaal; readonly door: string };

// Per scenario: het contactmoment, de melding die het werd, en het merkteken in de audittrail van vlak voor een poging.
let vastgelegd: Contactmoment | undefined;
let geregistreerd: Geregistreerd | undefined;
let merkteken: { readonly gemeente: string; readonly waarde: string } | undefined;
export function nieuwScenario(): void {
  vastgelegd = undefined;
  geregistreerd = undefined;
  merkteken = undefined;
}

const hetContactmoment = (): Contactmoment => {
  if (!vastgelegd) throw new Error('Er is in dit scenario geen contactmoment vastgelegd');
  return vastgelegd;
};
const deMelding = (): Geregistreerd => {
  if (!geregistreerd) throw new Error('Het contactmoment is in dit scenario niet als melding geregistreerd');
  return geregistreerd;
};

/** Het ID van het contactmoment, voor de audittrail. */
export const contactmomentId = (): string => hetContactmoment().contactmoment;
/** Het ID van de melding die het contactmoment werd, voor de audittrail. */
export const geregistreerdeMelding = (): string => deMelding().melding;

/** De dag in Nederland waarop een tijdstip valt (JJJJ-MM-DD): de meldingsdatum bij dat tijdstip (R-001, besluit B4). */
const dagInNederland = (tijdstip: string): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam' }).format(new Date(tijdstip));

// Taken

export const LegEenContactmomentVast = (kanaal: Contactkanaal, bij: ContactmomentBij) =>
  Interaction.where(`#actor legt een contactmoment vast`, async (actor) => {
    const uitkomst = await WerkMetHetPlatform.as(actor).legContactmomentVast({ kanaal, onderwerp: ONDERWERP, bij });
    if (uitkomst === 'geweigerd') throw new Error(`${actor.name} kon het contactmoment niet vastleggen`);
    vastgelegd = { ...uitkomst, gevraagdKanaal: kanaal, door: actor.name };
  });

export const ProbeerEenContactmomentVastTeLeggen = (kanaal: Contactkanaal, bij: ContactmomentBij) =>
  Interaction.where(`#actor probeert een contactmoment vast te leggen`, async (actor) => {
    const uitkomst = await WerkMetHetPlatform.as(actor).legContactmomentVast({ kanaal, onderwerp: ONDERWERP, bij });
    if (uitkomst !== 'geweigerd') vastgelegd = { ...uitkomst, gevraagdKanaal: kanaal, door: actor.name };
    legPogingVast(actor, uitkomst === 'geweigerd' ? 'geweigerd' : 'getoond');
  });

export const RegistreerHetContactmomentAlsMelding = () =>
  Interaction.where(`#actor registreert het contactmoment als melding`, async (actor) => {
    const uitkomst = await WerkMetHetPlatform.as(actor).registreerAlsMelding(contactmomentId());
    if (uitkomst === 'geweigerd') throw new Error(`${actor.name} kon het contactmoment niet als melding registreren`);
    geregistreerd = uitkomst;
  });

export const ProbeerHetContactmomentAlsMeldingTeRegistreren = () =>
  Interaction.where(`#actor probeert het contactmoment als melding te registreren`, async (actor) => {
    const uitkomst = await WerkMetHetPlatform.as(actor).registreerAlsMelding(contactmomentId());
    legPogingVast(actor, uitkomst === 'geweigerd' ? 'geweigerd' : 'getoond');
  });

/** Met Testbeheer als actor, vlak voor een poging: wat de poging in de audittrail zet, komt na dit merkteken. */
export const MerkDeAudittrail = (gemeente: string | ((beheer: BeheerTestgegevens) => string)) =>
  Interaction.where(`#actor merkt de stand van de audittrail`, async (actor) => {
    const beheer = BeheerTestgegevens.as(actor);
    const welke = typeof gemeente === 'string' ? gemeente : gemeente(beheer);
    merkteken = { gemeente: welke, waarde: await beheer.merkAudittrail(welke) };
  });

// Vragen

/** Wat de consulent na het vastleggen terugkreeg: het kanaal, het onderwerp en of het aan een inwoner hangt. */
export const HetVastgelegdeContactmoment = () =>
  Question.about('het vastgelegde contactmoment', () => {
    const { kanaal, onderwerp, aanEenInwoner } = hetContactmoment();
    return { kanaal, onderwerp, aanEenInwoner };
  });

/** Wat de consulent had moeten terugkrijgen: het kanaal waarmee het is vastgelegd en het ene onderwerp. */
export const HetVerwachteContactmoment = (aanEenInwoner: boolean) =>
  Question.about('het contactmoment zoals het is vastgelegd', () => ({
    kanaal: hetContactmoment().gevraagdKanaal,
    onderwerp: ONDERWERP,
    aanEenInwoner,
  }));

/** Of wat de consulent terugkreeg, zegt wie de inwoner is (CM1, CM5). */
export const NoemtHetContactmomentWie = () =>
  Question.about('of het vastgelegde contactmoment zegt wie de inwoner is', () => hetContactmoment().noemtWie);

/** De gemeente van het contactmoment: die van de consulent die het vastlegde. */
const gemeenteVanHetContactmoment = (beheer: BeheerTestgegevens): string => beheer.gemeenteVan(hetContactmoment().door);

/** In de database van de gemeente: hangt het contactmoment aan deze inwoner; met `null`: aan niemand. */
export const HangtHetContactmomentAan = (inwoner: string | null) =>
  Question.about(`of het contactmoment aan ${inwoner ?? 'niemand'} hangt`, (actor) => {
    const beheer = BeheerTestgegevens.as(actor);
    return beheer.hangtContactmomentAan(gemeenteVanHetContactmoment(beheer), contactmomentId(), inwoner);
  });

/** De meldingen die in de database van de gemeente bij het contactmoment horen. */
export const MeldingenBijHetContactmoment = () =>
  Question.about('de meldingen bij het contactmoment', (actor) => {
    const beheer = BeheerTestgegevens.as(actor);
    return beheer.meldingenBijContactmoment(gemeenteVanHetContactmoment(beheer), contactmomentId());
  });

/** De melding die de consulent na het registreren terugkreeg, als lijst: zo vergelijkt de stap haar met de database. */
export const DeGeregistreerdeMelding = () =>
  Question.about('de melding die het contactmoment werd', () => [geregistreerdeMelding()]);

export const IsCliëntVanDeGeregistreerdeMelding = (inwoner: string) =>
  Question.about(`of ${inwoner} de cliënt is van de melding die het contactmoment werd`, (actor) => {
    const beheer = BeheerTestgegevens.as(actor);
    return beheer.isCliëntVan(gemeenteVanHetContactmoment(beheer), geregistreerdeMelding(), inwoner);
  });

/** De meldingsdatum zoals de consulent die na het registreren terugkreeg. */
export const MeldingsdatumNaHetRegistreren = () =>
  Question.about('de meldingsdatum na het registreren', () => deMelding().meldingsdatum);

/** De meldingsdatum zoals die in de database van de gemeente staat. */
export const MeldingsdatumVolgensDeGemeente = () =>
  Question.about('de meldingsdatum van de geregistreerde melding in de gemeente', (actor) => {
    const beheer = BeheerTestgegevens.as(actor);
    return beheer.meldingsdatumVan(gemeenteVanHetContactmoment(beheer), geregistreerdeMelding());
  });

/** De dag van het contactmoment, in Nederlandse tijd (besluit B4; GC-034). */
export const DagVanHetContactmoment = () =>
  Question.about('de dag van het contactmoment', () => dagInNederland(hetContactmoment().tijdstip));

export const KentDeGemeenteDeOnbekende = (gemeente: string) =>
  Question.about(`of ${gemeente} de onbekende persoon kent`, (actor) =>
    BeheerTestgegevens.as(actor).kentDeOnbekende(gemeente),
  );

const sindsHetMerkteken = (
  beheer: BeheerTestgegevens,
  gemeente: string,
  medewerker: string,
): Promise<readonly NieuweAuditregel[]> => {
  // De gemeente zoals de specificatie haar noemt ("Vlietdorp") of zoals de driver haar kent ("vlietdorp").
  if (!merkteken || merkteken.gemeente.toLowerCase() !== gemeente.toLowerCase()) {
    throw new Error(`De audittrail van ${gemeente} is in dit scenario niet gemerkt vóór de poging`);
  }
  return beheer.auditregelsSinds(gemeente, merkteken.waarde, medewerker);
};

/** De handelingen en doelen die de medewerker sinds het merkteken in de audittrail zette. */
export const NieuweAuditregelsVan = (gemeente: string, medewerker: string) =>
  Question.about(`de auditregels van ${medewerker} in ${gemeente} sinds de poging`, async (actor) =>
    (await sindsHetMerkteken(BeheerTestgegevens.as(actor), gemeente, medewerker)).map(({ handeling, doel }) => ({
      handeling,
      doel,
    })),
  );

/** Of een auditregel van de medewerker sinds het merkteken het BSN van de onbekende noemt (CM5). */
export const NoemtEenNieuweAuditregelHetBsn = (gemeente: string, medewerker: string) =>
  Question.about(`of een auditregel van ${medewerker} in ${gemeente} sinds de poging het BSN noemt`, async (actor) =>
    (await sindsHetMerkteken(BeheerTestgegevens.as(actor), gemeente, medewerker)).some((r) => r.noemtHetOnbekendeBsn),
  );

type ZonderTijdstip = Omit<AuditregelOverMelding, 'tijdstip'>;

/** Elke auditregel over het contactmoment, ongeacht wie hem schreef. */
export const AuditOverHetContactmoment = (gemeente: string) =>
  Question.about(
    `de auditregels in ${gemeente} over het contactmoment`,
    async (actor): Promise<readonly ZonderTijdstip[]> =>
      (await BeheerTestgegevens.as(actor).auditOverContactmoment(gemeente, contactmomentId())).map(
        ({ handeling, doel, door }) => ({ handeling, doel, door }),
      ),
  );
