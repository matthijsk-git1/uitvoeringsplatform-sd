import { randomUUID } from 'node:crypto';
import { NagebootsteKeten } from '../berichtenverkeer/adapters/keten/nagebootste-keten.js';
import { rondeLangsDomeinen } from '../berichtenverkeer/application/langs-domeinen.js';
import { leesKetenverzenderConfiguratie } from '../gemeente/configuratie.js';
import { GemeenteDatabases } from '../gemeente/gemeente-databases.js';
import { stopregel } from '../kennisgever/foutregel.js';
import { JeugdverzendOpslag } from '../jeugd/adapters/database/jeugdverzend-opslag.js';
import { IjwBerichten } from '../jeugd/adapters/ijw/ijw-berichten.js';
import { IjwXsd } from '../jeugd/adapters/ijw/xsd.js';
import { jeugdaanwijzingUitDatabase, jeugdkopUitDatabase } from '../jeugd/adapters/keten/aanwijzing.js';
import { Jeugdverzender } from '../jeugd/application/jeugdverzender.js';
import { schrijfHartslag } from '../kennisgever/hartslag.js';
import { nuAlsTijdstip } from '../klok.js';
import { GEEN_GEMEENTE, log } from '../log/log.js';
import { kiesGezagsbron } from '../personen/adapters/gezagsbron-keuze.js';
import { VerzendOpslag } from '../wmo-aanvraag/adapters/database/verzend-opslag.js';
import { IwmoBerichten } from '../wmo-aanvraag/adapters/iwmo/iwmo-berichten.js';
import { IwmoXsd } from '../wmo-aanvraag/adapters/iwmo/xsd.js';
import { aanwijzingUitDatabase, kopUitDatabase } from '../wmo-aanvraag/adapters/keten/aanwijzing.js';
import { Ketenverzender } from '../wmo-aanvraag/application/ketenverzender.js';
import { meldingsdatumUit } from '../wmo-melding/domain/meldingsdatum.js';
import { leesKetenverzenderInstellingen } from './instellingen.js';

// De ketenverzender (ADR-0038, optie 4A): een eigen proces met hetzelfde image als de API, met de rol
// ketenverzender_<gemeente>. Elke ronde per gemeente de berichten uit de uitgaande wachtrij die te versturen zijn, en
// de retourberichten van wat al is aangenomen. De keten is nagebootst, in dit proces (optie 5A): er gaat niets naar
// buiten. Stopt netjes bij SIGTERM of SIGINT, na de lopende ronde. De log noemt alleen gemeenten, aantallen en
// interne ID's van berichten, nooit iets uit een bericht (KB-I3). Elke regel begint met de gemeente, of met `-` voor
// het proces zelf (ADR-0003, `log/log.ts`).

const configuratie = leesKetenverzenderConfiguratie(process.env);
const instellingen = leesKetenverzenderInstellingen(process.env);
const databases = new GemeenteDatabases(configuratie);
// De XSD's van iWmo en iJw (ADR-0039, ADR-0044): zonder `scripts/ci/iwmo-xsd.sh` en `ijw-xsd.sh` start de verzender niet.
const xsd = IwmoXsd.laad();
const ijwXsd = IjwXsd.laad();
const berichten = new IwmoBerichten(xsd);
const ijwBerichten = new IjwBerichten(ijwXsd);
const vandaag = () => meldingsdatumUit(nuAlsTijdstip());
const verzendinstellingen = { opnieuwNaSeconden: instellingen.opnieuwNaSeconden };
// De domeinen met berichtenverkeer, na elkaar in elke ronde (ADR-0044, optie 2A).
const verzenders = [
  new Ketenverzender(
    new VerzendOpslag(databases),
    new NagebootsteKeten(berichten, aanwijzingUitDatabase(databases), kopUitDatabase(databases, berichten), vandaag),
    berichten,
    verzendinstellingen,
  ),
  // Jeugd toetst vlak voor elke poging het gezag (R-044 van jeugd): zonder `GEZAGSBRON` start de verzender niet.
  new Jeugdverzender(
    new JeugdverzendOpslag(databases),
    new NagebootsteKeten(ijwBerichten, jeugdaanwijzingUitDatabase(databases), jeugdkopUitDatabase(databases), vandaag),
    ijwBerichten,
    kiesGezagsbron(process.env, databases),
    randomUUID,
    verzendinstellingen,
  ),
];

// Een fout buiten een ronde (zoals een event zonder luisteraar) stopt het proces. Dan eerst in de log wat het
// was: de soort en de plek, niet de melding zelf, want die kan iets uit een bericht bevatten.
for (const soort of ['uncaughtException', 'unhandledRejection'] as const) {
  process.on(soort, (fout: unknown) => {
    // eslint-disable-next-line no-console -- de stopregel komt uit logregel (via stopregel), met de gemeente '-'; hier staat het proces op omvallen (ADR-0003)
    console.error(stopregel(soort, fout, 'ketenverzender'));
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

/** Na de start, na elk bericht en na elke ronde per gemeente, ook een mislukte: de probe in het cluster ziet zo of de lus nog loopt. */
async function klop(): Promise<void> {
  if (instellingen.hartslag === undefined) return;
  try {
    await schrijfHartslag(instellingen.hartslag, Date.now());
  } catch (fout) {
    log.fout(GEEN_GEMEENTE, 'hartslag schrijven mislukt', fout);
  }
}

await klop();
log.info(
  GEEN_GEMEENTE,
  `ketenverzender: elke ${instellingen.intervalSeconden} s, gemeenten ${configuratie.gemeenten.map((g) => g.gemeente).join(', ')}; de keten is nagebootst`,
);
let eerste = true;
while (!stoppen) {
  for (const { gemeente } of configuratie.gemeenten) {
    try {
      const verslag = await rondeLangsDomeinen(verzenders, gemeente, nuAlsTijdstip(), klop);
      const iets =
        verslag.aangenomen +
          verslag.transportfouten +
          verslag.goedgekeurd +
          verslag.afgekeurd +
          verslag.uitgebleven +
          verslag.nietVerzonden +
          verslag.tegengehouden >
        0;
      if (eerste || iets) {
        log.info(
          gemeente,
          `${eerste ? 'eerste ' : ''}ronde klaar (aangenomen ${verslag.aangenomen}, transportfout ${verslag.transportfouten}, retour goedgekeurd ${verslag.goedgekeurd}, retour afgekeurd ${verslag.afgekeurd}, retour uitgebleven ${verslag.uitgebleven}, niet verzonden ${verslag.nietVerzonden}, tegengehouden ${verslag.tegengehouden})`,
        );
      }
      for (const bericht of verslag.geweigerdeRetourberichten) {
        log.waarschuwing(gemeente, `retourbericht bij ${bericht} geweigerd: ongeldig of niet bij dit bericht`);
      }
      for (const { bericht, fout } of verslag.onverwacht) {
        log.fout(gemeente, `bericht ${bericht} verwerken mislukt`, fout);
      }
    } catch (fout) {
      // De volgende ronde probeert het opnieuw; de wachtrij staat in de database. Niet de melding in de log:
      // die kan iets uit een bericht bevatten (KB-I3).
      log.fout(gemeente, 'ronde mislukt', fout);
    }
    await klop();
  }
  eerste = false;
  if (!stoppen) await wacht(instellingen.intervalSeconden);
}

xsd.sluit();
ijwXsd.sluit();
await databases.onModuleDestroy();
log.info(GEEN_GEMEENTE, 'ketenverzender: gestopt');
