import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Tabel, type TabelProps } from '@uitvoeringsplatform/design-system/tabel';
import { type ReactNode, useCallback, useEffect, useId, useState } from 'react';
import { Aanbodformulier } from './Aanbodformulier';
import { Schermkop } from './Schermkop';
import {
  aanbiedernaam,
  type Handeling,
  NIEUWE_AANBIEDER,
  nieuweVoorziening,
  nieuwJeugdproduct,
  productnaam,
  voorAanbieder,
  voorJeugdproduct,
  voorVoorziening,
  wijzigingInWoorden,
} from './aanbodhandelingen';
import { type Aanbod, haalAanbod, type Voorziening } from './bff/aanbod';
import { BffFout } from './bff/basis';
import { doorWie, type Handelprops, type Onderwerp, useBeheerhandeling } from './beheerhandeling';
import { useFocusNa } from './focus-na';
import { datum, tijdstip } from './opmaak';

// Welke aanbieder welke hulp levert (`/beheer/inrichting/aanbod`; R-075, ADR-0052): de voorzieningen van de Wmo, de aanbieders voor Jeugd, de
// aanbieders zelf, en wat er veranderde. Een wijziging gaat in een formulier onder de rij, met vooraf wat er gebeurt (`Aanbodformulier.tsx`). Er
// staat er altijd hoogstens één open. Er verdwijnt nooit iets.

type Gegevens = { soort: 'laden' } | { soort: 'binnen'; aanbod: Aanbod } | { soort: 'geweigerd' | 'fout' };

const GEEN_BEHEERDER = 'Alleen een beheerder kan het aanbod beheren.';
const WAAROM_NIET: Partial<Record<Gegevens['soort'], string>> = {
  geweigerd: GEEN_BEHEERDER,
  fout: 'Het aanbod kon niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.',
};
const ONDERWERP: Onderwerp = {
  geenBeheerder: GEEN_BEHEERDER,
  nietGevonden: 'deze aanbieder of voorziening',
  bezet: 'Het aanbod',
};

export function BeheerAanbodScherm() {
  const [gegevens, zetGegevens] = useState<Gegevens>({ soort: 'laden' });

  const haal = useCallback(async () => {
    try {
      zetGegevens({ soort: 'binnen', aanbod: await haalAanbod() });
    } catch (fout) {
      zetGegevens({ soort: fout instanceof BffFout && fout.status === 403 ? 'geweigerd' : 'fout' });
    }
  }, []);
  const { bevestiging, handel } = useBeheerhandeling(haal, ONDERWERP);
  useEffect(() => void haal(), [haal]);

  const waaromNiet = WAAROM_NIET[gegevens.soort];
  return (
    <>
      <Paragraph>
        <Link href="/beheer/inrichting">Terug naar de inrichting</Link>
      </Paragraph>
      <Schermkop titel="Aanbod van hulp" />
      <Paragraph>
        Hier bepaal je welke aanbieder welke hulp levert. Een wijziging gaat vandaag of later in. Hulp die al is
        toegekend, loopt gewoon door.
      </Paragraph>
      {bevestiging}
      {gegevens.soort === 'laden' && <Paragraph>Bezig met laden…</Paragraph>}
      {waaromNiet !== undefined && (
        <Mededeling soort="fout" rol="alert">
          {waaromNiet}
        </Mededeling>
      )}
      {gegevens.soort === 'binnen' && <Onderdelen aanbod={gegevens.aanbod} {...handel} />}
    </>
  );
}

const GEEN_PRODUCT = 'Nog geen';

/** De laatste dag van het product, of van de aanbieder als die eerder stopt. */
function laatsteDagVan(aanbod: Aanbod, { nu }: Pick<Voorziening, 'nu'>): string {
  if (nu === null) return 'Geen';
  const vanAanbieder = aanbod.aanbieders.find((a) => a.id === nu.aanbieder)?.laatsteDag ?? null;
  if (vanAanbieder !== null && (nu.laatsteDag === null || vanAanbieder < nu.laatsteDag)) {
    return `${datum(vanAanbieder)}, dan stopt de aanbieder`;
  }
  return nu.laatsteDag === null ? 'Geen' : datum(nu.laatsteDag);
}

function Gepland({
  gepland,
  inWoorden,
}: Pick<Voorziening, 'gepland'> & { inWoorden: (g: Voorziening['gepland'][number]) => string }) {
  if (gepland.length === 0) return 'Niets';
  return (
    <ul>
      {gepland.map((g) => (
        <li key={g.ingangsdag}>
          Vanaf {datum(g.ingangsdag)}: {inWoorden(g)}
        </li>
      ))}
    </ul>
  );
}

