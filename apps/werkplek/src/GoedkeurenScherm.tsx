import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Bevestiging } from '@uitvoeringsplatform/design-system/bevestiging';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Tabel } from '@uitvoeringsplatform/design-system/tabel';
import { type ComponentProps, type FormEvent, useCallback, useEffect, useId, useState } from 'react';
import { BffFout } from './bff/basis';
import { Beleidsvergelijking } from './Beleidstabel';
import { beleidszinnen, periodeInWoorden } from './beleidwoorden';
import {
  haalVoorstellen,
  keurGoed,
  type TeBeoordelen,
  type Voorstel,
  type Voorstellen,
  wijsAf,
} from './bff/voorstellen';
import { foutBijVeld, Foutmelding, type Handelprops, type Onderwerp, useBeheerhandeling, wie } from './beheerhandeling';
import { aanOfUit } from './controlewoorden';
import { useFocusNa } from './focus-na';
import { GEEN_REDEN, Redenveld } from './Invoervelden';
import { datum, tijdstip } from './opmaak';
import { Schermkop } from './Schermkop';
import { gevolgzinnen, statusInWoorden, voorsteltitel, waarover, watHetWil } from './voorstelwoorden';

// Voorstellen beoordelen (`/beheer/goedkeuren`; R-079 en R-080, ADR-0052), voor de goedkeurder: wat er nu geldt, wat het wordt en vanaf wanneer, wie het voorstelt
// en waarom, en de gevolgen van nu. Goedkeuren of afwijzen; wijzigen kan niet. Een eigen voorstel beoordeelt een ander: de API weigert het, en hier staan
// er dan geen knoppen.

type Gegevens = { soort: 'laden' } | ({ soort: 'binnen' } & Voorstellen) | { soort: 'geweigerd' } | { soort: 'fout' };

const GEEN_GOEDKEURDER = 'Alleen een goedkeurder kan voorstellen beoordelen.';
const WAAROM_NIET: Partial<Record<Gegevens['soort'], string>> = {
  geweigerd: GEEN_GOEDKEURDER,
  fout: 'De voorstellen konden niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.',
};
const ONDERWERP: Onderwerp = {
  geenBeheerder: GEEN_GOEDKEURDER,
  nietGevonden: 'dit voorstel',
  bezet: 'Dit voorstel',
  intussenGewijzigd:
    'Een collega wijzigde intussen waar dit voorstel over gaat, dus het klopt niet meer. Er is een nieuw voorstel nodig.',
};
/** Eén plek voor wat niet lukte: het voorstel zelf kan intussen van de lijst zijn. */
const PLEK = 'goedkeuren';

export function GoedkeurenScherm() {
  const [gegevens, zetGegevens] = useState<Gegevens>({ soort: 'laden' });

  const haal = useCallback(async () => {
    try {
      zetGegevens({ soort: 'binnen', ...(await haalVoorstellen()) });
    } catch (fout) {
      zetGegevens({ soort: fout instanceof BffFout && fout.status === 403 ? 'geweigerd' : 'fout' });
    }
  }, []);
  const { bevestiging, handel } = useBeheerhandeling(haal, ONDERWERP);
  useEffect(() => void haal(), [haal]);

  const waaromNiet = WAAROM_NIET[gegevens.soort];
  return (
    <>
      <Schermkop titel="Voorstellen goedkeuren" />
      <Paragraph>
        Een beheerder kan een controle niet alleen uitzetten, en het beleid voor bijzondere bijstand niet alleen
        wijzigen. Hier zie je wat er is voorgesteld. Keur je het goed, dan gaat het in op de ingangsdag. Je kunt een
        voorstel niet wijzigen.
      </Paragraph>
      {bevestiging}
      <Foutmelding plek={PLEK} fout={handel.fout} />
      {gegevens.soort === 'laden' && <Paragraph>Bezig met laden…</Paragraph>}
      {waaromNiet !== undefined && (
        <Mededeling soort="fout" rol="alert">
          {waaromNiet}
        </Mededeling>
      )}
      {gegevens.soort === 'binnen' && (
        <>
          {gegevens.open.length === 0 && <Paragraph>Er wacht geen voorstel op je oordeel.</Paragraph>}
          {gegevens.open.map((voorstel) => (
            <OpenVoorstel key={voorstel.nummer} voorstel={voorstel} {...handel} />
          ))}
          <Eerder {...gegevens} />
        </>
      )}
    </>
  );
}

