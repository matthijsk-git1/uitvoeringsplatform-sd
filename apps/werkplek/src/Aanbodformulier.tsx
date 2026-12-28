import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Bevestiging } from '@uitvoeringsplatform/design-system/bevestiging';
import { Keuzegroep } from '@uitvoeringsplatform/design-system/keuzegroep';
import { Keuzelijst } from '@uitvoeringsplatform/design-system/keuzelijst';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { type FormEvent, Fragment, type ReactNode, useState } from 'react';
import { Datumveld, GEEN_DAG } from './Invoervelden';
import { gevolgenInWoorden, type Handeling, type Invoer, LEEG, type Veldnaam } from './aanbodhandelingen';
import { type Gevolgen, kijkAanbodNa, wijzigAanbod } from './bff/aanbod';
import { foutBijVeld, Foutmelding, type Handelprops, WOORDEN_BIJ_REDEN } from './beheerhandeling';
import { useFocusNa } from './focus-na';
import { datum } from './opmaak';
import './verslag.css';

// Eén formulier voor elke wijziging van het aanbod (R-075, ADR-0052): kiezen wat er verandert als er meer kan, invullen, en nakijken. Bij het nakijken
// toetst de API de wijziging en telt ze wat er vervalt, zonder iets vast te leggen. Pas na de vraag gaat de wijziging weg.

const LEEGFOUT: Record<Veldnaam, string> = {
  naam: WOORDEN_BIJ_REDEN['naam ongeldig'] ?? '',
  agbCode: WOORDEN_BIJ_REDEN['agb-code ongeldig'] ?? '',
  aanbieder: 'Kies een aanbieder.',
  categorie: WOORDEN_BIJ_REDEN['productcategorie ongeldig'] ?? '',
  code: WOORDEN_BIJ_REDEN['productcode ongeldig'] ?? '',
  ingangsdag: GEEN_DAG,
  laatsteDag: GEEN_DAG,
};
/** Bij welk veld een reden van de API hoort; het eerste dat het formulier heeft. */
const VELDEN_BIJ_REDEN: Partial<Record<string, readonly Veldnaam[]>> = {
  'naam ongeldig': ['naam'],
  'naam bestaat al': ['naam'],
  'voorziening al aangevraagd': ['naam'],
  'agb-code ongeldig': ['agbCode'],
  'agb-code bestaat al': ['agbCode'],
  'productcategorie ongeldig': ['categorie'],
  'productcode ongeldig': ['code'],
  'dag in het verleden': ['ingangsdag', 'laatsteDag'],
  'wijziging eerder gepland': ['laatsteDag'],
  'aanbieder gestopt': ['aanbieder', 'ingangsdag'],
  'niets veranderd': ['naam', 'laatsteDag', 'code'],
};

export interface Keuzes {
  aanbieders: readonly { id: string; naam: string; laatsteDag: string | null }[];
  categorieen: readonly { code: string; naam: string }[];
}

