import type { Documentinhoud, Inhoudsopslag } from '../../documentinhoud/application/inhoudsopslag.js';
import type { Mediatype } from '../../documentinhoud/domain/inhoud.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import { antwoordenUit, type Opgegeven } from '../domain/aanvraagformulier.js';
import type { Inkomensdocumentsoort, Opgavestuk } from '../domain/document.js';
import type { Aanvraagweg, Kantoor } from '../domain/papieren-aanvraag.js';
import { type Inkomensstand, opBeslisdatum } from '../domain/toewijzen.js';
import { InkomensaanvraagNietGevonden } from './aanvrager.js';
import {
  type AanvullingVoorDeConsulent,
  leesAanvulling,
  ontbrekendeOpgaven,
  toonAanvulling,
} from './aanvulling-lezen.js';
import { grensUit } from './beoordeling-lezen.js';
import { BEOORDELEN, CONSULENT, eigenAanvraag, leesBijEigenAanvraag, werkOnderLock } from './eigen-aanvraag.js';
import { auditregelVanMedewerker, GeenInkomensrol, heeftDoel, type Inkomensmedewerker } from './inkomensmedewerker.js';
import type { Inkomensdocument } from './inkomensopslag.js';
import type { Inkomenswerkopslag, Inkomenswerktransacties } from './inkomenswerkopslag.js';
import {
  BIJSTANDSWERK_VELDEN,
  type BijstandswerkRegel,
  inwonerVan,
  type InwonerBijDeAanvraag,
  isKlaar,
  regelVan,
  voortgangVan,
} from './voortgang.js';

// R-062, R-063 en R-072 Behandelen (docs/context/inkomen/regels.md): de inkomensconsulent ziet en behandelt alleen de aanvragen die nu aan hem zijn
// toegewezen. Rol, doel en toewijzing samen, bij elk verzoek opnieuw en in dezelfde transactie als het werk. Elke weigering op een nummer is "bestaat
// niet", met één auditregel: ook voor een medewerker met alleen een rol van de Wmo of Jeugd (V-I14).

export interface DocumentBijDeAanvraag {
  readonly id: string;
  readonly soort: Inkomensdocumentsoort;
  readonly mediatype: Mediatype;
  readonly grootte: number;
  /** ISO-tijdstip. */
  readonly toegevoegdOp: string;
}

export interface BijstandszaakVoorDeConsulent extends BijstandswerkRegel {
  /** ISO-tijdstip, of null zolang het dossier open is (R-071). */
  readonly geslotenOp: string | null;
  readonly inwoner: InwonerBijDeAanvraag;
  readonly weg: Aanvraagweg;
  /** Van welk kantoor de brief kwam (R-097); anders null. */
  readonly kantoor: Kantoor | null;
  /** Wat de inwoner zelf opgaf; null waar een brief niets zegt. Het rekeningnummer staat er niet bij: dat is pas nodig bij het betalen (B-020 art. 5 lid 1 onder c). */
  readonly antwoorden: Opgegeven;
  /** Wat de brief niet zei en de gemeente nog niet weet (R-097). */
  readonly ontbrekendeOpgaven: readonly Opgavestuk[];
  /** Stemde de inwoner in met berichten via het portaal (B-007 art. 2:8)? */
  readonly instemmingPortaal: boolean;
  readonly documenten: readonly DocumentBijDeAanvraag[];
  /** Waar de consulent om vroeg (R-063); null als dat niet is gebeurd. */
  readonly aanvulling: AanvullingVoorDeConsulent | null;
}

export const BIJSTANDSZAAK_VELDEN = [
  ...BIJSTANDSWERK_VELDEN,
  'geslotenOp',
  'inwoner',
  'weg',
  'kantoor',
  'antwoorden',
  'ontbrekendeOpgaven',
  'instemmingPortaal',
  'documenten',
  'aanvulling',
] as const satisfies readonly (keyof BijstandszaakVoorDeConsulent)[];

/** Zonder wie het toevoegde en waar het staat. */
export const toonDocument = ({
  id,
  soort,
  mediatype,
  grootte,
  toegevoegdOp,
}: Inkomensdocument): DocumentBijDeAanvraag => ({
  id,
  soort,
  mediatype,
  grootte,
  toegevoegdOp,
});