const WIJZIGEN: TabelProps['kolommen'][number] = { kop: 'Wijzigen', verborgen: true, smal: 'acties' };

interface Regel {
  id: string;
  naam: string;
  cellen: readonly ReactNode[];
  handelingen: () => readonly Handeling[];
  toelichting?: ReactNode;
}

function Onderdelen({ aanbod, ...handel }: { aanbod: Aanbod } & Handelprops) {
  const id = useId();
  const focusNa = useFocusNa();
  /** Welk formulier er open staat. */
  const [open, zetOpen] = useState<string>();
  const { aanbieders, voorzieningen, jeugdproducten, categorieen } = aanbod;
  const formulierId = (sleutel: string) => `${id}-${sleutel}-formulier`;

  const knop = (sleutel: string, tekst: string, naam?: string) => (
    <Button
      key={sleutel}
      id={`${id}-${sleutel}`}
      purpose="secondary"
      disabled={handel.bezig}
      aria-expanded={open === sleutel}
      {...(naam === undefined ? {} : { 'aria-label': naam })}
      onClick={
        handel.bezig
          ? undefined
          : () => {
              zetOpen(sleutel);
              focusNa(`${formulierId(sleutel)}-kop`);
            }
      }
    >
      {tekst}
    </Button>
  );
  const formulier = (
    sleutel: string,
    titel: string,
    handelingen: () => readonly Handeling[],
    { toelichting, uit = aanbieders }: { toelichting?: ReactNode; uit?: Aanbod['aanbieders'] } = {},
  ) =>
    open === sleutel && (
      <Aanbodformulier
        key={sleutel}
        id={formulierId(sleutel)}
        titel={titel}
        handelingen={handelingen()}
        keuzes={{ aanbieders: uit, categorieen }}
        toelichting={toelichting}
        {...handel}
        onKlaar={() => zetOpen(undefined)}
        onSluit={() => {
          zetOpen(undefined);
          focusNa(`${id}-${sleutel}`);
        }}
      />
    );
  const lijst = (
    soort: string,
    bijschrift: string,
    leeg: string,
    kolommen: TabelProps['kolommen'],
    regels: readonly Regel[],
  ) =>
    regels.length === 0 ? (
      <Paragraph>{leeg}</Paragraph>
    ) : (
      <Tabel
        variant="overzicht"
        bijschrift={bijschrift}
        bijschriftVerborgen
        kolommen={[...kolommen, WIJZIGEN]}
        rijen={regels.map((r) => {
          const sleutel = `${soort}-${r.id}`;
          const titel = `${r.naam} wijzigen`;
          return {
            sleutel: r.id,
            cellen: [...r.cellen, knop(sleutel, 'Wijzigen', titel)],
            onder: formulier(sleutel, titel, r.handelingen, { toelichting: r.toelichting }),
          };
        })}
      />
    );
  const toevoegen = (sleutel: string, tekst: string, handeling: () => Handeling, uit?: Aanbod['aanbieders']) => (
    <>
      {open !== sleutel && <p>{knop(sleutel, tekst)}</p>}
      {formulier(sleutel, tekst, () => [handeling()], uit && { uit })}
    </>
  );

  const nogNietVoorJeugd = aanbieders.filter((a) => jeugdproducten?.every((p) => p.aanbieder !== a.id));
  return (
    <>
      <Kaart titel="Voorzieningen van de Wmo">
        {lijst(
          'voorziening',
          'Voorzieningen van de Wmo',
          'Er zijn nog geen voorzieningen.',
          [
            { kop: 'Voorziening', smal: 'vrij' },
            { kop: 'Aanbieder' },
            { kop: 'Product' },
            { kop: 'Laatste dag' },
            { kop: 'Gepland' },
          ],
          voorzieningen.map((v) => ({
            id: v.id,
            naam: v.naam,
            cellen: [
              v.naam,
              v.nu === null ? GEEN_PRODUCT : aanbiedernaam(aanbod, v.nu.aanbieder),
              v.nu === null ? GEEN_PRODUCT : productnaam(aanbod, v.nu),
              laatsteDagVan(aanbod, v),
              <Gepland
                key="gepland"
                gepland={v.gepland}
                inWoorden={(g) => `${aanbiedernaam(aanbod, g.aanbieder)}, ${productnaam(aanbod, g)}`}
              />,
            ],
            handelingen: () => voorVoorziening(aanbod, v),
            toelichting: v.aangevraagd && (
              <Paragraph>De naam ligt vast, want iemand vroeg deze voorziening al aan.</Paragraph>
            ),
          })),
        )}
        {aanbieders.length === 0 ? (
          <Paragraph>Voeg eerst een aanbieder toe. Daarna kun je een voorziening toevoegen.</Paragraph>
        ) : (
          toevoegen('nieuwe-voorziening', 'Voorziening toevoegen', () => nieuweVoorziening(aanbod))
        )}
      </Kaart>
      {jeugdproducten !== null && (
        <Kaart titel="Ambulante jeugdhulp">
          <Paragraph>Bij Jeugd kiest de jeugdconsulent per kind uit deze aanbieders.</Paragraph>
          {lijst(
            'jeugd',
            'Aanbieders van ambulante jeugdhulp',
            'Er is nog geen aanbieder voor Jeugd.',
            [{ kop: 'Aanbieder', smal: 'vrij' }, { kop: 'Productcode' }, { kop: 'Laatste dag' }, { kop: 'Gepland' }],
            jeugdproducten.map((p) => ({
              id: p.aanbieder,
              naam: `Jeugdhulp van ${aanbiedernaam(aanbod, p.aanbieder)}`,
              cellen: [
                aanbiedernaam(aanbod, p.aanbieder),
                p.nu?.code ?? GEEN_PRODUCT,
                laatsteDagVan(aanbod, p),
                <Gepland key="gepland" gepland={p.gepland} inWoorden={(g) => `code ${g.code}`} />,
              ],
              handelingen: () => voorJeugdproduct(aanbod, p),
            })),
          )}
          {nogNietVoorJeugd.length === 0 ? (
            <Paragraph>Elke aanbieder staat er al bij. Voeg eerst een nieuwe aanbieder toe.</Paragraph>
          ) : (
            toevoegen(
              'nieuw-jeugdproduct',
              'Aanbieder voor Jeugd toevoegen',
              () => nieuwJeugdproduct(aanbod),
              nogNietVoorJeugd,
            )
          )}
        </Kaart>
      )}
      <Kaart titel="Aanbieders">
        {lijst(
          'aanbieder',
          'Aanbieders',
          'Er zijn nog geen aanbieders.',
          [{ kop: 'Aanbieder', smal: 'vrij' }, { kop: 'AGB-code' }, { kop: 'Laatste dag' }],
          aanbieders.map((a) => ({
            id: a.id,
            naam: a.naam,
            cellen: [a.naam, a.agbCode, a.laatsteDag === null ? 'Geen' : datum(a.laatsteDag)],
            handelingen: () => voorAanbieder(a),
          })),
        )}
        {toevoegen('nieuwe-aanbieder', 'Aanbieder toevoegen', () => NIEUWE_AANBIEDER)}
      </Kaart>
      <Wijzigingen {...aanbod} />
    </>
  );
}

