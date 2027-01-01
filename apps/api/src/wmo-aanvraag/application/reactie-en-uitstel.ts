import { binnenDeTabel } from '../../kalender/domain/feestdagen.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { naamVan } from '../../personen/domain/naam.js';
import type { Medewerker } from '../../wmo-melding/application/poorten.js';
import type { Bekendmakingskanaal } from '../domain/beschikking.js';
import { bepaalBeslistermijn } from '../domain/beslistermijn.js';
import { isReactieOpen, toetsReactie, toetsReactieverzoek } from '../../afwijzen/domain/reactieverzoek.js';
import { REACTIEVRAAG_VELDEN, type Reactievraag, stelReactievraagOp } from '../domain/reactievraag.js';
import { stilstandVan } from '../../afwijzen/domain/aanvulling.js';
import { toetsUitstel } from '../../afwijzen/domain/uitstel.js';
import type { Beschikkingtransacties } from './beschikkingopslag.js';
import { BeschikkingGeweigerd, type Dossier, nietMeerTeWijzigen, StandVeranderd } from './dossier.js';
import { werkAanBeschikking } from './werk-aan-beschikking.js';

// R-089 Eerst laten reageren, en uitstel met instemming (docs/context/wmo-aanvraag/regels.md; ADR-0055). De consulent van de melding vraagt de
// cliënt om een reactie voordat hij afwijst op gegevens die afwijken (B-007 art. 4:7), en legt vast wat de cliënt zei. De vraag is een bericht in
// het portaal voor wie daarmee instemde (B-007 art. 2:8), en anders een brief die de consulent afdrukt. En hij legt uitstel vast waarmee de cliënt
// schriftelijk instemde (art. 4:15 lid 2). Alles kan tot het besluit vaststaat. De audit noemt de handeling, nooit de inhoud.

const VRAGEN = 'reactie vragen';
const OPENEN = 'brief openen';
const VASTLEGGEN = 'reactie vastleggen';
const UITSTELLEN = 'uitstel vastleggen';

export interface ReactieGevraagd {
  readonly aanvraag: string;
  readonly melding: string;
  readonly uiterlijk: Kalenderdatum;
  /** `portaal` is een bericht, `post` een brief die de consulent afdrukt. */
  readonly kanaal: Bekendmakingskanaal;
}

export const REACTIE_GEVRAAGD_VELDEN = [
  'aanvraag',
  'melding',
  'uiterlijk',
  'kanaal',
] as const satisfies readonly (keyof ReactieGevraagd)[];

/** De vraag om af te drukken. Zonder adres, zoals de brief met een besluit: [Q] in R-030. */
export interface Reactiebrief extends Reactievraag {
  readonly zaaknummer: string;
  /** De naam van de cliënt. */
  readonly aan: string;
}

export const REACTIEBRIEF_VELDEN = [
  'zaaknummer',
  'aan',
  ...REACTIEVRAAG_VELDEN,
] as const satisfies readonly (keyof Reactiebrief)[];

export interface ReactieVastgelegd {
  readonly aanvraag: string;
  readonly melding: string;
  readonly gereageerdOp: Kalenderdatum;
}

export interface UitstelVastgelegd {
  readonly aanvraag: string;
  readonly melding: string;
  /** Het nieuwe einde van de beslistermijn (R-026); null als het niet te bepalen is (ADR-0015), of als de termijn stilstaat (R-090). */
  readonly uitersteDatum: Kalenderdatum | null;
}

/** Ligt het besluit bij een ander, dan is er niets meer te vragen. */
export const ligtBijEenAnder = ({ stand }: Dossier): boolean =>
  stand === 'wacht op toets' || stand === 'wacht op vaststellen';

export class ReactieEnUitstel {
  constructor(
    private readonly transacties: Beschikkingtransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
    /** Een nieuw ID voor het bericht aan de cliënt. */
    private readonly nieuwId: () => string,
  ) {}

  /** Alleen bij een afwijzing die steunt op gegevens die afwijken (422), en één vraag tegelijk (409). */
  vraagReactie(
    medewerker: Medewerker,
    melding: string,
    invoer: { readonly afwijking?: string | undefined; readonly uiterlijk?: string | undefined },
  ): Promise<ReactieGevraagd> {
    const tijdstip = this.nu();
    const vandaag = dagInNederland(tijdstip);
    return werkAanBeschikking(this.transacties, medewerker, melding, VRAGEN, vandaag, async (opslag, dossier) => {
      const vast = nietMeerTeWijzigen(dossier);
      if (vast !== undefined) return { weigering: vast };
      if (ligtBijEenAnder(dossier)) return { weigering: new StandVeranderd('al aangeboden') };
      if (dossier.laatste?.afwijzing?.steuntOpAfwijkendeGegevens !== true) {
        return { weigering: new BeschikkingGeweigerd('geen afwijzing op afwijkende gegevens') };
      }
      const vorige = dossier.reactieverzoeken.at(-1);
      if (vorige !== undefined && isReactieOpen(vorige, vandaag)) {
        return { weigering: new StandVeranderd('reactie al gevraagd') };
      }
      const toets = toetsReactieverzoek(invoer, vandaag);
      if (!toets.geldig) return { weigering: new BeschikkingGeweigerd(toets.fout) };
      const cliënt = await opslag.cliëntVan(melding);
      if (cliënt === undefined) return { weigering: new BeschikkingGeweigerd('geen cliënt bij de melding') };

      const { aanvraag } = dossier;
      const { uiterlijk } = toets.verzoek;
      const kanaal = (await opslag.heeftInstemming(cliënt)) ? 'portaal' : 'post';
      await opslag.voegReactieverzoekToe(melding, aanvraag.id, {
        ...toets.verzoek,
        volgnummer: (vorige?.volgnummer ?? 0) + 1,
        kanaal,
        door: medewerker.id,
        op: tijdstip,
      });
      if (kanaal === 'portaal') {
        await opslag.voegAanvraagberichtToe({
          id: this.nieuwId(),
          persoon: cliënt,
          melding,
          soort: 'reactie gevraagd',
          inhoud: stelReactievraagOp(toets.verzoek, aanvraag),
          toegankelijkOp: tijdstip,
          reactieTot: uiterlijk,
        });
      }
      return { klaar: { aanvraag: aanvraag.id, melding, uiterlijk, kanaal } };
    });
  }

