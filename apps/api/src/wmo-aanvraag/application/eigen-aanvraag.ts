import { actorVanInwoner } from '../../personen/application/actor-van-inwoner.js';
import type { PortaalLezer } from '../../wmo-melding/application/eigen-zaak-inzien.js';
import type { Inwoner } from '../../personen/application/inwoner.js';
import { EINDE_VELDEN, type EindeZonderBesluit } from '../../wmo-melding/application/poorten.js';
import { MeldingNietGevonden } from '../../wmo-melding/application/melding-inzien.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import { stilstandVan } from '../../afwijzen/domain/aanvulling.js';
import { binnenDeTabel } from '../../kalender/domain/feestdagen.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import { toetsDoel } from '../../autorisatie/domain/rol-doel.js';
import type { Voorziening } from '../domain/aanvraag.js';
import type { Bekendmakingskanaal } from '../domain/beschikking.js';
import { bepaalBeslistermijn } from '../domain/beslistermijn.js';
import type { Beschikkingtransacties, Vaststelling } from './beschikkingopslag.js';

// R-025 en R-030 in het portaal (docs/context/wmo-aanvraag/regels.md): wat de cliënt bij "mijn zaak" over de
// aanvraag ziet. Zonder aanvraag de lijst met voorzieningen waaruit hij kiest (PL3) en of hij instemde met berichten
// via het portaal (besluit 9: het portaal toont de instemming opnieuw bij het aanvragen). Met een aanvraag wat is
// aangevraagd, de uiterste beslisdatum (R-026) en of het besluit is bekendgemaakt; de beschikking zelf leest hij als
// bericht (R-021). Alleen de cliënt, met het doel `eigen zaak volgen`; een ander krijgt 404 met een auditregel,
// zoals bij "mijn zaak" (R-007). Of aanvragen nu kan (R-016) staat al in "mijn zaak".

const DOEL: Doel = 'eigen zaak volgen';

export interface EigenAanvraag {
  /** Null zolang er geen aanvraag is. */
  readonly aanvraag: {
    readonly id: string;
    /** JJJJ-MM-DD */
    readonly aanvraagdatum: string;
    readonly voorziening: { readonly naam: string };
    /** Met uitstel waarmee de cliënt instemde, en dan ook waarom de datum later is (R-089). De einddatum is null als ze niet te bepalen is (ADR-0015, aanvulling 2026-12-22). */
    readonly beslistermijn: {
      readonly einddatum: string | null;
      readonly uitleg: string;
      /** Wacht de gemeente op een aanvulling (R-090)? Dan is er nog geen einddatum, en zegt de uitleg waarom. */
      readonly staatStil: boolean;
    };
    /**
     * De beschikking, of null zolang ze niet is bekendgemaakt. Per post is `bekendgemaaktOp` de dag van verzending; ze
     * staat dan niet bij de berichten. Beide JJJJ-MM-DD.
     */
    readonly besluit: {
      readonly dagtekening: string;
      readonly bekendgemaaktOp: string;
      readonly kanaal: Bekendmakingskanaal;
    } | null;
    /** Dat de cliënt de aanvraag introk (R-048), of null; `portaal` als de bevestiging bij de berichten staat. JJJJ-MM-DD. */
    readonly intrekking: { readonly ingetrokkenOp: string; readonly kanaal: Bekendmakingskanaal } | null;
  } | null;
  /** De lijst van de gemeente, op naam (PL3). */
  readonly voorzieningen: readonly Voorziening[];
  /** Stemde de cliënt in met berichten via het portaal (B-007 art. 2:8)? */
  readonly instemmingPortaal: boolean;
  /** Kan de cliënt na het aanvragen nog alsnog instemmen? Tot het besluit is vastgesteld of de zaak zonder besluit eindigde (R-025). */
  readonly kanNogInstemmen: boolean;
  /** De zaak is doorgestuurd (R-091) of gesloten (R-092): dan loopt de beslistermijn niet. Anders null. */
  readonly einde: EindeZonderBesluit | null;
}

/** Vaste velden, ook genest; een test bewaakt dat er niets bij komt (zoals ADR-0024 P6). */
export const EIGEN_AANVRAAG_VELDEN = {
  antwoord: ['aanvraag', 'voorzieningen', 'instemmingPortaal', 'kanNogInstemmen', 'einde'],
  aanvraag: ['id', 'aanvraagdatum', 'voorziening', 'beslistermijn', 'besluit', 'intrekking'],
  beslistermijn: ['einddatum', 'uitleg', 'staatStil'],
  besluit: ['dagtekening', 'bekendgemaaktOp', 'kanaal'],
  intrekking: ['ingetrokkenOp', 'kanaal'],
  einde: EINDE_VELDEN,
} as const;

