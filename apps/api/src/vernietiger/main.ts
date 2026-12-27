import { ObjectWachtrij } from '../archief/adapters/database/object-wachtrij.js';
import { VernietigOpslag } from '../archief/adapters/database/vernietig-opslag.js';
import { DatabaseRegisterbron } from '../archief/adapters/database/registerbron.js';
import { ObjectRegisteropslag } from '../archief/adapters/objectopslag/registeropslag.js';
import { ObjectenOpruimen, voegObjectenSamen } from '../archief/application/objecten-opruimen.js';
import { Vernietigen } from '../archief/application/vernietigen.js';
import { voegSamen } from '../archief/application/vernietigronde.js';
import {
  RegisterKentMeer,
  RegisterVanAndereGemeente,
  Registreren,
} from '../archief/application/vernietigingsregister.js';
import type { VernietigendDomein } from '../archief/domain/vernietigen.js';
import { leesVernietigerConfiguratie } from '../gemeente/configuratie.js';
import { maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import { InkomensVernietigOpslag } from '../inkomen/adapters/database/vernietig-opslag.js';
import { InkomensdossiersVernietigen } from '../inkomen/application/vernietigen.js';
import { nuAlsTijdstip } from '../klok.js';
import { GEEN_GEMEENTE, log } from '../log/log.js';
import { inkomensbucketVan, leesObjectopslagBeheer } from '../objectopslag/configuratie.js';
import { Objectvernietiger } from '../objectopslag/objectvernietiger.js';
import { GEBRUIK, leesOpdracht, objectenregel, registerregel, verslagregels } from './opdracht.js';

// Het beheercommando dat vernietigt (R-036; ADR-0041, opties 3A, 4A en 6A): één run voor één gemeente, door een mens
// gestart, met de rol vernietiger_<gemeente>. Gebruik:
//   node dist/vernietiger/main.js <gemeente> [--voer-uit] [--zaak=<nummer> ...]
// Zonder `--voer-uit` verandert er niets: het commando toont wat het zou doen. Met `--zaak=<nummer>` alleen die
// zaken, met dezelfde toetsen. Er is geen peildatum: het commando
// toetst altijd op de klok van nu. Alleen de database van de ene gemeente; het wachtwoord van een andere gemeente
// hoeft er niet te zijn (`VERNIETIGER_<NAAM>_PASSWORD`). De API gebruikt deze rol nooit.
// Dezelfde run doet ook de dossiers bijzondere bijstand (R-073 van inkomen; ADR-0041, aanvulling 2026-12-27), na de zaken van de Wmo.
//
// Eerst de database, dan de objectopslag (optie 4A): na de ronde in de database verwijdert het commando van elke
// vernietigde zaak de inhoud van de documenten, met alle versies, met de sleutel beheer (`OBJECTOPSLAG_URL`,
// `OBJECTOPSLAG_BEHEER_PASSWORD`), ook wat een eerdere run liet liggen. Met `--voer-uit` moet die sleutel er zijn
// vóór er iets gebeurt; een proef vraagt de objectopslag niets. Blijft er een object staan, dan eindigt het commando
// met een fout en maakt een volgende run het af.
//
// Met `--voer-uit` schrijft het commando ook het vernietigingsregister buiten de database (AUD-038; ADR-0041, aanvulling
// 2026-12-24): vóór de run als onvolledig, erna met alle verklaringen. Lukt het eerste niet, dan wordt er niets vernietigd;
// lukt het laatste niet, dan eindigt het commando met een fout en schrijft een volgende run alles alsnog.
//
// Elke regel begint met de gemeente (ADR-0003); alleen nummers van zaken, redenen en aantallen. Van een fout alleen
// de soort.

// Een mens en de scripts lezen deze uitvoer; daarom tekst en geen JSON (ADR-0003, aanvulling 2026-12-25).
log.schrijfTekst();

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

// Met `--voer-uit` eerst de sleutel van de objectopslag: ontbreekt hij, dan gebeurt er niets, ook niet in de database.
let objectvernietigers: Readonly<Record<VernietigendDomein, Objectvernietiger>> | undefined;
let registeropslag: ObjectRegisteropslag | undefined;
if (opdracht.voerUit) {
  try {
    const beheer = leesObjectopslagBeheer(process.env);
    objectvernietigers = {
      wmo: new Objectvernietiger(beheer, gemeente),
      inkomen: new Objectvernietiger(beheer, gemeente, inkomensbucketVan),
    };
    registeropslag = new ObjectRegisteropslag(beheer, gemeente);
  } catch (fout) {
    log.fout(gemeente, 'de objectopslag is niet ingesteld; er is niets vernietigd', fout);
    process.exit(2);
  }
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
const databases = {
  voor: (gevraagd: typeof gemeente) => {
    if (gevraagd !== gemeente) throw new Error(`Geen database voor gemeente ${gevraagd}`);
    return db;
  },
};
const registreren =
  registeropslag && new Registreren(new DatabaseRegisterbron(databases), registeropslag, () => nuAlsTijdstip());

/** De tekst van een weigering noemt alleen aantallen en mag in de log; van een andere fout alleen de soort. */
function registerfout(bericht: string, fout: unknown): void {
  const reden =
    fout instanceof RegisterKentMeer || fout instanceof RegisterVanAndereGemeente ? `: ${fout.message}` : '';
  log.fout(gemeente, `${bericht}${reden}`, fout);
  process.exitCode = 1;
}

/** Geeft false als het register niet te schrijven is; dan begint de run niet. */
async function registerBegint(): Promise<boolean> {
  try {
    await registreren?.begin(gemeente);
    return true;
  } catch (fout) {
    registerfout('het vernietigingsregister is niet te schrijven; er is niets vernietigd', fout);
    return false;
  }
}

/** Elk domein in een eigen ronde. Breekt er een af, dan gaat de andere door: elke zaak heeft een eigen transactie, met een verklaring en een auditregel. */
async function perDomein<V>(bericht: string, rondes: readonly (() => Promise<V>)[]): Promise<V[]> {
  const verslagen: V[] = [];
  for (const ronde of rondes) {
    try {
      verslagen.push(await ronde());
    } catch (fout) {
      log.fout(gemeente, bericht, fout);
      process.exitCode = 1;
    }
  }
  return verslagen;
}

async function vernietig(voerUit: boolean, zaken: readonly string[] | undefined): Promise<void> {
  const nu = () => nuAlsTijdstip();
  const [eerste, ...rest] = await perDomein('vernietigen afgebroken', [
    () => new Vernietigen(new VernietigOpslag(databases), nu, SYSTEEM).ronde(gemeente, { voerUit, zaken }),
    () =>
      new InkomensdossiersVernietigen(new InkomensVernietigOpslag(databases), nu, SYSTEEM).ronde(gemeente, {
        voerUit,
        zaken,
      }),
  ]);
  if (eerste !== undefined) {
    for (const regel of verslagregels(voegSamen([eerste, ...rest]))) log.info(gemeente, regel);
  }
  // Ook na een afgebroken ronde: wat een verklaring heeft, is in de database weg en hoort ook hier weg te gaan.
  const objecten = await perDomein(
    'objecten vernietigen afgebroken',
    (['wmo', 'inkomen'] as const).map(
      (domein) => () =>
        new ObjectenOpruimen(new ObjectWachtrij(databases, domein), nu).ronde(gemeente, objectvernietigers?.[domein], {
          zaken,
        }),
    ),
  );
  if (objecten.length > 0) {
    const verslag = voegObjectenSamen(objecten);
    log.info(gemeente, objectenregel(verslag));
    if (verslag.mislukt.length > 0) process.exitCode = 1;
  }
  // Als laatste, ook na een fout hierboven: het register krijgt elke verklaring die er nu is.
  if (registreren === undefined) return;
  try {
    log.info(gemeente, registerregel(await registreren.rondAf(gemeente)));
  } catch (fout) {
    registerfout('het vernietigingsregister is niet bijgewerkt; start het commando opnieuw', fout);
  }
}

try {
  if (await registerBegint()) await vernietig(opdracht.voerUit, opdracht.zaken);
} finally {
  for (const opslag of Object.values(objectvernietigers ?? {})) opslag.sluit();
  registeropslag?.sluit();
  await db.destroy();
}
