import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { NaamVanDeel } from '../domain/beoordeling.js';
import {
  type Besluitdeel,
  type Besluitinhoud,
  type Besluitinvoer,
  type Besluitstand,
  type Jeugdbesluit,
  LEGE_BESLUITINHOUD,
  ontbreektInBesluit,
  toetsBesluitinvoer,
  type VasteTekst,
} from '../domain/besluit.js';
import { type AfTeSluitenTaak, AF_TE_SLUITEN_TAKEN } from '../domain/taken.js';
import { type RedenWoonplaats, woonplaatsHoudtTegen } from '../domain/woonplaats.js';
import { JEUGDBESLUIT, leesBesluit, vasteTekstVan } from './besluitstukken.js';
import {
  BEOORDELEN,
  eigenAanvraag,
  JeugdinvoerGeweigerd,
  JeugdstandPastNiet,
  werkAanEigenAanvraag,
} from './eigen-aanvraag.js';
import { auditregelVanMedewerker, JeugdaanvraagNietGevonden, type Jeugdmedewerker } from './jeugdmedewerker.js';
import type { Jeugdaanvraag } from './jeugdopslag.js';
import type { Jeugdwerkopslag, Jeugdwerktransacties } from './jeugdwerkopslag.js';
import { takenVan } from './jeugdzaken-behandelen.js';

// R-043 Het besluit voorbereiden en aanbieden, door de jeugdconsulent met de zaak (docs/context/jeugd/regels.md). Elke keer
// opslaan is een nieuwe versie. Aanbieden geldt voor precies die versie en voor de beoordeling van dat moment: verandert een
// van beide, dan staat het concept weer bij de consulent. De inhoud staat nooit in de audit.

/** Het besluit zoals de consulent het voorbereidt; versie 0 en lege delen als er nog niets is. */
export interface BesluitVoorDeConsulent extends Besluitinhoud {
  readonly aanvraag: string;
  readonly stand: Besluitstand;
  readonly versie: number;
  /** ISO-tijdstip, of null. */
  readonly opgeslagenOp: string | null;
  /** Waaruit de consulent kiest. */
  readonly aanbieders: readonly { readonly id: string; readonly naam: string }[];
  readonly vast: VasteTekst;
  /** Wat er nog moet voordat aanbieden kan. */
  readonly ontbreekt: readonly Besluitdeel[];
  readonly beoordelingOntbreekt: readonly NaamVanDeel[];
  /** Wat er over de woonplaats van het kind nog in de weg staat (R-047), of null. */
  readonly woonplaatsHoudtTegen: RedenWoonplaats | null;
  /** Zoals het is bekendgemaakt, of null. */
  readonly besluit: Jeugdbesluit | null;
}

export const BESLUIT_VOORBEREIDEN_VELDEN = [
  'aanvraag',
  'stand',
  'versie',
  'opgeslagenOp',
  'aanbieders',
  'aanbieder',
  'motivering',
  'ingangsdatum',
  'einddatum',
  'omvang',
  'vast',
  'ontbreekt',
  'beoordelingOntbreekt',
  'woonplaatsHoudtTegen',
  'besluit',
] as const satisfies readonly (keyof BesluitVoorDeConsulent)[];

async function voorDeConsulent(
  opslag: Jeugdwerkopslag,
  gemeente: GemeenteId,
  aanvraag: Pick<Jeugdaanvraag, 'id' | 'voorziening'>,
): Promise<BesluitVoorDeConsulent> {
  const { stukken, stand, beoordelingOntbreekt } = await leesBesluit(opslag, aanvraag.id);
  const inhoud = stukken.laatste?.inhoud ?? LEGE_BESLUITINHOUD;
  return {
    aanvraag: aanvraag.id,
    stand,
    versie: stukken.laatste?.versie ?? 0,
    opgeslagenOp: stukken.laatste?.tijdstip ?? null,
    ...inhoud,
    aanbieders: await opslag.aanbiedersVoor(aanvraag.voorziening),
    vast: await vasteTekstVan(opslag, gemeente),
    ontbreekt: ontbreektInBesluit(inhoud),
    beoordelingOntbreekt,
    woonplaatsHoudtTegen: woonplaatsHoudtTegen((await opslag.laatsteWoonplaats(aanvraag.id))?.uitkomst),
    besluit: stukken.bekendmaking?.besluit ?? null,
  };
}

/** Aanbieden kan pas als het concept en de beoordeling volledig zijn: 422 met precies wat ontbreekt (V-J12). */
export class JeugdbesluitOnvolledig extends JeugdinvoerGeweigerd {
  constructor(readonly ontbreekt: readonly (Besluitdeel | NaamVanDeel)[]) {
    super('onvolledig');
    this.name = 'JeugdbesluitOnvolledig';
  }
}