/** De inhoud, of `undefined` als dit document niet bij de aanvraag hoort. */
export async function haalInhoud(
  opslag: Pick<Inkomenswerkopslag, 'documenten'>,
  inhoudsopslag: Pick<Inhoudsopslag, 'haal'>,
  gemeente: GemeenteId,
  aanvraag: string,
  document: string,
): Promise<Documentinhoud | undefined> {
  const gevonden = (await opslag.documenten(aanvraag)).find((d) => d.id === document);
  if (gevonden === undefined) return undefined;
  const inhoud = await inhoudsopslag.haal(gemeente, {
    sleutel: gevonden.objectsleutel,
    versie: gevonden.objectversie,
    sha256: gevonden.sha256,
  });
  return { id: document, mediatype: gevonden.mediatype, inhoud };
}

export class BijstandBehandelen {
  constructor(
    private readonly transacties: Inkomenswerktransacties,
    private readonly inhoudsopslag: Pick<Inhoudsopslag, 'haal'>,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  /** De eigen aanvragen zonder de gesloten dossiers, wat het eerst besloten moet zijn bovenaan; een auditregel per aanvraag. */
  async werkvoorraad(consulent: Inkomensmedewerker): Promise<BijstandswerkRegel[]> {
    if (!heeftDoel(consulent, CONSULENT, BEOORDELEN)) throw new GeenInkomensrol();
    return this.transacties.binnen(consulent.gemeente, async (opslag) => {
      const vandaag = dagInNederland(this.nu());
      const aanvragen = await opslag.aanvragenBij(consulent.id);
      const aanvullingen = await opslag.aanvullingen(aanvragen.map((a) => a.id));
      const grenzen = await opslag.signaalgrenzen();
      const regels: BijstandswerkRegel[] = [];
      for (const aanvraag of aanvragen) {
        const aanvulling = aanvullingen.get(aanvraag.id);
        const voortgang = await voortgangVan(opslag, aanvraag, aanvulling, consulent.gemeente, vandaag);
        regels.push(regelVan(aanvraag, await opslag.feiten(aanvraag.id), aanvulling, voortgang, vandaag, grenzen));
      }
      regels.sort((a, b) => Number(isKlaar(a)) - Number(isKlaar(b)) || opBeslisdatum(a, b));
      for (const { id } of regels) {
        await opslag.schrijfAudit(auditregelVanMedewerker(consulent, 'raadplegen', id, BEOORDELEN));
      }
      return regels;
    });
  }

  /** Eén aanvraag met de inhoud. Openen is geen oppakken. */
  inzien(consulent: Inkomensmedewerker, id: string): Promise<BijstandszaakVoorDeConsulent> {
    return leesBijEigenAanvraag(this.transacties, consulent, id, async (opslag, aanvraag) => {
      const documenten = await opslag.documenten(id);
      const feiten = await opslag.feiten(id);
      const aanvulling = await leesAanvulling(opslag, id);
      const vandaag = dagInNederland(this.nu());
      const voortgang = await voortgangVan(opslag, aanvraag, aanvulling, consulent.gemeente, vandaag);
      const zaak: BijstandszaakVoorDeConsulent = {
        ...regelVan(aanvraag, feiten, aanvulling, voortgang, vandaag, await opslag.signaalgrenzen()),
        geslotenOp: aanvraag.geslotenOp,
        inwoner: await inwonerVan(opslag, aanvraag),
        weg: aanvraag.weg,
        kantoor: aanvraag.kantoor,
        antwoorden: antwoordenUit(feiten),
        ontbrekendeOpgaven: await ontbrekendeOpgaven(opslag, aanvraag, vandaag),
        instemmingPortaal: aanvraag.instemmingPortaalOp !== null,
        documenten: documenten.map(toonDocument),
        aanvulling: aanvulling
          ? toonAanvulling(aanvraag, aanvulling, grensUit(await opslag.parameters(), aanvraag), vandaag)
          : null,
      };
      await opslag.schrijfAudit(auditregelVanMedewerker(consulent, 'raadplegen', id, BEOORDELEN));
      return zaak;
    });
  }

  /** De inhoud van een document. Eerst de inhoud, dan de auditregel: er staat geen raadpleging in de audit als er niets is geleverd. */
  haalDocument(consulent: Inkomensmedewerker, id: string, document: string): Promise<Documentinhoud> {
    return leesBijEigenAanvraag(this.transacties, consulent, id, async (opslag) => {
      const inhoud = await haalInhoud(opslag, this.inhoudsopslag, consulent.gemeente, id, document);
      if (inhoud === undefined) return undefined;
      await opslag.schrijfAudit(
        auditregelVanMedewerker(consulent, 'raadplegen', document, BEOORDELEN, 'inkomensdocument'),
      );
      return inhoud;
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
