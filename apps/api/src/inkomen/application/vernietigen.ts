import {
  opVolgorde,
  type Rondeopties,
  type Rondeverslag,
  type Uitkomst,
  vernietigronde,
} from '../../archief/application/vernietigronde.js';
import {
  HANDELING_BIJ_WEIGERING,
  type Vernietigingsverklaring,
  verklaringVoor,
} from '../../archief/domain/vernietigen.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import { bewaringVanInkomensdossier, type Inkomenscategorie } from '../domain/bewaring.js';
import { besluitOverDossier, type GeslotenDossier } from '../domain/vernietigen.js';
import type { Inkomensoordeel } from '../domain/vernietigingslijst.js';
import type { GeslotenZaak } from './vernietigingslijstopslag.js';

// R-073 Dossiers bijzondere bijstand vernietigen (docs/context/inkomen/regels.md; ADR-0041 en ADR-0050, aanvulling 2026-12-27; V-I32). Het deel van het
// beheercommando voor Inkomen, in dezelfde ronde als de Wmo (`archief/application/vernietigronde.ts`). Per dossier één transactie: eerst de locks, dan opnieuw de
// toets op de klok van nu, dan de verklaring, het verwijderen en de auditregel. Zonder `voerUit` verandert er niets, behalve een auditregel `raadplegen`.

/** Alles in één transactie in de database van één gemeente, als de rol `vernietiger_<gemeente>`. Geen naam, bedrag, rekeningnummer of tekst. */
export interface InkomensVernietigopslag {
  bewaarcategorieen(): Promise<readonly Inkomenscategorie[]>;
  /** Elk gesloten dossier, van elk team. */
  geslotenZaken(): Promise<readonly GeslotenZaak[]>;
  geslotenZaak(aanvraag: string): Promise<GeslotenZaak | undefined>;
  vernietigingsoordelen(aanvragen: readonly string[]): Promise<ReadonlyMap<string, readonly Inkomensoordeel[]>>;
  /** De dossiers zonder verklaring waarvan het laatste oordeel een akkoord is. */
  dossiersMetAkkoord(): Promise<readonly string[]>;
  /** De lock op de aanvraag en daarna op elke betaling ervan, tot het einde van de transactie. Geeft het team, of undefined als het dossier er niet (meer) is. */
  vergrendelDossier(aanvraag: string): Promise<{ readonly team: string } | undefined>;
  heeftTeamleider(team: string): Promise<boolean>;
  /** Wie dit oordeel gaf en wanneer: de verklaring noemt het. */
  akkoordgever(volgnummer: number): Promise<{ readonly door: string; readonly tijdstip: string }>;
  objectsleutels(aanvraag: string): Promise<readonly string[]>;
  /** De laatste migratie: de versie van het systeem in de verklaring. */
  stand(): Promise<string>;
  legVerklaringVast(verklaring: Vernietigingsverklaring, objectsleutels: readonly string[]): Promise<void>;
  /** Alles van het dossier, en de inwoner als geen domein hem daarna nog kent. Alleen na de verklaring. */
  verwijderDossier(aanvraag: string): Promise<{ readonly personen: number }>;
  /** De actor is de databaserol; die vult de adapter in. */
  schrijfAudit(regel: {
    readonly handeling: string;
    readonly actortype: 'beheer';
    readonly objecttype: 'inkomensaanvraag';
    readonly objectId: string;
    readonly doel: Doel;
  }): Promise<void>;
}

export interface InkomensVernietigtransacties {
  /** Een lock_timeout wordt `MeldingBezet` (ADR-0033, aanvulling 2026-11-14). */
  binnen<T>(gemeente: GemeenteId, werk: (opslag: InkomensVernietigopslag) => Promise<T>): Promise<T>;
}

const auditregel = (handeling: string, objectId: string) =>
  ({
    handeling,
    actortype: 'beheer',
    objecttype: 'inkomensaanvraag',
    objectId,
    doel: 'bewaartermijn inkomen bewaken',
  }) as const;

const alsDossier = (zaak: GeslotenZaak, categorieen: readonly Inkomenscategorie[]): GeslotenDossier => ({
  bewaring: bewaringVanInkomensdossier({ ...zaak, geslotenOp: dagInNederland(zaak.geslotenOp) }, categorieen),
  geslotenOp: zaak.geslotenOp,
});

