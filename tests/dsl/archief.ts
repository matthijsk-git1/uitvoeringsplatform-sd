import { Interaction, Question } from '@serenity-js/core';
import { meldingVan } from './portaal.ts';
import {
  BeheerTestgegevens,
  type BewaartermijnVoorDeInwoner,
  GebruikHetPortaal,
  type UitzonderingVanDeZaak,
  type Vernietigingsrun,
  WerkMetHetPlatform,
  type ZaakOpDeVernietigingslijst,
  type ZaakUitHetVerleden,
} from './poorten.ts';
import { vandaag } from './raadplegingen.ts';
import { legPogingVast } from './werkvoorraad.ts';

// Taken en vragen voor bewaren en vernietigen (R-034 tot en met R-036; ADR-0040, ADR-0041), in domeintaal
// (screenplay). Een zaak uit het verleden heet zoals in de specificatie ("Z-1"); de gemeente kent haar bij een eigen
// nummer, dat de testgegevens teruggeven. Geen HTTP-, browser- of databasedetails (.claude/rules/testen.md).

// Per scenario: de zaken uit het verleden, wat de inwoner over de bewaartermijn las en wat het commando deed.
const zaken = new Map<string, ZaakUitHetVerleden>();
const gelezen = new Map<string, BewaartermijnVoorDeInwoner | null>();
let run: Vernietigingsrun | undefined;
export function nieuwScenario(): void {
  zaken.clear();
  gelezen.clear();
  run = undefined;
}

const zaakUitHetVerleden = (zaak: string): ZaakUitHetVerleden => {
  const gevonden = zaken.get(zaak);
  if (!gevonden) throw new Error(`${zaak} is in dit scenario geen zaak uit het verleden`);
  return gevonden;
};

/** Het nummer van de zaak zoals de gemeente het kent. */
export const nummerVan = (zaak: string): string => zaakUitHetVerleden(zaak).zaak;
/** De dag (JJJJ-MM-DD) van de laatste wijziging waarmee de zaak is neergezet. */
export const laatsteWijzigingVan = (zaak: string): string => zaakUitHetVerleden(zaak).laatsteWijziging;

/** Dezelfde dag en maand, zoveel jaar later; 29 februari wordt 1 maart in een jaar zonder die dag (R-034). */
export function jarenLater(dag: string, jaren: number): string {
  const [jaar, maand, dagdeel] = dag.split('-');
  const later = new Date(Date.UTC(Number(jaar) + jaren, Number(maand) - 1, Number(dagdeel)));
  return later.toISOString().slice(0, 10);
}

/** Een synthetisch bestand dat met de eerste bytes een PDF is (R-018). */
const pdf = (tekst: string): Uint8Array => new TextEncoder().encode(`%PDF-1.4\n% Synthetisch: ${tekst}\n%%EOF\n`);

// Taken (testgegevens)

export const LegEenZaakUitHetVerledenVast = (
  zaak: string,
  consulent: string,
  team: string,
  jarenGeleden: number,
  zelfdePersoonAls: string | null = null,
) =>
  Interaction.where(
    `#actor legt ${zaak} vast, afgerond en ${jarenGeleden} jaar geleden bekendgemaakt`,
    async (actor) => {
      zaken.set(
        zaak,
        await BeheerTestgegevens.as(actor).afgerondeZaakUitHetVerleden(
          zaak,
          consulent,
          team,
          jarenGeleden,
          zelfdePersoonAls,
        ),
      );
    },
  );

/** Beheer start het commando dat vernietigt, voor de zaken uit het verleden van dit scenario (LES-0011). */
export const VoerHetVernietigenUit = (gemeente: string) =>
  Interaction.where(`#actor voert het vernietigen uit voor gemeente ${gemeente}`, async (actor) => {
    run = await BeheerTestgegevens.as(actor).vernietig(
      gemeente,
      [...zaken.values()].map((z) => z.zaak),
    );
  });

// Taken

export const VoegEenOfferteToeAanDeZaak = (zaak: string) =>
  Interaction.where(`#actor voegt een offerte toe aan ${zaak}`, async (actor) => {
    const uitkomst = await WerkMetHetPlatform.as(actor).voegDocumentToe(nummerVan(zaak), {
      soort: 'offerte',
      herkomst: 'externe partij',
      omschrijving: 'Synthetisch: offerte traplift',
      bestand: { naam: 'offerte.pdf', inhoud: pdf(`offerte bij ${zaak}`) },
    });
    if ('geweigerd' in uitkomst) throw new Error(`De offerte kon niet worden toegevoegd: ${uitkomst.geweigerd}`);
  });

export const ProbeerDeVernietigingslijstTeBekijken = () =>
  Interaction.where('#actor probeert de vernietigingslijst te bekijken', async (actor) => {
    const lijst = await WerkMetHetPlatform.as(actor).vernietigingslijst();
    legPogingVast(actor, lijst === 'geweigerd' ? 'geweigerd' : 'getoond');
  });

export const GeefAkkoordOpHetVernietigenVan = (zaak: string) =>
  Interaction.where(`#actor geeft akkoord op het vernietigen van ${zaak}`, async (actor) => {
    const uitkomst = await WerkMetHetPlatform.as(actor).geefAkkoordOpVernietigen(nummerVan(zaak));
    if (uitkomst !== 'vastgelegd') throw new Error(`${actor.name} kon geen akkoord geven op ${zaak}`);
  });

/** De einddatum van een uitzondering in de scenario's: vandaag over een jaar. */
const OVER_EEN_JAAR = (): string => jarenLater(vandaag(), 1);