  /** De brief met de laatste vraag, voor wie geen bericht in het portaal kreeg; zo vaak als nodig. */
  openBrief(medewerker: Medewerker, melding: string): Promise<Reactiebrief> {
    return werkAanBeschikking(
      this.transacties,
      medewerker,
      melding,
      OPENEN,
      dagInNederland(this.nu()),
      async (opslag, dossier) => {
        const vast = nietMeerTeWijzigen(dossier);
        if (vast !== undefined) return { weigering: vast };
        const vraag = dossier.reactieverzoeken.at(-1);
        if (vraag === undefined || vraag.kanaal !== 'post') {
          return { weigering: new StandVeranderd('niet in deze stand') };
        }
        const cliënt = await opslag.cliëntVan(melding);
        if (cliënt === undefined) return { weigering: new BeschikkingGeweigerd('geen cliënt bij de melding') };
        const { zaaknummer, aanvraag } = dossier;
        return {
          klaar: { ...stelReactievraagOp(vraag, aanvraag), zaaknummer, aan: naamVan(await opslag.wieIs(cliënt)) },
        };
      },
    );
  }

  /** Wat de cliënt zei, één keer per vraag. Ook na de laatste dag, zolang er niet is besloten. */
  legReactieVast(
    medewerker: Medewerker,
    melding: string,
    invoer: {
      /** Op welke vraag dit het antwoord is: 1 is de eerste. */
      readonly vraag: number;
      readonly dag?: string | undefined;
      readonly weg?: string | undefined;
      readonly inhoud?: string | undefined;
    },
  ): Promise<ReactieVastgelegd> {
    const tijdstip = this.nu();
    return werkAanBeschikking(
      this.transacties,
      medewerker,
      melding,
      VASTLEGGEN,
      dagInNederland(tijdstip),
      async (opslag, dossier) => {
        const vast = nietMeerTeWijzigen(dossier);
        if (vast !== undefined) return { weigering: vast };
        const vraag = dossier.reactieverzoeken.at(-1);
        if (vraag === undefined || vraag.reactie !== null) {
          return { weigering: new StandVeranderd('geen reactie verwacht') };
        }
        // Stelde een ander scherm intussen een nieuwe vraag, dan is dit daar het antwoord niet op.
        if (invoer.vraag !== vraag.volgnummer) return { weigering: new StandVeranderd('er is een nieuwere vraag') };
        const toets = toetsReactie(invoer, { gevraagdOp: vraag.gevraagdOp, vandaag: dagInNederland(tijdstip) });
        if (!toets.geldig) return { weigering: new BeschikkingGeweigerd(toets.fout) };
        const { id: aanvraag } = dossier.aanvraag;
        await opslag.voegReactieToe(melding, aanvraag, vraag.volgnummer, {
          ...toets.reactie,
          door: medewerker.id,
          op: tijdstip,
        });
        return { klaar: { aanvraag, melding, gereageerdOp: toets.reactie.gereageerdOp } };
      },
    );
  }

  /** Voor elke aanvraag, ook als het een toekenning wordt. Buiten de feestdagentabel een fout, geen gok (ADR-0015). */
  legUitstelVast(
    medewerker: Medewerker,
    melding: string,
    invoer: {
      readonly ingestemdOp?: string | undefined;
      readonly weg?: string | undefined;
      readonly eersteDag?: string | undefined;
      readonly laatsteDag?: string | undefined;
    },
  ): Promise<UitstelVastgelegd> {
    const tijdstip = this.nu();
    return werkAanBeschikking(
      this.transacties,
      medewerker,
      melding,
      UITSTELLEN,
      dagInNederland(tijdstip),
      async (opslag, dossier) => {
        const vast = nietMeerTeWijzigen(dossier);
        if (vast !== undefined) return { weigering: vast };
        const { id: aanvraag, aanvraagdatum } = dossier.aanvraag;
        const stilstand = dossier.aanvulling === undefined ? null : stilstandVan(dossier.aanvulling, dossier.vandaag);
        const toets = toetsUitstel(invoer, {
          aanvraagdatum,
          vandaag: dagInNederland(tijdstip),
          einddatum: bepaalBeslistermijn(aanvraagdatum, dossier.uitstel, stilstand).einddatum,
        });
        if (!toets.geldig) return { weigering: new BeschikkingGeweigerd(toets.fout) };
        await opslag.voegUitstelToe(melding, aanvraag, {
          ...toets.uitstel,
          volgnummer: (dossier.uitstel.at(-1)?.volgnummer ?? 0) + 1,
          door: medewerker.id,
          op: tijdstip,
        });
        const uitersteDatum = binnenDeTabel(
          () => bepaalBeslistermijn(aanvraagdatum, [...dossier.uitstel, toets.uitstel], stilstand).einddatum,
          () => null,
        );
        return { klaar: { aanvraag, melding, uitersteDatum } };
      },
    );
  }
}
