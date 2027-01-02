import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Bevestiging } from '@uitvoeringsplatform/design-system/bevestiging';
import { Keuzegroep } from '@uitvoeringsplatform/design-system/keuzegroep';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { type FormEvent, type ReactNode, useState } from 'react';
import { INTREKWEGEN, type Intrekweg } from './bff/intrekking';
import {
  type Doorstuurinvoer,
  type SoortOntvanger,
  SOORTEN_ONTVANGER,
  type Sluitinvoer,
  type Sluitreden,
} from './bff/zaakeinde';
import type { Veldfout } from './besluitweigering';
import { useFocusNa } from './focus-na';
import { WEGNAAM } from './Intrekformulier';
import { datum } from './opmaak';
import { useWaarschuwBijVertrek } from './useWaarschuwBijVertrek';

// Vastleggen dat de gemeente een zaak doorstuurt, sluit of weer opent (R-091 en R-092 van wmo-aanvraag, R-095 en R-096 van jeugd; ADR-0055). Elk met eerst
// een bevestiging die het gevolg noemt. De lijsten, de dagen en de lengtes toetst de API; hier alleen wat leeg is.

/** De woorden van een domein. */
export interface Eindetaal {
  /** Van wie de zaak is. */
  wie: 'inwoner' | 'ouder';
  /** Wat de bevestigingsvraag zegt over wat er daarna uitgaat; een hele zin. */
  krijgtBevestiging: string;
  /** De reden `overleden` als keuze. */
  overleden: string;
  andereZaak: { uitleg: string; nietGevonden: string };
}

export const WMO_EINDE: Eindetaal = {
  wie: 'inwoner',
  krijgtBevestiging: 'De inwoner krijgt een bevestiging.',
  overleden: 'De inwoner is overleden',
  andereZaak: {
    uitleg: 'Een andere zaak van dezelfde inwoner. De inwoner leest dit nummer in de bevestiging.',
    nietGevonden: 'Met dit nummer is geen andere zaak van deze inwoner gevonden die nog loopt. Controleer het nummer.',
  },
};

/** Legt vast. Undefined als het scherm verdergaat; anders de vaste reden van een 422, en de zin als die bij geen veld hoort. */
type Vastleggen<T> = (invoer: T) => Promise<{ reden: string; tekst: string } | undefined>;

/** Een formulier met een vraag om een bevestiging: wat er staat, wat er mis is, en of het bezig is. */
function useVastleggen<T>(vastleggen: Vastleggen<T>, foutBij: Readonly<Record<string, Veldfout>>) {
  const [vraag, zetVraag] = useState<T>();
  const [fout, zetFout] = useState('');
  const [veldfout, zetVeldfout] = useState<Veldfout>();
  const [bezig, zetBezig] = useState(false);
  const focusNa = useFocusNa();

  function wijs(nieuw: Veldfout) {
    zetVeldfout(nieuw);
    focusNa(nieuw.veld);
  }
  return {
    vraag,
    fout,
    /** Tijdens de vraag en het vastleggen staat het formulier stil. */
    staatStil: bezig || vraag !== undefined,
    bezig,
    tekstBij: (veld: string) => (veldfout?.veld === veld ? veldfout.tekst : undefined),
    /** Ontbreekt er iets, dan staat dat bij het veld; anders komt de vraag. */
    vraagOm(invoer: T, ontbreekt: Veldfout | undefined) {
      zetFout('');
      zetVeldfout(undefined);
      if (ontbreekt) wijs(ontbreekt);
      else zetVraag(invoer);
    },
    annuleer(terugNaar: string) {
      zetVraag(undefined);
      focusNa(terugNaar);
    },
    async ja(terugNaar: string) {
      if (bezig || vraag === undefined) return;
      zetBezig(true);
      const geweigerd = await vastleggen(vraag);
      zetBezig(false);
      zetVraag(undefined);
      if (geweigerd === undefined) return;
      const bijVeld = foutBij[geweigerd.reden];
      if (bijVeld) return wijs(bijVeld);
      zetFout(geweigerd.tekst);
      focusNa(terugNaar);
    },
  };
}