export const ProbeerUitTeZonderenZonderReden = (zaak: string) =>
  Interaction.where(`#actor probeert ${zaak} uit te zonderen zonder reden`, async (actor) => {
    const uitkomst = await WerkMetHetPlatform.as(actor).zonderUitVanVernietigen(nummerVan(zaak), null, OVER_EEN_JAAR());
    legPogingVast(actor, uitkomst === 'vastgelegd' ? 'getoond' : 'geweigerd');
  });

export const ZonderUitVanVernietigen = (zaak: string) =>
  Interaction.where(`#actor zondert ${zaak} uit van vernietigen, tot en met vandaag over een jaar`, async (actor) => {
    const uitkomst = await WerkMetHetPlatform.as(actor).zonderUitVanVernietigen(
      nummerVan(zaak),
      'Synthetisch: de zaak is nog nodig voor een lopende procedure.',
      OVER_EEN_JAAR(),
    );
    if (uitkomst !== 'vastgelegd') throw new Error(`${actor.name} kon ${zaak} niet uitzonderen`);
  });

export const ZonderUitTotEnMet = (zaak: string, { totEnMet, reden }: UitzonderingVanDeZaak) =>
  Interaction.where(`#actor zondert ${zaak} uit van vernietigen tot en met ${totEnMet}`, async (actor) => {
    const uitkomst = await WerkMetHetPlatform.as(actor).zonderUitVanVernietigen(nummerVan(zaak), reden, totEnMet);
    if (uitkomst !== 'vastgelegd') throw new Error(`${actor.name} kon ${zaak} niet uitzonderen`);
  });

export const KiesEenAndereEinddatum = (zaak: string, uitzondering: UitzonderingVanDeZaak) =>
  Interaction.where(`#actor kiest een andere einddatum voor de uitgezonderde zaak ${zaak}`, async (actor) => {
    const uitkomst = await WerkMetHetPlatform.as(actor).kiesAndereEinddatum(nummerVan(zaak), uitzondering);
    if (uitkomst !== 'vastgelegd') throw new Error(`${actor.name} kon voor ${zaak} geen andere einddatum kiezen`);
  });

export const LeesDeBewaartermijnBijDeZaakVan = (inwoner: string) =>
  Interaction.where(`#actor leest bij de eigen zaak hoe lang de gemeente bewaart`, async (actor) => {
    gelezen.set(actor.name, await GebruikHetPortaal.as(actor).bewaartermijnBij(meldingVan(inwoner)));
  });

// Vragen

/** De zaak op de vernietigingslijst van de teamleider, vers opgehaald; undefined als ze er niet op staat. */
export const OpDeVernietigingslijst = (zaak: string) =>
  Question.about(`${zaak} op de vernietigingslijst`, async (actor): Promise<ZaakOpDeVernietigingslijst | undefined> => {
    const lijst = await WerkMetHetPlatform.as(actor).vernietigingslijst();
    if (lijst === 'geweigerd') throw new Error(`${actor.name} krijgt de vernietigingslijst niet`);
    return lijst.find((z) => z.zaak === nummerVan(zaak));
  });

export const StaatOpDeVernietigingslijst = (zaak: string) =>
  Question.about(`of ${zaak} op de vernietigingslijst staat`, async (actor) =>
    Boolean(await OpDeVernietigingslijst(zaak).answeredBy(actor)),
  );

/** De einddatum en de reden in het overzicht van uitgezonderde zaken; null als de zaak er niet in staat. */
export const DeUitzonderingVan = (zaak: string) =>
  Question.about(`de uitzondering van ${zaak}`, (actor) =>
    WerkMetHetPlatform.as(actor).uitzonderingVan(nummerVan(zaak)),
  );

export const GelezenBewaartermijn = () =>
  Question.about('wat de eigen zaak zegt over bewaren', (actor) => {
    if (!gelezen.has(actor.name)) throw new Error(`${actor.name} heeft de eigen zaak niet bekeken`);
    return gelezen.get(actor.name) ?? null;
  });

/** Hoe het commando eindigde en wat het op het scherm zette. */
export const HetVernietigen = () =>
  Question.about('wat het vernietigen deed', () => {
    if (!run) throw new Error('Het vernietigen heeft in dit scenario niet gedraaid');
    return run;
  });

export const RestVanDeZaak = (gemeente: string, zaak: string) =>
  Question.about(`wat er van ${zaak} nog staat`, (actor) =>
    BeheerTestgegevens.as(actor).restVanDeZaak(gemeente, nummerVan(zaak)),
  );

export const VerklaringVanVernietiging = (gemeente: string, zaak: string) =>
  Question.about(`de verklaring van vernietiging van ${zaak}`, (actor) =>
    BeheerTestgegevens.as(actor).verklaringVanVernietiging(gemeente, nummerVan(zaak)),
  );

/** De auditregels over de zaak, als handeling, doel en soort actor. */
export const AuditOverDeZaak = (gemeente: string, zaak: string) =>
  Question.about(`de auditregels over ${zaak}`, async (actor) =>
    (await BeheerTestgegevens.as(actor).auditOverDeZaak(gemeente, nummerVan(zaak))).map(
      ({ handeling, doel, actortype }) => ({ handeling, doel, actortype }),
    ),
  );

export const IdVanMedewerker = (medewerker: string) =>
  Question.about(`het ID van ${medewerker}`, (actor) => BeheerTestgegevens.as(actor).idVanMedewerker(medewerker));
