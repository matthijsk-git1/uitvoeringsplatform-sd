import { leesSignaalgrenzen } from '../../../signaalgrens/adapters/database/signaalgrens-lezen.js';
import { type Selectable, sql, type Transaction } from 'kysely';
import { AFWIJZINGSGRONDEN, type Afwijzingskeuze, UITKOMSTEN } from '../../../afwijzen/domain/gronden.js';
import { auditrij } from '../../../audit/audittrail.js';
import type { JeugdbesluitconceptTabel, Schema } from '../../../database/schema.js';
import type { GemeenteId } from '../../../gemeente/gemeente.js';
import type { GemeenteDatabases } from '../../../gemeente/gemeente-databases.js';
import { teamsMetTeamleider, teamVanDomein } from '../../../herverdeling/adapters/database/teams-van-domein.js';
import { INTREKWEGEN } from '../../../intrekking/domain/intrekking.js';
import { type Aanbod, geldendOp, teKiezenOp, vroegsteLaatsteDag } from '../../../berichtenverkeer/domain/aanbod.js';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import { vandaagInNederland } from '../../../klok.js';
import { leesOndertekening } from '../../../ondertekening/adapters/database/ondertekening-lezen.js';
import { personenopslagIn } from '../../../personen/adapters/database/personen-opslag.js';
import { GEZAGSANTWOORDEN } from '../../../personen/domain/gezag.js';
import {
  type Besluitconcept,
  JEUGDWEGEN,
  type Jeugdwerkopslag,
  type Jeugdwerktransacties,
} from '../../application/jeugdwerkopslag.js';
import { ANDERE_OUDER_UITKOMSTEN, CONTACTMANIEREN } from '../../domain/andere-ouder.js';
import { BEVOEGDHEIDSUITKOMSTEN, BRONANTWOORDEN } from '../../domain/bevoegdheid.js';
import { BLOKKADEREDENEN } from '../../domain/blokkade.js';
import {
  EENHEDEN,
  FREQUENTIES,
  type Jeugdbesluit,
  maakBekend,
  type VastgesteldJeugdbesluit,
} from '../../domain/besluit.js';
import { JEUGD_TEAMROLLEN } from '../../domain/jeugdteam.js';
import { AFRONDINGSUITKOMSTEN } from '../../domain/afronding.js';
import { AF_TE_SLUITEN_TAKEN, GETOETSTE_GEMEENTEHANDELINGEN } from '../../domain/taken.js';
import { JEUGDSLUITREDENEN } from '../../domain/zaakeinde.js';
import { WOONPLAATS_GRONDEN, WOONPLAATS_UITKOMSTEN } from '../../domain/woonplaats.js';
import { aanbiedertoewijzingsopslagIn } from './aanbiedertoewijzing-opslag.js';
import { jeugddossieropslagIn } from './jeugddossier-opslag.js';
import { aanvulopslagIn } from './aanvulling-opslag.js';
import { jeugdeindeVan, jeugdzaakeindeopslagIn } from './jeugdzaakeinde-opslag.js';
import { reactieopslagIn } from './reactie-en-uitstel-opslag.js';
import { verwijzingsopslagIn } from './verwijzing-opslag.js';
import { leesProductenPerAanbieder } from './producten-lezen.js';
import {
  blokkadeVan,
  documentenVanJeugd,
  documentUit,
  uitLijst,
  vergrendelJeugdaanvraag,
  vergrendelJeugdblokkade,
  voegBerichtToe,
  voegVaststellingToe,
  zaakUit,
  zakenVanJeugd,
  zonderDatabasefout,
} from './jeugd-opslag.js';
import { leesAfgerondeAanvragen } from './afgeronde-aanvragen-lezen.js';

// De tabellen van Jeugd voor de medewerkers (migratie 0045 en 0046; R-041) in één transactie per gemeente. De app-rol leest
// en voegt toe; ze wijzigt alleen het team van een aanvraag (migratie 0075). Met een advisory lock per aanvraag wachten alle
// handelingen op elkaar, ook die alleen iets toevoegen.

const metToewijzing = (trx: Transaction<Schema>) =>
  zakenVanJeugd(trx)
    .leftJoin('jeugdbetrokkenheid as o', (join) => join.onRef('o.aanvraag', '=', 'a.id').on('o.rol', '=', 'aanvrager'))
    .leftJoinLateral(
      (eb) =>
        eb
          .selectFrom('jeugdtoewijzing as t')
          .select(['t.nummer', 't.consulent'])
          .whereRef('t.aanvraag', '=', 'a.id')
          .orderBy('t.nummer', 'desc')
          .limit(1)
          .as('nu'),
      (join) => join.onTrue(),
    )
    .leftJoin('jeugdoppakking as p', (join) =>
      join.onRef('p.aanvraag', '=', 'a.id').onRef('p.nummer', '=', 'nu.nummer'),
    )
    .leftJoin('gesloten_jeugddossier as s', 's.aanvraag', 'a.id')
    .select([
      'a.weg',
      'a.hulpvraag',
      'o.persoon as aanvrager',
      'nu.nummer as toewijzing',
      'nu.consulent as consulent',
      'p.nummer as opgepakt',
      's.gesloten_op as gesloten',
      's.reden as gesloten_zonder_besluit',
      's.retouren_gezien',
    ])
    .orderBy('a.id');