function Wijzigingen(aanbod: Aanbod) {
  const { wijzigingen, meer } = aanbod;
  return (
    <Kaart titel="Laatste wijzigingen">
      {wijzigingen.length === 0 ? (
        <Paragraph>Er is nog niets vastgelegd.</Paragraph>
      ) : (
        <Tabel
          variant="overzicht"
          bijschrift="Laatste wijzigingen"
          bijschriftVerborgen
          kolommen={[{ kop: 'Wat', smal: 'vrij' }, { kop: 'Gaat in op' }, { kop: 'Vastgelegd' }, { kop: 'Door' }]}
          rijen={wijzigingen.map((w, i) => ({
            // De lijst is een momentopname en verandert als geheel: de plek is de sleutel.
            sleutel: String(i),
            cellen: [
              wijzigingInWoorden(aanbod, w),
              w.tijdstip === null
                ? 'Stond er al'
                : w.ingangsdag !== null
                  ? datum(w.ingangsdag)
                  : w.onderdeel === 'product' || w.onderdeel === 'jeugdproduct'
                    ? 'Vanaf het begin'
                    : 'Meteen',
              w.tijdstip === null ? 'Voordat het platform dit bijhield' : tijdstip(w.tijdstip),
              w.tijdstip === null ? 'Niet bekend' : doorWie(w.door),
            ],
          }))}
        />
      )}
      {meer && <Paragraph>Dit zijn de laatste {wijzigingen.length} wijzigingen. Oudere staan hier niet.</Paragraph>}
    </Kaart>
  );
}
