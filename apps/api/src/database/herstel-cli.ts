import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import { GEEN_GEMEENTE, log } from '../log/log.js';
import { alsGetoond } from './herstel-gedeeld.js';
import { databaseBezet, herstel, HerstelGeweigerd, MigratieMislukt } from './herstel.js';
import { MigratieGeweigerd } from './migratie-geweigerd.js';
import { migraties } from './migraties/index.js';

// Herstel van één gemeente uit een back-up (ADR-0021, aanvulling 2026-11-14): leest de SQL van `pg_restore -f` van
// stdin en zet die terug als beheerrol, met dezelfde migraties als `migreer` (ADR-0012). Gebruik:
//   node dist/database/herstel-cli.js <gemeente> <bestandsnaam> [--blokkade-vervalt=<aanvraag> ...]
//     [--toegang-uit-back-up] < herstel.sql
// De twee bevestigingen zijn voor de beheerder die weet dat er toegang opengaat (AUD-005, herstel-toegang.ts).
// Elke regel begint met de gemeente (ADR-0003); van een fout alleen de naam en de code. `scripts/cluster/herstel.sh`
// leest de regels `bewaard`, `afwijkend`, `voorkeur`, `opnieuw instellen`, `zonder persoon`, `reeks verder`, die over de toegang
// en `herstel klaar`.

const VERVALT = '--blokkade-vervalt=';
const UIT_BACK_UP = '--toegang-uit-back-up';
const [gemeenteNaam, naam, ...bevestigingen] = process.argv.slice(2);
if (
  gemeenteNaam === undefined ||
  naam === undefined ||
  bevestigingen.some((b) => b !== UIT_BACK_UP && !(b.startsWith(VERVALT) && b.length > VERVALT.length))
) {
  log.fout(
    GEEN_GEMEENTE,
    `gebruik: herstel-cli.js <gemeente> <bestandsnaam> [${VERVALT}<aanvraag> ...] [${UIT_BACK_UP}]`,
  );
  process.exit(2);
}

const configuratie = leesConfiguratie(process.env);
const verbinding = configuratie.gemeenten.find((g) => g.gemeente === gemeenteNaam);
if (verbinding === undefined) {
  log.fout(GEEN_GEMEENTE, 'onbekende gemeente');
  process.exit(2);
}
const { gemeente } = verbinding;
const beheer = leesBeheerConfiguratie(process.env);

const delen: Buffer[] = [];
for await (const deel of process.stdin) delen.push(Buffer.from(deel as Uint8Array));
const sqlBackUp = Buffer.concat(delen).toString('utf8');

const db = maakPostgresDatabase(
  {
    host: configuratie.host,
    poort: configuratie.poort,
    database: verbinding.database,
    gebruiker: beheer.gebruiker,
    wachtwoord: beheer.wachtwoord,
  },
  gemeente,
);
try {
  const uitkomst = await herstel(db, {
    gemeente,
    naam,
    sqlBackUp,
    provider: migraties,
    blokkadeVervalt: bevestigingen.filter((b) => b.startsWith(VERVALT)).map((b) => b.slice(VERVALT.length)),
    toegangUitBackUp: bevestigingen.includes(UIT_BACK_UP),
  });
  log.info(gemeente, `stand van de back-up ${uitkomst.standBackUp ?? 'geen'}`);
  log.info(gemeente, `gemigreerd ${uitkomst.uitgevoerd.length > 0 ? uitkomst.uitgevoerd.join(', ') : 'niets'}`);
  log.info(gemeente, `stand ${uitkomst.stand ?? 'geen'}`);
  log.info(gemeente, `bewaard ${uitkomst.bewaard}`);
  log.info(gemeente, `afwijkend ${uitkomst.afwijkend}`);
  for (const reeks of uitkomst.reeksenVerder) log.info(gemeente, `reeks verder ${reeks}`);
  for (const persoon of uitkomst.voorkeuren) log.info(gemeente, `voorkeur ${persoon}`);
  log.info(gemeente, `opnieuw instellen ${uitkomst.opnieuwInstellen}`);
  log.info(gemeente, `zonder persoon ${uitkomst.zonderPersoon}`);
  log.info(gemeente, `oordelen bewaard ${uitkomst.oordelenBewaard}`);
  log.info(gemeente, `verklaringen bewaard ${uitkomst.verklaringenBewaard}`);
  // Alleen het aantal: het ID van een zaak staat in de auditregel per zaak.
  log.info(gemeente, `opnieuw vernietigd ${uitkomst.opnieuwVernietigd.length}`);
  // De toegang (AUD-005): aantallen, en de interne nummers van wat een mens nog moet doen.
  const { toegang } = uitkomst;
  if (toegang.uitBackUp) log.info(gemeente, 'toegang uit de back-up');
  log.info(gemeente, `blokkades teruggezet ${toegang.blokkades}`);
  log.info(gemeente, `blokkades vervallen ${toegang.blokkadesVervallen}`);
  log.info(gemeente, `toewijzingen teruggezet ${toegang.toewijzingen}`);
  for (const zaak of toegang.toewijzingenNagaan) log.info(gemeente, `toewijzing nagaan ${alsGetoond(zaak)}`);
  log.info(gemeente, `lidmaatschappen beëindigd ${toegang.ledenBeeindigd}`);
  for (const { team, medewerker, rol } of toegang.ledenToevoegen) {
    log.info(gemeente, `lid opnieuw toevoegen ${alsGetoond(team)} ${alsGetoond(medewerker)} ${rol}`);
  }
  for (const team of toegang.teamsZonderTeamleider) {
    log.info(gemeente, `team zonder teamleider ${alsGetoond(team)}`);
  }
  log.info(gemeente, 'herstel klaar');
} catch (fout) {
  // De tekst van HerstelGeweigerd en MigratieMislukt noemt geen gegevens; die mag in de log. Van andere fouten
  // alleen de soort.
  if (databaseBezet(fout)) {
    // lock_timeout: de database is bezet (een lange transactie houdt een lock vast).
    log.fout(gemeente, 'herstel mislukt, niets veranderd: database bezet, probeer opnieuw', fout);
  } else if (fout instanceof MigratieMislukt) {
    // Een migratie die bewust weigert, noemt alleen interne ID's (ADR-0003, aanvulling 2026-12-04); die tekst mag erbij.
    const reden = fout.oorzaak instanceof MigratieGeweigerd ? `: ${fout.oorzaak.message}` : '';
    log.fout(gemeente, `herstel mislukt, niets veranderd: ${fout.message}${reden}`, fout.oorzaak);
  } else if (fout instanceof HerstelGeweigerd) {
    log.fout(gemeente, `herstel geweigerd, niets veranderd: ${fout.message}`);
  } else {
    log.fout(gemeente, 'herstel mislukt, niets veranderd', fout);
  }
  process.exitCode = 1;
} finally {
  await db.destroy();
}
