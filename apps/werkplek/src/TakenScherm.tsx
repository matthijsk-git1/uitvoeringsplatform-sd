import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
// Een mededeling, zoals een fout; niet te verwarren met een Wmo-melding.
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Tabel } from '@uitvoeringsplatform/design-system/tabel';
import { type ReactNode, useEffect, useState } from 'react';
import { metPeildatum } from './adres';
import { correctieverzoekAnker } from './anker';
import { haalTaken, type MijnTaak, type MijnTaken } from './bff/taken';
import { aanleiding, taaksoort, tijdstip } from './opmaak';

// Mijn taken (W7; lofi-walking-skeleton.md): de open taken van de meldingen die aan jou zijn toegewezen, uit één
// verzoek (`GET /api/taken`), in de volgorde van de API (de oudste eerst). Per taak de soort, de melding, de aanleiding
// en sinds wanneer. Van een mogelijke dubbele persoon alleen dat de taak er is (besluit 4). Afhandelen gebeurt op de
// zaak of het verslag, niet hier. De lo-fi noemt ook "uitgebleven retourbericht" en "afstemverzoek": die hebben geen
// regel en bestaan niet.

const KOLOMMEN = [{ kop: 'Taak' }, { kop: 'Melding' }, { kop: 'Aanleiding' }, { kop: 'Sinds' }];

type Stand = { soort: 'laden' } | { soort: 'gevonden'; taken: MijnTaken } | { soort: 'fout' };

export function TakenScherm({ peildatum }: { peildatum: string | undefined }) {
  const [stand, zetStand] = useState<Stand>({ soort: 'laden' });

  useEffect(() => {
    let actueel = true;
    haalTaken().then(
      (taken) => actueel && zetStand({ soort: 'gevonden', taken }),
      () => actueel && zetStand({ soort: 'fout' }),
    );
    return () => {
      actueel = false;
    };
  }, []);

  return (
    <>
      <Heading level={1}>Mijn taken</Heading>
      {stand.soort === 'laden' && <Paragraph>Bezig met laden…</Paragraph>}
      {stand.soort === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          De taken konden niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.
        </Mededeling>
      )}
      {stand.soort === 'gevonden' && stand.taken.taken.length === 0 && (
        <Paragraph>Er zijn geen open taken bij de meldingen die aan jou zijn toegewezen.</Paragraph>
      )}
      {stand.soort === 'gevonden' && stand.taken.taken.length > 0 && (
        <Tabel
          bijschrift="Mijn taken: de open taken bij jouw meldingen, de oudste eerst"
          kolommen={KOLOMMEN}
          rijen={stand.taken.taken.map((t) => ({
            sleutel: t.id,
            cellen: [
              taakMetLink(t, peildatum),
              <Link key="melding" href={metPeildatum(`/meldingen/${encodeURIComponent(t.melding)}`, peildatum)}>
                {t.melding}
              </Link>,
              aanleiding[t.soort],
              tijdstip(t.sinds),
            ],
          }))}
        />
      )}
    </>
  );
}

/** De soort; bij een correctieverzoek een link naar dat verzoek op het verslag, zoals op de zaak (V4). */
function taakMetLink(taak: MijnTaak, peildatum: string | undefined): ReactNode {
  if (taak.soort !== 'correctieverzoek' || taak.correctieverzoek === null) return taaksoort[taak.soort];
  const adres = metPeildatum(`/meldingen/${encodeURIComponent(taak.melding)}/verslag`, peildatum);
  return (
    <Link key="taak" href={`${adres}#${correctieverzoekAnker(taak.correctieverzoek)}`}>
      {taaksoort[taak.soort]}
    </Link>
  );
}
