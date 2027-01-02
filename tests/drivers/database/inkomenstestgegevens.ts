import { randomUUID } from 'node:crypto';
import { BeheerInkomenstestgegevens, type Inkomensrol } from '../../dsl/poorten-inkomen.ts';
import { dagInNederland, gemeentecode, idVanTeam, legTeamVast, legVast, teamnaam, uniekId } from '../context.ts';
import { auditregelsVan } from './jeugdtestgegevens.ts';
import { bestaatBijstandsdossier, zetOudBijstandsdossierKlaarAlsTestgegeven } from './oud-bijstandsdossier.ts';
import { alsBeheerder, geefMedewerkerEenNaamAlsTestgegeven, medewerkerId } from './testgegevens-via-de-database.ts';

// Testgegevens van Inkomen (ADR-0016; bijzondere-bijstand-aanvragen.feature), als beheerrol, zoals de testgegevens van de Wmo en Jeugd.

/** Het team waar aanvragen uit het portaal terechtkomen. */
const INKOMENSTEAM = 'inkomen';
/** Wie een scenario lid maakte van dat team. `ruimOp` haalt dat weer weg (LES-0011), zoals bij Jeugd. */
const toegevoegdeLeden: { gemeente: string; medewerker: string; rol: Inkomensrol }[] = [];

/** Het halve jaar waar deze dag in valt: de landelijke bedragen gelden per half jaar. */
const halfjaarVan = (dag: string) =>
  Number(dag.slice(5, 7)) <= 6
    ? { geldt_van: `${dag.slice(0, 4)}-01-01`, geldt_tot_en_met: `${dag.slice(0, 4)}-06-30` }
    : { geldt_van: `${dag.slice(0, 4)}-07-01`, geldt_tot_en_met: `${dag.slice(0, 4)}-12-31` };

/**
 * Zonder team of zonder vermogensgrens voor vandaag kan niemand aanvragen (R-060 en R-065). De API leest de echte klok (ADR-0015) en
 * `infra/normen/inkomen.json` kent alleen de eerste helft van 2027. Geldt er niets, dan komt er voor dit halve jaar een rij bij die
 * zegt dat ze een testgegeven is. Herhaalbaar; het team en de rij blijven staan, want een bedrag gaat nooit weg (ADR-0048).
 */
export async function laatAanvragenVoorBijstandToeAlsTestgegeven(gemeente: string): Promise<void> {
  const db = alsBeheerder(gemeentecode(gemeente));
  await db
    .insertInto('team')
    .values({ id: INKOMENSTEAM, naam: 'Team Inkomen', domein: 'inkomen' })
    .onConflict((c) => c.column('id').doNothing())
    .execute();
  await db.updateTable('gemeente_instelling').set({ inkomensteam: INKOMENSTEAM }).execute();
  // Zonder functie en mandaatbesluit biedt niemand een besluit aan (R-068); wat er al staat, blijft.
  const ondertekend = await db
    .selectFrom('ondertekening')
    .select('id')
    .where('domein', '=', 'inkomen')
    .executeTakeFirst();
  if (ondertekend === undefined) {
    await db
      .insertInto('ondertekening')
      .values({
        domein: 'inkomen',
        functie: 'teammanager Inkomen',
        mandaatbesluit: 'Mandaatbesluit Inkomen 2027 (synthetisch)',
      })
      .execute();
  }
  // Ook voor gisteren: een brief kan de dag ervoor zijn gekomen, in het vorige halve jaar (R-097).
  for (const dagen of [0, 1]) {
    await vulParametersAan(
      gemeente,
      [
        { naam: 'vermogensgrens alleenstaande', niveau: 'landelijk', eenheid: 'centen', waarde: 826_500 },
        { naam: 'vermogensgrens gehuwden', niveau: 'landelijk', eenheid: 'centen', waarde: 1_653_000 },
      ],
      dagInNederland(-dagen),
    );
  }
}

interface Testparameter {
  readonly naam: string;
  readonly niveau: 'landelijk' | 'gemeente';
  readonly eenheid: string;
  readonly waarde: number;
}

/** De bedragen van V-I1 en V-I40, en het beleid van Vlietdorp daarin: 120% van de norm vrij, en van wat daarboven ligt de helft over twaalf maanden. */
const REKENPARAMETERS: readonly Testparameter[] = [
  { naam: 'norm alleenstaande', niveau: 'landelijk', eenheid: 'centen', waarde: 144_805 },
  { naam: 'norm gehuwden', niveau: 'landelijk', eenheid: 'centen', waarde: 206_863 },
  { naam: 'drempelbedrag', niveau: 'landelijk', eenheid: 'centen', waarde: 18_100 },
  { naam: 'vrijgesteld percentage', niveau: 'gemeente', eenheid: 'honderdste procent', waarde: 12_000 },
  { naam: 'draagkrachtpercentage', niveau: 'gemeente', eenheid: 'honderdste procent', waarde: 5_000 },
  { naam: 'draagkrachtperiode', niveau: 'gemeente', eenheid: 'maanden', waarde: 12 },
  { naam: 'drempelbedrag toepassen', niveau: 'gemeente', eenheid: 'ja of nee', waarde: 0 },
];