type Rij = Awaited<ReturnType<ReturnType<typeof metToewijzing>['execute']>>[number];

const uitRij = (rij: Rij) => ({
  ...zaakUit(rij),
  weg: uitLijst(JEUGDWEGEN, rij.weg),
  hulpvraag: rij.hulpvraag,
  aanvrager: rij.aanvrager,
  toewijzing:
    rij.toewijzing === null || rij.consulent === null
      ? null
      : { nummer: rij.toewijzing, consulent: rij.consulent, opgepakt: rij.opgepakt !== null },
  geslotenOp: rij.gesloten?.toISOString() ?? null,
  geslotenZonderBesluit:
    rij.gesloten_zonder_besluit === null ? null : uitLijst(JEUGDSLUITREDENEN, rij.gesloten_zonder_besluit),
  retourenBijSluiten: rij.retouren_gezien,
});

/** De inhoud is precies wat `voegBesluitToe` schreef; per post zonder laatste dag voor bezwaar, want die volgt uit de verzending. */
function bekendgemaakt(rij: {
  readonly inhoud: unknown;
  readonly kanaal: string;
  readonly verzonden_op: string | null;
}): Jeugdbesluit | undefined {
  if (rij.kanaal !== 'post') return rij.inhoud as Jeugdbesluit;
  if (rij.verzonden_op === null) return undefined;
  return maakBekend(rij.inhoud as VastgesteldJeugdbesluit, kalenderdatum(rij.verzonden_op));
}

/** De check van migratie 0134 houdt de kolommen bij de uitkomst. */
const afwijzingUit = (rij: Selectable<JeugdbesluitconceptTabel>): Afwijzingskeuze | null =>
  rij.uitkomst !== 'afwijzing'
    ? null
    : {
        gronden: (rij.afwijzingsgronden ?? []).map((grond) => uitLijst(AFWIJZINGSGRONDEN, grond)),
        gevraagd: rij.gevraagd,
        gevraagdOp: (rij.gevraagd_op ?? []).map(kalenderdatum),
        steuntOpAfwijkendeGegevens: rij.steunt_op_afwijkende_gegevens,
      };

const conceptUit = (rij: Selectable<JeugdbesluitconceptTabel>): Besluitconcept => ({
  versie: rij.versie,
  inhoud: {
    uitkomst: uitLijst(UITKOMSTEN, rij.uitkomst),
    afwijzing: afwijzingUit(rij),
    aanbieder: rij.aanbieder,
    motivering: rij.motivering,
    ingangsdatum: rij.ingangsdatum === null ? null : kalenderdatum(rij.ingangsdatum),
    einddatum: rij.einddatum === null ? null : kalenderdatum(rij.einddatum),
    omvang: {
      volume: rij.omvang_volume,
      eenheid: rij.omvang_eenheid === null ? null : uitLijst(EENHEDEN, rij.omvang_eenheid),
      frequentie: rij.omvang_frequentie === null ? null : uitLijst(FREQUENTIES, rij.omvang_frequentie),
    },
    redenNietViaBerichtenverkeer: rij.reden_niet_via_berichtenverkeer,
    telefoonOuder: rij.telefoon_ouder,
    gezagsdrager: rij.gezagsdrager,
  },
  tijdstip: rij.tijdstip.toISOString(),
});

const datumOfNull = (waarde: string | null) => (waarde === null ? null : kalenderdatum(waarde));
/** Een aanbieding van vóór migratie 0118 heeft geen product. */
const aanbodUit = (aanbieder: string | null, categorie: string | null, code: string | null): Aanbod | null =>
  aanbieder === null || categorie === null || code === null ? null : { aanbieder, categorie, code };

const aanbodVan = (product: Aanbod | undefined): Aanbod | null =>
  product === undefined ? null : aanbodUit(product.aanbieder, product.categorie, product.code);