/** Wat er nu geldt, wat het wordt en wat er dan gebeurt: per soort voorstel anders. */
function Inhoud({ voorstel }: { voorstel: TeBeoordelen }) {
  const titel = voorsteltitel(voorstel);
  const wieEnWaarom = [
    { sleutel: 'waarom', cellen: ['Waarom', voorstel.waarom] },
    {
      sleutel: 'door',
      cellen: [
        'Voorgesteld door',
        <span key="door">
          {wie(voorstel.door)} op {tijdstip(voorstel.tijdstip)}
        </span>,
      ],
    },
  ];
  const tabel = (rijen: ComponentProps<typeof Tabel>['rijen']) => (
    <Tabel
      variant="overzicht"
      bijschrift={`Voorstel: ${titel}`}
      bijschriftVerborgen
      kolommen={[{ kop: 'Wat', smal: 'vrij' }, { kop: 'Inhoud' }]}
      rijen={rijen}
    />
  );
  if (voorstel.soort === 'beleid') {
    const { beleid, gevolgen } = voorstel;
    return (
      <>
        {tabel([{ sleutel: 'periode', cellen: ['Geldt', periodeInWoorden(beleid)] }, ...wieEnWaarom])}
        <Paragraph>{beleidszinnen(beleid, gevolgen).join(' ')}</Paragraph>
        <Beleidsvergelijking naam={`Oud en nieuw: ${titel}`} wens={beleid} nu={gevolgen.nu} />
      </>
    );
  }
  return (
    <>
      {tabel([
        { sleutel: 'nu', cellen: ['Staat nu', aanOfUit(voorstel.aan)] },
        ...voorstel.gepland.map((g) => ({
          sleutel: g.ingangsdag,
          cellen: [`Al gepland op ${datum(g.ingangsdag)}`, aanOfUit(g.aan)],
        })),
        { sleutel: 'wordt', cellen: ['Voorstel', watHetWil(voorstel)] },
        ...wieEnWaarom,
      ])}
      <Paragraph>{gevolgzinnen(voorstel, voorstel.gevolgen).join(' ')}</Paragraph>
    </>
  );
}

