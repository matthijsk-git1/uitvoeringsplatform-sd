import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
// Een mededeling, zoals een fout; niet te verwarren met een Wmo-melding.
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Tabel } from '@uitvoeringsplatform/design-system/tabel';
import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { metPeildatum } from './adres';
import { correctieverzoekAnker } from './anker';
import { haalTaken, handelOverdrachtAf, type MijnTaak, type MijnTaken } from './bff/taken';
import { aanleiding, taaksoort, tijdstip } from './opmaak';

// Mijn taken (W7; lofi-walking-skeleton.md): de open taken van de meldingen die aan jou zijn toegewezen, uit één
// verzoek (`GET /api/taken`), in de volgorde van de API (de oudste eerst). Per taak de soort, de melding, de aanleiding
// en sinds wanneer. Van een mogelijke dubbele persoon alleen dat de taak er is (besluit 4). Een overdracht handel je
// hier af, met één klik en zonder vraag vooraf [P] (besluit 6, R-010); daarna de lijst opnieuw en een zin in de
// statusregio. Een correctieverzoek handel je af op het verslag (R-017), een mogelijke dubbele persoon nog niet (V7).
// Een taak `retourbericht` (R-032 van wmo-aanvraag) staat in de lijst; opnieuw versturen komt in stap C6. De lo-fi
// noemt ook "afstemverzoek": dat heeft geen regel en bestaat niet.

const KOLOMMEN = [
  { kop: 'Taak' },
  { kop: 'Melding' },
  { kop: 'Aanleiding' },
  { kop: 'Sinds' },
  { kop: 'Actie', verborgen: true },
];

type Stand = { soort: 'laden' } | { soort: 'gevonden'; taken: MijnTaken } | { soort: 'fout' };

export function TakenScherm({ peildatum }: { peildatum: string | undefined }) {
  const [stand, zetStand] = useState<Stand>({ soort: 'laden' });
  const [bericht, zetBericht] = useState('');
  const [bezig, zetBezig] = useState<string | undefined>();

  const laad = useCallback(async () => {
    try {
      zetStand({ soort: 'gevonden', taken: await haalTaken() });
    } catch {
      zetStand({ soort: 'fout' });
    }
  }, []);

  useEffect(() => {
    void laad();
  }, [laad]);

  async function afhandelen(taak: MijnTaak) {
    zetBezig(taak.id);
    const { status, opnieuwNa } = await handelOverdrachtAf(taak.melding, taak.id).catch(() => ({
      status: 0,
      opnieuwNa: null,
    }));
    zetBericht(berichtNaAfhandelen(taak.melding, status, opnieuwNa));
    await laad();
    zetBezig(undefined);
  }

  return (
    <>
      <Heading level={1}>Mijn taken</Heading>
      <div role="status">{bericht && <Mededeling soort="info">{bericht}</Mededeling>}</div>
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
              t.soort === 'overdracht' && (
                <Button
                  key="afhandelen"
                  purpose="secondary"
                  aria-label={`Overdracht van melding ${t.melding} van ${tijdstip(t.sinds)} afhandelen`}
                  disabled={bezig === t.id}
                  onClick={() => void afhandelen(t)}
                >
                  Afhandelen
                </Button>
              ),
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

/** Wat er na afhandelen gebeurde, in een zin; de lijst komt daarna opnieuw uit de API. */
function berichtNaAfhandelen(melding: string, status: number, opnieuwNa: number | null): string {
  if (status === 200) return `De overdracht van melding ${melding} is afgehandeld.`;
  if (status === 409) return `De overdracht van melding ${melding} was al afgehandeld.`;
  if (status === 404) return `Melding ${melding} is niet (meer) aan jou toegewezen. De overdracht is niet afgehandeld.`;
  if (status === 503) {
    return opnieuwNa === null
      ? `Melding ${melding} is even bezet. Probeer het zo opnieuw.`
      : `Melding ${melding} is even bezet. Probeer het over ${opnieuwNa} seconden opnieuw.`;
  }
  return `Afhandelen van de overdracht van melding ${melding} is niet gelukt. Probeer het opnieuw.`;
}
