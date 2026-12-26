import type { Documentinhoud, Inhoudsopslag } from '../../documentinhoud/application/inhoudsopslag.js';
import type { Mediatype } from '../../documentinhoud/domain/inhoud.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import { type Kalenderdatum, kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { leeftijdOp } from '../../kalender/domain/leeftijd.js';
import { naamVan } from '../../personen/domain/naam.js';
import { type Antwoorden, antwoordenUit } from '../domain/aanvraagformulier.js';
import { bepaalBeslistermijn } from '../domain/beslistermijn.js';
import type { Inkomensdocumentsoort } from '../domain/document.js';
import { feitenVoorDeBeoordeling, type Inkomensfeit } from '../domain/inkomensfeit.js';
import { buitenDeRouteNu, type RedenBuitenDeRoute } from '../domain/route.js';
import { type Inkomensstand, opBeslisdatum, standVan } from '../domain/toewijzen.js';
import { InkomensaanvraagNietGevonden } from './aanvrager.js';
import { BEOORDELEN, CONSULENT, eigenAanvraag, leesBijEigenAanvraag, werkOnderLock } from './eigen-aanvraag.js';
import { auditregelVanMedewerker, GeenInkomensrol, heeftDoel, type Inkomensmedewerker } from './inkomensmedewerker.js';
import type { AanvraagMetToewijzing, Inkomenswerktransacties } from './inkomenswerkopslag.js';

// R-062, R-063 en R-072 Behandelen (docs/context/inkomen/regels.md): de inkomensconsulent ziet en behandelt alleen de aanvragen die nu aan hem zijn
// toegewezen. Rol, doel en toewijzing samen, bij elk verzoek opnieuw en in dezelfde transactie als het werk. Elke weigering op een nummer is "bestaat
// niet", met één auditregel: ook voor een medewerker met alleen een rol van de Wmo of Jeugd (V-I14).

export interface BijstandswerkRegel {
  readonly id: string;
  /** Het zaaknummer (R-051 van wmo-melding). */
  readonly zaaknummer: string;
  readonly datumVanOntvangst: Kalenderdatum;
  readonly beslissing: { readonly einddatum: Kalenderdatum; readonly uitleg: string };
  readonly stand: Inkomensstand;
  /** Waarom de consulent deze aanvraag buiten het systeem behandelt (R-062); leeg als ze in de route past. */
  readonly buitenDeRoute: readonly RedenBuitenDeRoute[];
}

export interface DocumentBijDeAanvraag {
  readonly id: string;
  readonly soort: Inkomensdocumentsoort;
  readonly mediatype: Mediatype;
  readonly grootte: number;
  /** ISO-tijdstip. */
  readonly toegevoegdOp: string;
}

export interface BijstandszaakVoorDeConsulent extends BijstandswerkRegel {
  readonly inwoner: {
    readonly naam: string;
    /** Op de dag van aanvraag, want die dag telt (R-062); null als de geboortedatum er niet is. */
    readonly leeftijd: number | null;
  };
  /** Wat de inwoner zelf invulde. Het rekeningnummer staat er niet bij: dat is pas nodig bij het betalen (B-020 art. 5 lid 1 onder c). */
  readonly antwoorden: Antwoorden;
  /** Stemde de inwoner in met berichten via het portaal (B-007 art. 2:8)? */
  readonly instemmingPortaal: boolean;
  readonly documenten: readonly DocumentBijDeAanvraag[];
}

/** Vaste velden: een test bewaakt dat er geen veld bij komt. Nooit een BSN of een rekeningnummer. */
export const BIJSTANDSWERK_VELDEN = [
  'id',
  'zaaknummer',
  'datumVanOntvangst',
  'beslissing',
  'stand',
  'buitenDeRoute',
] as const satisfies readonly (keyof BijstandswerkRegel)[];
export const BIJSTANDSZAAK_VELDEN = [
  ...BIJSTANDSWERK_VELDEN,
  'inwoner',
  'antwoorden',
  'instemmingPortaal',
  'documenten',
] as const satisfies readonly (keyof BijstandszaakVoorDeConsulent)[];

function regelVan(
  aanvraag: AanvraagMetToewijzing,
  feiten: readonly Inkomensfeit[],
  vandaag: Kalenderdatum,
): BijstandswerkRegel {
  const { leefvorm } = feitenVoorDeBeoordeling(feiten, aanvraag.datumVanOntvangst, vandaag);
  const { einddatum, uitleg } = bepaalBeslistermijn(aanvraag.datumVanOntvangst);
  return {
    id: aanvraag.id,
    zaaknummer: aanvraag.zaaknummer,
    datumVanOntvangst: aanvraag.datumVanOntvangst,
    beslissing: { einddatum, uitleg },
    stand: standVan(aanvraag.toewijzing),
    buitenDeRoute: buitenDeRouteNu(aanvraag.buitenDeRoute, leefvorm?.leefvorm ?? null),
  };
}

