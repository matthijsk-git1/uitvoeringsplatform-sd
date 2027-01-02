import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { sql } from 'kysely';
import { type Testinwoner, TESTINWONERS, TESTKINDEREN } from '../../../apps/api/src/personen/adapters/testinwoners.ts';
import {
  BeheerJeugdtestgegevens,
  type BerichtVoorDeJeugdhulpaanbieder,
  type Gezag,
  type Jeugdketengedrag,
  type JeugdtoewijzingInDeWachtrij,
  type PersoonInHetBericht,
} from '../../dsl/poorten-jeugd.ts';
import { gebruikerId } from '../api/aanmelden.ts';
import { gebruikersnaam, gemeentecode, gemeenteVan, legVast } from '../context.ts';
import { ONBEKEND_BSN } from '../bsn.ts';
import {
  alsBeheerder,
  laatAanvulvraagVerstrijken,
  geefMedewerkerEenNaamAlsTestgegeven,
  medewerkerId,
  stelJeugdteamInAlsTestgegeven,
} from './testgegevens-via-de-database.ts';

// Testgegevens van Jeugd (ADR-0016; jeugdhulp-aanvragen.feature), als beheerrol, zoals de testgegevens van de Wmo. Wat een
// scenario verandert aan iets dat alle scenario's delen (wat de gezagsbron zegt, een geboortedatum, de laatste dag van een product, de
// leden van het Jeugdteam), haalt `ruimOp` weer weg (LES-0011). Aanvragen en besluiten blijven staan, zoals bij de Wmo.

/** Het team dat `stelJeugdteamInAlsTestgegeven` instelt voor nieuwe aanvragen. */
const JEUGDTEAM = 'jeugd';

/** Een verzoek om toewijzing (JW315 van iJw 3.2, B-062), met plaatshouders; `pnpm lokaal` zet er de demo mee klaar. */
const VERZOEK = readFileSync(new URL('../../../infra/demo/verzoek-jeugdhulp.xml', import.meta.url), 'utf8');

const PERSONEN: Readonly<Record<string, Testinwoner>> = { ...TESTINWONERS, ...TESTKINDEREN };
/** "Kyona" -> de persoon uit de testset van RvIG. */
function testpersoon(naam: string): Testinwoner {
  const gevonden = PERSONEN[gebruikersnaam(naam)];
  if (!gevonden) throw new Error(`${naam} is geen testinwoner en geen testkind`);
  return gevonden;
}

// Wat er na het scenario weer weg moet; elke stap legt het vast vóór hij iets verandert.
const aangewezen: Testinwoner[] = [];
const andereGeboortedatums: { gemeente: string; persoon: string; was: string | null }[] = [];
const gestopteProducten: { gemeente: string; voorziening: string; aanbieder: string; was: string | null }[] = [];
const toegevoegdeLeden: { gemeente: string; medewerker: string; rol: string }[] = [];

/** Een product verandert nooit: de laatste dag komt op een nieuwe rij met hetzelfde product, en de laatste telt (migratie 0119). */
const geefLaatsteDag = (gemeente: string, van: { voorziening: string; aanbieder: string }, laatsteDag: string | null) =>
  sql`insert into jeugdproduct (voorziening, aanbieder, categorie, code, laatste_dag)
    select voorziening, aanbieder, categorie, code, ${laatsteDag}::date from jeugdproduct
    where voorziening = ${van.voorziening} and aanbieder = ${van.aanbieder} and geldt_van is null
    order by id desc limit 1`.execute(alsBeheerder(gemeente));

async function lidVanHetJeugdteam(gemeente: string, naam: string, rol: 'jeugdteamleider' | 'jeugdconsulent') {
  legVast(naam, gemeente);
  // De teamleider kiest een consulent op naam.
  await geefMedewerkerEenNaamAlsTestgegeven(naam, `${naam} Synthetisch`);
  const medewerker = await medewerkerId(naam);
  // Wie al lid is (`pnpm lokaal`), blijft het ook na het scenario.
  const nieuw = await alsBeheerder(gemeente)
    .insertInto('teamlid')
    .values({ team: JEUGDTEAM, medewerker, rol })
    .onConflict((c) => c.doNothing())
    .returning('medewerker')
    .executeTakeFirst();
  if (nieuw) toegevoegdeLeden.push({ gemeente, medewerker, rol });
}