function opslagIn(trx: Transaction<Schema>, gemeente: GemeenteId): Jeugdwerkopslag {
  const vergrendel = async (sleutel: string) => {
    await sql`select pg_advisory_xact_lock(hashtextextended(${sleutel}, 0))`.execute(trx);
  };
  return {
    ...aanbiedertoewijzingsopslagIn(trx),
    ...jeugddossieropslagIn(trx, gemeente),
    ...reactieopslagIn(trx),
    ...aanvulopslagIn(trx),
    ...jeugdzaakeindeopslagIn(trx),
    ...verwijzingsopslagIn(trx),
    artikelVerordening: async () =>
      (await trx.selectFrom('gemeente_instelling').select('jeugd_verordening_artikel').executeTakeFirst())
        ?.jeugd_verordening_artikel ?? null,
    // Dezelfde sleutel als het beheer (`beheer-opslag.ts`, BE-T3).
    vergrendelTeam: (team) => vergrendel(`verdelen:${team}`),
    vergrendelAanvraag: (aanvraag) => vergrendelJeugdaanvraag(trx, aanvraag),
    aanvraag: async (id) => {
      const rij = await metToewijzing(trx).where('a.id', '=', id).executeTakeFirst();
      return rij && uitRij(rij);
    },
    aanvragenBij: async (consulent) =>
      (await metToewijzing(trx).where('nu.consulent', '=', consulent).execute()).map(uitRij),
    aanvragenInTeams: async (teams) =>
      teams.length === 0
        ? []
        : (
            await metToewijzing(trx)
              .where('a.team', 'in', [...teams])
              .execute()
          ).map(uitRij),
    bekendgemaakt: async (aanvragen) => {
      const rijen = await trx
        .selectFrom('jeugdbesluit as b')
        .leftJoin('jeugdbesluit_verzending as v', 'v.aanvraag', 'b.aanvraag')
        .select('b.aanvraag')
        .where(sql<boolean>`b.aanvraag = any(${[...aanvragen]})`)
        // Zoals `bekendgemaakt` hierboven: per post telt pas vanaf de verzending.
        .where((eb) => eb.or([eb('b.kanaal', '<>', 'post'), eb('v.verzonden_op', 'is not', null)]))
        .execute();
      return new Set(rijen.map((r) => r.aanvraag));
    },
    misschienBijEenAnder: async (aanvragen) => {
      const deze = [...aanvragen];
      const aangeboden = await trx
        .selectFrom('jeugdaanbieding as ab')
        .leftJoin('jeugdbesluit as b', 'b.aanvraag', 'ab.aanvraag')
        .select('ab.aanvraag')
        .distinct()
        .where(sql<boolean>`ab.aanvraag = any(${deze})`)
        .where('b.aanvraag', 'is', null)
        .execute();
      const zonderAntwoord = await trx
        .selectFrom('jeugdaanbiedertoewijzing as t')
        .innerJoin('jeugduitgaandbericht as u', 'u.toewijzing', 't.id')
        .leftJoin('jeugdretourbericht as r', 'r.bericht', 'u.id')
        .select('t.aanvraag')
        .distinct()
        .where(sql<boolean>`t.aanvraag = any(${deze})`)
        .where('r.bericht', 'is', null)
        .execute();
      return new Set([...aangeboden, ...zonderAntwoord].map((rij) => rij.aanvraag));
    },
    afgerondeAanvragen: (teams, vanaf) => leesAfgerondeAanvragen(trx, teams, vanaf),
    stapmomenten: async (aanvragen) => {
      const rijen = await trx
        .selectFrom('jeugdaanvraag as a')
        .where(sql<boolean>`a.id = any(${[...aanvragen]})`)
        .select((eb) => [
          'a.id',
          eb
            .selectFrom('jeugdtoewijzing as t')
            .select((e) => e.fn.min('t.tijdstip').as('op'))
            .whereRef('t.aanvraag', '=', 'a.id')
            .where('t.consulent', 'is not', null)
            .as('eerste_consulent'),
          // De eerste keer zonder consulent na de laatste met een: verder verplaatsen telt niet opnieuw.
          eb
            .selectFrom('jeugdtoewijzing as t')
            .select((e) => e.fn.min('t.tijdstip').as('op'))
            .whereRef('t.aanvraag', '=', 'a.id')
            .where('t.consulent', 'is', null)
            .where(({ not, exists, selectFrom }) =>
              not(
                exists(
                  selectFrom('jeugdtoewijzing as later')
                    .select('later.nummer')
                    .whereRef('later.aanvraag', '=', 't.aanvraag')
                    .whereRef('later.nummer', '>', 't.nummer')
                    .where('later.consulent', 'is not', null),
                ),
              ),
            )
            .as('zonder_consulent'),
          eb
            .selectFrom('jeugdaanbieding as b')
            .select((e) => e.fn.max('b.tijdstip').as('op'))
            .whereRef('b.aanvraag', '=', 'a.id')
            .as('aangeboden'),
          eb
            .selectFrom('jeugdterugsturing as t')
            .select((e) => e.fn.max('t.tijdstip').as('op'))
            .whereRef('t.aanvraag', '=', 'a.id')
            .as('teruggestuurd'),
          eb
            .selectFrom('jeugdbesluit as b')
            .select('b.dagtekening')
            .whereRef('b.aanvraag', '=', 'a.id')
            .as('vastgesteld'),
          eb
            .exists(eb.selectFrom('jeugdintrekking as i').select('i.aanvraag').whereRef('i.aanvraag', '=', 'a.id'))
            .as('ingetrokken'),
        ])
        .execute();
      const iso = (tijdstip: Date | null) => (tijdstip === null ? null : new Date(tijdstip).toISOString());
      return new Map(
        rijen.map((rij) => [
          rij.id,
          {
            eersteConsulent: iso(rij.eerste_consulent),
            zonderConsulentSinds: iso(rij.zonder_consulent),
            aangeboden: iso(rij.aangeboden),
            teruggestuurd: iso(rij.teruggestuurd),
            vastgesteldOp: rij.vastgesteld === null ? null : kalenderdatum(rij.vastgesteld),
            ingetrokken: Boolean(rij.ingetrokken),
          },
        ]),
      );
    },
    retouren: async (aanvragen) => {
      const deze = [...aanvragen];
      const aantallen = await trx
        .selectFrom('jeugdretourbericht as r')
        .innerJoin('jeugduitgaandbericht as b', 'b.id', 'r.bericht')
        .innerJoin('jeugdaanbiedertoewijzing as t', 't.id', 'b.toewijzing')
        .select(['t.aanvraag', ({ fn }) => fn.countAll<string>().as('aantal')])
        .where(sql<boolean>`t.aanvraag = any(${deze})`)
        .groupBy('t.aanvraag')
        .execute();
      const gezien = await trx
        .selectFrom('jeugdtaakafsluiting')
        .select(['aanvraag', ({ fn }) => fn.max('retouren_gezien').as('gezien')])
        .where('taak', '=', 'retourbericht na sluiten')
        .where(sql<boolean>`aanvraag = any(${deze})`)
        .groupBy('aanvraag')
        .execute();
      const gezienBij = new Map(gezien.map((g) => [g.aanvraag, g.gezien ?? 0]));
      return new Map(
        aantallen.map((a) => [a.aanvraag, { aantal: Number(a.aantal), gezien: gezienBij.get(a.aanvraag) ?? 0 }]),
      );
    },
    openKennisgevingen: async (teams) =>
      teams.length === 0
        ? []
        : (
            await trx
              .selectFrom('jeugdbericht as b')
              .innerJoin('jeugdaanvraag as a', 'a.id', 'b.aanvraag')
              .select(['b.aanvraag', 'a.zaaknummer', 'b.toegankelijk_op'])
              .where('a.team', 'in', [...teams])
              .where(({ exists, not, selectFrom }) =>
                not(
                  exists(
                    selectFrom('jeugdkennisgeving as k')
                      .select('k.bericht')
                      .whereRef('k.bericht', '=', 'b.id')
                      .where('k.uitkomst', '<>', 'mislukt'),
                  ),
                ),
              )
              .execute()
          ).map((b) => ({
            zaak: b.aanvraag,
            zaaknummer: b.zaaknummer,
            toegankelijkOp: b.toegankelijk_op.toISOString(),
          })),
    teamsGeleidDoor: async (medewerker) =>
      trx
        .selectFrom('teamlid as l')
        .innerJoin('team as t', 't.id', 'l.team')
        .select(['t.id', 't.naam'])
        .where('l.medewerker', '=', medewerker)
        .where('l.rol', '=', JEUGD_TEAMROLLEN.leidt)
        .where('t.domein', '=', 'jeugd')
        .execute(),
    consulentenVan: async (teams) =>
      teams.length === 0
        ? []
        : (
            await trx
              .selectFrom('teamlid as l')
              .leftJoin('medewerker as m', 'm.id', 'l.medewerker')
              .select(['l.team', 'l.medewerker', 'm.weergavenaam'])
              .where('l.team', 'in', [...teams])
              .where('l.rol', '=', JEUGD_TEAMROLLEN.behandelt)
              .execute()
          ).map((r) => ({ team: r.team, id: r.medewerker, naam: r.weergavenaam })),
    wieIs: (persoon) => personenopslagIn(trx).wieIs(persoon),
    teamsMetTeamleider: () => teamsMetTeamleider(trx, 'jeugd'),
    jeugdteam: (id) => teamVanDomein(trx, 'jeugd', id),
    volgendNummer: async (aanvraag) => {
      const rij = await trx
        .selectFrom('jeugdtoewijzing')
        .select((eb) => eb.fn.max('nummer').as('laatste'))
        .where('aanvraag', '=', aanvraag)
        .executeTakeFirst();
      return (rij?.laatste ?? 0) + 1;
    },
    voegToewijzingToe: async (t) => {
      await trx.insertInto('jeugdtoewijzing').values(t).execute();
    },
    naarTeam: async ({ vanTeam, naarTeam, ...t }) => {
      await trx.updateTable('jeugdaanvraag').set({ team: naarTeam }).where('id', '=', t.aanvraag).execute();
      await trx
        .insertInto('jeugdtoewijzing')
        .values({ ...t, consulent: null, van_team: vanTeam, naar_team: naarTeam })
        .execute();
    },
    voegOppakkingToe: async (aanvraag, nummer, tijdstip) => {
      await trx.insertInto('jeugdoppakking').values({ aanvraag, nummer, tijdstip }).execute();
    },
    laatsteAntwoordOverGezag: async ({ ouder, jeugdige }) => {
      const rij = await trx
        .selectFrom('jeugdbevoegdheid')
        .select(['antwoord', 'in_onderzoek', 'tijdstip'])
        .where('ouder', '=', ouder)
        .where('jeugdige', '=', jeugdige)
        .where('antwoord', '<>', 'bron niet bereikbaar')
        .orderBy('tijdstip', 'desc')
        .orderBy('id', 'desc')
        .limit(1)
        .executeTakeFirst();
      return (
        rij && {
          antwoord: uitLijst(GEZAGSANTWOORDEN, rij.antwoord),
          inOnderzoek: rij.in_onderzoek,
          op: rij.tijdstip.toISOString(),
        }
      );
    },
    uitkomstenAndereOuder: async (aanvraag) =>
      (
        await trx
          .selectFrom('jeugdandereouder')
          .select(['nummer', 'uitkomst', 'dag', 'manier', 'tijdstip'])
          .where('aanvraag', '=', aanvraag)
          .orderBy('nummer')
          .execute()
      ).map((r) => ({
        nummer: r.nummer,
        uitkomst: uitLijst(ANDERE_OUDER_UITKOMSTEN, r.uitkomst),
        dag: kalenderdatum(r.dag),
        manier: uitLijst(CONTACTMANIEREN, r.manier),
        tijdstip: r.tijdstip.toISOString(),
      })),
    voegUitkomstAndereOuderToe: async (u) => {
      await trx.insertInto('jeugdandereouder').values(u).execute();
    },
    vergrendelBlokkade: (wie) => vergrendelJeugdblokkade(trx, wie),
    laatsteBlokkade: async ({ ouder, jeugdige }) => {
      const rij = await blokkadeVan(trx, ouder, jeugdige);
      if (rij === undefined) return undefined;
      const blokkade =
        rij.soort === 'geblokkeerd'
          ? { reden: uitLijst(BLOKKADEREDENEN, rij.reden), sinds: rij.tijdstip.toISOString() }
          : null;
      return { nummer: rij.nummer, blokkade };
    },
    voegBlokkadeToe: async (b) => {
      await trx
        .insertInto('jeugdblokkade')
        .values({ ...b, soort: b.reden === null ? 'opgeheven' : 'geblokkeerd' })
        .execute();
    },
    laatsteBeoordeling: async (aanvraag) => {
      const rij = await trx
        .selectFrom('jeugdbeoordeling')
        .selectAll()
        .where('aanvraag', '=', aanvraag)
        .orderBy('versie', 'desc')
        .limit(1)
        .executeTakeFirst();
      return (
        rij && {
          versie: rij.versie,
          beoordeling: {
            hulpvraag: rij.hulpvraag,
            problemen: rij.problemen,
            nodigeHulp: rij.nodige_hulp,
            eigenMogelijkheden: rij.eigen_mogelijkheden,
            andereWet: rij.andere_wet,
            betrokkenheidKind: rij.betrokkenheid_kind,
            verantwoordelijke: rij.verantwoordelijke,
          },
          tijdstip: rij.tijdstip.toISOString(),
        }
      );
    },
    voegBeoordelingToe: async ({ aanvraag, versie, beoordeling: b, actor, tijdstip }) => {
      await trx
        .insertInto('jeugdbeoordeling')
        .values({
          aanvraag,
          versie,
          hulpvraag: b.hulpvraag,
          problemen: b.problemen,
          nodige_hulp: b.nodigeHulp,
          eigen_mogelijkheden: b.eigenMogelijkheden,
          andere_wet: b.andereWet,
          betrokkenheid_kind: b.betrokkenheidKind,
          verantwoordelijke: b.verantwoordelijke,
          actor,
          tijdstip,
        })
        .execute();
    },
    documenten: async (aanvraag) =>
      (await documentenVanJeugd(trx).where('d.aanvraag', '=', aanvraag).execute()).map(documentUit),
    document: async (id) => {
      const rij = await documentenVanJeugd(trx).where('d.id', '=', id).executeTakeFirst();
      return rij && documentUit(rij);
    },
    voegDocumentToe: async (d) => {
      await trx
        .insertInto('jeugddocument')
        .values({
          id: d.id,
          aanvraag: d.aanvraag,
          soort: d.soort,
          mediatype: d.mediatype,
          grootte: d.grootte,
          sha256: d.sha256,
          objectsleutel: d.objectsleutel,
          objectversie: d.objectversie,
          actor: d.actor,
          tijdstip: d.toegevoegdOp,
        })
        .execute();
    },
    geefDocumentVrij: async (vrijgave) => {
      await trx.insertInto('jeugddocumentvrijgave').values(vrijgave).execute();
    },
    laatsteWoonplaats: async (aanvraag) => {
      const rij = await trx
        .selectFrom('jeugdwoonplaats')
        .select(['nummer', 'uitkomst', 'grond', 'tijdstip'])
        .where('aanvraag', '=', aanvraag)
        .orderBy('nummer', 'desc')
        .limit(1)
        .executeTakeFirst();
      return (
        rij && {
          nummer: rij.nummer,
          uitkomst: uitLijst(WOONPLAATS_UITKOMSTEN, rij.uitkomst),
          grond: uitLijst(WOONPLAATS_GRONDEN, rij.grond),
          tijdstip: rij.tijdstip.toISOString(),
        }
      );
    },
    voegWoonplaatsToe: async (rij) => {
      await trx.insertInto('jeugdwoonplaats').values(rij).execute();
    },
    aanbiedersVoor: async (voorziening) => {
      const perioden = await leesProductenPerAanbieder(trx, voorziening);
      const vandaag = vandaagInNederland();
      const rijen = await trx.selectFrom('aanbieder').select(['id', 'naam', 'laatste_dag']).orderBy('naam').execute();
      return rijen.flatMap(({ id, naam, laatste_dag }) => {
        // Zonder ingangsdatum telt vandaag; wat later nog verandert, blijkt bij het aanbieden.
        const gevonden = teKiezenOp(perioden.get(id) ?? [], vandaag);
        if (gevonden === undefined) return [];
        const { product, eersteDag } = gevonden;
        const laatsteDag = vroegsteLaatsteDag(product.laatsteDag, datumOfNull(laatste_dag));
        return [{ id, naam, eersteDag, laatsteDag }];
      });
    },
    ondertekening: () => leesOndertekening(trx, 'jeugd'),
    signaalgrenzen: () => leesSignaalgrenzen(trx),
    besluitstukken: async (aanvraag) => {
      const concepten = await trx
        .selectFrom('jeugdbesluitconcept')
        .selectAll()
        .select(sql<string[] | null>`gevraagd_op::text[]`.as('gevraagd_op'))
        .where('aanvraag', '=', aanvraag)
        .orderBy('versie')
        .execute();
      const aanbiedingen = await trx
        .selectFrom('jeugdaanbieding as a')
        .innerJoin('jeugdaanvraag as j', 'j.id', 'a.aanvraag')
        .innerJoin('jeugdbesluitconcept as c', (join) =>
          join.onRef('c.aanvraag', '=', 'a.aanvraag').onRef('c.versie', '=', 'a.concept'),
        )
        .leftJoin('aanbieder as b', 'b.id', 'c.aanbieder')
        .leftJoin('jeugdterugsturing as t', (join) =>
          join
            .onRef('t.aanvraag', '=', 'a.aanvraag')
            .onRef('t.concept', '=', 'a.concept')
            .onRef('t.beoordeling', '=', 'a.beoordeling'),
        )
        .selectAll('a')
        .select(['t.reden', 't.tijdstip as teruggestuurd_op', 'c.ingangsdatum'])
        .select(['c.aanbieder', 'j.voorziening', 'b.laatste_dag as aanbieder_stopt'])
        .where('a.aanvraag', '=', aanvraag)
        .orderBy('a.tijdstip')
        .orderBy('a.concept')
        .orderBy('a.beoordeling')
        .execute();
      const voorziening = aanbiedingen[0]?.voorziening;
      const perioden =
        voorziening === undefined ? new Map<string, never>() : await leesProductenPerAanbieder(trx, voorziening);
      /** Het product van deze aanbieder als de hulp ingaat, zoals de gemeente het nu heeft vastgelegd (R-075 van wmo-melding). */
      const productVan = (a: { aanbieder: string | null; ingangsdatum: string | null }) =>
        geldendOp(perioden.get(a.aanbieder ?? '') ?? [], datumOfNull(a.ingangsdatum) ?? vandaagInNederland());
      const beoordelaars = await trx
        .selectFrom('jeugdbeoordeling')
        .select('actor')
        .where('aanvraag', '=', aanvraag)
        .execute();
      const besluit = await trx
        .selectFrom('jeugdbesluit as b')
        .leftJoin('jeugdbesluit_verzending as v', 'v.aanvraag', 'b.aanvraag')
        .select(['b.inhoud', 'b.kanaal', 'v.verzonden_op'])
        .where('b.aanvraag', '=', aanvraag)
        .executeTakeFirst();
      const intrekking = await trx
        .selectFrom('jeugdintrekking as i')
        .leftJoin('jeugdbericht as b', (join) =>
          join.onRef('b.aanvraag', '=', 'i.aanvraag').on('b.soort', '=', 'aanvraag ingetrokken'),
        )
        .select(['i.ingetrokken_op', 'i.weg', 'i.tijdstip', 'b.id as bericht'])
        .where('i.aanvraag', '=', aanvraag)
        .executeTakeFirst();
      const einde = await jeugdeindeVan(trx, aanvraag);
      const laatste = concepten.at(-1);
      return {
        laatste: laatste && conceptUit(laatste),
        voorbereiders: [...new Set([...beoordelaars, ...concepten, ...aanbiedingen].map((r) => r.actor))],
        aanbiedingen: aanbiedingen.map((a) => ({
          concept: a.concept,
          beoordeling: a.beoordeling,
          ondertekening: a.ondertekening_vastgelegd ? { functie: a.functie, mandaatbesluit: a.mandaatbesluit } : null,
          aanbod: aanbodUit(a.aanbieder, a.categorie, a.code),
          artikelVerordening: a.artikel_verordening,
          ingangsdatum: datumOfNull(a.ingangsdatum),
          huidigAanbod: aanbodVan(productVan(a)),
          laatsteDag: vroegsteLaatsteDag(productVan(a)?.laatsteDag ?? null, datumOfNull(a.aanbieder_stopt)),
          tijdstip: a.tijdstip.toISOString(),
          teruggestuurd:
            a.reden === null || a.teruggestuurd_op === null
              ? null
              : { reden: a.reden, tijdstip: a.teruggestuurd_op.toISOString() },
        })),
        // De inhoud is precies wat `voegBesluitToe` schreef; de app-rol kan haar niet wijzigen.
        vastgesteld: besluit?.inhoud as VastgesteldJeugdbesluit | undefined,
        bekendmaking: besluit && bekendgemaakt(besluit),
        verzondenOp: besluit?.verzonden_op ? kalenderdatum(besluit.verzonden_op) : undefined,
        einde: einde?.soort ?? null,
        intrekking: intrekking && {
          ingetrokkenOp: kalenderdatum(intrekking.ingetrokken_op),
          weg: uitLijst(INTREKWEGEN, intrekking.weg),
          vastgelegdOp: intrekking.tijdstip.toISOString(),
          kanaal: intrekking.bericht === null ? 'post' : 'portaal',
        },
      };
    },
    voegIntrekkingToe: async (i) => {
      await trx
        .insertInto('jeugdintrekking')
        .values({
          aanvraag: i.aanvraag,
          ingetrokken_op: i.ingetrokkenOp,
          weg: i.weg,
          actor: i.actor,
          tijdstip: i.tijdstip,
        })
        .execute();
    },
    aanvragenMetAanbieding: async () =>
      (
        await metToewijzing(trx)
          .where('a.id', 'in', (eb) => eb.selectFrom('jeugdaanbieding').select('aanvraag'))
          .where('a.id', 'not in', (eb) => eb.selectFrom('jeugdbesluit').select('aanvraag'))
          .execute()
      ).map(uitRij),
    voegBesluitconceptToe: async ({ aanvraag, versie, inhoud, actor, tijdstip }) => {
      await trx
        .insertInto('jeugdbesluitconcept')
        .values({
          aanvraag,
          versie,
          aanbieder: inhoud.aanbieder,
          motivering: inhoud.motivering,
          ingangsdatum: inhoud.ingangsdatum,
          einddatum: inhoud.einddatum,
          omvang_volume: inhoud.omvang.volume,
          omvang_eenheid: inhoud.omvang.eenheid,
          omvang_frequentie: inhoud.omvang.frequentie,
          reden_niet_via_berichtenverkeer: inhoud.redenNietViaBerichtenverkeer,
          telefoon_ouder: inhoud.telefoonOuder,
          gezagsdrager: inhoud.gezagsdrager,
          uitkomst: inhoud.uitkomst,
          afwijzingsgronden: inhoud.afwijzing && [...inhoud.afwijzing.gronden],
          gevraagd: inhoud.afwijzing?.gevraagd ?? null,
          gevraagd_op: inhoud.afwijzing && [...inhoud.afwijzing.gevraagdOp],
          steunt_op_afwijkende_gegevens: inhoud.afwijzing?.steuntOpAfwijkendeGegevens ?? null,
          actor,
          tijdstip,
        })
        .execute();
    },
    voegAanbiedingToe: async ({ ondertekening, aanbod, artikelVerordening, ...aanbieding }) => {
      await trx
        .insertInto('jeugdaanbieding')
        .values({
          ...aanbieding,
          ...ondertekening,
          ondertekening_vastgelegd: true,
          categorie: aanbod?.categorie ?? null,
          code: aanbod?.code ?? null,
          artikel_verordening: artikelVerordening,
        })
        .execute();
    },
    voegTerugsturingToe: async (terugsturing) => {
      await trx.insertInto('jeugdterugsturing').values(terugsturing).execute();
    },
    voegBesluitToe: async (b) => {
      await trx
        .insertInto('jeugdbesluit')
        .values({
          aanvraag: b.aanvraag,
          concept: b.concept,
          inhoud: JSON.stringify(b.besluit),
          dagtekening: b.besluit.dagtekening,
          kanaal: b.kanaal,
          bekendgemaakt_op: b.bekendgemaaktOp,
          vastgesteld_door: b.actor,
          programmaversie: b.programmaversie,
          rol: b.rol,
        })
        .execute();
    },
    voegVerzendingToe: async (v) => {
      await trx
        .insertInto('jeugdbesluit_verzending')
        .values({ aanvraag: v.aanvraag, verzonden_op: v.verzondenOp, actor: v.actor, tijdstip: v.tijdstip })
        .execute();
    },
    voegBerichtToe: (bericht) => voegBerichtToe(trx, bericht),
    voegVaststellingToe: (vaststelling) => voegVaststellingToe(trx, vaststelling),
    toetsenBijHandelingen: async (aanvraag) =>
      (
        await trx
          .selectFrom('jeugdbevoegdheid')
          .select(['handeling', 'antwoord', 'uitkomst', 'tijdstip'])
          .where('aanvraag', '=', aanvraag)
          .where('handeling', 'in', GETOETSTE_GEMEENTEHANDELINGEN)
          .orderBy('tijdstip')
          .orderBy('id')
          .execute()
      ).map((r) => ({
        handeling: uitLijst(GETOETSTE_GEMEENTEHANDELINGEN, r.handeling),
        antwoord: uitLijst(BRONANTWOORDEN, r.antwoord),
        uitkomst: uitLijst(BEVOEGDHEIDSUITKOMSTEN, r.uitkomst),
        tijdstip: r.tijdstip.toISOString(),
      })),
    taakafsluitingen: async (aanvraag) =>
      (
        await trx
          .selectFrom('jeugdtaakafsluiting')
          .select([
            'taak',
            'toewijzingstaak',
            'retouren_gezien',
            'uitkomst',
            'toelichting',
            'ingetrokken_bericht',
            'tijdstip',
          ])
          .where('aanvraag', '=', aanvraag)
          .orderBy('tijdstip')
          .execute()
      ).map((r) => ({
        taak: uitLijst(AF_TE_SLUITEN_TAKEN, r.taak),
        toewijzingstaak: r.toewijzingstaak,
        retourenGezien: r.retouren_gezien,
        afronding:
          r.uitkomst === null || r.toelichting === null
            ? null
            : { uitkomst: uitLijst(AFRONDINGSUITKOMSTEN, r.uitkomst), toelichting: r.toelichting },
        ingetrokkenBericht: r.ingetrokken_bericht,
        tijdstip: r.tijdstip.toISOString(),
      })),
    voegTaakafsluitingToe: async ({ retourenGezien, afronding, ingetrokkenBericht, ...afsluiting }) => {
      await trx
        .insertInto('jeugdtaakafsluiting')
        .values({
          ...afsluiting,
          ...afronding,
          retouren_gezien: retourenGezien,
          ingetrokken_bericht: ingetrokkenBericht,
        })
        .execute();
    },
    schrijfAudit: async (regel) => {
      await trx.insertInto('audit').values(auditrij(gemeente, regel)).execute();
    },
  };
}

export class JeugdwerkOpslag implements Jeugdwerktransacties {
  readonly #databases: GemeenteDatabases;

  constructor(databases: GemeenteDatabases) {
    this.#databases = databases;
  }

  async binnen<T>(gemeente: GemeenteId, werk: (opslag: Jeugdwerkopslag) => Promise<T>): Promise<T> {
    return zonderDatabasefout(() =>
      this.#databases
        .voor(gemeente)
        .transaction()
        .execute((trx) => werk(opslagIn(trx, gemeente))),
    );
  }
}
