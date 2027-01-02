import type { AuditRegel } from '../../audit/audittrail.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { NietBehandelen } from '../domain/aanvulling.js';
import type { BekendmakingVoorDeConsulent } from '../domain/bekendmaking.js';
import type { Centen } from '../domain/centen.js';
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
  type VastgesteldBesluit,
} from '../domain/inkomensbesluit.js';
import { InkomensinvoerGeweigerd, InkomensstandPastNiet } from './inkomensfouten.js';
import { vergrendelOpgepakte } from './bijstand-beoordelen.js';
import { BEOORDELEN, type EigenAanvraag, leesBijEigenAanvraag, werkOnderLock } from './eigen-aanvraag.js';
import {
  BESLUIT,
  type Besluitoverzicht,
  eerstLatenReageren,
  EERSTE_BESLUIT,
  isZelfdeOnderbouwing,
  leesBesluit,
  tekstVan,
} from './inkomensbesluitstukken.js';
import { auditregelVanMedewerker, type Inkomensmedewerker } from './inkomensmedewerker.js';
import type { Inkomenswerkopslag, Inkomenswerktransacties, Onderbouwing } from './inkomenswerkopslag.js';
import { bijstandszaakkopVan, type MetBijstandszaakkop } from './zaakkop.js';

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

export interface BesluitVoorDeConsulent extends Besluitkeuzes, MetBijstandszaakkop {
  readonly aanvraag: string;
  /** Het zaaknummer (R-051 van wmo-melding). */
  readonly zaaknummer: string;
  /** De naam van de inwoner, want de consulent drukt de brief af. */
  readonly aan: string;
  readonly stand: Besluitstand;
  /** 0 als er nog niets is opgeslagen. */
  readonly versie: number;
  /** ISO-tijdstip, of null. */
  readonly opgeslagenOp: string | null;
  readonly voorstel: Besluitvoorstel;
  /** Gevraagde stukken bleven uit: de consulent kan voorstellen de aanvraag niet te behandelen. Null als dat niet kan. */
  readonly kanNietBehandelen: NietBehandelen | null;
  /** Waar het voorstel op rust; het scherm stuurt dit terug bij het opslaan. */
  readonly rustOp: Onderbouwing;
  /** Na het opslaan veranderde er iets waar het concept op rust: sla het opnieuw op. */
  readonly veranderd: boolean;
  /** Dat komt door een ander besluit over deze inwoner: dit is er nu nog van de draagkracht over (V-I22). Anders null. */
  readonly draagkrachtNu: Centen | null;
  /** Het concept was aangeboden, maar daarna wijzigde de gemeente wie er ondertekent: bied het opnieuw aan. */
  readonly inrichtingVeranderd: boolean;
  /** Heeft de gemeente voor Inkomen een functie en een mandaatbesluit ingesteld? Zonder kan aanbieden niet. */
  readonly ingesteld: boolean;
  readonly ontbreekt: readonly Besluitdeel[];
  /** De inwoner krijgt misschien eerst gelegenheid te reageren (R-063); de consulent beoordeelt dat. */
  readonly eerstLatenReageren: boolean;
  /** De besluitvormer stuurde de laatste versie terug, en waarom. */
  readonly teruggestuurd: { readonly reden: string; readonly op: string } | null;
  /** De brief zoals ze met het opgeslagen concept wordt, of zoals ze is vastgesteld: dan met `kenmerk` en `dagtekening`. */
  readonly tekst: Besluittekst | VastgesteldBesluit | null;
  /** Null zolang het besluit de inwoner nog niet heeft bereikt; per post legt de consulent de dag van verzending vast. */
  readonly bekendmaking: BekendmakingVoorDeConsulent | null;
}