/** Wat deze medewerker of inwoner volgens de audittrail met deze aanvraag deed; ook voor Inkomen. */
export async function auditregelsVan(gemeente: string, aanvraag: string, wie: string) {
  // Een inwoner die de gemeente kent, staat in de audittrail met zijn persoon; anders met zijn login. Een ander scenario kan
  // hem intussen bekend hebben gemaakt (LES-0011).
  const db = alsBeheerder(gemeentecode(gemeente));
  const bsn = PERSONEN[gebruikersnaam(wie)]?.bsn;
  const personen =
    bsn === undefined ? [] : await db.selectFrom('persoon').select('id').where('bsn', '=', bsn).execute();
  return db
    .selectFrom('audit')
    .select(['handeling', 'doel'])
    .where('object_id', '=', aanvraag)
    .where('actor', 'in', [
      await gebruikerId(gemeenteVan(wie), gebruikersnaam(wie)),
      ...personen.map((persoon) => persoon.id),
    ])
    .orderBy('id')
    .execute();
}

export class BeheerJeugdtestgegevensViaDeDatabase extends BeheerJeugdtestgegevens {
  async zetJeugdteam(gemeente: string, teamleider: string, consulenten: readonly string[]): Promise<void> {
    await stelJeugdteamInAlsTestgegeven(gemeente);
    const code = gemeentecode(gemeente);
    await lidVanHetJeugdteam(code, teamleider, 'jeugdteamleider');
    for (const consulent of consulenten) await lidVanHetJeugdteam(code, consulent, 'jeugdconsulent');
  }

  async laatDeGezagsbronZeggen(kind: string, { soort, gezagsdragers }: Gezag): Promise<void> {
    const over = testpersoon(kind);
    aangewezen.push(over);
    await sql`
      insert into nagebootste_gezagsbron_aanwijzing (kind, antwoord, gezagsdragers)
      values (${over.persoonslijst}, ${soort}, ${gezagsdragers.map((naam) => testpersoon(naam).persoonslijst)})
      on conflict (kind) do update
        set antwoord = excluded.antwoord, gezagsdragers = excluded.gezagsdragers, in_onderzoek = false`.execute(
      alsBeheerder(over.gemeente),
    );
  }

  async laatAanvultermijnVerstrijken(gemeente: string, aanvraag: string): Promise<void> {
    await laatAanvulvraagVerstrijken(gemeentecode(gemeente), 'jeugdaanvulverzoek', sql`aanvraag = ${aanvraag}`);
  }

  async geefGeboortedatum(kind: string, geboortedatum: string): Promise<void> {
    const { gemeente, bsn } = testpersoon(kind);
    const db = alsBeheerder(gemeente);
    const { id, was } = await db
      .selectFrom('persoon')
      .select(['id', 'geboortedatum as was'])
      .where('bsn', '=', bsn)
      .executeTakeFirstOrThrow();
    andereGeboortedatums.push({ gemeente, persoon: id, was });
    await db.updateTable('persoon').set({ geboortedatum }).where('id', '=', id).execute();
  }

  async laatAanbiedersStoppen(bij: string, laatsteDag: string): Promise<void> {
    const gemeente = gemeentecode(bij);
    const db = alsBeheerder(gemeente);
    const { rows } = await sql<{ voorziening: string; aanbieder: string; was: string | null }>`
      select distinct on (voorziening, aanbieder) voorziening, aanbieder, to_char(laatste_dag, 'YYYY-MM-DD') as was
      from jeugdproduct where geldt_van is null order by voorziening, aanbieder, id desc`.execute(db);
    for (const product of rows) {
      gestopteProducten.push({ gemeente, ...product });
      await geefLaatsteDag(gemeente, product, laatsteDag);
    }
  }

