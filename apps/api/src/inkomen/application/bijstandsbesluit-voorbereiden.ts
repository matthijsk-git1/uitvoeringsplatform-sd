import type { AuditRegel } from '../../audit/audittrail.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import {
  type Besluitdeel,
  besluitfout,
  type Besluitkeuzes,
  type Besluitstand,
  type Besluittekst,
  type Besluitvoorstel,
  GEEN_KEUZES,
  isIngesteld,
  kernVan,
  ontbreektInBesluit,
} from '../domain/inkomensbesluit.js';
import { feitenVoorDeBeoordeling } from '../domain/inkomensfeit.js';
import { InkomensinvoerGeweigerd, InkomensstandPastNiet, vergrendelOpgepakte } from './bijstand-beoordelen.js';
import { BEOORDELEN, type EigenAanvraag, leesBijEigenAanvraag, werkOnderLock } from './eigen-aanvraag.js';
import {
  BESLUIT,
  type Besluitoverzicht,
  EERSTE_BESLUIT,
  isZelfdeOnderbouwing,
  leesBesluit,
  tekstVan,
} from './inkomensbesluitstukken.js';
import { auditregelVanMedewerker, type Inkomensmedewerker } from './inkomensmedewerker.js';
import type { Inkomenswerkopslag, Inkomenswerktransacties, Onderbouwing } from './inkomenswerkopslag.js';

// R-068 Het besluit voorbereiden en aanbieden, door de consulent van de aanvraag (docs/context/inkomen/regels.md; ADR-0047). Soort en bedrag volgen uit de
// beoordeling en de berekening. De consulent motiveert, kiest of de gemeente om het drempelbedrag weigert, en kan met een reden van het beleid afwijken.
// Elke keer opslaan is een nieuwe versie, en aanbieden geldt voor precies wat er dan wordt opgeslagen. Bedrag en motivering staan nooit in de audit (R-072).

/** Er mist iets voordat aanbieden kan: 422 met precies wat. */
export class InkomensbesluitOnvolledig extends InkomensinvoerGeweigerd {
  constructor(readonly ontbreekt: readonly Besluitdeel[]) {
    super('onvolledig');
    this.name = 'InkomensbesluitOnvolledig';
  }
}

export interface BesluitVoorDeConsulent extends Besluitkeuzes {
  readonly aanvraag: string;
  /** Het zaaknummer (R-051 van wmo-melding). */
  readonly zaaknummer: string;
  readonly stand: Besluitstand;
  /** 0 als er nog niets is opgeslagen. */
  readonly versie: number;
  /** ISO-tijdstip, of null. */
  readonly opgeslagenOp: string | null;
  readonly voorstel: Besluitvoorstel;
  /** Waar het voorstel op rust; het scherm stuurt dit terug bij het opslaan. */
  readonly rustOp: Onderbouwing;
  /** Na het opslaan veranderde er iets waar het concept op rust: sla het opnieuw op. */
  readonly veranderd: boolean;
  /** Het concept was aangeboden, maar daarna wijzigde de gemeente wie er ondertekent: bied het opnieuw aan. */
  readonly inrichtingVeranderd: boolean;
  /** Heeft de gemeente voor Inkomen een functie en een mandaatbesluit ingesteld? Zonder kan aanbieden niet. */
  readonly ingesteld: boolean;
  readonly ontbreekt: readonly Besluitdeel[];
  /**
   * Een afwijzing die rust op een feit dat de gemeente zelf vastlegde: de inwoner krijgt dan eerst gelegenheid te reageren (R-063; B-007 art. 4:7). Het
   * systeem houdt niets tegen; de consulent beoordeelt of het feit van de opgave van de inwoner afwijkt.
   */
  readonly eerstLatenReageren: boolean;
  /** De brief zoals ze met het opgeslagen concept wordt. */
  readonly tekst: Besluittekst | null;
}

/** Vaste velden: een test bewaakt dat er geen veld bij komt. */
export const BESLUIT_VOORBEREIDEN_VELDEN = [
  'aanvraag',
  'zaaknummer',
  'stand',
  'versie',
  'opgeslagenOp',
  'motivering',
  'weigertOmDrempel',
  'afwijking',
  'voorstel',
  'rustOp',
  'veranderd',
  'inrichtingVeranderd',
  'ingesteld',
  'ontbreekt',
  'eerstLatenReageren',
  'tekst',
] as const satisfies readonly (keyof BesluitVoorDeConsulent)[];

export interface OpTeSlaan {
  /** De versie die het scherm toonde, 0 als er nog geen was. */
  readonly gezien: number;
  /** Waar het voorstel op het scherm op rustte: niemand biedt iets anders aan dan hij zag. */
  readonly rustOp: Onderbouwing;
  readonly keuzes: Besluitkeuzes;
  /** Meteen ter vaststelling aanbieden. */
  readonly aanbieden: boolean;
}

