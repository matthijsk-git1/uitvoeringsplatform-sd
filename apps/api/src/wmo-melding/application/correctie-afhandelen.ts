import { randomUUID } from 'node:crypto';
import type { AuditRegel } from '../../audit/audittrail.js';
import { toetsCorrectietekst, verschiltVan } from '../domain/correctie.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import { LETTERS, type Onderwerp, type OnderwerpInvoer, toetsConcept, toetsVerstrekken } from '../domain/verslag.js';
import { OngeldigeInvoer } from './melding-herverdelen.js';
import { auditInNieuweTransactie, metAuditBijBezet } from '../../bezet/melding-bezet.js';
import { MeldingNietGevonden } from './melding-inzien.js';
import { ConceptVeranderd, zelfdeBijgewerkt } from './concept-veranderd.js';
import { geenInstemming, NietVerstrekt } from './niet-verstrekt.js';
import { magBehandelen, type Medewerker } from './poorten.js';
import {
  type OpgeslagenCorrectieverzoek,
  type Versie,
  type Verslagopslag,
  type Verslagtransacties,
  verslagbericht,
} from './verslagopslag.js';

// R-017 Een correctieverzoek afhandelen (docs/context/wmo-melding/regels.md; besluiten-briefing-d.md punt 11,
// 12 en 20; ADR-0029). Alleen de consulent aan wie de melding is toegewezen (T3), met doel `onderzoek`.
// - Verwerken (GC-059): de onderwerpen in het concept, een nieuwe versie verstrekt aan de cliënt, het
//   verzoek `verwerkt` met die versie en de taak afgehandeld; samen één handeling, één auditregel
//   `corrigeren` op het verslag. Een nieuwe versie ontstaat alleen zo (punt 20). De vorige versie blijft
//   ongewijzigd en heet `vervangen`; het onderzoek blijft uitgevoerd op de eerste verstrekking (R-013). Bij de
//   nieuwe versie ontstaat een bericht `verslag` voor de cliënt, met een kennisgeving (R-021; ADR-0028, aanvulling
//   2026-12-06); geen eigen auditregel. Niet overnemen maakt geen versie en geen bericht.
// - Niet overnemen (GC-060): alleen met uitleg; het verslag blijft zoals het is, het verzoek hoort erbij.
//   Eén auditregel `correctie afhandelen` op het correctieverzoek.
// Weigeren, eerst de toegang: geen toegang of een onbekend verzoek `404` (op de melding); al afgehandeld
// `409`; bij verwerken een concept dat is opgeslagen na het `bijgewerkt` dat de consulent zag `409` met de reden
// `concept veranderd` (ConceptVeranderd; besluit B5, #257); een onvolledig verslag, geen wijziging, geen instemming met het portaal of geen uitleg `422`. Bij
// verwerken met de reden als veld (NietVerstrekt; ADR-0028, aanvulling 2026-11-14), bij niet overnemen zonder.
// Elke weigering schrijft `corrigeren geweigerd` of `correctie afhandelen geweigerd`.
// Tegelijk (ADR-0033): na de lock ziet een tweede afhandeling de eerste (409), en een tweede verzoek dat
// wordt verwerkt de nieuwe versie: het krijgt het nummer daarna.

const DOEL: Doel = 'onderzoek';

/** Het verzoek is al verwerkt of niet overgenomen; een afhandeling verandert niet meer. */
export class AlAfgehandeld extends Error {
  constructor() {
    super('Het correctieverzoek is al afgehandeld');
    this.name = 'AlAfgehandeld';
  }
}

export interface Verwerkt extends Versie {
  readonly verslag: string;
  readonly correctieverzoek: string;
  readonly status: 'verwerkt';
}

export interface NietOvergenomen {
  readonly correctieverzoek: string;
  readonly status: 'niet overgenomen';
  readonly uitleg: string;
}

/** Vaste velden van de antwoorden (ADR-0024 P6, aanvulling 2026-12-03); een test bewaakt ze. */
export const VERWERKT_VELDEN = [
  'verslag',
  'versie',
  'verstrektOp',
  'verstrektAan',
  'correctieverzoek',
  'status',
] as const satisfies readonly (keyof Verwerkt)[];
export const NIET_OVERGENOMEN_VELDEN = [
  'correctieverzoek',
  'status',
  'uitleg',
] as const satisfies readonly (keyof NietOvergenomen)[];

