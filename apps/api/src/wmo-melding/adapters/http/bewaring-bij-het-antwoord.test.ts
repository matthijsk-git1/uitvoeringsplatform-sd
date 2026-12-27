import { NotFoundException } from '@nestjs/common';
import type { AfgerondBekijken } from '../../application/afgerond-bekijken.js';
import { describe, expect, it } from 'vitest';
import type { Gebruiker } from '../../../authenticatie/token-controle.js';
import { parseGemeente } from '../../../gemeente/gemeente.js';
import type { BewaringVanDeZaak, Bewaringlezer } from '../../application/bewaring.js';
import type {
  DocumentenBekijken,
  DocumentToevoegen,
  DocumentVrijgeven,
} from '../../application/documenten-consulent.js';
import type { EigenZaakInzien } from '../../application/eigen-zaak-inzien.js';
import { type MeldingInzien, MeldingNietGevonden } from '../../application/melding-inzien.js';
import type { MeldingAanAnderTeam } from '../../application/melding-aan-ander-team.js';
import type { MeldingHerverdelen } from '../../application/melding-herverdelen.js';
import type { MeldingOppakken } from '../../application/melding-oppakken.js';
import type { TeamwerkvoorraadBekijken } from '../../application/teamwerkvoorraad-bekijken.js';
import type { WerkOverdragen } from '../../application/werk-overdragen.js';
import type { WerkvoorraadBekijken } from '../../application/werkvoorraad-bekijken.js';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import { DocumentenController } from './documenten.controller.js';
import { PortaalController } from './portaal.controller.js';
import { WerkvoorraadController } from './werkvoorraad.controller.js';

// R-034 (docs/context/archief/regels.md; ADR-0040, optie 4A): de controller voegt de bewaring bij de zaak, de
// documenten en "mijn zaak", nadat de use case de toegang toetste. Een weigering vraagt de bewaring niet op, en de
// inwoner krijgt geen datum (GC-172, GC-176, GC-177, GC-179). Synthetische gegevens.
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const FATIMA: Gebruiker = { id: 'C-15', gemeente: vlietdorp, rollen: ['consulent'] };
const KEES = { id: 'I-1', gemeente: vlietdorp, rollen: ['inwoner'], bsn: '000000000' } as unknown as Gebruiker;

const M1: BewaringVanDeZaak = {
  categorie: { nummer: '8.1.1', omschrijving: 'Wmo-voorziening verstrekt' },
  grondslag: 'Wmo 2015 art. 5.3.4',
  bewaartermijnJaren: 15,
  laatsteWijziging: kalenderdatum('2027-02-15'),
  vroegsteDagVanVernietigen: kalenderdatum('2042-02-15'),
};

function lezer(uitkomst: BewaringVanDeZaak | 'geen categorie'): Bewaringlezer & { gevraagd: unknown[][] } {
  const gevraagd: unknown[][] = [];
  return {
    gevraagd,
    vanMelding: async (...argumenten) => {
      gevraagd.push(argumenten);
      return uitkomst;
    },
  };
}

const weigert = async (): Promise<never> => {
  throw new MeldingNietGevonden();
};

function werkvoorraad(inzien: MeldingInzien['inzien'], bewaring: Bewaringlezer): WerkvoorraadController {
  return new WerkvoorraadController(
    {} as WerkvoorraadBekijken,
    { inzien } as MeldingInzien,
    {} as MeldingOppakken,
    {} as TeamwerkvoorraadBekijken,
    {} as MeldingHerverdelen,
    {} as MeldingAanAnderTeam,
    {} as WerkOverdragen,
    bewaring,
    {} as AfgerondBekijken,
  );
}

const zaakkop = {
  status: 'in behandeling',
  termijn: 'onderzoekstermijn',
  termijnstatus: 'ruim',
  resterendeDagen: 12,
} as const;

function documenten(lijst: DocumentenBekijken['lijst'], bewaring: Bewaringlezer): DocumentenController {
  return new DocumentenController(
    {} as DocumentToevoegen,
    { lijst } as DocumentenBekijken,
    {} as DocumentVrijgeven,
    bewaring,
  );
}

function portaal(inzien: EigenZaakInzien['inzien'], bewaring: Bewaringlezer): PortaalController {
  const geen = {} as never;
  return new PortaalController(
    geen,
    { inzien } as EigenZaakInzien,
    geen,
    geen,
    geen,
    geen,
    geen,
    geen,
    geen,
    geen,
    geen,
    geen,
    bewaring,
  );
}

const detail = { id: 'M-1', status: 'afgerond' } as Awaited<ReturnType<MeldingInzien['inzien']>>;
const document = { id: 'D-1', melding: 'M-1' } as Awaited<
  ReturnType<DocumentenBekijken['lijst']>
>['documenten'][number];
const zaaknummer = '2027-000001';
const cliënt = { naam: 'Kees de Hoop', geboortedatum: '1967-04-19' };
const eigenZaak = { id: 'M-1', status: 'afgerond' } as Awaited<ReturnType<EigenZaakInzien['inzien']>>;