/** [P] De tekst voor de inwoner, zonder de reden in het systeem. */
const ONBEKENDE_TERMIJN = 'De uiterste datum voor het besluit is voor deze aanvraag niet te berekenen.';

/** [P] Een besluit dat nog op de post moet, is nog niet bekendgemaakt (B-007 art. 3:41): het portaal noemt het niet. */
function besluitVoorDeCliënt(vaststelling: Vaststelling | undefined) {
  if (vaststelling === undefined || vaststelling.bekendgemaaktOp === null) return null;
  const { dagtekening, bekendgemaaktOp, kanaal } = vaststelling;
  return { dagtekening, bekendgemaaktOp, kanaal };
}

export class EigenAanvraagInzien {
  constructor(
    private readonly portaal: PortaalLezer,
    private readonly transacties: Beschikkingtransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  async inzien(inwoner: Inwoner, melding: string): Promise<EigenAanvraag> {
    const { gemeente } = inwoner;
    const vandaag = dagInNederland(this.nu());
    const persoon = await this.portaal.persoonMetBsn(gemeente, inwoner.bsn);
    const rollen = persoon === undefined ? [] : await this.portaal.rollenBij(gemeente, melding, persoon);
    const toegestaan =
      inwoner.rollen.includes('inwoner') && toetsDoel(inwoner.rollen, DOEL).toegestaan && rollen.includes('cliënt');

    const gevonden = await this.transacties.binnen(gemeente, async (opslag): Promise<EigenAanvraag | undefined> => {
      const beeld = toegestaan && persoon !== undefined ? await lees(persoon) : undefined;
      await opslag.schrijfAudit({
        ...actorVanInwoner(inwoner, persoon),
        handeling: beeld ? 'raadplegen' : 'raadplegen geweigerd',
        objecttype: 'melding',
        objectId: melding,
        doel: DOEL,
      });
      return beeld;

      async function lees(cliënt: string): Promise<EigenAanvraag> {
        const aanvraag = await opslag.aanvraagBij(melding);
        const vaststelling = aanvraag && (await opslag.vaststelling(aanvraag.id));
        const intrekking = aanvraag && (await opslag.intrekking(aanvraag.id));
        const instemmingPortaal = await opslag.heeftInstemming(cliënt);
        const einde = await opslag.eindeVan(melding);
        const uitstel = aanvraag === undefined ? [] : await opslag.uitstel(aanvraag.id);
        const aanvulling = aanvraag && (await opslag.aanvulling(aanvraag.id));
        const stilstand = aanvulling === undefined ? null : stilstandVan(aanvulling, vandaag);
        const termijn =
          aanvraag &&
          binnenDeTabel(
            () => bepaalBeslistermijn(aanvraag.aanvraagdatum, uitstel, stilstand),
            () => 'onbekend' as const,
          );
        return {
          aanvraag:
            aanvraag === undefined || termijn === undefined
              ? null
              : {
                  id: aanvraag.id,
                  aanvraagdatum: aanvraag.aanvraagdatum,
                  voorziening: { naam: aanvraag.voorziening.naam },
                  beslistermijn:
                    termijn === 'onbekend'
                      ? { einddatum: null, uitleg: ONBEKENDE_TERMIJN, staatStil: false }
                      : {
                          einddatum: termijn.einddatum,
                          uitleg: termijn.uitleg,
                          staatStil: termijn.einddatum === null,
                        },
                  besluit: besluitVoorDeCliënt(vaststelling),
                  intrekking:
                    intrekking === undefined
                      ? null
                      : {
                          ingetrokkenOp: intrekking.ingetrokkenOp,
                          kanaal: (await opslag.heeftIntrekkingsbericht(melding)) ? 'portaal' : 'post',
                        },
                },
          voorzieningen: (await opslag.voorzieningen()).map(({ id, naam }) => ({ id, naam })),
          instemmingPortaal,
          kanNogInstemmen:
            aanvraag !== undefined &&
            !instemmingPortaal &&
            vaststelling === undefined &&
            intrekking === undefined &&
            einde === null,
          einde,
        };
      }
    });
    if (gevonden === undefined) throw new MeldingNietGevonden();
    return gevonden;
  }
}