  async wijsToe(gemeente: string, aanvraag: string, consulent: string): Promise<void> {
    await sql`
      insert into jeugdtoewijzing (aanvraag, nummer, consulent, actor, tijdstip)
      values (${aanvraag}, 1, ${await medewerkerId(consulent)}, 'testgegevens', now())`.execute(
      alsBeheerder(gemeentecode(gemeente)),
    );
  }

  async stuurVerzoekVanEenAanbieder(gemeente: string, kind: string): Promise<string> {
    const db = alsBeheerder(gemeentecode(gemeente));
    const { rows } = await sql<{ afzender: string; ontvanger: string; categorie: string; code: string }>`
      select a.agb_code as afzender, g.gemeentecode as ontvanger, p.categorie, p.code
      from jeugdproduct p join aanbieder a on a.id = p.aanbieder cross join gemeente_instelling g
      where p.voorziening = 'jeugdhulp-ambulant' and p.aanbieder = ${`aanbieder-${gemeentecode(gemeente)}`}
      order by p.id desc limit 1`.execute(db);
    const bij = rows[0];
    if (!bij) throw new Error(`Geen aanbieder van ambulante jeugdhulp in ${gemeente}`);
    const identificatie = randomUUID().replaceAll('-', '').slice(0, 12);
    const referentie = `AV-${identificatie}`;
    const over =
      kind === 'onbekend'
        ? { bsn: ONBEKEND_BSN, geboortedatum: '2019-01-01', geslachtsnaam: 'Synthetisch', voornamen: 'Onbekend' }
        : testpersoon(kind);
    const waarden: Readonly<Record<string, string>> = {
      AFZENDER: bij.afzender,
      ONTVANGER: bij.ontvanger,
      CATEGORIE: bij.categorie,
      CODE: bij.code,
      IDENTIFICATIE: identificatie,
      DAGTEKENING: new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Amsterdam' }),
      REFERENTIE: referentie,
      BSN: over.bsn,
      GEBOORTEDATUM: over.geboortedatum,
      ACHTERNAAM: over.geslachtsnaam,
      VOORNAMEN: over.voornamen,
      INGANGSDATUM: '2027-04-01',
      EINDDATUM: '2027-09-30',
    };
    const inhoud = VERZOEK.replace(/%([A-Z]+)%/g, (_, naam: string) => waarden[naam] ?? '');
    await sql`insert into nagebootst_verzoekbericht (id, inhoud) values (${identificatie}, ${inhoud})`.execute(db);
    return referentie;
  }

  async wachtOpDeZaakVan(gemeente: string, referentie: string, wachtMs: number): Promise<string | null> {
    const db = alsBeheerder(gemeentecode(gemeente));
    const einde = Date.now() + wachtMs;
    for (;;) {
      const { rows } = await sql<{ aanvraag: string | null }>`
        select aanvraag from jeugdverzoek where referentie = ${referentie}`.execute(db);
      const verzoek = rows[0];
      if (verzoek) return verzoek.aanvraag;
      if (Date.now() >= einde) throw new Error(`Het verzoek ${referentie} is niet op tijd verwerkt`);
      await new Promise((klaar) => setTimeout(klaar, 250));
    }
  }

  async aantalAanvragenVoor(kind: string): Promise<number> {
    const { gemeente, bsn } = testpersoon(kind);
    const { rows } = await sql<{ aantal: string }>`
      select count(*) as aantal from jeugdbetrokkenheid b join persoon p on p.id = b.persoon
      where b.rol = 'jeugdige' and p.bsn = ${bsn}`.execute(alsBeheerder(gemeente));
    return Number(rows[0]?.aantal);
  }