/** Alleen wat voor deze dag ontbreekt, voor dat halve jaar. De stand op de eerste dag van de maand telt (R-065). */
async function vulParametersAan(
  gemeente: string,
  parameters: readonly Testparameter[],
  dag = dagInNederland(),
): Promise<void> {
  const db = alsBeheerder(gemeentecode(gemeente));
  const peildag = `${dag.slice(0, 7)}-01`;
  const geldend = await db
    .selectFrom('parameter')
    .select('naam')
    .where('geldt_van', '<=', peildag)
    .where('geldt_tot_en_met', '>=', peildag)
    .execute();
  const ontbreekt = parameters.filter(({ naam }) => !geldend.some((g) => g.naam === naam));
  if (ontbreekt.length === 0) return;
  await db
    .insertInto('parameter')
    .values(
      ontbreekt.map((p) => ({
        ...p,
        ...halfjaarVan(peildag),
        bron:
          p.niveau === 'landelijk' ? 'testgegeven, geen landelijk bedrag' : 'testgegeven, geen beleid van een gemeente',
      })),
    )
    .execute();
}

/** Het kenmerk van de laatste betaalopdracht bij deze aanvraag. De lijst van de uitkeringsadministrateur noemt de aanvraag niet (R-069). */
export async function betaalkenmerkVan(gemeente: string, aanvraag: string): Promise<string> {
  const { kenmerk } = await alsBeheerder(gemeentecode(gemeente))
    .selectFrom('betaalopdracht')
    .select('kenmerk')
    .where('aanvraag', '=', aanvraag)
    .orderBy('klaargezet_op', 'desc')
    .executeTakeFirstOrThrow(() => new Error('Er is geen betaling bij deze aanvraag'));
  return kenmerk;
}

/** Een team van Inkomen van deze run met deze leden, voor de toegankelijkheidscheck van de werkplek (LES-0011). Geeft het ID. */
export async function zetInkomensteamKlaarAlsTestgegeven(
  team: string,
  gemeente: string,
  leden: Readonly<Record<string, Inkomensrol>>,
): Promise<string> {
  legTeamVast(team, gemeente);
  const id = idVanTeam(team);
  const teamleden = await Promise.all(
    Object.entries(leden).map(async ([naam, rol]) => ({ team: id, medewerker: await medewerkerId(naam), rol })),
  );
  await alsBeheerder(gemeentecode(gemeente))
    .transaction()
    .execute(async (trx) => {
      await trx
        .insertInto('team')
        .values({ id, naam: teamnaam(team), domein: 'inkomen' })
        .execute();
      await trx.insertInto('teamlid').values(teamleden).execute();
    });
  for (const naam of Object.keys(leden)) await geefMedewerkerEenNaamAlsTestgegeven(naam, `${naam} Synthetisch`);
  return id;
}

/**
 * Een team van Inkomen van deze run met een teamleider en consulenten, en twee aanvragen voor bijzondere bijstand die nog aan niemand zijn
 * toegewezen (R-060 en R-072), voor de toegankelijkheidscheck van de werkplek: één buiten de route met een document en berichten via het portaal, en
 * één in de route zonder document, per post. De inwoner is een verzonnen persoon zonder BSN. De aanvragen als beheerrol in één transactie, met vaste datums en
 * zonder auditregel, zoals `zetJeugdaanvraagKlaarAlsTestgegeven`; het document heeft geen inhoud in de objectopslag. Geeft de ID's.
 */