const Foutregel = ({ children }: { children: ReactNode }) =>
  children ? (
    <Mededeling soort="fout" rol="alert">
      {children}
    </Mededeling>
  ) : null;

// Een keuzegroep heeft geen eigen ID om de focus heen te zetten: daarvoor het blok eromheen.
const Keuzeplek = ({ id, children }: { id: string; children: ReactNode }) => (
  <div id={id} tabIndex={-1}>
    {children}
  </div>
);

const SOORTNAAM: Record<SoortOntvanger, string> = {
  'andere gemeente': 'Een andere gemeente',
  'andere instantie': 'Een andere instantie',
};

const DOORSTUURVELD = {
  soort: 'doorsturen-soort-keuze',
  naar: 'doorsturen-naar',
  dag: 'doorsturen-dag',
  reden: 'doorsturen-reden',
  knop: 'doorsturen-knop',
} as const;
const GEEN_SOORT = { veld: DOORSTUURVELD.soort, tekst: 'Kies naar wie je doorstuurde.' };
const GEEN_NAAM = { veld: DOORSTUURVELD.naar, tekst: 'Vul de naam van de gemeente of instantie in.' };
const GEEN_DAG = { veld: DOORSTUURVELD.dag, tekst: 'Vul de dag in waarop je doorstuurde.' };
const GEEN_REDEN = { veld: DOORSTUURVELD.reden, tekst: 'Vul in waarom je doorstuurde.' };
/** De weigeringen van de API (`Doorstuurfout`), elk bij het veld. */
export const DOORSTUURFOUTEN: Readonly<Record<string, Veldfout>> = {
  'onbekende soort ontvanger': GEEN_SOORT,
  'naam van de ontvanger ontbreekt': GEEN_NAAM,
  'naam van de ontvanger te lang': {
    veld: DOORSTUURVELD.naar,
    tekst: 'De naam is te lang: hoogstens 200 tekens.',
  },
  'dag van doorsturen is geen datum': GEEN_DAG,
  'dag van doorsturen in de toekomst': {
    veld: DOORSTUURVELD.dag,
    tekst: 'De dag ligt in de toekomst. Kies vandaag of een eerdere dag.',
  },
  'dag van doorsturen voor de ontvangst': {
    veld: DOORSTUURVELD.dag,
    tekst: 'Op die dag had de gemeente dit nog niet ontvangen. Kies een latere dag.',
  },
  'reden ontbreekt': GEEN_REDEN,
  'reden te lang': { veld: DOORSTUURVELD.reden, tekst: 'De tekst is te lang: hoogstens 2.000 tekens.' },
  // Alleen bij Jeugd (R-095).
  'woonplaats niet in een andere gemeente': {
    veld: DOORSTUURVELD.soort,
    tekst: 'Leg eerst bij Woonplaats van het kind vast dat het in een andere gemeente woont.',
  },
};