export function Aanbodformulier({
  id,
  titel,
  handelingen,
  keuzes,
  toelichting,
  bezig,
  fout,
  voerUit,
  kijkNa,
  onKlaar,
  onSluit,
}: Handelprops & {
  id: string;
  titel: string;
  /** Wat er kan; bij één handeling staat er geen keuze. */
  handelingen: readonly Handeling[];
  keuzes: Keuzes;
  toelichting?: ReactNode;
  /** De wijziging is vastgelegd; de bevestiging staat dan bovenaan het scherm. */
  onKlaar: () => void;
  onSluit: () => void;
}) {
  const focusNa = useFocusNa();
  const [sleutel, zetSleutel] = useState(handelingen.length === 1 ? handelingen[0]?.sleutel : undefined);
  const handeling = handelingen.find((h) => h.sleutel === sleutel);
  const [invoer, zetInvoer] = useState<Invoer>({ ...LEEG, ...handeling?.begin });
  /** De velden die leeg waren bij het nakijken. */
  const [leeg, zetLeeg] = useState<readonly Veldnaam[]>([]);
  /** De invoer die is nagekeken, met wat de API telde. Verandert de invoer daarna, dan gaat de vraag dicht. */
  const [nagekeken, zetNagekeken] = useState<{ invoer: Invoer; gevolgen: Gevolgen }>();
  const vraag = nagekeken?.invoer === invoer ? nagekeken : undefined;

  const plek = `${id}-${sleutel ?? 'keuze'}`;
  const veldId = (naam: Veldnaam) => `${plek}-${naam}`;
  const isLeeg = (naam: Veldnaam) => invoer[naam].trim() === '';
  const waar = {
    plek,
    vormfout: 'Controleer wat je hebt ingevuld.',
    veldBij: (reden: string) => {
      const naam = VELDEN_BIJ_REDEN[reden]?.find((v) => handeling?.velden.includes(v));
      return naam && veldId(naam);
    },
  };

  function kies(nieuw: string) {
    if (bezig) return;
    zetSleutel(nieuw);
    zetInvoer({ ...LEEG, ...handelingen.find((h) => h.sleutel === nieuw)?.begin });
    zetLeeg([]);
  }

  async function nakijken(e: FormEvent) {
    e.preventDefault();
    if (bezig || handeling === undefined) return;
    const zonder = handeling.velden.filter(isLeeg);
    zetLeeg(zonder);
    zetNagekeken(undefined);
    if (zonder[0] !== undefined) return focusNa(veldId(zonder[0]));
    const antwoord = await kijkNa(() => kijkAanbodNa(handeling.wijziging(invoer)), waar);
    if (antwoord) zetNagekeken({ invoer, gevolgen: antwoord.gevolgen });
  }

  async function legVast(welke: Handeling) {
    const gelukt = await voerUit(() => wijzigAanbod(welke.wijziging(invoer)), welke.klaar(invoer), waar);
    zetNagekeken(undefined);
    if (gelukt) onKlaar();
  }

  const veld = (naam: Veldnaam) => ({
    id: veldId(naam),
    fout: leeg.includes(naam) && isLeeg(naam) ? LEEGFOUT[naam] : foutBijVeld(fout, veldId(naam)),
    waarde: invoer[naam],
    zet: (waarde: string) => {
      if (!bezig) zetInvoer({ ...invoer, [naam]: waarde });
    },
  });

  return (
    <section aria-labelledby={`${id}-kop`}>
      <Heading level={3} id={`${id}-kop`} tabIndex={-1}>
        {titel}
      </Heading>
      {toelichting}
      <form aria-label={titel} onSubmit={(e) => void nakijken(e)} noValidate>
        {handelingen.length > 1 && (
          <Keuzegroep
            id={`${id}-handeling`}
            legenda="Wat wil je wijzigen?"
            uitgeschakeld={bezig}
            opties={handelingen.map((h) => ({ waarde: h.sleutel, label: h.keuze }))}
            gekozen={sleutel}
            onKies={kies}
          />
        )}
        {handeling?.velden.map((naam) => (
          <Fragment key={naam}>{toonVeld(naam, veld(naam), keuzes)}</Fragment>
        ))}
        <Foutmelding plek={plek} fout={fout} />
        {!vraag && (
          <div className="uitvoeringsplatform-verslag__knoppen">
            {handeling && (
              <Button type="submit" purpose="primary" disabled={bezig}>
                {handeling.velden.length === 0 ? 'Gevolgen nakijken' : 'Wijziging nakijken'}
              </Button>
            )}
            <Button purpose="secondary" disabled={bezig} onClick={bezig ? undefined : onSluit}>
              Sluiten
            </Button>
          </div>
        )}
      </form>
      {vraag && handeling && (
        <Bevestiging
          kop={handeling.vraag(invoer)}
          niveau={4}
          ja={handeling.ja}
          bezig={bezig}
          onJa={() => void legVast(handeling)}
          onAnnuleren={() => {
            zetNagekeken(undefined);
            focusNa(`${id}-kop`);
          }}
        >
          {[
            ...handeling.watErGebeurt(invoer),
            ...(handeling.zonderGevolgen ? [] : gevolgenInWoorden(vraag.gevolgen)),
          ].map((zin, i) => (
            <Fragment key={zin}>
              {i > 0 && <br />}
              {zin}
            </Fragment>
          ))}
        </Bevestiging>
      )}
    </section>
  );
}

interface Veldstand {
  id: string;
  fout: string | undefined;
  waarde: string;
  zet: (waarde: string) => void;
}

function toonVeld(naam: Veldnaam, { id, fout, waarde, zet }: Veldstand, { aanbieders, categorieen }: Keuzes) {
  const tekst = (label: string, uitleg?: string, cijfers = false) => (
    <Veld id={id} label={label} uitleg={uitleg} fout={fout}>
      {(koppeling) => (
        <input
          {...koppeling}
          type="text"
          autoComplete="off"
          {...(cijfers ? { inputMode: 'numeric' as const } : {})}
          value={waarde}
          onChange={(e) => zet(e.target.value)}
        />
      )}
    </Veld>
  );
  const lijst = (label: string, leeg: string, opties: { waarde: string; label: string }[], uitleg?: string) => (
    <Veld id={id} label={label} uitleg={uitleg} fout={fout}>
      {(koppeling) => <Keuzelijst koppeling={koppeling} leeg={leeg} opties={opties} gekozen={waarde} onKies={zet} />}
    </Veld>
  );
  const dag = (label: string, uitleg: string) => (
    <Datumveld id={id} label={label} uitleg={uitleg} fout={fout} waarde={waarde} onWijzig={zet} />
  );
  switch (naam) {
    case 'naam':
      return tekst('Naam');
    case 'agbCode':
      return tekst('AGB-code', 'Acht cijfers. Deze code staat in de berichten aan de aanbieder.', true);
    case 'aanbieder':
      return lijst(
        'Aanbieder',
        'Kies een aanbieder',
        aanbieders.map((a) => ({
          waarde: a.id,
          label: a.laatsteDag === null ? a.naam : `${a.naam} (laatste dag ${datum(a.laatsteDag)})`,
        })),
      );
    case 'categorie':
      return lijst(
        'Productcategorie',
        'Kies een productcategorie',
        categorieen.map((c) => ({ waarde: c.code, label: `${c.code} ${c.naam}` })),
      );
    case 'code':
      return tekst('Productcode', 'Zoals afgesproken met de aanbieder: 1 tot 5 letters en cijfers.');
    case 'ingangsdag':
      return dag('Gaat in op', 'Vandaag of een latere dag. Dit is de eerste dag waarop de hulp kan ingaan.');
    case 'laatsteDag':
      return dag('Laatste dag', 'Vandaag of een latere dag. Tot en met deze dag kan nieuwe hulp ingaan.');
  }
}