export async function zetBijstandsaanvragenKlaarAlsTestgegeven(
  team: string,
  gemeente: string,
  leden: Readonly<Record<string, Inkomensrol>>,
): Promise<{ readonly buitenDeRoute: string; readonly inDeRoute: string }> {
  const id = await zetInkomensteamKlaarAlsTestgegeven(team, gemeente, leden);
  const buitenDeRoute = uniekId('IA-axe-buiten');
  const inDeRoute = uniekId('IA-axe-in');
  const [herkomst, persoon, document] = [randomUUID(), randomUUID(), randomUUID()];
  const op = '2026-11-02T09:15:00.000Z';
  const dag = '2026-11-02';
  const feit = { bedrag: null, getoonde_grens: null, leefvorm: null, geldt_vanaf: dag };
  await alsBeheerder(gemeentecode(gemeente))
    .transaction()
    .execute(async (trx) => {
      await trx.insertInto('herkomst').values({ id: herkomst, soort: 'invoer' }).execute();
      await trx
        .insertInto('persoon')
        .values({
          id: persoon,
          voornamen: 'Nora',
          achternaam: 'Synthetisch',
          geboortedatum: '1992-06-15',
          gegevens_herkomst: herkomst,
        })
        .execute();
      await trx
        .insertInto('inkomensaanvraag')
        .values(
          [buitenDeRoute, inDeRoute].map((aanvraag) => ({
            id: aanvraag,
            team: id,
            weg: 'portaal',
            kostensoort: 'eigen bijdrage rechtsbijstand',
            ontvangen_op: op,
            datum_van_ontvangst: dag,
            persoon,
            koppelgrond: 'gelijk BSN',
            koppelherkomst: herkomst,
            buiten_de_route: aanvraag === buitenDeRoute ? ['niet alleenstaand'] : [],
            instemming_portaal_op: aanvraag === buitenDeRoute ? op : null,
          })),
        )
        .execute();
      await trx
        .insertInto('inkomensfeit')
        .values(
          [buitenDeRoute, inDeRoute].flatMap((aanvraag) =>
            [
              { ...feit, soort: 'leefvorm', leefvorm: aanvraag === buitenDeRoute ? 'met partner' : 'alleen' },
              { ...feit, soort: 'inkomen', bedrag: 144_805, geldt_vanaf: '2026-10-01' },
              { ...feit, soort: 'vermogen', getoonde_grens: 826_500 },
            ].map((f, i) => ({
              ...f,
              aanvraag,
              volgnummer: i + 1,
              bekend_op: dag,
              vervangt: null,
              herkomst: 'inwoner',
              vastgelegd_door: persoon,
              vastgelegd_op: op,
            })),
          ),
        )
        .execute();
      await trx
        .insertInto('inkomensdocument')
        .values({
          id: document,
          aanvraag: buitenDeRoute,
          soort: 'besluit van de Raad',
          mediatype: 'application/pdf',
          grootte: 9,
          sha256: '0'.repeat(64),
          objectsleutel: document,
          objectversie: 'v1',
          herkomst: 'inwoner',
          toegevoegd_door: persoon,
          toegevoegd_op: op,
        })
        .execute();
    });
  return { buitenDeRoute, inDeRoute };
}

/**
 * De gemeente vroeg om stukken: zonder consulent, bericht of auditregel. Standaard vandaag en met nog twee weken te gaan, voor de
 * toegankelijkheidscheck van het portaal. Met `voorbij` drie weken geleden, en gisteren was de laatste dag: via de API kan dat niet (R-063).
 */
export async function vraagOmStukkenAlsTestgegeven(
  gemeente: string,
  aanvraag: string,
  stukken = ['besluit van de Raad', 'bewijs van inkomen'],
  voorbij = false,
): Promise<void> {
  const gevraagd = dagInNederland(voorbij ? -21 : 0);
  await alsBeheerder(gemeentecode(gemeente))
    .insertInto('inkomensaanvulling')
    .values({
      aanvraag,
      stukken,
      gevraagd_op: gevraagd,
      uiterlijk: dagInNederland(voorbij ? -1 : 14),
      actor: 'u-testgegeven',
      tijdstip: voorbij ? `${gevraagd}T09:00:00.000Z` : new Date().toISOString(),
    })
    .execute();
}

export class BeheerInkomenstestgegevensViaDeDatabase extends BeheerInkomenstestgegevens {
  laatAanvragenToe(gemeente: string): Promise<void> {
    return laatAanvragenVoorBijstandToeAlsTestgegeven(gemeente);
  }

  legRekenbeleidVast(gemeente: string): Promise<void> {
    return vulParametersAan(gemeente, REKENPARAMETERS);
  }

  /** Eerst `laatAanvragenToe`, dat het team maakt. Wie al lid is (`pnpm lokaal`), blijft het ook na het scenario. */
  async maakLid(gemeente: string, leden: Readonly<Record<string, Inkomensrol>>): Promise<void> {
    for (const [naam, rol] of Object.entries(leden)) {
      legVast(naam, gemeente);
      const medewerker = await medewerkerId(naam);
      const nieuw = await alsBeheerder(gemeentecode(gemeente))
        .insertInto('teamlid')
        .values({ team: INKOMENSTEAM, medewerker, rol })
        .onConflict((c) => c.doNothing())
        .returning('medewerker')
        .executeTakeFirst();
      if (nieuw) toegevoegdeLeden.push({ gemeente: gemeentecode(gemeente), medewerker, rol });
    }
  }

  async ruimOp(): Promise<void> {
    for (const { gemeente, medewerker, rol } of toegevoegdeLeden.splice(0)) {
      await alsBeheerder(gemeente)
        .deleteFrom('teamlid')
        .where('team', '=', INKOMENSTEAM)
        .where('medewerker', '=', medewerker)
        .where('rol', '=', rol)
        .execute();
    }
  }

  laatTermijnVoorbijgaan(gemeente: string, aanvraag: string): Promise<void> {
    return vraagOmStukkenAlsTestgegeven(gemeente, aanvraag, ['bewijs van inkomen'], true);
  }

  dossierVanZesJaarGeleden(gemeente: string): Promise<string> {
    return zetOudBijstandsdossierKlaarAlsTestgegeven(gemeente, INKOMENSTEAM);
  }

  bestaatDossier(gemeente: string, aanvraag: string): Promise<boolean> {
    return bestaatBijstandsdossier(gemeente, aanvraag);
  }

  auditOver(gemeente: string, aanvraag: string, wie: string) {
    return auditregelsVan(gemeente, aanvraag, wie);
  }
}