export function Doorstuurformulier({
  taal,
  betreft,
  vastleggen,
}: {
  taal: Eindetaal;
  betreft: 'melding' | 'aanvraag';
  vastleggen: Vastleggen<Doorstuurinvoer>;
}) {
  const [soort, zetSoort] = useState<SoortOntvanger>();
  const [naar, zetNaar] = useState('');
  const [dag, zetDag] = useState('');
  const [reden, zetReden] = useState('');
  const f = useVastleggen(vastleggen, DOORSTUURFOUTEN);
  useWaarschuwBijVertrek(reden.trim() !== '');

  function vraagBevestiging(gebeurtenis: FormEvent) {
    gebeurtenis.preventDefault();
    const leeg =
      soort === undefined
        ? GEEN_SOORT
        : naar.trim() === ''
          ? GEEN_NAAM
          : dag === ''
            ? GEEN_DAG
            : reden.trim() === ''
              ? GEEN_REDEN
              : undefined;
    f.vraagOm({ soort: soort ?? 'andere gemeente', naar: naar.trim(), dag, reden: reden.trim() }, leeg);
  }

  return (
    <>
      <Foutregel>{f.fout}</Foutregel>
      <form noValidate onSubmit={vraagBevestiging} aria-label="Doorsturen vastleggen">
        <Keuzeplek id={DOORSTUURVELD.soort}>
          <Keuzegroep
            id="doorsturen-soort"
            legenda={`Naar wie stuurde je de ${betreft} door?`}
            fout={f.tekstBij(DOORSTUURVELD.soort)}
            opties={SOORTEN_ONTVANGER.map((s) => ({ waarde: s, label: SOORTNAAM[s] }))}
            gekozen={soort}
            onKies={(gekozen) => {
              if (!f.staatStil) zetSoort(gekozen);
            }}
          />
        </Keuzeplek>
        <Veld
          id={DOORSTUURVELD.naar}
          label="Naam van de gemeente of instantie"
          uitleg="Alleen de naam van de organisatie, niet van een persoon."
          fout={f.tekstBij(DOORSTUURVELD.naar)}
        >
          {(koppeling) => (
            <input
              type="text"
              autoComplete="off"
              {...koppeling}
              value={naar}
              readOnly={f.staatStil}
              onChange={(e) => zetNaar(e.target.value)}
            />
          )}
        </Veld>
        <Veld id={DOORSTUURVELD.dag} label="Dag waarop je doorstuurde" fout={f.tekstBij(DOORSTUURVELD.dag)}>
          {(koppeling) => (
            <input
              type="date"
              className="uitvoeringsplatform-veld__kort"
              {...koppeling}
              value={dag}
              readOnly={f.staatStil}
              onChange={(e) => zetDag(e.target.value)}
            />
          )}
        </Veld>
        <Veld
          id={DOORSTUURVELD.reden}
          label="Waarom stuurde je door?"
          uitleg={`Gewone tekst. De ${taal.wie} leest dit in de bevestiging.`}
          fout={f.tekstBij(DOORSTUURVELD.reden)}
        >
          {(koppeling) => (
            <textarea
              {...koppeling}
              rows={4}
              value={reden}
              readOnly={f.staatStil}
              onChange={(e) => zetReden(e.target.value)}
            />
          )}
        </Veld>
        {f.vraag === undefined && (
          <Button id={DOORSTUURVELD.knop} type="submit" purpose="secondary">
            Doorsturen vastleggen
          </Button>
        )}
      </form>
      {f.vraag !== undefined && (
        <Bevestiging
          kop={`Heb je de ${betreft} doorgestuurd?`}
          niveau={3}
          ja="Ja, leg het doorsturen vast"
          bezig={f.bezig}
          onJa={() => void f.ja(DOORSTUURVELD.knop)}
          onAnnuleren={() => f.annuleer(DOORSTUURVELD.knop)}
        >
          Je legt vast dat je de {betreft} op {datum(f.vraag.dag)} doorstuurde naar {f.vraag.naar}. De zaak is daarmee
          afgerond, zonder besluit. {taal.krijgtBevestiging} Dit kan niet worden teruggedraaid.
        </Bevestiging>
      )}
    </>
  );
}

const redennaam = (reden: Sluitreden, taal: Eindetaal): string => {
  switch (reden) {
    case 'cliënt wil niet verder':
      return 'De inwoner wil niet verder';
    case 'geen aanvraag gedaan':
      return 'De inwoner deed geen aanvraag';
    case 'dubbel':
      return 'Er loopt al een zaak over hetzelfde';
    case 'overleden':
      return taal.overleden;
  }
};
/** In een zin, achter "Reden:". */
export const sluitredenInWoorden = (reden: Sluitreden, taal: Eindetaal): string => {
  const naam = redennaam(reden, taal);
  return naam.charAt(0).toLowerCase() + naam.slice(1);
};