type Uitkomst<T> = { readonly gelukt: T } | { readonly weigering: Error };

const regelVoor =
  (medewerker: Medewerker) =>
  (handeling: string, objecttype: string, objectId: string): AuditRegel => ({
    actor: medewerker.id,
    actortype: 'medewerker',
    handeling,
    objecttype,
    objectId,
    doel: DOEL,
  });

/**
 * Het verzoek bij het verslag van deze melding, als de consulent erbij mag; anders undefined. De eerste
 * stap is de lock op de melding (ADR-0033): daarna zijn de toewijzing, de afhandeling en de versies vers.
 */
async function verzoekBij(
  opslag: Verslagopslag,
  medewerker: Medewerker,
  melding: string,
  correctie: string,
): Promise<{ readonly verslag: string; readonly verzoek: OpgeslagenCorrectieverzoek } | undefined> {
  if (!magBehandelen(medewerker, await opslag.vergrendelMelding(melding), DOEL)) return undefined;
  const verslag = await opslag.verslagVan(melding);
  const verzoek = verslag === undefined ? undefined : await opslag.correctieverzoek(correctie);
  return verslag !== undefined && verzoek?.verslag === verslag ? { verslag, verzoek } : undefined;
}

export class CorrectieVerwerken {
  constructor(
    private readonly transacties: Verslagtransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
    /** Een willekeurig ID voor het bericht bij de versie (KG11). */
    private readonly nieuwId: () => string = randomUUID,
  ) {}

  async verwerken(
    medewerker: Medewerker,
    melding: string,
    correctie: string,
    invoer: readonly OnderwerpInvoer[],
    /** Het tijdstip van het concept zoals de consulent het zag (besluit B5). */
    bijgewerkt: string | null,
  ): Promise<Verwerkt> {
    const tijdstip = this.nu();
    const regel = regelVoor(medewerker);

    // ADR-0033, aanvulling 2026-11-14: bij een lock_timeout een auditregel in een nieuwe transactie.
    const bezet = auditInNieuweTransactie(
      this.transacties,
      medewerker.gemeente,
      regel('corrigeren bezet', 'melding', melding),
    );
    const uitkomst = await metAuditBijBezet(
      () =>
        this.transacties.binnen(medewerker.gemeente, async (opslag): Promise<Uitkomst<Verwerkt>> => {
          const weiger = async (
            weigering: Error,
            objecttype: string,
            objectId: string,
          ): Promise<Uitkomst<Verwerkt>> => {
            await opslag.schrijfAudit(regel('corrigeren geweigerd', objecttype, objectId));
            return { weigering };
          };
          const gevonden = await verzoekBij(opslag, medewerker, melding, correctie);
          if (gevonden === undefined) return weiger(new MeldingNietGevonden(), 'melding', melding);
          const { verslag, verzoek } = gevonden;
          if (verzoek.afhandeling !== null) return weiger(new AlAfgehandeld(), 'verslag', verslag);
          if (!zelfdeBijgewerkt(bijgewerkt, (await opslag.concept(verslag))?.bijgewerkt)) {
            return weiger(new ConceptVeranderd(), 'verslag', verslag);
          }

          const toets = toetsConcept(invoer);
          if (!toets.geldig) {
            // Het onderwerp als veld, zodat het scherm de fout bij dat onderwerp zet (aanvulling 2026-12-04, #256).
            const weigering =
              toets.letter === undefined
                ? { reden: 'ongeldig onderwerp' as const }
                : { reden: 'ongeldig onderwerp' as const, onderwerp: toets.letter };
            return weiger(new NietVerstrekt(toets.fout, weigering), 'verslag', verslag);
          }
          const vol = toetsVerstrekken(toets.onderwerpen);
          if (!vol.geldig) {
            return weiger(new NietVerstrekt(vol.fout, { reden: 'leeg onderwerp', leeg: vol.leeg }), 'verslag', verslag);
          }
          // Na toetsVerstrekken staan alle zeven erin.
          const zeven = LETTERS.map((letter) => toets.onderwerpen.find((o) => o.letter === letter)).filter(
            (o): o is Onderwerp => o !== undefined,
          );
          const laatste = (await opslag.versies(verslag)).at(-1);
          if (laatste === undefined) return weiger(new MeldingNietGevonden(), 'melding', melding);
          if (!verschiltVan(zeven, await opslag.onderwerpenVan(verslag, laatste.versie))) {
            return weiger(
              new NietVerstrekt('het verslag verandert niet; neem de correctie dan niet over, met uitleg', {
                reden: 'geen wijziging',
              }),
              'verslag',
              verslag,
            );
          }
          const cliënt = await opslag.cliëntVan(melding);
          if (cliënt === undefined || !(await opslag.heeftInstemming(cliënt))) {
            return weiger(geenInstemming(), 'verslag', verslag);
          }

          const versie: Versie = { versie: laatste.versie + 1, verstrektOp: tijdstip, verstrektAan: cliënt };
          await opslag.bewaarConcept(verslag, tijdstip, medewerker.id, zeven);
          await opslag.voegVersieToe(verslag, versie, medewerker.id, zeven);
          await opslag.voegVerslagberichtToe(verslagbericht(this.nieuwId(), melding, verslag, versie));
          await opslag.handelCorrectieverzoekAf(verzoek.id, verslag, {
            uitkomst: 'verwerkt',
            nieuweVersie: versie.versie,
            uitleg: null,
            door: medewerker.id,
            tijdstip,
          });
          await opslag.schrijfAudit(regel('corrigeren', 'verslag', verslag));
          return {
            gelukt: {
              verslag,
              versie: versie.versie,
              verstrektOp: versie.verstrektOp,
              verstrektAan: versie.verstrektAan,
              correctieverzoek: verzoek.id,
              status: 'verwerkt',
            },
          };
        }),
      bezet,
    );

    if ('gelukt' in uitkomst) return uitkomst.gelukt;
    throw uitkomst.weigering;
  }
}