  async stuurDeNagebootsteKeten(gemeente: string, aanvraag: string, gedrag: Jeugdketengedrag): Promise<void> {
    await sql`
      insert into jeugdketen_aanwijzing (aanvraag, gedrag) values (${aanvraag}, ${gedrag})
      on conflict (aanvraag) do update set gedrag = excluded.gedrag`.execute(alsBeheerder(gemeentecode(gemeente)));
  }

  async toewijzingBij(gemeente: string, aanvraag: string): Promise<JeugdtoewijzingInDeWachtrij | null> {
    const db = alsBeheerder(gemeentecode(gemeente));
    const { rows: toewijzingen } = await sql<{ id: string; toewijzingsnummer: number }>`
      select id, toewijzingsnummer from jeugdaanbiedertoewijzing where aanvraag = ${aanvraag}`.execute(db);
    const toewijzing = toewijzingen[0];
    if (!toewijzing) return null;
    const { rows: berichten } = await sql<BerichtVoorDeJeugdhulpaanbieder>`
      select b.identificatie as kenmerk, b.inhoud,
        exists (select from jeugdverzendpoging p where p.bericht = b.id and p.uitkomst = 'aangenomen') as aangenomen,
        (select r.uitkomst from jeugdretourbericht r where r.bericht = b.id) as retour
      from jeugduitgaandbericht b where b.toewijzing = ${toewijzing.id}
      order by b.gemaakt_op, b.identificatie`.execute(db);
    return { toewijzingsnummer: Number(toewijzing.toewijzingsnummer), berichten };
  }

  async wachtOpHetRetourbericht(gemeente: string, aanvraag: string, berichten: number, wachtMs: number) {
    const einde = Date.now() + wachtMs;
    for (;;) {
      const nu = (await this.toewijzingBij(gemeente, aanvraag))?.berichten ?? [];
      const zover = nu.length === berichten && nu.at(-1)?.retour !== null;
      if (zover || Date.now() >= einde) return zover;
      await new Promise((klaar) => setTimeout(klaar, 250));
    }
  }

  async rondDeEmailsAf(gemeente: string, aanvraag: string): Promise<void> {
    // Draait de kennisgever ernaast, dan kan hij net zo ver zijn: dan blijft staan wat hij schreef.
    await sql`
      insert into jeugdkennisgeving (bericht, tijdstip, uitkomst, reden)
      select id, now(), 'niet verstuurd', 'geen adres' from jeugdbericht where aanvraag = ${aanvraag}
      on conflict (bericht) where uitkomst <> 'mislukt' do nothing`.execute(alsBeheerder(gemeentecode(gemeente)));
  }

  auditOver(gemeente: string, aanvraag: string, wie: string) {
    return auditregelsVan(gemeente, aanvraag, wie);
  }

  persoon(naam: string): PersoonInHetBericht {
    const { bsn, geslachtsnaam } = testpersoon(naam);
    return { bsn, geslachtsnaam };
  }

  async ruimOp(): Promise<void> {
    for (const { gemeente, persoon, was } of andereGeboortedatums.splice(0).reverse()) {
      await alsBeheerder(gemeente)
        .updateTable('persoon')
        .set({ geboortedatum: was })
        .where('id', '=', persoon)
        .execute();
    }
    for (const { gemeente, voorziening, aanbieder, was } of gestopteProducten.splice(0).reverse()) {
      await geefLaatsteDag(gemeente, { voorziening, aanbieder }, was);
    }
    for (const kind of aangewezen.splice(0)) {
      await sql`delete from nagebootste_gezagsbron_aanwijzing where kind = ${kind.persoonslijst}`.execute(
        alsBeheerder(kind.gemeente),
      );
    }
    for (const { gemeente, medewerker, rol } of toegevoegdeLeden.splice(0)) {
      await alsBeheerder(gemeente)
        .deleteFrom('teamlid')
        .where('team', '=', JEUGDTEAM)
        .where('medewerker', '=', medewerker)
        .where('rol', '=', rol)
        .execute();
    }
  }
}