const SLUITVELD = {
  reden: 'sluiten-reden-keuze',
  dag: 'sluiten-dag',
  weg: 'sluiten-weg-keuze',
  andereZaak: 'sluiten-andere-zaak',
  knop: 'sluiten-knop',
} as const;
const KIES_REDEN = { veld: SLUITVELD.reden, tekst: 'Kies waarom je de zaak sluit.' };
const GEEN_LATEN_WETEN = { veld: SLUITVELD.dag, tekst: 'Vul de dag in waarop de inwoner dit liet weten.' };
const GEEN_WEG = { veld: SLUITVELD.weg, tekst: 'Kies hoe de inwoner dit liet weten.' };
/** De weigeringen van de API (`Sluitfout`), elk bij het veld. */
const sluitfouten = (taal: Eindetaal): Readonly<Record<string, Veldfout>> => ({
  'onbekende reden van sluiten': KIES_REDEN,
  'er is een aanvraag': {
    veld: SLUITVELD.reden,
    tekst: 'Er is een aanvraag. Wil de inwoner niet verder, leg dan bij het besluit vast dat hij haar intrekt.',
  },
  'geen verstrekt verslag': {
    veld: SLUITVELD.reden,
    tekst: 'Met deze reden sluiten kan pas als het verslag met de inwoner is gedeeld.',
  },
  'zes weken nog niet voorbij': {
    veld: SLUITVELD.reden,
    tekst: 'Met deze reden sluiten kan nog niet: de zes weken na het verslag zijn niet voorbij.',
  },
  'dag van laten weten is geen datum': GEEN_LATEN_WETEN,
  'dag van laten weten in de toekomst': {
    veld: SLUITVELD.dag,
    tekst: 'De dag ligt in de toekomst. Kies vandaag of een eerdere dag.',
  },
  'dag van laten weten voor de melding': {
    veld: SLUITVELD.dag,
    tekst: 'Op die dag was er nog geen melding. Kies een latere dag.',
  },
  'onbekende manier van laten weten': GEEN_WEG,
  'andere zaak niet gevonden': {
    veld: SLUITVELD.andereZaak,
    tekst: taal.andereZaak.nietGevonden,
  },
});

