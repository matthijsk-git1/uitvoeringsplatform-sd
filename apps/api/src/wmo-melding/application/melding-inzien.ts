import type { Doel } from '../../autorisatie/domain/doel.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import { kalenderdatum, type Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { type VorigeConsulent, vorigeConsulent } from '../domain/herverdelen.js';
import { type Taak, taakVan, zonderVervallenOverdracht } from '../domain/taak.js';
import { CLIËNT_VELDEN, type CliëntVanDeZaak, cliëntOmTeTonen } from './client-van-de-zaak.js';
import { isVerouderd, type OnderzoekUitgevoerd, onderzoekUitgevoerd } from '../domain/verslag.js';
import {
  type AuditSchrijver,
  EINDE_VELDEN,
  type EindeZonderBesluit,
  type MeldingenLezer,
  type MeldingInhoud,
  type MeldingInhoudLezer,
  type Medewerker,
  magBehandelen,
} from './poorten.js';
import {
  eindeOnderzoekstermijn,
  regelVoor,
  WERKVOORRAAD_VELDEN,
  type WerkvoorraadRegel,
} from './werkvoorraad-regel.js';

/**
 * Bestaat niet in de eigen gemeente, is niet aan jou toegewezen, of je hebt de rol niet: hetzelfde
 * antwoord (ADR-0015, ADR-0020).
 */
export class MeldingNietGevonden extends Error {
  constructor() {
    super('Melding niet gevonden');
    this.name = 'MeldingNietGevonden';
  }
}

const DOEL: Doel = 'onderzoek';

interface Documentmoment {
  readonly dag: Kalenderdatum;
  readonly soort: 'toegevoegd' | 'vrijgegeven';
}

interface Verslagmoment {
  readonly dag: Kalenderdatum;
  readonly soort: 'reactie' | 'correctieverzoek' | 'afhandeling';
}

function verslagmomenten({ reactietijden, correctietijden }: MeldingInhoud, peildatum: Kalenderdatum): Verslagmoment[] {
  // R-015: een nieuwere reactie na de peildag mag de toen geldende reactie niet verdringen.
  const laatste = new Map<number, Kalenderdatum>();
  for (const { versie, tijdstip } of reactietijden) {
    const dag = dagInNederland(tijdstip);
    const vorige = laatste.get(versie);
    if (dag <= peildatum && (vorige === undefined || dag > vorige)) laatste.set(versie, dag);
  }
  const momenten: Verslagmoment[] = [];
  for (const dag of laatste.values()) momenten.push({ dag, soort: 'reactie' });
  for (const { ingediendOp, afgehandeldOp } of correctietijden) {
    const dag = dagInNederland(ingediendOp);
    if (dag > peildatum) continue;
    momenten.push({ dag, soort: 'correctieverzoek' });
    if (afgehandeldOp !== null) {
      const afhandeling = dagInNederland(afgehandeldOp);
      if (afhandeling <= peildatum) momenten.push({ dag: afhandeling, soort: 'afhandeling' });
    }
  }
  return momenten.sort((a, b) => a.dag.localeCompare(b.dag) || a.soort.localeCompare(b.soort));
}

// Sorteer los van de opslagvolgorde zodat toevoeging en vrijgave niet per document gekoppeld blijven.
function documentmomenten(tijden: MeldingInhoud['documenttijden'], peildatum: Kalenderdatum): Documentmoment[] {
  const momenten: Documentmoment[] = [];
  for (const { toegevoegdOp, vrijgegevenOp } of tijden) {
    const dag = dagInNederland(toegevoegdOp);
    if (dag > peildatum) continue;
    momenten.push({ dag, soort: 'toegevoegd' });
    if (vrijgegevenOp !== null) {
      const vrijgave = dagInNederland(vrijgegevenOp);
      if (vrijgave <= peildatum) momenten.push({ dag: vrijgave, soort: 'vrijgegeven' });
    }
  }
  return momenten.sort((a, b) => a.dag.localeCompare(b.dag) || a.soort.localeCompare(b.soort));
}

/**
 * Een melding zoals de consulent hem inziet en het gesprek voorbereidt (GC-052, D-R01): de regel uit de
 * werkvoorraad, met de hulpvraag, of het onderzoek is uitgevoerd (R-013) en de taken met hun afgeleide
 * eigenaar (ADR-0029). Niets van andere meldingen.
 */
export interface MeldingDetail extends WerkvoorraadRegel {
  /** Van wie de zaak is (R-052): alleen hier, niet in de werkvoorraad. */
  readonly cliënt: CliëntVanDeZaak;
  readonly hulpvraag: string | null;
  /** Het einde van de onderzoekstermijn (R-001), ook als de beslistermijn loopt (R-027); null zonder feestdagentabel. */
  readonly eindeOnderzoekstermijn: Kalenderdatum | null;
  /** De ontvangstdag (R-025), alleen vanaf de aanvraagdatum (R-027). */
  readonly aanvraagdatum: Kalenderdatum | null;
  readonly documentmomenten: readonly Documentmoment[];
  readonly verslagmomenten: readonly Verslagmoment[];
  readonly onderzoek: OnderzoekUitgevoerd;
  /** Van wie de melding kwam (R-010, AUD-067), of null als er nog niemand was. */
  readonly vorigeConsulent: VorigeConsulent | null;
  readonly taken: readonly Taak[];
  /** Doorgestuurd of gesloten zonder besluit (R-091 en R-092 van wmo-aanvraag), of null. */
  readonly einde: EindeZonderBesluit | null;
  /** [P] Is het verslag op de dag van de aanvraag ouder dan een half jaar (R-092)? Dan gaat de consulent na of het nog klopt. */
  readonly verslagVerouderd: boolean;
}

