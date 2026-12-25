import { randomUUID } from 'node:crypto';
import { leesKennisgeverConfiguratie } from '../gemeente/configuratie.js';
import { GemeenteDatabases } from '../gemeente/gemeente-databases.js';
import { nuAlsTijdstip } from '../klok.js';
import { JeugdkennisgevingOpslag } from '../jeugd/adapters/database/jeugdkennisgeving-opslag.js';
import { kiesGezagsbron } from '../personen/adapters/gezagsbron-keuze.js';
import { KennisgevingOpslag } from '../wmo-melding/adapters/database/kennisgeving-opslag.js';
import { SmtpMailer } from '../kennisgeving/adapters/smtp/smtp-mailer.js';
import { Kennisgever } from '../kennisgeving/application/kennisgever.js';
import { GEEN_GEMEENTE, log } from '../log/log.js';
import { stopregel } from './foutregel.js';
import { leesHartslagInstellingen, schrijfHartslag } from './hartslag.js';
import { leesKennisgeverInstellingen, weergavenaam } from './instellingen.js';

// De kennisgever (ADR-0031): een eigen proces met hetzelfde image als de API. Elke ronde per gemeente de
// berichten die aan de beurt zijn; stopt netjes bij SIGTERM of SIGINT, na de lopende ronde. De log noemt
// alleen gemeenten, aantallen en interne ID's van berichten, nooit een adres. Elke regel begint met de gemeente,
// of met `-` voor het proces zelf (ADR-0003, `log/log.ts`).

const configuratie = leesKennisgeverConfiguratie(process.env);
const instellingen = leesKennisgeverInstellingen(process.env);
const hartslag = leesHartslagInstellingen(process.env).pad;
const databases = new GemeenteDatabases(configuratie);
// Bij een bericht van Jeugd toetst ze eerst het gezag; zonder GEZAGSBRON start ze niet, net als de API (ADR-0043).
const gezagsbron = kiesGezagsbron(process.env, databases);
const mailer = new SmtpMailer(instellingen.smtp);
const kennisgever = new Kennisgever(
  [new KennisgevingOpslag(databases), new JeugdkennisgevingOpslag(databases, gezagsbron, randomUUID)],
  mailer,
  weergavenaam,
  instellingen.portaalUrl,
);

// Een fout buiten een ronde (zoals een event zonder luisteraar) stopt het proces. Dan eerst in de log wat het
// was: de soort en de plek, niet de melding zelf, want die kan een adres bevatten.
for (const soort of ['uncaughtException', 'unhandledRejection'] as const) {
  process.on(soort, (fout: unknown) => {
    // eslint-disable-next-line no-console -- de stopregel komt uit logregel (via stopregel), met de gemeente '-'; hier staat het proces op omvallen (ADR-0003)
    console.error(stopregel(soort, fout));
    process.exit(1);
  });
}

let stoppen = false;
let wekken: (() => void) | undefined;
for (const signaal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signaal, () => {
    stoppen = true;
    wekken?.();
  });
}
const wacht = (seconden: number) =>
  new Promise<void>((klaar) => {
    const wekker = setTimeout(klaar, seconden * 1000);
    wekken = () => {
      clearTimeout(wekker);
      klaar();
    };
  });

/**
 * Na de start, na elk bericht en na elke ronde per gemeente, ook een mislukte: de probe in het cluster ziet zo of de
 * lus nog loopt, ook in een lange ronde met een trage mailserver (ADR-0031, aanvulling 2026-12-05). Lukt schrijven niet, dan een regel in de log; de probe ziet het vanzelf.
 */
async function klop(): Promise<void> {
  if (hartslag === undefined) return;
  try {
    await schrijfHartslag(hartslag, Date.now());
  } catch (fout) {
    log.fout(GEEN_GEMEENTE, 'hartslag schrijven mislukt', fout);
  }
}

await klop();
log.info(
  GEEN_GEMEENTE,
  `kennisgever: elke ${instellingen.intervalSeconden} s, gemeenten ${configuratie.gemeenten.map((g) => g.gemeente).join(', ')}`,
);
let eerste = true;
while (!stoppen) {
  for (const { gemeente } of configuratie.gemeenten) {
    try {
      const verslag = await kennisgever.ronde(gemeente, nuAlsTijdstip(), klop);
      const iets = verslag.verstuurd + verslag.mislukt + verslag.nietVerstuurd > 0;
      if (eerste || iets) {
        log.info(
          gemeente,
          `${eerste ? 'eerste ' : ''}ronde klaar (verstuurd ${verslag.verstuurd}, mislukt ${verslag.mislukt}, niet verstuurd ${verslag.nietVerstuurd})`,
        );
      }
      for (const bericht of verslag.teLaat) {
        log.waarschuwing(gemeente, `kennisgeving bij ${bericht} na de termijn van 48 uur nog niet verstuurd`);
      }
      for (const { bericht, fout } of verslag.onverwacht) {
        log.fout(gemeente, `kennisgeving bij ${bericht} verwerken mislukt`, fout);
      }
    } catch (fout) {
      // De volgende ronde probeert het opnieuw; de wachtrij staat in de database. Niet de melding in de log:
      // die kan een adres bevatten (KG3).
      log.fout(gemeente, 'ronde mislukt', fout);
    }
    await klop();
  }
  eerste = false;
  if (!stoppen) await wacht(instellingen.intervalSeconden);
}

mailer.sluit();
await databases.onModuleDestroy();
log.info(GEEN_GEMEENTE, 'kennisgever: gestopt');
