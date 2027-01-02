import { leesSignaalgrenzen } from '../../../signaalgrens/adapters/database/signaalgrens-lezen.js';
import { sql, type Transaction } from 'kysely';
import { auditrij } from '../../../audit/audittrail.js';
import type { Schema } from '../../../database/schema.js';
import type { GemeenteId } from '../../../gemeente/gemeente.js';
import type { GemeenteDatabases } from '../../../gemeente/gemeente-databases.js';
import { leesOndertekening } from '../../../ondertekening/adapters/database/ondertekening-lezen.js';
import { personenopslagIn } from '../../../personen/adapters/database/personen-opslag.js';
import type { Inkomenswerkopslag, Inkomenswerktransacties } from '../../application/inkomenswerkopslag.js';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import { ANTWOORDEN, type Antwoord } from '../../domain/beoordeling.js';
import { leesInkomenscategorieen } from './bewaring-opslag.js';
import {
  leesGeslotenZaken,
  leesUitzonderingen,
  leesVernietigingsoordelen,
  schrijfVernietigingsoordeel,
} from './vernietigingslijst-opslag.js';
import { TOEVOEGINGSOORTEN } from '../../domain/raadsbesluit.js';
import { INKOMEN_TEAMROLLEN } from '../../domain/inkomensteam.js';
import {
  aanvraagUit,
  aanvragenVanInkomen,
  leesDocumenten,
  leesFeiten,
  leesNakomendeStukken,
  neemLock,
  schrijfBericht,
  schrijfDocument,
  schrijfFeiten,
  vergrendelAanvraag,
  zonderDatabasefout,
} from './inkomens-opslag.js';
import { uitLijst } from './uit-lijst.js';
import { leesAanvullingen, schrijfAanvulverzoek } from './aanvulling-opslag.js';
import { leesVastgesteldeBesluiten, schrijfBekendmaking, schrijfVerzendverbetering } from './bekendmaking-opslag.js';
import {
  leesAanvraagMetZaaknummer,
  leesAanvragenMetRekeningnummer,
  leesBetaalopdrachten,
  leesBetaalverlopen,
  leesBetaalstop,
  leesBetalingenNaHerstel,
  leesGevondenBetalingen,
  schrijfHervattingen,
  schrijfNagegaan,
  leesGeweigerdeRekeningnummers,
  leesInkomensrekening,
  schrijfBetaalafhandeling,
  schrijfBetaalbeslissing,
  schrijfBetaalopdracht,
  schrijfBetaalrekening,
  schrijfBetaalvrijgave,
  schrijfUitkomst,
  schrijfInkomensrekening,
  leesUitgevoerdOp,
} from './betaling-opslag.js';
import { leesBerekening, schrijfBerekening } from './berekening-opslag.js';
import { leesDraagkrachtperioden, schrijfDraagkrachtverbruik } from './draagkracht-opslag.js';
import {
  leesBesluitstukken,
  schrijfInkomensbesluit,
  schrijfInkomensterugsturing,
  schrijfBesluitconcept,
  schrijfInkomensaanbieding,
} from './besluit-opslag.js';
import { leesParameters } from './parameters.js';
import { leesStapmomenten } from './stap-opslag.js';
import { leesAfgerondeAanvragen } from './afgeronde-aanvragen-lezen.js';

// De tabellen van Inkomen voor de medewerkers (migratie 0092; R-072) in één transactie per gemeente, met de rol inkomen_<gemeente>. Alleen lezen en
// toevoegen. Met een advisory lock per aanvraag wachten alle handelingen op elkaar.

const metToewijzing = (trx: Transaction<Schema>) =>
  aanvragenVanInkomen(trx)
    .leftJoinLateral(
      (eb) =>
        eb
          .selectFrom('inkomenstoewijzing as t')
          .select(['t.nummer', 't.consulent'])
          .whereRef('t.aanvraag', '=', 'a.id')
          .orderBy('t.nummer', 'desc')
          .limit(1)
          .as('nu'),
      (join) => join.onTrue(),
    )
    .leftJoin('inkomensoppakking as p', (join) =>
      join.onRef('p.aanvraag', '=', 'a.id').onRef('p.nummer', '=', 'nu.nummer'),
    )
    .leftJoin('gesloten_inkomensdossier as dicht', 'dicht.aanvraag', 'a.id')
    .select(['nu.nummer as toewijzing', 'nu.consulent as consulent', 'p.nummer as opgepakt', 'dicht.gesloten_op'])
    .orderBy('a.id');