export class BesluitVoorbereiden {
  constructor(
    private readonly transacties: Jeugdwerktransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  async inzien(consulent: Jeugdmedewerker, id: string): Promise<BesluitVoorDeConsulent> {
    const gevonden = await this.transacties.binnen(consulent.gemeente, async (opslag) => {
      const aanvraag = await eigenAanvraag(opslag, consulent, id);
      const handeling = aanvraag === undefined ? 'raadplegen geweigerd' : 'raadplegen';
      await opslag.schrijfAudit(auditregelVanMedewerker(consulent, handeling, id, BEOORDELEN, JEUGDBESLUIT));
      return aanvraag && voorDeConsulent(opslag, consulent.gemeente, aanvraag);
    });
    if (gevonden === undefined) throw new JeugdaanvraagNietGevonden();
    return gevonden;
  }

  /** Een nieuwe versie; onvolledig mag. Was het concept aangeboden, dan staat het daarna weer bij de consulent. */
  slaOp(
    consulent: Jeugdmedewerker,
    id: string,
    /** De versie die de consulent zag; 0 als er nog geen was. */
    gezien: number,
    invoer: Besluitinvoer,
  ): Promise<BesluitVoorDeConsulent> {
    return werkAanEigenAanvraag(
      this.transacties,
      consulent,
      id,
      'opslaan',
      async (opslag, aanvraag) => {
        const { stukken, stand } = await leesBesluit(opslag, id);
        if (stand === 'bekendgemaakt') return { weigering: new JeugdstandPastNiet('al bekendgemaakt') };
        const aanbieders = await opslag.aanbiedersVoor(aanvraag.voorziening);
        const toets = toetsBesluitinvoer(
          invoer,
          aanbieders.map((a) => a.id),
        );
        if (!toets.geldig) return { weigering: new JeugdinvoerGeweigerd(toets.fout) };
        const laatste = stukken.laatste?.versie ?? 0;
        if (laatste !== gezien) return { weigering: new JeugdstandPastNiet('concept veranderd') };
        await opslag.voegBesluitconceptToe({
          aanvraag: id,
          versie: laatste + 1,
          inhoud: toets.inhoud,
          tijdstip: this.nu(),
          actor: consulent.id,
        });
        return { klaar: await voorDeConsulent(opslag, consulent.gemeente, aanvraag) };
      },
      JEUGDBESLUIT,
    );
  }

  /** Daarna ziet de jeugdbesluitvormer het, met de beoordeling zoals ze nu is. */
  biedAan(consulent: Jeugdmedewerker, id: string, gezien: number): Promise<BesluitVoorDeConsulent> {
    return werkAanEigenAanvraag(
      this.transacties,
      consulent,
      id,
      'aanbieden',
      async (opslag, aanvraag) => {
        const { stukken, stand, beoordeling, beoordelingOntbreekt } = await leesBesluit(opslag, id);
        if (stand === 'bekendgemaakt') return { weigering: new JeugdstandPastNiet('al bekendgemaakt') };
        const { laatste } = stukken;
        if ((laatste?.versie ?? 0) !== gezien) return { weigering: new JeugdstandPastNiet('concept veranderd') };
        if (stand === 'wacht op vaststellen') return { weigering: new JeugdstandPastNiet('al aangeboden') };
        const ontbreekt = [...beoordelingOntbreekt, ...ontbreektInBesluit(laatste?.inhoud ?? LEGE_BESLUITINHOUD)];
        if (laatste === undefined || beoordeling === undefined || ontbreekt.length > 0) {
          return { weigering: new JeugdbesluitOnvolledig(ontbreekt) };
        }
        const woonplaats = woonplaatsHoudtTegen((await opslag.laatsteWoonplaats(id))?.uitkomst);
        if (woonplaats !== null) return { weigering: new JeugdinvoerGeweigerd(woonplaats) };
        await opslag.voegAanbiedingToe({
          aanvraag: id,
          concept: laatste.versie,
          beoordeling: beoordeling.versie,
          tijdstip: this.nu(),
          actor: consulent.id,
        });
        return { klaar: await voorDeConsulent(opslag, consulent.gemeente, aanvraag) };
      },
      JEUGDBESLUIT,
    );
  }

  /** Een taak die een oordeel vraagt, sluit de consulent zelf af (R-039, R-043). */
  sluitTaakAf(
    consulent: Jeugdmedewerker,
    id: string,
    welke: string,
  ): Promise<{ readonly id: string; readonly taak: AfTeSluitenTaak }> {
    return werkAanEigenAanvraag(this.transacties, consulent, id, 'taak afhandelen', async (opslag, aanvraag) => {
      const taak = AF_TE_SLUITEN_TAKEN.find((t) => t === welke);
      if (taak === undefined) return { weigering: new JeugdinvoerGeweigerd('onbekende taak') };
      const tijdstip = this.nu();
      if (!(await takenVan(opslag, aanvraag, tijdstip)).includes(taak)) {
        return { weigering: new JeugdstandPastNiet('taak staat niet open') };
      }
      await opslag.voegTaakafsluitingToe({ aanvraag: id, taak, tijdstip, actor: consulent.id });
      return { klaar: { id, taak } };
    });
  }
}
