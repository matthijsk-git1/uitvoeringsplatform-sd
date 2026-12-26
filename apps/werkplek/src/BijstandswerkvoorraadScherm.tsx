import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Tabel } from '@uitvoeringsplatform/design-system/tabel';
import { useEffect, useState } from 'react';
import { Schermkop } from './Schermkop';
import { type Bijstandswerkvoorraad, haalBijstandswerkvoorraad, pakBijstandsaanvraagOp } from './bff/inkomen';
import { useFocusNa } from './focus-na';
import { datum } from './opmaak';
import { besluitUiterlijk, werkstand } from './opmaak-bijstand';
import './werkvoorraad.css';

// De werkvoorraad van de inkomensconsulent (R-072 van inkomen): de aanvragen die nu aan jou zijn toegewezen, wat het eerst besloten moet zijn
// bovenaan. `GET /api/inkomen/werkvoorraad`, met een auditregel per aanvraag. Geen naam van een inwoner in de lijst: die staat pas op de zaak.

const KOLOMMEN = [
  { kop: 'Aanvraag', smal: 'vrij', heel: true },
  { kop: 'Ontvangen op' },
  { kop: 'Besluit uiterlijk' },
  { kop: 'Stand' },
  { kop: 'Let op' },
  { kop: 'Actie', verborgen: true, smal: 'acties' },
] as const;

const STATUS_ID = 'bijstandswerk-bericht';
const linkId = (id: string) => `aanvraag-${id}`;

export function BijstandswerkvoorraadScherm() {
  const [stand, zetStand] = useState<Bijstandswerkvoorraad | 'fout'>();
  const [bericht, zetBericht] = useState('');
  const [bezig, zetBezig] = useState(false);
  const focusNa = useFocusNa();

  const laad = () => haalBijstandswerkvoorraad().catch(() => 'fout' as const);

  useEffect(() => {
    let actief = true;
    void laad().then((lijst) => {
      if (actief) zetStand(lijst);
    });
    return () => {
      actief = false;
    };
  }, []);

  async function oppakken(aanvraag: Bijstandswerkvoorraad[number]) {
    // De knop blijft bij aria-disabled focusbaar; blokkeer ook een tweede klik.
    if (bezig) return;
    zetBezig(true);
    zetBericht('');
    const tekst = await pakBijstandsaanvraagOp(aanvraag);
    const lijst = await laad();
    zetStand(lijst);
    zetBericht(tekst);
    zetBezig(false);
    // De knop van deze regel is weg (WCAG 2.4.3); staat de aanvraag er nog, dan naar haar link.
    focusNa(lijst !== 'fout' && lijst.some((a) => a.id === aanvraag.id) ? linkId(aanvraag.id) : STATUS_ID);
  }

  const aanvragen = stand === 'fout' ? undefined : stand;
  return (
    <div className="werkvoorraad">
      <div className="werkvoorraad__titel">
        <Schermkop titel="Werkvoorraad bijzondere bijstand" />
      </div>
      <div role="status" id={STATUS_ID} tabIndex={-1}>
        {stand === undefined && <Paragraph>Werkvoorraad laden…</Paragraph>}
        {bericht && <Mededeling soort="info">{bericht}</Mededeling>}
      </div>
      {stand === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          De werkvoorraad kon niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.
        </Mededeling>
      )}
      {aanvragen && (
        <Kaart variant="overzicht" titel="Toegewezen aanvragen">
          {aanvragen.length === 0 ? (
            <Paragraph>Er zijn geen aanvragen voor bijzondere bijstand aan jou toegewezen.</Paragraph>
          ) : (
            <>
              <p className="werkvoorraad__volgorde">
                Op volgorde van de uiterste datum van het besluit. Wat besloten is, staat onderaan.
              </p>
              <Tabel
                variant="overzicht"
                bijschrift="Werkvoorraad bijzondere bijstand: aanvragen op volgorde van de uiterste datum van het besluit"
                bijschriftVerborgen
                kolommen={KOLOMMEN}
                rijen={aanvragen.map((a) => ({
                  sleutel: a.id,
                  cellen: [
                    <Link key="id" id={linkId(a.id)} href={`/bijstand/aanvragen/${encodeURIComponent(a.id)}`}>
                      {a.zaaknummer}
                    </Link>,
                    <time key="ontvangen" dateTime={a.datumVanOntvangst}>
                      {datum(a.datumVanOntvangst)}
                    </time>,
                    a.besluit === 'bekendgemaakt' ? 'besloten' : besluitUiterlijk(a.beslissing),
                    <span key="stand" className="werkvoorraad__status">
                      {werkstand(a)}
                    </span>,
                    a.buitenDeRoute.length === 0 ? 'geen' : 'buiten de route',
                    a.stand === 'toegewezen' && (
                      <Button
                        key="oppakken"
                        purpose="secondary"
                        aria-label={`Oppakken aanvraag ${a.zaaknummer}`}
                        disabled={bezig}
                        onClick={() => void oppakken(a)}
                      >
                        Oppakken
                      </Button>
                    ),
                  ],
                }))}
              />
            </>
          )}
        </Kaart>
      )}
    </div>
  );
}
