import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Bevestiging } from '@uitvoeringsplatform/design-system/bevestiging';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Tabel } from '@uitvoeringsplatform/design-system/tabel';
import { useId, useState } from 'react';
import type { Wijziging } from './bff/beheer';
import { Foutmelding, type Handelprops } from './beheerhandeling';
import { useFocusNa } from './focus-na';
import { datum } from './opmaak';

// Wat er aan de inrichting gepland staat, per ingangsdag, met Intrekken na een vraag (ADR-0052). Gedeeld door de schermen van de ondertekening
// (R-074), de verdeelregel (R-076) en de signaalgrenzen (R-077).

const TITEL = 'Gepland';

export function GeplandeWijzigingen<T extends { ingangsdag: string }>({
  onderwerp,
  gepland,
  kolommen,
  cellen,
  trekIn,
  bezig,
  fout,
  voerUit,
}: Pick<Handelprops, 'bezig' | 'fout' | 'voerUit'> & {
  /** Waar de wijziging over gaat, als er meer lijsten op het scherm staan. Zonder onderwerp staat de lijst in een eigen kaart. */
  onderwerp?: string;
  /** De vroegste eerst. */
  gepland: readonly T[];
  kolommen: readonly string[];
  cellen: (gepland: T) => readonly string[];
  trekIn: (ingangsdag: string) => Promise<Wijziging>;
}) {
  const id = useId();
  const focusNa = useFocusNa();
  const [teStoppen, zetTeStoppen] = useState<string>();
  const knopVan = (dag: string) => `${id}-${dag}`;
  const wijzigingVan = (dag: string) =>
    onderwerp === undefined ? `ijziging van ${datum(dag)}` : `ijziging voor ${onderwerp} op ${datum(dag)}`;

  async function stop(dag: string) {
    await voerUit(() => trekIn(dag), `De w${wijzigingVan(dag)} gaat niet door.`, {
      plek: id,
      vormfout: 'Vernieuw de pagina.',
    });
    zetTeStoppen(undefined);
  }

  // Was een collega eerder, dan kan de lijst leeg zijn terwijl hier nog staat waarom het niet lukte.
  if (gepland.length === 0 && fout?.plek !== id) return null;
  const inhoud = (
    <>
      {gepland.length > 0 && (
        <Tabel
          variant="overzicht"
          bijschrift={onderwerp === undefined ? TITEL : `${TITEL} voor ${onderwerp}`}
          bijschriftVerborgen={onderwerp === undefined}
          kolommen={[
            { kop: 'Gaat in op', smal: 'vrij' },
            ...kolommen.map((kop) => ({ kop })),
            { kop: 'Wijzigen', verborgen: true, smal: 'acties' },
          ]}
          rijen={gepland.map((g) => ({
            sleutel: g.ingangsdag,
            cellen: [
              datum(g.ingangsdag),
              ...cellen(g),
              <Button
                key="intrekken"
                id={knopVan(g.ingangsdag)}
                purpose="secondary"
                disabled={bezig}
                aria-label={`W${wijzigingVan(g.ingangsdag)} intrekken`}
                onClick={bezig ? undefined : () => zetTeStoppen(g.ingangsdag)}
              >
                Intrekken
              </Button>,
            ],
          }))}
        />
      )}
      {teStoppen !== undefined && (
        <Bevestiging
          key={teStoppen}
          kop={`W${wijzigingVan(teStoppen)} intrekken?`}
          niveau={3}
          ja="Ja, intrekken"
          bezig={bezig}
          onJa={() => void stop(teStoppen)}
          onAnnuleren={() => {
            zetTeStoppen(undefined);
            focusNa(knopVan(teStoppen));
          }}
        >
          Op die dag verandert er dan niets. Wat er daarvoor geldt, blijft gelden. Je kunt de wijziging later opnieuw
          vastleggen.
        </Bevestiging>
      )}
      <Foutmelding plek={id} fout={fout} />
    </>
  );
  return onderwerp === undefined ? <Kaart titel={TITEL}>{inhoud}</Kaart> : inhoud;
}