export class CorrectieNietOvernemen {
  constructor(
    private readonly transacties: Verslagtransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  async nietOvernemen(
    medewerker: Medewerker,
    melding: string,
    correctie: string,
    invoer: { readonly uitleg?: string | undefined },
  ): Promise<NietOvergenomen> {
    const tijdstip = this.nu();
    const regel = regelVoor(medewerker);

    const bezet = auditInNieuweTransactie(
      this.transacties,
      medewerker.gemeente,
      regel('correctie afhandelen bezet', 'melding', melding),
    );
    const uitkomst = await metAuditBijBezet(
      () =>
        this.transacties.binnen(medewerker.gemeente, async (opslag): Promise<Uitkomst<NietOvergenomen>> => {
          const weiger = async (
            weigering: Error,
            objecttype: string,
            objectId: string,
          ): Promise<Uitkomst<NietOvergenomen>> => {
            await opslag.schrijfAudit(regel('correctie afhandelen geweigerd', objecttype, objectId));
            return { weigering };
          };
          const gevonden = await verzoekBij(opslag, medewerker, melding, correctie);
          if (gevonden === undefined) return weiger(new MeldingNietGevonden(), 'melding', melding);
          const { verslag, verzoek } = gevonden;
          if (verzoek.afhandeling !== null) return weiger(new AlAfgehandeld(), 'correctieverzoek', verzoek.id);
          const toets = toetsCorrectietekst(invoer.uitleg, 'uitleg');
          if (!toets.geldig) return weiger(new OngeldigeInvoer(toets.fout), 'correctieverzoek', verzoek.id);

          await opslag.handelCorrectieverzoekAf(verzoek.id, verslag, {
            uitkomst: 'niet overgenomen',
            nieuweVersie: null,
            uitleg: toets.tekst,
            door: medewerker.id,
            tijdstip,
          });
          await opslag.schrijfAudit(regel('correctie afhandelen', 'correctieverzoek', verzoek.id));
          return { gelukt: { correctieverzoek: verzoek.id, status: 'niet overgenomen', uitleg: toets.tekst } };
        }),
      bezet,
    );

    if ('gelukt' in uitkomst) return uitkomst.gelukt;
    throw uitkomst.weigering;
  }
}