type Rij = Awaited<ReturnType<ReturnType<typeof metToewijzing>['execute']>>[number];

const uitRij = (rij: Rij) => ({
  ...aanvraagUit(rij),
  toewijzing:
    rij.toewijzing === null || rij.consulent === null
      ? null
      : { nummer: rij.toewijzing, consulent: rij.consulent, opgepakt: rij.opgepakt !== null },
  geslotenOp: rij.gesloten_op?.toISOString() ?? null,
});

const antwoordUit = (antwoord: string | null, toelichting: string): Antwoord => ({
  antwoord: antwoord === null ? null : uitLijst(ANTWOORDEN, antwoord),
  toelichting,
});

/** De kennisgever is nog niet klaar met bericht `b`. */
const nogNietGemaild = sql<boolean>`not exists (
  select 1 from inkomenskennisgeving k where k.bericht = b.id and k.uitkomst <> 'mislukt')`;

function opslagIn(trx: Transaction<Schema>, gemeente: GemeenteId): Inkomenswerkopslag {
  const vergrendel = (sleutel: string) => neemLock(trx, sleutel);
  return {
    // Dezelfde sleutel als het beheer (`beheer-opslag.ts`, BE-T3).
    vergrendelTeam: (team) => vergrendel(`verdelen:${team}`),
    // Dezelfde sleutel als de trigger van migratie 0098.
    vergrendelInwoner: (persoon) => vergrendel(`inkomensinwoner:${persoon}`),
    vergrendelAanvraag: (aanvraag) => vergrendelAanvraag(trx, aanvraag),
    aanvraag: async (id) => {
      const rij = await metToewijzing(trx).where('a.id', '=', id).executeTakeFirst();
      return rij && uitRij(rij);
    },
    aanvragenBij: async (consulent) =>
      (
        await metToewijzing(trx).where('nu.consulent', '=', consulent).where('dicht.aanvraag', 'is', null).execute()
      ).map(uitRij),
    aanvragenInTeams: async (teams) =>
      teams.length === 0
        ? []
        : (
            await metToewijzing(trx)
              .where('a.team', 'in', [...teams])
              .where('dicht.aanvraag', 'is', null)
              .execute()
          ).map(uitRij),
    teamsGeleidDoor: async (medewerker) =>
      trx
        .selectFrom('teamlid as l')
        .innerJoin('team as t', 't.id', 'l.team')
        .select(['t.id', 't.naam'])
        .where('l.medewerker', '=', medewerker)
        .where('l.rol', '=', INKOMEN_TEAMROLLEN.leidt)
        .where('t.domein', '=', 'inkomen')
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
              .where('l.rol', '=', INKOMEN_TEAMROLLEN.behandelt)
              .execute()
          ).map((r) => ({ team: r.team, id: r.medewerker, naam: r.weergavenaam })),
    openKennisgevingen: async (teams) =>
      teams.length === 0
        ? []
        : (
            await trx
              .selectFrom('inkomensbericht as b')
              .innerJoin('inkomensaanvraag as a', 'a.id', 'b.aanvraag')
              .select(['b.aanvraag', 'a.zaaknummer', 'b.toegankelijk_op'])
              .where('a.team', 'in', [...teams])
              .where(nogNietGemaild)
              .execute()
          ).map((b) => ({
            zaak: b.aanvraag,
            zaaknummer: b.zaaknummer,
            toegankelijkOp: b.toegankelijk_op.toISOString(),
          })),
    heeftOpenMail: async (aanvraag) =>
      (await trx
        .selectFrom('inkomensbericht as b')
        .select('b.id')
        .where('b.aanvraag', '=', aanvraag)
        .where(nogNietGemaild)
        .limit(1)
        .executeTakeFirst()) !== undefined,
    voegSluitingToe: async (sluiting) => {
      const { aanvraag } = sluiting;
      const eerder = await trx
        .selectFrom('inkomenssluiting')
        .select('volgnummer')
        .where('aanvraag', '=', aanvraag)
        .execute();
      await trx
        .insertInto('inkomenssluiting')
        .values({ ...sluiting, volgnummer: eerder.length + 1 })
        .execute();
    },
    bewaarcategorieen: () => leesInkomenscategorieen(trx),
    geslotenZakenVan: (teams) => leesGeslotenZaken(trx, 'a.team', teams),
    geslotenZaak: async (aanvraag) => (await leesGeslotenZaken(trx, 'a.id', [aanvraag]))[0],
    vernietigingsoordelen: (aanvragen) => leesVernietigingsoordelen(trx, aanvragen),
    uitzonderingen: (volgnummers) => leesUitzonderingen(trx, volgnummers),
    voegVernietigingsoordeelToe: (oordeel) => schrijfVernietigingsoordeel(trx, oordeel),
    voegToewijzingToe: async (toewijzing) => {
      await trx.insertInto('inkomenstoewijzing').values(toewijzing).execute();
    },
    voegOppakkingToe: async (aanvraag, nummer, tijdstip) => {
      await trx.insertInto('inkomensoppakking').values({ aanvraag, nummer, tijdstip }).execute();
    },
    wieIs: (persoon) => personenopslagIn(trx).wieIs(persoon),
    feiten: (aanvraag) => leesFeiten(trx, aanvraag),
    voegFeitToe: (vastlegging, feit) => schrijfFeiten(trx, vastlegging, [feit]),
    raadsbesluiten: async (aanvraag) => {
      const rijen = await trx.selectFrom('inkomensraadsbesluit').selectAll().where('aanvraag', '=', aanvraag).execute();
      return new Map(
        rijen.map((r) => [
          r.volgnummer,
          {
            datum: kalenderdatum(r.datum),
            kenmerk: r.kenmerk,
            soort: uitLijst(TOEVOEGINGSOORTEN, r.toevoeging),
            verlaging: r.verlaging,
            ontvangenDoorAdvocaat: r.ontvangen_door_advocaat === null ? null : kalenderdatum(r.ontvangen_door_advocaat),
          },
        ]),
      );
    },
    voegRaadsbesluitToe: async (aanvraag, volgnummer, besluit) => {
      await trx
        .insertInto('inkomensraadsbesluit')
        .values({
          aanvraag,
          volgnummer,
          datum: besluit.datum,
          kenmerk: besluit.kenmerk,
          toevoeging: besluit.soort,
          verlaging: besluit.verlaging,
          ontvangen_door_advocaat: besluit.ontvangenDoorAdvocaat,
        })
        .execute();
    },
    melding: async (aanvraag) => {
      const rij = await trx
        .selectFrom('inkomensmelding')
        .select(['volgnummer', 'gemeld_op', 'reden'])
        .where('aanvraag', '=', aanvraag)
        .orderBy('volgnummer', 'desc')
        .limit(1)
        .executeTakeFirst();
      return rij && { volgnummer: rij.volgnummer, gemeldOp: kalenderdatum(rij.gemeld_op), reden: rij.reden };
    },
    voegMeldingToe: async (vastgelegd, volgnummer, { gemeldOp, reden }) => {
      await trx
        .insertInto('inkomensmelding')
        .values({ ...vastgelegd, volgnummer, gemeld_op: gemeldOp, reden })
        .execute();
    },
    laatsteBeoordeling: async (aanvraag) => {
      const rij = await trx
        .selectFrom('inkomensbeoordeling')
        .selectAll()
        .where('aanvraag', '=', aanvraag)
        .orderBy('versie', 'desc')
        .limit(1)
        .executeTakeFirst();
      return (
        rij && {
          versie: rij.versie,
          beoordeling: {
            kosten: antwoordUit(rij.kosten, rij.kosten_toelichting),
            noodzaak: antwoordUit(rij.noodzaak, rij.noodzaak_toelichting),
            omstandigheden: antwoordUit(rij.omstandigheden, rij.omstandigheden_toelichting),
            uitzondering: antwoordUit(rij.uitzondering, rij.uitzondering_toelichting),
          },
          tijdstip: rij.tijdstip.toISOString(),
        }
      );
    },
    voegBeoordelingToe: async (vastgelegd, versie, beoordeling) => {
      await trx
        .insertInto('inkomensbeoordeling')
        .values({
          ...vastgelegd,
          versie,
          kosten: beoordeling.kosten.antwoord,
          kosten_toelichting: beoordeling.kosten.toelichting,
          noodzaak: beoordeling.noodzaak.antwoord,
          noodzaak_toelichting: beoordeling.noodzaak.toelichting,
          omstandigheden: beoordeling.omstandigheden.antwoord,
          omstandigheden_toelichting: beoordeling.omstandigheden.toelichting,
          uitzondering: beoordeling.uitzondering.antwoord,
          uitzondering_toelichting: beoordeling.uitzondering.toelichting,
        })
        .execute();
    },
    laatsteBerekening: (aanvraag) => leesBerekening(trx, aanvraag),
    voegBerekeningToe: (vastgelegd, berekening) => schrijfBerekening(trx, vastgelegd, berekening),
    draagkrachtperioden: (personen) => leesDraagkrachtperioden(trx, personen),
    voegDraagkrachtverbruikToe: (verbruik) => schrijfDraagkrachtverbruik(trx, verbruik),
    ondertekening: () => leesOndertekening(trx, 'inkomen'),
    signaalgrenzen: () => leesSignaalgrenzen(trx),
    besluitstukken: (aanvraag, volgnummer) => leesBesluitstukken(trx, aanvraag, volgnummer),
    voegBesluitconceptToe: (concept) => schrijfBesluitconcept(trx, concept),
    voegInkomensaanbiedingToe: (aanbieding) => schrijfInkomensaanbieding(trx, aanbieding),
    vastgesteldeBesluiten: (aanvraag) => leesVastgesteldeBesluiten(trx, aanvraag),
    ooitAangeboden: async (aanvragen) => {
      if (aanvragen.length === 0) return new Set();
      const rijen = await trx
        .selectFrom('inkomensaanbieding')
        .select('aanvraag')
        .distinct()
        .where('aanvraag', 'in', aanvragen)
        .execute();
      return new Set(rijen.map((r) => r.aanvraag));
    },
    afgerondeAanvragen: (teams, vanaf) => leesAfgerondeAanvragen(trx, teams, vanaf),
    stapmomenten: (aanvragen) => leesStapmomenten(trx, aanvragen),
    aanvragenMetAanbieding: async () =>
      (
        await metToewijzing(trx)
          .where(({ exists, selectFrom }) =>
            exists(
              selectFrom('inkomensaanbieding as b')
                .select('b.aanvraag')
                .whereRef('b.aanvraag', '=', 'a.id')
                .where((eb) =>
                  eb.not(
                    eb.exists(
                      eb
                        .selectFrom('inkomensbesluit as v')
                        .select('v.aanvraag')
                        .whereRef('v.aanvraag', '=', 'b.aanvraag')
                        .whereRef('v.volgnummer', '=', 'b.volgnummer'),
                    ),
                  ),
                ),
            ),
          )
          .execute()
      ).map(uitRij),
    feitBijBesluit: async (aanvraag) => {
      const rij = await trx
        .selectFrom('inkomensbesluit as b')
        .innerJoin('inkomensbesluitconcept as c', (join) =>
          join
            .onRef('c.aanvraag', '=', 'b.aanvraag')
            .onRef('c.volgnummer', '=', 'b.volgnummer')
            .onRef('c.versie', '=', 'b.versie'),
        )
        .select('c.feit')
        .where('b.aanvraag', '=', aanvraag)
        .where('b.volgnummer', '=', 1)
        .executeTakeFirst();
      // Een besluit zonder feit is er ook een (R-097).
      return rij && (rij.feit ?? 0);
    },
    afhandelingen: async (aanvraag) => {
      const rijen = await trx
        .selectFrom('inkomensafhandeling')
        .select(['feit', 'toelichting', 'tijdstip'])
        .where('aanvraag', '=', aanvraag)
        .execute();
      return new Map(
        rijen.map(({ feit, toelichting, tijdstip }) => [feit, { toelichting, tijdstip: tijdstip.toISOString() }]),
      );
    },
    voegAfhandelingToe: async (vastgelegd, feit, toelichting) => {
      await trx
        .insertInto('inkomensafhandeling')
        .values({ ...vastgelegd, feit, toelichting })
        .execute();
    },
    volgendKenmerknummer: async () => {
      const { rows } = await sql<{ nummer: string }>`select nextval('inkomensbesluitkenmerk_reeks') as nummer`.execute(
        trx,
      );
      return Number(rows[0]?.nummer);
    },
    voegInkomensbesluitToe: (besluit) => schrijfInkomensbesluit(trx, besluit),
    voegBekendmakingToe: (bekendmaking) => schrijfBekendmaking(trx, bekendmaking),
    voegVerzendverbeteringToe: (verbetering) => schrijfVerzendverbetering(trx, verbetering),
    voegInkomensterugsturingToe: async (terugsturing) => schrijfInkomensterugsturing(trx, terugsturing),
    aanvullingen: (aanvragen) => leesAanvullingen(trx, aanvragen),
    voegAanvulverzoekToe: (aanvraag, actor, verzoek) => schrijfAanvulverzoek(trx, aanvraag, actor, verzoek),
    voegOntvangstToe: async (vastgelegd, { soort, ontvangenOp }) => {
      await trx
        .insertInto('inkomensontvangst')
        .values({ ...vastgelegd, soort, ontvangen_op: ontvangenOp })
        .execute();
    },
    voegBerichtToe: (bericht) => schrijfBericht(trx, bericht),
    inkomensrekening: (aanvraag) => leesInkomensrekening(trx, aanvraag),
    voegInkomensrekeningToe: (rekening) => schrijfInkomensrekening(trx, rekening),
    // Dezelfde sleutel als de triggers van migraties 0102 en 0104.
    vergrendelBetaling: (kenmerk) => vergrendel(`betaling:${kenmerk}`),
    voegBetaalopdrachtToe: (opdracht) => schrijfBetaalopdracht(trx, opdracht),
    betaalopdracht: async (kenmerk) => (await leesBetaalopdrachten(trx, { kenmerk }))[0],
    laatsteBetaalopdracht: async (aanvraag) => (await leesBetaalopdrachten(trx, { aanvraag }))[0],
    uitgevoerdOp: (kenmerk) => leesUitgevoerdOp(trx, kenmerk),
    geweigerdeRekeningnummers: (aanvraag) => leesGeweigerdeRekeningnummers(trx, aanvraag),
    openBetaalopdrachten: () => leesBetaalopdrachten(trx, 'open'),
    betaalverlopen: (vanaf, totEnMet) => leesBetaalverlopen(trx, vanaf, totEnMet),
    voegBetaalrekeningToe: (rekening) => schrijfBetaalrekening(trx, rekening),
    voegBetaalvrijgaveToe: (vrijgave) => schrijfBetaalvrijgave(trx, vrijgave),
    voegBetaalafhandelingToe: (afhandeling) => schrijfBetaalafhandeling(trx, afhandeling),
    voegBetaalbeslissingToe: (beslissing) => schrijfBetaalbeslissing(trx, beslissing),
    vergrendelBetaalstop: () => vergrendel('betaalstop'),
    betaalstop: () => leesBetaalstop(trx),
    betalingenNaHerstel: (stop) => leesBetalingenNaHerstel(trx, stop),
    gevondenBetalingen: () => leesGevondenBetalingen(trx),
    aanvragenMetRekeningnummer: (nummers) => leesAanvragenMetRekeningnummer(trx, nummers),
    aanvraagMetZaaknummer: (zaaknummer) => leesAanvraagMetZaaknummer(trx, zaaknummer),
    voegUitkomstToe: (uitkomst) => schrijfUitkomst(trx, uitkomst),
    voegNagegaanToe: (nagegaan) => schrijfNagegaan(trx, nagegaan),
    hervatBetalen: (door) => schrijfHervattingen(trx, door),
    parameters: () => leesParameters(trx),
    documenten: (aanvraag) => leesDocumenten(trx, aanvraag),
    voegDocumentToe: (document) => schrijfDocument(trx, document),
    nakomendeStukken: (aanvraag) => leesNakomendeStukken(trx, aanvraag),
    voegStukafhandelingToe: async (vastgelegd, document, afhandeling) => {
      await trx
        .insertInto('inkomensstukafhandeling')
        .values({ ...vastgelegd, document, ...afhandeling })
        .execute();
    },
    schrijfAudit: async (regel) => {
      await trx.insertInto('audit').values(auditrij(gemeente, regel)).execute();
    },
  };
}

/** Geef de verbindingen van de rol inkomen_<gemeente> mee; de app-rol heeft geen recht op deze tabellen. */
export class InkomenswerkOpslag implements Inkomenswerktransacties {
  readonly #databases: Pick<GemeenteDatabases, 'voor'>;

  constructor(databases: Pick<GemeenteDatabases, 'voor'>) {
    this.#databases = databases;
  }

  async binnen<T>(gemeente: GemeenteId, werk: (opslag: Inkomenswerkopslag) => Promise<T>): Promise<T> {
    return zonderDatabasefout(() =>
      this.#databases
        .voor(gemeente)
        .transaction()
        .execute((trx) => werk(opslagIn(trx, gemeente))),
    );
  }
}
