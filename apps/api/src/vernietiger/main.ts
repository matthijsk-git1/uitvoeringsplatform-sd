import { VernietigOpslag } from '../archief/adapters/database/vernietig-opslag.js';
import { Vernietigen } from '../archief/application/vernietigen.js';
import { leesVernietigerConfiguratie } from '../gemeente/configuratie.js';
import { maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import { nuAlsTijdstip } from '../klok.js';
import { GEEN_GEMEENTE, log } from '../log/log.js';
import { GEBRUIK, leesOpdracht, verslagregels } from './opdracht.js';

// Het beheercommando dat vernietigt (R-036; ADR-0041, opties 3A, 4A en 6A): één run voor één gemeente, door een mens
// gestart, met de rol vernietiger_<gemeente>. Gebruik:
//   node dist/vernietiger/main.js <gemeente> [--voer-uit] [--zaak=<nummer> ...]
// Zonder `--voer-uit` verandert er niets: het commando toont wat het zou doen. Met `--zaak=<nummer>` alleen die
// zaken, met dezelfde toetsen. Er is geen peildatum: het commando
// toetst altijd op de klok van nu. Alleen de database van de ene gemeente; het wachtwoord van een andere gemeente
// hoeft er niet te zijn (`VERNIETIGER_<NAAM>_PASSWORD`). De API gebruikt deze rol nooit.
//
// Elke regel begint met de gemeente (ADR-0003); alleen nummers van zaken, redenen en aantallen. Van een fout alleen
// de soort. De objecten in de objectopslag gaan weg in stap C5; tot dan staan hun sleutels in
// `te_vernietigen_object`.

/** Het systeem in de verklaring van vernietiging (B-038 art. 4.2) [P]. */
const SYSTEEM = 'uitvoeringsplatform sociaal domein';

const opdracht = leesOpdracht(process.argv.slice(2));
if (opdracht === undefined) {
  log.fout(GEEN_GEMEENTE, GEBRUIK);
  process.exit(2);
}
// De gemeente moet een van de gemeenten van deze omgeving zijn; daarna alleen haar eigen verbinding.
if (!leesConfiguratieNamen().includes(opdracht.gemeente)) {
  log.fout(GEEN_GEMEENTE, 'onbekende gemeente');
  process.exit(2);
}
const configuratie = leesVernietigerConfiguratie({ ...process.env, GEMEENTEN: opdracht.gemeente });
const [verbinding] = configuratie.gemeenten;
if (verbinding === undefined) {
  log.fout(GEEN_GEMEENTE, 'onbekende gemeente');
  process.exit(2);
}
const { gemeente } = verbinding;

function leesConfiguratieNamen(): string[] {
  return (process.env.GEMEENTEN ?? '')
    .split(',')
    .map((naam) => naam.trim())
    .filter((naam) => naam !== '');
}

const db = maakPostgresDatabase(
  {
    host: configuratie.host,
    poort: configuratie.poort,
    database: verbinding.database,
    gebruiker: verbinding.gebruiker,
    wachtwoord: verbinding.wachtwoord,
  },
  gemeente,
);
const opslag = new VernietigOpslag({
  voor: (gevraagd) => {
    if (gevraagd !== gemeente) throw new Error(`Geen database voor gemeente ${gevraagd}`);
    return db;
  },
});
try {
  const verslag = await new Vernietigen(opslag, () => nuAlsTijdstip(), SYSTEEM).ronde(gemeente, {
    voerUit: opdracht.voerUit,
    zaken: opdracht.zaken,
  });
  for (const regel of verslagregels(verslag)) log.info(gemeente, regel);
} catch (fout) {
  // Elke zaak heeft een eigen transactie: wat al vernietigd is, heeft een verklaring en een auditregel.
  log.fout(gemeente, 'vernietigen afgebroken', fout);
  process.exitCode = 1;
} finally {
  await db.destroy();
}