/** Vaste velden: een test bewaakt dat er geen veld bij komt. */
export const BESLUIT_VOORBEREIDEN_VELDEN = [
  'aanvraag',
  'zaaknummer',
  'aan',
  'stand',
  'versie',
  'opgeslagenOp',
  'motivering',
  'nietBehandelen',
  'weigertOmDrempel',
  'afwijking',
  'voorstel',
  'kanNietBehandelen',
  'rustOp',
  'veranderd',
  'draagkrachtNu',
  'inrichtingVeranderd',
  'ingesteld',
  'ontbreekt',
  'eerstLatenReageren',
  'teruggestuurd',
  'tekst',
  'bekendmaking',
  'zaakkop',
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
      const gelezen = await toonBesluit(opslag, consulent.gemeente, aanvraag, this.#vandaag());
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
        const kern = kernVan(nu, nieuw.keuzes);
        const weigering = waaromNiet(nu, nieuw);
        if (weigering !== null) return { weigering };
        if (kern === null) throw new Error(`Geen besluit bij het voorstel ${voorstel.soort}`);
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
          kern,
          keuzes: nieuw.keuzes,
          rustOp,
        });
        if (nieuw.aanbieden) await opslag.voegInkomensaanbiedingToe({ ...vastgelegd, ondertekening });
        await opslag.schrijfAudit(regel(handeling, `${id}/${EERSTE_BESLUIT}`));
        return { klaar: await toonBesluit(opslag, consulent.gemeente, aanvraag, this.#vandaag()) };
      },
    );
  }

  #vandaag(): Kalenderdatum {
    return dagInNederland(this.nu());
  }
}

/** Alles over het besluit, zonder auditregel: die schrijft wie het vraagt. */
export async function toonBesluit(
  opslag: Inkomenswerkopslag,
  gemeente: GemeenteId,
  aanvraag: EigenAanvraag,
  vandaag: Kalenderdatum,
): Promise<BesluitVoorDeConsulent> {
  const overzicht = await leesBesluit(opslag, aanvraag, vandaag);
  const zaakkop = await bijstandszaakkopVan(opslag, gemeente, aanvraag, vandaag);
  const { concept, voorstel, terugsturing } = overzicht;
  const keuzes = concept?.keuzes ?? GEEN_KEUZES;
  return {
    aanvraag: aanvraag.id,
    zaaknummer: aanvraag.zaaknummer,
    aan: zaakkop.inwoner.naam,
    stand: overzicht.stand,
    versie: concept?.versie ?? 0,
    opgeslagenOp: concept?.tijdstip ?? null,
    ...keuzes,
    voorstel,
    kanNietBehandelen: overzicht.kanNietBehandelen,
    rustOp: overzicht.rustOp,
    veranderd: overzicht.veranderd,
    draagkrachtNu: overzicht.draagkrachtNu,
    inrichtingVeranderd: overzicht.inrichtingVeranderd,
    ingesteld: isIngesteld(overzicht.ondertekening),
    ontbreekt: ontbreektInBesluit(voorstel, keuzes, overzicht.bekend),
    eerstLatenReageren: await eerstLatenReageren(opslag, aanvraag, overzicht, vandaag),
    teruggestuurd: terugsturing ? { reden: terugsturing.reden, op: terugsturing.tijdstip } : null,
    tekst: tekstVan(overzicht, aanvraag, gemeente),
    bekendmaking: overzicht.bekendmaking ?? null,
    zaakkop,
  };
}

/** Waarom er nu niets wordt opgeslagen, of null. */
function waaromNiet(nu: Besluitoverzicht, nieuw: OpTeSlaan): Error | null {
  if (nu.buitenDeRoute) return new InkomensstandPastNiet('buiten de route');
  if ((nu.concept?.versie ?? 0) !== nieuw.gezien) return new InkomensstandPastNiet('besluit veranderd');
  if (nu.voorstel.soort === 'geen' && !nieuw.keuzes.nietBehandelen) return new InkomensstandPastNiet(nu.voorstel.reden);
  if (!isZelfdeOnderbouwing(nu.rustOp, nieuw.rustOp)) return new InkomensstandPastNiet('onderbouwing veranderd');
  const fout = besluitfout(nu, nieuw.keuzes);
  if (fout !== null) return new InkomensinvoerGeweigerd(fout);
  if (!nieuw.aanbieden) return null;
  const ontbreekt = ontbreektInBesluit(nu.voorstel, nieuw.keuzes, nu.bekend);
  if (ontbreekt.length > 0) return new InkomensbesluitOnvolledig(ontbreekt);
  return isIngesteld(nu.ondertekening) ? null : new InkomensinvoerGeweigerd('gemeente niet ingesteld');
}
