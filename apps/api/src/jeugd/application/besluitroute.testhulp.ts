import { parseGemeente } from '../../gemeente/gemeente.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Bronantwoord } from '../domain/bevoegdheid.js';
import { JeugdaanvraagAanvullen } from './aanvullen.js';
import { Beoordelen } from './beoordelen.js';
import { BesluitPerPost } from './besluit-per-post.js';
import { BesluitVoorbereiden } from './besluit-voorbereiden.js';
import { GeheugenJeugdwerk, jeugdaanvraag } from './geheugen-jeugdwerk.testhulp.js';
import { toewijzingsberichtenInDeTest } from './geheugen-toewijzing.testhulp.js';
import type { GezagsdragersVragen } from './gezagsdragers-vragen.js';
import { GezagBehandelen } from './gezag-behandelen.js';
import { Jeugdbesluiten } from './jeugdbesluiten.js';
import type { Jeugdmedewerker } from './jeugdmedewerker.js';
import { JeugdzakenBehandelen } from './jeugdzaken-behandelen.js';
import type { GetoetsteAanvrager, KinderenToetsen } from './kinderen-toetsen.js';
import { ReactieEnUitstel } from './reactie-en-uitstel.js';
import { WoonplaatsVastleggen } from './woonplaats-vastleggen.js';

// De route van beoordeling tot besluit in het geheugen. Olga vroeg jeugdhulp aan voor Kai: JA-1 op 2027-02-08, met instemming met het portaal, en
// JA-2 op 2027-02-01 zonder. Jasmijn heeft beide zaken en pakte ze op. Synthetische ID's.
const namen = ['vlietdorp', 'heuvelstad'];
export const VLIETDORP = parseGemeente('vlietdorp', namen);
export const HEUVELSTAD = parseGemeente('heuvelstad', namen);
export const wie = (id: string, ...rollen: string[]): Jeugdmedewerker => ({ id, gemeente: VLIETDORP, rollen });
export const JASMIJN = wie('u-jasmijn', 'jeugdconsulent');
export const JELLE = wie('u-jelle', 'jeugdconsulent');
export const JAMILA = wie('u-jamila', 'jeugdbesluitvormer');
/** Een medewerker met alle rollen van de Wmo, en geen van Jeugd. */
export const TARA = wie('u-tara', 'teamleider', 'toetser', 'besluitvormer', 'consulent');

export const BEOORDELING = {
  hulpvraag: 'Slaapt slecht MERKWOORD',
  problemen: 'Moe op school MERKWOORD',
  nodigeHulp: 'Twee uur per week MERKWOORD',
  eigenMogelijkheden: 'Oma past op MERKWOORD',
  andereWet: 'Nee MERKWOORD',
  betrokkenheidKind: 'Gesproken op school MERKWOORD',
  verantwoordelijke: 'jeugdprofessional',
};
export const CONCEPT = {
  aanbieder: 'aanbieder-a',
  motivering: 'Omdat Kai hulp nodig heeft MERKWOORD',
  ingangsdatum: '2027-04-01',
  einddatum: '2027-09-30',
  omvang: { volume: 2, eenheid: 'uur', frequentie: 'per week' },
};
/** Wat een toekenning heeft, leeg. */
const ZONDER_TOEKENNING = { aanbieder: '', ingangsdatum: '', einddatum: '', omvang: {} };
/** Een volledige afwijzing op deze gronden (R-093). */
export const afwijzing = (gronden: string[], anders: object = {}) => ({
  ...ZONDER_TOEKENNING,
  uitkomst: 'afwijzing',
  motivering: 'Het gezin kan dit zelf oplossen MERKWOORD',
  afwijzing: { gronden, steuntOpAfwijkendeGegevens: false, ...anders },
});

/** Een volledig concept om de aanvraag niet te behandelen (R-094). */
export const NIET_BEHANDELEN = {
  ...ZONDER_TOEKENNING,
  uitkomst: 'niet behandelen',
  motivering: 'Zonder het verslag kan de gemeente niet beoordelen MERKWOORD',
};

/** De code van een weigering, of `geslaagd`. */
export const weigering = (werk: Promise<unknown>): Promise<unknown> =>
  werk.then(
    () => 'geslaagd',
    (fout: unknown) => (fout instanceof Error && 'reden' in fout ? fout.reden : fout),
  );