/**
 * Vaste velden van het detail, ook genest (ADR-0024 P6, aanvulling 2026-12-03): de regel uit de werkvoorraad plus de cliënt, de
 * hulpvraag, de aanvraagdatum, de document- en verslagmomenten, het onderzoek en de taken. Een test bewaakt dat er geen veld bij komt.
 */
export const MELDING_DETAIL_VELDEN = {
  melding: [
    ...WERKVOORRAAD_VELDEN,
    'cliënt',
    'hulpvraag',
    'eindeOnderzoekstermijn',
    'aanvraagdatum',
    'documentmomenten',
    'verslagmomenten',
    'onderzoek',
    'vorigeConsulent',
    'taken',
    'einde',
    'verslagVerouderd',
  ],
  einde: EINDE_VELDEN,
  cliënt: CLIËNT_VELDEN,
  documentmoment: ['dag', 'soort'],
  verslagmoment: ['dag', 'soort'],
  onderzoek: ['uitgevoerdOp', 'dag', 'binnenTermijn'],
  vorigeConsulent: ['naam'],
  taak: ['id', 'soort', 'correctieverzoek', 'retourbericht', 'status', 'eigenaar'],
} as const satisfies {
  readonly melding: readonly (keyof MeldingDetail)[];
  readonly cliënt: readonly (keyof CliëntVanDeZaak)[];
  readonly documentmoment: readonly (keyof Documentmoment)[];
  readonly verslagmoment: readonly (keyof Verslagmoment)[];
  readonly onderzoek: readonly (keyof OnderzoekUitgevoerd)[];
  readonly vorigeConsulent: readonly (keyof VorigeConsulent)[];
  readonly taak: readonly (keyof Taak)[];
  readonly einde: readonly (keyof EindeZonderBesluit)[];
};

/** Eén melding inzien: alleen met de rol consulent en als die melding aan jou is toegewezen. Elke poging wordt geaudit. */
export class MeldingInzien {
  constructor(
    private readonly lezer: MeldingenLezer,
    private readonly audit: AuditSchrijver,
    private readonly vandaag: () => Kalenderdatum,
    /** De inhoud; alleen gelezen als de toegang klopt. */
    private readonly inhoud: MeldingInhoudLezer,
  ) {}

  async inzien(medewerker: Medewerker, id: string, peildatum: Kalenderdatum = this.vandaag()): Promise<MeldingDetail> {
    const melding = await this.lezer.haal(medewerker.gemeente, id);
    const toegestaan = magBehandelen(medewerker, melding, DOEL);

    await this.audit.schrijf(medewerker.gemeente, {
      actor: medewerker.id,
      actortype: 'medewerker',
      handeling: toegestaan ? 'raadplegen' : 'raadplegen geweigerd',
      objecttype: 'melding',
      objectId: id,
      doel: DOEL,
    });

    if (!toegestaan) throw new MeldingNietGevonden();
    const regel = regelVoor(melding, peildatum, await this.lezer.signaalgrenzen(medewerker.gemeente));
    const eindeOnderzoek = eindeOnderzoekstermijn(regel.meldingsdatum);
    const inhoud = await this.inhoud.inhoud(medewerker.gemeente, id);
    const { hulpvraag, eersteVerstrekking, taken, documenttijden } = inhoud;
    return {
      id: regel.id,
      zaaknummer: regel.zaaknummer,
      meldingsdatum: regel.meldingsdatum,
      status: regel.status,
      termijn: regel.termijn,
      einddatum: regel.einddatum,
      termijnstatus: regel.termijnstatus,
      resterendeDagen: regel.resterendeDagen,
      uitleg: regel.uitleg,
      cliënt: cliëntOmTeTonen(inhoud.cliënt),
      hulpvraag,
      // Het onderzoek toetst op de onderzoekstermijn, ook als intussen de beslistermijn loopt (R-027): een
      // overschreden onderzoekstermijn blijft zo zichtbaar in de zaak.
      eindeOnderzoekstermijn: eindeOnderzoek,
      // R-027 kiest ook bij een onbekende einddatum de beslistermijn vanaf de ontvangstdag.
      aanvraagdatum:
        regel.termijn === 'beslistermijn' && melding.aanvraagdatum != null
          ? kalenderdatum(melding.aanvraagdatum)
          : null,
      documentmomenten: documentmomenten(documenttijden, peildatum),
      verslagmomenten: verslagmomenten(inhoud, peildatum),
      onderzoek: onderzoekUitgevoerd(eersteVerstrekking, eindeOnderzoek),
      vorigeConsulent: vorigeConsulent(inhoud.toewijzingen, melding.toegewezenAan),
      taken: zonderVervallenOverdracht(taken).map((t) => taakVan(t, melding.toegewezenAan)),
      einde: inhoud.einde ?? null,
      verslagVerouderd:
        inhoud.laatsteVerstrekking != null &&
        melding.aanvraagdatum != null &&
        isVerouderd(dagInNederland(inhoud.laatsteVerstrekking), kalenderdatum(melding.aanvraagdatum)),
    };
  }
}