describe('de bewaring bij de zaak in de werkplek (GET /meldingen/:id)', () => {
  it('de categorie, de grondslag, de laatste wijziging en de vroegste dag, op de peildatum van de vraag (GC-172)', async () => {
    const bewaring = lezer(M1);

    const antwoord = await werkvoorraad(async () => detail, bewaring).inzien(FATIMA, 'M-1', '2027-03-01');

    expect(antwoord).toEqual({
      id: 'M-1',
      status: 'afgerond',
      bewaring: {
        categorie: { nummer: '8.1.1', omschrijving: 'Wmo-voorziening verstrekt' },
        grondslag: 'Wmo 2015 art. 5.3.4',
        laatsteWijziging: '2027-02-15',
        vroegsteDagVanVernietigen: '2042-02-15',
      },
    });
    expect(bewaring.gevraagd).toEqual([['vlietdorp', 'M-1', '2027-03-01']]);
  });

  it('een melding die nog loopt: bewaring null ("geen categorie") (GC-176)', async () => {
    const antwoord = await werkvoorraad(async () => detail, lezer('geen categorie')).inzien(FATIMA, 'M-1', undefined);

    expect(antwoord.bewaring).toBeNull();
  });

  it('een weigering: 404, en de bewaring wordt niet opgevraagd', async () => {
    const bewaring = lezer(M1);

    await expect(werkvoorraad(weigert, bewaring).inzien(FATIMA, 'M-1', undefined)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(bewaring.gevraagd).toEqual([]);
  });
});

describe('de bewaring bij de documenten (GET /meldingen/:id/documenten)', () => {
  it('GC-177: elk document neemt de categorie, de grondslag en de vroegste dag van de zaak over, met één afleiding', async () => {
    const bewaring = lezer(M1);
    // D-1 is van 2027-01-20; de dag van de zaak telt, niet vijftien jaar na die datum. Een versie van het verslag
    // V-1 en een bericht hebben geen eigen bewaring in een antwoord: ze gaan mee met de zaak (R-034).
    const d1 = { ...document, toegevoegdOp: '2027-01-20T10:00:00+01:00' };

    const lijst = async () => ({ zaaknummer, cliënt, zaakkop, documenten: [d1, { ...document, id: 'D-2' }] });
    const antwoord = await documenten(lijst, bewaring).lijst(FATIMA, 'M-1', undefined);

    const verwacht = {
      categorie: { nummer: '8.1.1', omschrijving: 'Wmo-voorziening verstrekt' },
      grondslag: 'Wmo 2015 art. 5.3.4',
      vroegsteDagVanVernietigen: '2042-02-15',
    };
    expect(antwoord).toEqual({
      zaaknummer,
      cliënt,
      zaakkop,
      documenten: [
        { id: 'D-1', melding: 'M-1', toegevoegdOp: '2027-01-20T10:00:00+01:00', bewaring: verwacht },
        { id: 'D-2', melding: 'M-1', bewaring: verwacht },
      ],
    });
    expect(bewaring.gevraagd).toEqual([[FATIMA.gemeente, 'M-1']]);
  });

  it('zonder documenten wordt de bewaring niet opgevraagd; een weigering ook niet', async () => {
    const bewaring = lezer(M1);

    const leeg = { zaaknummer, cliënt, zaakkop, documenten: [] };
    expect(await documenten(async () => leeg, bewaring).lijst(FATIMA, 'M-1', undefined)).toEqual(leeg);
    await expect(documenten(weigert, bewaring).lijst(FATIMA, 'M-1', undefined)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(bewaring.gevraagd).toEqual([]);
  });
});

describe('het criterium bij "mijn zaak" in het portaal (GET /portaal/meldingen/:id)', () => {
  it('GC-179: bij M-1 vijftien jaar en de grondslag, zonder 2042-02-15 en zonder nummer van de categorie', async () => {
    const antwoord = await portaal(async () => eigenZaak, lezer(M1)).inzien(KEES, 'M-1');

    expect(antwoord).toEqual({
      id: 'M-1',
      status: 'afgerond',
      bewaartermijn: { jaren: 15, grondslag: 'Wmo 2015 art. 5.3.4' },
    });
    expect(JSON.stringify(antwoord)).not.toMatch(/2042-02-15|2027-02-15|8\.1\.1/);
  });

  it('een zaak zonder categorie: bewaartermijn null; een weigering vraagt de bewaring niet op', async () => {
    const bewaring = lezer('geen categorie');

    expect((await portaal(async () => eigenZaak, bewaring).inzien(KEES, 'M-1')).bewaartermijn).toBeNull();
    const geweigerd = lezer(M1);
    await expect(portaal(weigert, geweigerd).inzien(KEES, 'M-1')).rejects.toBeInstanceOf(NotFoundException);
    expect(geweigerd.gevraagd).toEqual([]);
  });
});