export class BijstandBehandelen {
  constructor(
    private readonly transacties: Inkomenswerktransacties,
    private readonly inhoudsopslag: Pick<Inhoudsopslag, 'haal'>,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  /** De eigen aanvragen, wat het eerst besloten moet zijn bovenaan; een auditregel per aanvraag. */
  async werkvoorraad(consulent: Inkomensmedewerker): Promise<BijstandswerkRegel[]> {
    if (!heeftDoel(consulent, CONSULENT, BEOORDELEN)) throw new GeenInkomensrol();
    return this.transacties.binnen(consulent.gemeente, async (opslag) => {
      const regels: BijstandswerkRegel[] = [];
      for (const aanvraag of await opslag.aanvragenBij(consulent.id)) {
        regels.push(regelVan(aanvraag, await opslag.feiten(aanvraag.id), dagInNederland(this.nu())));
      }
      regels.sort(opBeslisdatum);
      for (const { id } of regels) {
        await opslag.schrijfAudit(auditregelVanMedewerker(consulent, 'raadplegen', id, BEOORDELEN));
      }
      return regels;
    });
  }

  /** Eén aanvraag met de inhoud. Openen is geen oppakken. */
  inzien(consulent: Inkomensmedewerker, id: string): Promise<BijstandszaakVoorDeConsulent> {
    return leesBijEigenAanvraag(this.transacties, consulent, id, async (opslag, aanvraag) => {
      const inwoner = await opslag.wieIs(aanvraag.persoon);
      const geboren = inwoner?.geboortedatum;
      const documenten = await opslag.documenten(id);
      const feiten = await opslag.feiten(id);
      const zaak: BijstandszaakVoorDeConsulent = {
        ...regelVan(aanvraag, feiten, dagInNederland(this.nu())),
        inwoner: {
          naam: naamVan(inwoner),
          leeftijd: geboren ? leeftijdOp(kalenderdatum(geboren), aanvraag.datumVanOntvangst) : null,
        },
        antwoorden: antwoordenUit(feiten),
        instemmingPortaal: aanvraag.instemmingPortaalOp !== null,
        documenten: documenten.map((d) => ({
          id: d.id,
          soort: d.soort,
          mediatype: d.mediatype,
          grootte: d.grootte,
          toegevoegdOp: d.toegevoegdOp,
        })),
      };
      await opslag.schrijfAudit(auditregelVanMedewerker(consulent, 'raadplegen', id, BEOORDELEN));
      return zaak;
    });
  }

  /** De inhoud van een document. Eerst de inhoud, dan de auditregel: er staat geen raadpleging in de audit als er niets is geleverd. */
  haalDocument(consulent: Inkomensmedewerker, id: string, document: string): Promise<Documentinhoud> {
    return leesBijEigenAanvraag(this.transacties, consulent, id, async (opslag) => {
      const gevonden = (await opslag.documenten(id)).find((d) => d.id === document);
      if (gevonden === undefined) return undefined;
      const inhoud = await this.inhoudsopslag.haal(consulent.gemeente, {
        sleutel: gevonden.objectsleutel,
        versie: gevonden.objectversie,
        sha256: gevonden.sha256,
      });
      await opslag.schrijfAudit(
        auditregelVanMedewerker(consulent, 'raadplegen', document, BEOORDELEN, 'inkomensdocument'),
      );
      return { id: document, mediatype: gevonden.mediatype, inhoud };
    });
  }

  /** Bewust oppakken. Nog een keer verandert niets en geeft geen auditregel, zoals bij de Wmo (R-004, S4). */
  pakOp(consulent: Inkomensmedewerker, id: string): Promise<{ readonly id: string; readonly stand: Inkomensstand }> {
    const regel = (handeling: string) => auditregelVanMedewerker(consulent, handeling, id, BEOORDELEN);
    return werkOnderLock(
      this.transacties,
      consulent,
      regel,
      'oppakken',
      async (opslag) => {
        await opslag.vergrendelAanvraag(id);
        const aanvraag = await eigenAanvraag(opslag, consulent, id);
        return aanvraag === undefined ? { weigering: new InkomensaanvraagNietGevonden() } : { klaar: aanvraag };
      },
      async (opslag, { toewijzing }) => {
        if (!toewijzing.opgepakt) {
          await opslag.voegOppakkingToe(id, toewijzing.nummer, this.nu());
          await opslag.schrijfAudit(regel('oppakken'));
        }
        return { klaar: { id, stand: 'in behandeling' as const } };
      },
    );
  }
}
