import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Tabel } from '@uitvoeringsplatform/design-system/tabel';
import { useEffect, useState } from 'react';
import { metPeildatum } from './adres';
import { haalZakenInStap, type ZakenInStap } from './bff/stappen';
import { useFocusNa } from './focus-na';
import { paginaVan } from './lijst';
import { Bladeren, LIJST_ID, Lijstkaart } from './Lijstdelen';
import { datum } from './opmaak';
import { Schermkop } from './Schermkop';
import { inDagen, STAPNAAM } from './StappenScherm';
import { TermijnBadge } from './Termijn';
import './werkvoorraad.css';

// De zaken in één stap van één team (`/team/waar-ligt-het-werk/:team/:stap`, R-083, ADR-0053), de langst wachtende bovenaan. Alleen het
// zaaknummer, de dagen en de termijn: wie de zaak heeft, staat er met opzet niet bij. Een auditregel per zaak.

const KOLOMMEN = [
  { kop: 'Zaak', smal: 'vrij', heel: true },
  { kop: 'Ligt hier' },
  { kop: 'Termijn' },
  { kop: 'Uiterlijk' },
] as const;

export function ZakenInStapScherm({
  team,
  stap,
  peildatum,
}: {
  team: string;
  stap: string;
  peildatum: string | undefined;
}) {
  const [stand, zetStand] = useState<ZakenInStap | 'fout' | 'niet gevonden'>();
  const [gevraagd, blader] = useState(0);
  const focusNa = useFocusNa();

  useEffect(() => {
    let actief = true;
    void haalZakenInStap(team, stap, peildatum)
      .then((gevonden) => gevonden ?? ('niet gevonden' as const))
      .catch(() => 'fout' as const)
      .then((uitkomst) => {
        if (actief) zetStand(uitkomst);
      });
    return () => {
      actief = false;
    };
  }, [team, stap, peildatum]);

  const lijst = typeof stand === 'object' ? stand : undefined;
  const titel = lijst ? `${STAPNAAM[lijst.stap]}, ${lijst.team.naam}` : 'Zaken in een stap';
  const pagina = paginaVan(lijst?.zaken ?? [], gevraagd);
  return (
    <div className="werkvoorraad">
      <Paragraph>
        <Link href={metPeildatum('/team/waar-ligt-het-werk', peildatum)}>Terug naar waar het werk ligt</Link>
      </Paragraph>
      <div className="werkvoorraad__titel">
        <Schermkop titel={titel} />
        {lijst && <span>Peildatum {datum(lijst.peildatum)}.</span>}
      </div>
      <div role="status">{stand === undefined && <Paragraph>Zaken ophalen…</Paragraph>}</div>
      {stand === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          De zaken in deze stap konden niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.
        </Mededeling>
      )}
      {stand === 'niet gevonden' && (
        <Mededeling soort="fout" rol="alert">
          Deze stap is niet gevonden, of je bent geen teamleider van dit team.
        </Mededeling>
      )}
      {lijst && lijst.zaken.length === 0 && <Paragraph>Er liggen geen zaken meer in deze stap.</Paragraph>}
      {lijst && lijst.zaken.length > 0 && (
        <Lijstkaart
          titel="Zaken in deze stap"
          kop={`${lijst.zaken.length === 1 ? '1 zaak' : `${lijst.zaken.length} zaken`}, de langst wachtende bovenaan`}
        >
          <Tabel
            variant="overzicht"
            bijschrift="Zaken in deze stap, de langst wachtende bovenaan"
            bijschriftVerborgen
            kolommen={KOLOMMEN}
            rijen={pagina.regels.map((z) => ({
              sleutel: z.zaaknummer,
              cellen: [
                <strong key="nummer">{z.zaaknummer}</strong>,
                inDagen(z.dagen),
                z.termijn === null ? (
                  'Geen termijn'
                ) : z.termijnstatus === null ? (
                  'onbekend'
                ) : (
                  <TermijnBadge
                    key="termijn"
                    melding={{ termijn: z.termijn, termijnstatus: z.termijnstatus, resterendeDagen: z.resterendeDagen }}
                  />
                ),
                z.einddatum === null ? (
                  z.termijn === null ? (
                    'Geen termijn'
                  ) : (
                    'onbekend'
                  )
                ) : (
                  <time key="einde" dateTime={z.einddatum}>
                    {datum(z.einddatum)}
                  </time>
                ),
              ],
            }))}
          />
          <Bladeren
            pagina={pagina}
            geblokkeerd={false}
            onBlader={(nummer) => {
              blader(nummer);
              focusNa(LIJST_ID);
            }}
          />
        </Lijstkaart>
      )}
    </div>
  );
}
