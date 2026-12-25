import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Tabel } from '@uitvoeringsplatform/design-system/tabel';
import { useEffect, useState } from 'react';
import { Schermkop } from './Schermkop';
import { haalJeugdwerkvoorraad, type Jeugdwerkvoorraad, pakJeugdaanvraagOp } from './bff/jeugd';
import { useFocusNa } from './focus-na';
import { JEUGDTAAK } from './JeugdTaken';
import { datum, datumOfOnbekend, standVanJeugdwerk } from './opmaak';
import './overzicht.css';
import './werkvoorraad.css';

// De werkvoorraad van de jeugdconsulent (R-041 van jeugd): de aanvragen die nu aan jou zijn toegewezen, wat het eerst
// besloten moet zijn bovenaan. `GET /api/jeugd/werkvoorraad`, met een auditregel per aanvraag. Geen naam van een kind of
// ouder in de lijst: die staan pas op de zaak.

const KOLOMMEN = [
  { kop: 'Aanvraag', smal: 'vrij', heel: true },
  { kop: 'Voorziening' },
  { kop: 'Ontvangen op' },
  { kop: 'Besluit uiterlijk' },
  { kop: 'Stand' },
  { kop: 'Taken' },
  { kop: 'Actie', verborgen: true, smal: 'acties' },
] as const;

const STATUS_ID = 'jeugdwerk-bericht';
const linkId = (id: string) => `aanvraag-${id}`;

export function JeugdwerkvoorraadScherm() {
  const [stand, zetStand] = useState<Jeugdwerkvoorraad | 'fout'>();
  const [bericht, zetBericht] = useState('');
  const [bezig, zetBezig] = useState(false);
  const focusNa = useFocusNa();

  const laad = () => haalJeugdwerkvoorraad().catch(() => 'fout' as const);

  useEffect(() => {
    let actief = true;
    void laad().then((lijst) => {
      if (actief) zetStand(lijst);
    });
    return () => {
      actief = false;
    };
  }, []);

  async function oppakken(aanvraag: Jeugdwerkvoorraad[number]) {
    // De knop blijft bij aria-disabled focusbaar; blokkeer ook een tweede klik.
    if (bezig) return;
    zetBezig(true);
    zetBericht('');
    const tekst = await pakJeugdaanvraagOp(aanvraag);
    const lijst = await laad();
    zetStand(lijst);
    zetBericht(tekst);
    zetBezig(false);
    // De knop van deze regel is weg (WCAG 2.4.3); staat de aanvraag er nog, dan naar haar link.
    focusNa(lijst !== 'fout' && lijst.some((a) => a.id === aanvraag.id) ? linkId(aanvraag.id) : STATUS_ID);
  }

  const aanvragen = stand === 'fout' ? undefined : stand;
  return (
    <div className="uitvoeringsplatform-thema uitvoeringsplatform-werkplek werkplek-overzicht werkvoorraad">
      <div className="werkvoorraad__titel">
        <Schermkop titel="Werkvoorraad Jeugd" />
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
            <Paragraph>Er zijn geen aanvragen voor jeugdhulp aan jou toegewezen.</Paragraph>
          ) : (
            <>
              <p className="werkvoorraad__volgorde">
                Op volgorde van de uiterste datum van het besluit; wat al besloten is, staat onderaan.
              </p>
              <Tabel
                variant="overzicht"
                bijschrift="Werkvoorraad Jeugd: aanvragen op volgorde van de uiterste datum van het besluit"
                bijschriftVerborgen
                kolommen={KOLOMMEN}
                rijen={aanvragen.map((a) => ({
                  sleutel: a.id,
                  cellen: [
                    <Link key="id" id={linkId(a.id)} href={`/jeugd/aanvragen/${encodeURIComponent(a.id)}`}>
                      {a.zaaknummer}
                    </Link>,
                    a.voorziening,
                    <time key="ontvangen" dateTime={a.datumVanOntvangst}>
                      {datum(a.datumVanOntvangst)}
                    </time>,
                    datumOfOnbekend(a.beslissing.einddatum),
                    <span key="stand" className="werkvoorraad__status">
                      {standVanJeugdwerk(a.stand, a.besluit === 'bekendgemaakt')}
                    </span>,
                    a.taken.length === 0 ? 'geen' : a.taken.map((taak) => JEUGDTAAK[taak].naam).join(', '),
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