export class InkomensdossiersVernietigen {
  constructor(
    private readonly transacties: InkomensVernietigtransacties,
    /** De klok van nu, als ISO-tijdstip. Er is geen peildatum: vernietigen gaat altijd over vandaag. */
    private readonly nu: () => string,
    private readonly systeem: string,
  ) {}

  ronde(gemeente: GemeenteId, opties: Rondeopties): Promise<Rondeverslag> {
    return vernietigronde(gemeente, opties, {
      aanDeBeurt: () => this.#aanDeBeurt(gemeente),
      behandel: (id) => this.transacties.binnen(gemeente, (opslag) => this.#behandel(opslag, id, opties.voerUit)),
      meldBezet: (id) =>
        this.transacties.binnen(gemeente, (opslag) => opslag.schrijfAudit(auditregel('vernietigen bezet', id))),
    });
  }

  /** Alleen nummers en dagen: hier is nog niets bekeken. De auditregel volgt per dossier, in `#behandel`. */
  #aanDeBeurt(gemeente: GemeenteId): Promise<string[]> {
    const vandaag = dagInNederland(this.nu());
    return this.transacties.binnen(gemeente, async (opslag) => {
      const zaken = await opslag.geslotenZaken();
      const categorieen = await opslag.bewaarcategorieen();
      const oordelen = await opslag.vernietigingsoordelen(zaken.map((z) => z.id));
      const opDeLijst = zaken.filter(
        (z) =>
          besluitOverDossier(alsDossier(z, categorieen), oordelen.get(z.id) ?? [], vandaag).besluit !== 'overslaan',
      );
      return opVolgorde(
        await opslag.dossiersMetAkkoord(),
        opDeLijst.map((z) => z.id),
      );
    });
  }

  async #behandel(opslag: InkomensVernietigopslag, id: string, voerUit: boolean): Promise<Uitkomst> {
    const vastgehouden = await opslag.vergrendelDossier(id);
    // Een andere run was eerder, of het nummer is van een ander domein: niets te doen.
    if (vastgehouden === undefined) return { soort: 'overgeslagen' };

    const nu = this.nu();
    const zaak = await opslag.geslotenZaak(id);
    const oordelen = (await opslag.vernietigingsoordelen([id])).get(id) ?? [];
    const dossier = zaak === undefined ? null : alsDossier(zaak, await opslag.bewaarcategorieen());
    const besluit = besluitOverDossier(dossier, oordelen, dagInNederland(nu));
    if (besluit.besluit === 'overslaan') return { soort: 'overgeslagen' };

    if (besluit.besluit === 'weigeren') {
      const { reden } = besluit;
      await opslag.schrijfAudit(auditregel(voerUit ? HANDELING_BIJ_WEIGERING : 'raadplegen', id));
      const zonderTeamleider = reden === 'geen akkoord' && !(await opslag.heeftTeamleider(vastgehouden.team));
      return { soort: 'geweigerd', reden, zonderTeamleider };
    }

    const sleutels = await opslag.objectsleutels(id);
    const documenten = sleutels.length;
    if (!voerUit) {
      await opslag.schrijfAudit(auditregel('raadplegen', id));
      return { soort: 'vernietigd', documenten, personen: 0 };
    }
    const { bewaring, akkoord } = besluit;
    const { termijn } = bewaring;
    const { door: akkoordDoor, tijdstip: akkoordOp } = await opslag.akkoordgever(akkoord.volgnummer);
    await opslag.legVerklaringVast(
      verklaringVoor({
        zaak: id,
        domein: 'inkomen',
        bewaring: {
          ...bewaring,
          bewaartermijnJaren: 'jaren' in termijn ? termijn.jaren : null,
          bewaartermijnWeken: 'weken' in termijn ? termijn.weken : null,
          laatsteWijziging: dagInNederland(akkoord.geslotenOp),
        },
        akkoordDoor,
        akkoordOp,
        vernietigdOp: nu,
        systeem: this.systeem,
        versie: await opslag.stand(),
        aantalDocumenten: documenten,
      }),
      sleutels,
    );
    const { personen } = await opslag.verwijderDossier(id);
    await opslag.schrijfAudit(auditregel('vernietigen', id));
    return { soort: 'vernietigd', documenten, personen };
  }
}