/** Voor een route met een ouder die aanvroeg: dan vraagt niemand wie het gezag heeft (R-114). */
export const GEEN_GEZAGSVRAAG: Pick<GezagsdragersVragen, 'vraag'> = {
  vraag: async () => {
    throw new Error('een aanvraag van een ouder vroeg om de gezagsdragers');
  },
};

export interface Testbron {
  /** Wat de bron nu zegt. */
  zegt: { antwoord: Bronantwoord; uitkomst: GetoetsteAanvrager['bevoegdheid']['uitkomst'] };
  /** Wat er gebeurt terwijl ze nadenkt. */
  terwijlZeNadenkt: () => Promise<unknown>;
  gevraagd: number;
}

function toetsMet(bron: Testbron): Pick<KinderenToetsen, 'vanDeAanvrager'> {
  return {
    vanDeAanvrager: async (_gemeente, aanvraag, handeling, tijdstip) => {
      bron.gevraagd += 1;
      const { antwoord, uitkomst } = bron.zegt;
      await bron.terwijlZeNadenkt();
      return {
        bevoegdheid: { regel: 'R-039', uitkomst, andereOuderNodig: antwoord === 'gezamenlijk ouderlijk gezag' },
        legVast: (o, onderDeLock = uitkomst) =>
          o.voegVaststellingToe({
            id: `JV-${bron.gevraagd}`,
            ouder: 'p-ouder',
            jeugdige: 'p-kind',
            aanvraag,
            handeling,
            bron: 'test',
            antwoord,
            inOnderzoek: false,
            uitkomst: onderDeLock,
            tijdstip,
          }),
      };
    },
  };
}

export async function opzet() {
  const opslag = new GeheugenJeugdwerk();
  const klok = { nu: '2027-03-15T10:00:00.000Z' };
  const bron: Testbron = {
    zegt: { antwoord: 'eenhoofdig ouderlijk gezag', uitkomst: 'bevoegd' },
    terwijlZeNadenkt: async () => undefined,
    gevraagd: 0,
  };
  const nu = () => klok.nu;
  const toets = toetsMet(bron);
  const berichten = toewijzingsberichtenInDeTest();
  let vraag = 0;
  const route = {
    opslag,
    klok,
    bron,
    zaken: new JeugdzakenBehandelen(opslag, nu),
    gezag: new GezagBehandelen(opslag, nu),
    beoordelen: new Beoordelen(opslag, nu),
    woonplaats: new WoonplaatsVastleggen(opslag, nu),
    voorbereiden: new BesluitVoorbereiden(opslag, berichten, nu),
    besluiten: new Jeugdbesluiten(opslag, toets, GEEN_GEZAGSVRAAG, berichten, nu, () => 'bericht-1', 'proefversie'),
    perPost: new BesluitPerPost(opslag, toets, berichten, nu),
    reactieEnUitstel: new ReactieEnUitstel(opslag, toets, nu, () => `vraag-${(vraag += 1)}`),
    aanvullen: new JeugdaanvraagAanvullen(opslag, toets, nu, () => `vraag-${(vraag += 1)}`),
    /** Handeling en object van elke auditregel, met wie. */
    audit: () => opslag.audit.map(({ regel: r }) => `${r.actor}: ${r.handeling} ${r.objecttype} ${r.objectId}`),
  };
  opslag.personen = {
    'p-kind': { voornamen: 'Kai', achternaam: 'Synthetisch', geboortedatum: '2016-05-01' },
    'p-ouder': { voornamen: 'Olga', achternaam: 'Synthetisch', geboortedatum: '1990-01-01' },
  };
  const instemmingPortaalOp = '2027-02-08T09:15:00.000Z';
  opslag.aanvragen = [
    { gemeente: 'vlietdorp', aanvraag: jeugdaanvraag('JA-1', { instemmingPortaalOp }) },
    { gemeente: 'vlietdorp', aanvraag: jeugdaanvraag('JA-2', { datumVanOntvangst: kalenderdatum('2027-02-01') }) },
  ];
  for (const aanvraag of ['JA-1', 'JA-2']) {
    opslag.toewijzingen.push({
      aanvraag,
      nummer: 1,
      consulent: 'u-jasmijn',
      door: 'u-joost',
      reden: null,
      toelichting: null,
      tijdstip: '2027-02-09T09:00:00.000Z',
    } as never);
    await route.zaken.pakOp(JASMIJN, aanvraag);
  }
  opslag.audit = [];
  return route;
}
export type Opzet = Awaited<ReturnType<typeof opzet>>;