export function Sluitformulier({
  taal,
  redenen,
  geenAanvraagVanaf,
  vastleggen,
}: {
  taal: Eindetaal;
  redenen: readonly Sluitreden[];
  /** Null zonder verslag, en bij Jeugd. */
  geenAanvraagVanaf: string | null;
  vastleggen: Vastleggen<Sluitinvoer>;
}) {
  const [reden, zetReden] = useState<Sluitreden>();
  const [dag, zetDag] = useState('');
  const [weg, zetWeg] = useState<Intrekweg>();
  const [andereZaak, zetAndereZaak] = useState('');
  const f = useVastleggen(vastleggen, sluitfouten(taal));

  function vraagBevestiging(gebeurtenis: FormEvent) {
    gebeurtenis.preventDefault();
    if (reden === undefined) return f.vraagOm({ reden: 'overleden' }, KIES_REDEN);
    if (reden === 'cliënt wil niet verder') {
      const leeg = dag === '' ? GEEN_LATEN_WETEN : weg === undefined ? GEEN_WEG : undefined;
      return f.vraagOm({ reden, dag, ...(weg === undefined ? {} : { weg }) }, leeg);
    }
    if (reden === 'dubbel') {
      const nummer = andereZaak.trim();
      const leeg =
        nummer === ''
          ? { veld: SLUITVELD.andereZaak, tekst: 'Vul het nummer in van de zaak die doorloopt.' }
          : undefined;
      return f.vraagOm({ reden, andereZaak: nummer }, leeg);
    }
    f.vraagOm({ reden }, undefined);
  }

  const wanneerGeenAanvraag =
    geenAanvraagVanaf === null
      ? 'pas zes weken nadat je het verslag deelde'
      : `vanaf ${datum(geenAanvraagVanaf)}, zes weken na het verslag`;
  return (
    <>
      <Foutregel>{f.fout}</Foutregel>
      <form noValidate onSubmit={vraagBevestiging} aria-label="Zaak sluiten">
        <Keuzeplek id={SLUITVELD.reden}>
          <Keuzegroep
            id="sluiten-reden"
            legenda="Waarom sluit je de zaak?"
            uitleg={
              redenen.includes('geen aanvraag gedaan')
                ? `Dat de inwoner geen aanvraag deed, kan ${wanneerGeenAanvraag}.`
                : undefined
            }
            fout={f.tekstBij(SLUITVELD.reden)}
            opties={redenen.map((r) => ({ waarde: r, label: redennaam(r, taal) }))}
            gekozen={reden}
            onKies={(gekozen) => {
              if (!f.staatStil) zetReden(gekozen);
            }}
          />
        </Keuzeplek>
        {reden === 'cliënt wil niet verder' && (
          <>
            <Veld id={SLUITVELD.dag} label="Dag waarop de inwoner dit liet weten" fout={f.tekstBij(SLUITVELD.dag)}>
              {(koppeling) => (
                <input
                  type="date"
                  className="uitvoeringsplatform-veld__kort"
                  {...koppeling}
                  value={dag}
                  readOnly={f.staatStil}
                  onChange={(e) => zetDag(e.target.value)}
                />
              )}
            </Veld>
            <Keuzeplek id={SLUITVELD.weg}>
              <Keuzegroep
                id="sluiten-weg"
                legenda="Hoe liet de inwoner dit weten?"
                fout={f.tekstBij(SLUITVELD.weg)}
                opties={INTREKWEGEN.map((w) => ({ waarde: w, label: WEGNAAM[w] }))}
                gekozen={weg}
                onKies={(gekozen) => {
                  if (!f.staatStil) zetWeg(gekozen);
                }}
              />
            </Keuzeplek>
          </>
        )}
        {reden === 'dubbel' && (
          <Veld
            id={SLUITVELD.andereZaak}
            label="Zaaknummer van de zaak die doorloopt"
            uitleg={taal.andereZaak.uitleg}
            fout={f.tekstBij(SLUITVELD.andereZaak)}
          >
            {(koppeling) => (
              <input
                type="text"
                autoComplete="off"
                className="uitvoeringsplatform-veld__kort"
                {...koppeling}
                value={andereZaak}
                readOnly={f.staatStil}
                onChange={(e) => zetAndereZaak(e.target.value)}
              />
            )}
          </Veld>
        )}
        {f.vraag === undefined && (
          <Button id={SLUITVELD.knop} type="submit" purpose="secondary">
            Zaak sluiten
          </Button>
        )}
      </form>
      {f.vraag !== undefined && (
        <Bevestiging
          kop="Wil je de zaak sluiten?"
          niveau={3}
          ja="Ja, sluit de zaak"
          bezig={f.bezig}
          onJa={() => void f.ja(SLUITVELD.knop)}
          onAnnuleren={() => f.annuleer(SLUITVELD.knop)}
        >
          Reden: {sluitredenInWoorden(f.vraag.reden, taal)}. Er komt geen besluit en er loopt geen termijn meer.{' '}
          {f.vraag.reden === 'overleden'
            ? `Er gaat niets meer naar de ${taal.wie}: geen bericht, geen brief, en ook geen mail die nog klaarstond.`
            : taal.krijgtBevestiging}{' '}
          Je kunt de zaak later weer openen.
        </Bevestiging>
      )}
    </>
  );
}

const HEROPENKNOP = 'heropenen-knop';

/** Weer openen: geen invoer, alleen de vraag. */
export function Heropenen({ taal, vastleggen }: { taal: Eindetaal; vastleggen: Vastleggen<true> }) {
  const f = useVastleggen(vastleggen, {});
  return (
    <>
      <Foutregel>{f.fout}</Foutregel>
      {f.vraag === undefined ? (
        <Button id={HEROPENKNOP} purpose="secondary" onClick={() => f.vraagOm(true, undefined)}>
          Zaak weer openen
        </Button>
      ) : (
        <Bevestiging
          kop="Wil je de zaak weer openen?"
          niveau={3}
          ja="Ja, open de zaak"
          bezig={f.bezig}
          onJa={() => void f.ja(HEROPENKNOP)}
          onAnnuleren={() => f.annuleer(HEROPENKNOP)}
        >
          De zaak staat dan weer waar ze stond. De termijnen schuiven niet op: een termijn kan intussen voorbij zijn. De{' '}
          {taal.wie} krijgt hier geen bericht van.
        </Bevestiging>
      )}
    </>
  );
}