export class BijstandsbesluitVoorbereiden {
  constructor(
    private readonly transacties: Inkomenswerktransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  inzien(consulent: Inkomensmedewerker, id: string): Promise<BesluitVoorDeConsulent> {
    return leesBijEigenAanvraag(this.transacties, consulent, id, async (opslag, aanvraag) => {
      const gelezen = await this.#lees(opslag, consulent.gemeente, aanvraag);
      await opslag.schrijfAudit(auditregelVanMedewerker(consulent, 'raadplegen', id, BEOORDELEN, BESLUIT));
      return gelezen;
    });
  }

  slaOp(consulent: Inkomensmedewerker, id: string, nieuw: OpTeSlaan): Promise<BesluitVoorDeConsulent> {
    const handeling = nieuw.aanbieden ? 'aanbieden' : 'opslaan';
    const regel = (wat: string, object = id): AuditRegel =>
      auditregelVanMedewerker(consulent, wat, object, BEOORDELEN, BESLUIT);
    return werkOnderLock(
      this.transacties,
      consulent,
      regel,
      handeling,
      (opslag) => vergrendelOpgepakte(opslag, consulent, id),
      async (opslag, aanvraag) => {
        const nu = await leesBesluit(opslag, aanvraag, this.#vandaag());
        const { voorstel, rustOp, ondertekening } = nu;
        const weigering = waaromNiet(nu, nieuw);
        if (weigering !== null) return { weigering };
        if (voorstel.soort === 'geen') return { weigering: new InkomensstandPastNiet(voorstel.reden) };
        const versie = nieuw.gezien + 1;
        const vastgelegd = {
          aanvraag: id,
          volgnummer: EERSTE_BESLUIT,
          versie,
          actor: consulent.id,
          tijdstip: this.nu(),
        };
        await opslag.voegBesluitconceptToe({
          ...vastgelegd,
          kern: kernVan(voorstel, nieuw.keuzes),
          keuzes: nieuw.keuzes,
          rustOp,
        });
        if (nieuw.aanbieden) await opslag.voegInkomensaanbiedingToe({ ...vastgelegd, ondertekening });
        await opslag.schrijfAudit(regel(handeling, `${id}/${EERSTE_BESLUIT}`));
        return { klaar: await this.#lees(opslag, consulent.gemeente, aanvraag) };
      },
    );
  }

  async #lees(
    opslag: Inkomenswerkopslag,
    gemeente: GemeenteId,
    aanvraag: EigenAanvraag,
  ): Promise<BesluitVoorDeConsulent> {
    const overzicht = await leesBesluit(opslag, aanvraag, this.#vandaag());
    const { concept, voorstel } = overzicht;
    const keuzes = concept?.keuzes ?? GEEN_KEUZES;
    return {
      aanvraag: aanvraag.id,
      zaaknummer: aanvraag.zaaknummer,
      stand: overzicht.stand,
      versie: concept?.versie ?? 0,
      opgeslagenOp: concept?.tijdstip ?? null,
      ...keuzes,
      voorstel,
      rustOp: overzicht.rustOp,
      veranderd: overzicht.veranderd,
      inrichtingVeranderd: overzicht.inrichtingVeranderd,
      ingesteld: isIngesteld(overzicht.ondertekening),
      ontbreekt: ontbreektInBesluit(voorstel, keuzes),
      eerstLatenReageren: voorstel.soort === 'afwijzing' && (await rustOpEigenFeit(opslag, aanvraag, this.#vandaag())),
      tekst: tekstVan(overzicht, aanvraag, gemeente),
    };
  }

  #vandaag(): Kalenderdatum {
    return dagInNederland(this.nu());
  }
}

/** Waarom er nu niets wordt opgeslagen, of null. */
function waaromNiet(nu: Besluitoverzicht, nieuw: OpTeSlaan): Error | null {
  if (nu.buitenDeRoute) return new InkomensstandPastNiet('buiten de route');
  if ((nu.concept?.versie ?? 0) !== nieuw.gezien) return new InkomensstandPastNiet('besluit veranderd');
  if (nu.voorstel.soort === 'geen') return new InkomensstandPastNiet(nu.voorstel.reden);
  if (!isZelfdeOnderbouwing(nu.rustOp, nieuw.rustOp)) return new InkomensstandPastNiet('onderbouwing veranderd');
  const fout = besluitfout(nu.voorstel, nieuw.keuzes);
  if (fout !== null) return new InkomensinvoerGeweigerd(fout);
  if (!nieuw.aanbieden) return null;
  const ontbreekt = ontbreektInBesluit(nu.voorstel, nieuw.keuzes);
  if (ontbreekt.length > 0) return new InkomensbesluitOnvolledig(ontbreekt);
  return isIngesteld(nu.ondertekening) ? null : new InkomensinvoerGeweigerd('gemeente niet ingesteld');
}

/** Legde de gemeente het inkomen of het vermogen waar het besluit op rust zelf vast? */
async function rustOpEigenFeit(
  opslag: Inkomenswerkopslag,
  aanvraag: EigenAanvraag,
  vandaag: Kalenderdatum,
): Promise<boolean> {
  const feiten = await opslag.feiten(aanvraag.id);
  const { inkomen, vermogen } = feitenVoorDeBeoordeling(feiten, aanvraag.datumVanOntvangst, vandaag);
  return feiten.some(
    (f) =>
      f.herkomst === 'medewerker' && (f.volgnummer === inkomen?.volgnummer || f.volgnummer === vermogen?.volgnummer),
  );
}