function OpenVoorstel({ voorstel, bezig, fout, voerUit }: { voorstel: TeBeoordelen } & Omit<Handelprops, 'kijkNa'>) {
  const { eigen, door, nummer } = voorstel;
  const id = useId();
  const focusNa = useFocusNa();
  const [stap, zetStap] = useState<'goedkeuren' | 'afwijzen'>();
  const [reden, zetReden] = useState('');
  const [onvolledig, zetOnvolledig] = useState(false);
  const titel = voorsteltitel(voorstel);
  const redenveld = `${id}-reden`;
  const knopVan = (welke: 'goedkeuren' | 'afwijzen') => `${id}-${welke}`;
  const waar = {
    plek: PLEK,
    vormfout: 'Vernieuw de pagina.',
    veldBij: (waarom: string) => (waarom === 'reden ongeldig' ? redenveld : undefined),
  };
  const terug = (welke: 'goedkeuren' | 'afwijzen') => {
    zetStap(undefined);
    focusNa(knopVan(welke));
  };

  async function wijsHetAf(e: FormEvent) {
    e.preventDefault();
    if (bezig) return;
    zetOnvolledig(reden.trim() === '');
    if (reden.trim() === '') return focusNa(redenveld);
    await voerUit(() => wijsAf(nummer, reden), `Afgewezen: ${titel}.`, waar);
  }

  return (
    <Kaart titel={titel}>
      <Inhoud voorstel={voorstel} />
      {eigen && <Paragraph>Je deed dit voorstel zelf. Een andere goedkeurder beoordeelt het.</Paragraph>}
      {!eigen && stap === undefined && (
        <>
          <Button
            id={knopVan('goedkeuren')}
            purpose="primary"
            disabled={bezig}
            aria-label={`Goedkeuren: ${titel}`}
            onClick={bezig ? undefined : () => zetStap('goedkeuren')}
          >
            Goedkeuren
          </Button>{' '}
          <Button
            id={knopVan('afwijzen')}
            purpose="secondary"
            disabled={bezig}
            aria-label={`Afwijzen: ${titel}`}
            onClick={bezig ? undefined : () => zetStap('afwijzen')}
          >
            Afwijzen
          </Button>
        </>
      )}
      {!eigen && stap === 'goedkeuren' && (
        <Bevestiging
          kop={`${titel} goedkeuren?`}
          niveau={3}
          ja="Ja, goedkeuren"
          bezig={bezig}
          onJa={() =>
            void voerUit(() => keurGoed(nummer), `Goedgekeurd: ${titel}.`, waar).then(() => zetStap(undefined))
          }
          onAnnuleren={() => terug('goedkeuren')}
        >
          Het gaat in op {datum(voorstel.ingangsdag)}. Jij en {wie(door)} staan allebei bij deze wijziging in de
          geschiedenis.
        </Bevestiging>
      )}
      {!eigen && stap === 'afwijzen' && (
        <form aria-label={`Afwijzen: ${titel}`} onSubmit={(e) => void wijsHetAf(e)} noValidate>
          <Redenveld
            id={redenveld}
            label="Waarom wijs je het af"
            uitleg="De beheerder leest dit, en het blijft bewaard. Noem geen inwoners."
            fout={onvolledig && reden.trim() === '' ? GEEN_REDEN : foutBijVeld(fout, redenveld)}
            waarde={reden}
            onWijzig={(nieuw) => {
              if (!bezig) zetReden(nieuw);
            }}
          />
          <Button type="submit" purpose="primary" disabled={bezig}>
            Afwijzen
          </Button>{' '}
          <Button purpose="secondary" disabled={bezig} onClick={bezig ? undefined : () => terug('afwijzen')}>
            Annuleren
          </Button>
        </form>
      )}
    </Kaart>
  );
}

/** Wat ermee gebeurde: wie en wanneer, en bij afwijzen waarom. */
function Uitkomst(voorstel: Voorstel) {
  const { afgehandeld } = voorstel;
  return (
    <>
      {statusInWoorden(voorstel)}
      {afgehandeld && (
        <>
          {' '}
          door {wie(afgehandeld.door)} op {tijdstip(afgehandeld.tijdstip)}
          {afgehandeld.reden !== null && `. Reden: ${afgehandeld.reden}`}
        </>
      )}
    </>
  );
}

function Eerder({ eerder, meer }: Pick<Voorstellen, 'eerder' | 'meer'>) {
  return (
    <Kaart titel="Eerdere voorstellen">
      {eerder.length === 0 ? (
        <Paragraph>Er zijn nog geen eerdere voorstellen.</Paragraph>
      ) : (
        <Tabel
          variant="overzicht"
          bijschrift="Eerdere voorstellen"
          bijschriftVerborgen
          kolommen={[
            { kop: 'Waarover', smal: 'vrij' },
            { kop: 'Voorstel' },
            { kop: 'Waarom' },
            { kop: 'Voorgesteld door' },
            { kop: 'Wat ermee gebeurde' },
          ]}
          rijen={eerder.map((v) => ({
            sleutel: String(v.nummer),
            cellen: [waarover(v), watHetWil(v), v.waarom, wie(v.door), <Uitkomst key="uitkomst" {...v} />],
          }))}
        />
      )}
      {meer && <Paragraph>Hier staan de laatste {eerder.length} voorstellen. Oudere staan hier niet.</Paragraph>}
    </Kaart>
  );
}
