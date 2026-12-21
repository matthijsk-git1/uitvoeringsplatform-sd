import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
// Een mededeling, zoals een fout; niet te verwarren met een Wmo-melding.
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Tabel } from '@uitvoeringsplatform/design-system/tabel';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { type FormEvent, type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { metPeildatum } from './adres';
import { correctieverzoekAnker } from './anker';
import {
  haalTaken,
  handelAfZonderVersturen,
  handelOverdrachtAf,
  type MijnTaak,
  type MijnTaken,
  REDEN_NIET_OPNIEUW_VERSTUREN_MAX,
  verstuurOpnieuw,
} from './bff/taken';
import { aanleiding, aanleidingRetourtaak, taaksoort, tijdstip } from './opmaak';
import './verslag.css';

// Mijn taken (W7; lofi-walking-skeleton.md): de open taken van de meldingen die aan jou zijn toegewezen, uit één
// verzoek (`GET /api/taken`), in de volgorde van de API (de oudste eerst). Per taak de soort, de melding, de aanleiding
// en sinds wanneer. Van een mogelijke dubbele persoon alleen dat de taak er is (besluit 4). Een overdracht handel je
// hier af, met één klik en zonder vraag vooraf [P] (besluit 6, R-010); daarna de lijst opnieuw en een zin in de
// statusregio. Een correctieverzoek handel je af op het verslag (R-017), een mogelijke dubbele persoon nog niet (V7).
// Een taak `retourbericht` (R-032 van wmo-aanvraag) noemt of de aanbieder afkeurde (met de retourcodes) of niet
// reageerde; je verstuurt de toewijzing hier opnieuw, met één klik [P] (R-033), of je handelt de taak af zonder opnieuw
// te versturen: dan vraagt een formulier onder de tabel om de reden (verplicht; ADR-0038, aanvulling 2026-12-20). De
// lo-fi noemt ook "afstemverzoek": dat heeft geen regel en bestaat niet.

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
  // De taak `retourbericht` waarvoor het formulier "niet opnieuw versturen" openstaat.
  const [nietVersturen, zetNietVersturen] = useState<MijnTaak | undefined>();
  const [reden, zetReden] = useState('');
  const [redenFout, zetRedenFout] = useState<string | undefined>();
  const redenveld = useRef<HTMLTextAreaElement>(null);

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

  // Het formulier verschijnt onder de tabel: de focus gaat naar het veld, ook na een fout in de reden.
  useEffect(() => {
    if (nietVersturen !== undefined) redenveld.current?.focus();
  }, [nietVersturen, redenFout]);

  function openNietVersturen(taak: MijnTaak) {
    zetReden('');
    zetRedenFout(undefined);
    zetNietVersturen(taak);
  }

  async function afhandelenZonderVersturen(gebeurtenis: FormEvent) {
    gebeurtenis.preventDefault();
    const taak = nietVersturen;
    if (taak === undefined || bezig !== undefined) return;
    const fout = redenfout(reden);
    if (fout !== undefined) {
      zetRedenFout(fout);
      return;
    }
    zetRedenFout(undefined);
    zetBezig(taak.id);
    const uitkomst = await handelAfZonderVersturen(taak.melding, taak.id, reden).catch(() => ({
      status: 0,
      reden: null,
      opnieuwNa: null,
    }));
    if (uitkomst.status === 422 && (uitkomst.reden === 'reden ontbreekt' || uitkomst.reden === 'reden te lang')) {
      // De API vond de reden niet goed: het formulier blijft open, met de fout bij het veld.
      zetRedenFout(uitkomst.reden === 'reden ontbreekt' ? REDEN_ONTBREEKT : REDEN_TE_LANG);
      zetBezig(undefined);
      return;
    }
    zetBericht(berichtNaNietVersturen(taak.melding, uitkomst));
    // Even bezet: het formulier blijft open met de reden, zodat opnieuw proberen één klik is.
    if (uitkomst.status !== 503) zetNietVersturen(undefined);
    await laad();
    zetBezig(undefined);
  }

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

  async function opnieuwVersturen(taak: MijnTaak) {
    zetBezig(taak.id);
    const uitkomst = await verstuurOpnieuw(taak.melding, taak.id).catch(() => ({
      status: 0,
      reden: null,
      opnieuwVerstuurd: null,
      opnieuwNa: null,
    }));
    zetBericht(berichtNaOpnieuwVersturen(taak.melding, uitkomst));
    await laad();
    zetBezig(undefined);
  }

  /** De ene handeling die bij de taak hoort: een overdracht afhandelen, of de toewijzing opnieuw versturen. */
  function actieBij(t: MijnTaak): ReactNode {
    if (t.soort === 'overdracht') {
      return (
        <Button
          key="afhandelen"
          purpose="secondary"
          aria-label={`Overdracht van melding ${t.melding} van ${tijdstip(t.sinds)} afhandelen`}
          disabled={bezig === t.id}
          onClick={() => void afhandelen(t)}
        >
          Afhandelen
        </Button>
      );
    }
    if (t.soort === 'retourbericht' && t.retourbericht?.aanleiding === 'niet verzonden') {
      // R-032: het systeem biedt dit bericht zelf opnieuw aan; opnieuw versturen kan niet (R-033). De consulent
      // handelt de taak af met een reden, bijvoorbeeld nadat de zorg anders is geregeld.
      return (
        <Button
          key="niet-verzonden"
          purpose="secondary"
          aria-label={`Taak afhandelen bij melding ${t.melding}, de toewijzing is niet verzonden`}
          disabled={bezig === t.id}
          onClick={() => openNietVersturen(t)}
        >
          Taak afhandelen
        </Button>
      );
    }
    if (t.soort === 'retourbericht') {
      return (
        <div key="retourbericht" className="uitvoeringsplatform-verslag__knoppen">
          <Button
            purpose="secondary"
            aria-label={`Toewijzing van melding ${t.melding} opnieuw versturen naar de aanbieder`}
            disabled={bezig === t.id}
            onClick={() => void opnieuwVersturen(t)}
          >
            Opnieuw versturen
          </Button>
          <Button
            purpose="secondary"
            aria-label={`Niet opnieuw versturen: taak bij melding ${t.melding} afhandelen met een reden`}
            disabled={bezig === t.id}
            onClick={() => openNietVersturen(t)}
          >
            Niet opnieuw versturen
          </Button>
        </div>
      );
    }
    return false;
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
              t.soort === 'retourbericht' && t.retourbericht
                ? aanleidingRetourtaak(t.retourbericht)
                : aanleiding[t.soort],
              tijdstip(t.sinds),
              actieBij(t),
            ],
          }))}
        />
      )}
      {nietVersturen !== undefined && (
        <form noValidate onSubmit={(e) => void afhandelenZonderVersturen(e)}>
          <Heading level={2}>Taak bij melding {nietVersturen.melding} afhandelen zonder opnieuw te versturen</Heading>
          <Paragraph>De aanbieder krijgt geen nieuw bericht. De taak is daarna afgehandeld.</Paragraph>
          <Veld
            id="niet-opnieuw-versturen-reden"
            label="Reden"
            uitleg={`Waarom is opnieuw versturen niet nodig? Hoogstens ${REDEN_NIET_OPNIEUW_VERSTUREN_MAX} tekens.`}
            fout={redenFout}
          >
            {(koppeling) => (
              <textarea
                {...koppeling}
                ref={redenveld}
                rows={3}
                required
                value={reden}
                onChange={(e) => zetReden(e.target.value)}
              />
            )}
          </Veld>
          <div className="uitvoeringsplatform-verslag__knoppen">
            <Button type="submit" purpose="primary" disabled={bezig !== undefined}>
              Taak afhandelen
            </Button>
            <Button
              type="button"
              purpose="secondary"
              disabled={bezig !== undefined}
              onClick={() => zetNietVersturen(undefined)}
            >
              Annuleren
            </Button>
          </div>
        </form>
      )}
    </>
  );
}

const REDEN_ONTBREEKT = 'Vul een reden in.';
const REDEN_TE_LANG = `De reden is te lang: hoogstens ${REDEN_NIET_OPNIEUW_VERSTUREN_MAX} tekens.`;

/** Wat er mis is met de reden, of undefined; de API toetst hetzelfde (R-033). */
function redenfout(reden: string): string | undefined {
  const schoon = reden.trim();
  if (schoon === '') return REDEN_ONTBREEKT;
  return schoon.length > REDEN_NIET_OPNIEUW_VERSTUREN_MAX ? REDEN_TE_LANG : undefined;
}

/** De zin in de statusregio na afhandelen zonder opnieuw te versturen (R-033). */
function berichtNaNietVersturen(
  melding: string,
  u: { status: number; reden: string | null; opnieuwNa: number | null },
): string {
  if (u.status === 200) return `De taak bij melding ${melding} is afgehandeld. Er is niets opnieuw verstuurd.`;
  if (u.status === 409) return `De taak bij melding ${melding} was al afgehandeld.`;
  if (u.status === 404) return `Melding ${melding} is niet (meer) aan jou toegewezen. De taak is niet afgehandeld.`;
  if (u.status === 503) {
    return u.opnieuwNa === null
      ? `Melding ${melding} is even bezet. Probeer het zo opnieuw.`
      : `Melding ${melding} is even bezet. Probeer het over ${u.opnieuwNa} seconden opnieuw.`;
  }
  return `Afhandelen van de taak bij melding ${melding} is niet gelukt. Probeer het opnieuw.`;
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

/** De zin in de statusregio na opnieuw versturen (R-033); de redenen zijn die van de API. */
function berichtNaOpnieuwVersturen(
  melding: string,
  u: { status: number; reden: string | null; opnieuwVerstuurd: boolean | null; opnieuwNa: number | null },
): string {
  if (u.status === 200) {
    return u.opnieuwVerstuurd === false
      ? `De aanbieder keurde de toewijzing van melding ${melding} intussen goed. Er is niets opnieuw verstuurd; de taak is afgehandeld.`
      : `De toewijzing van melding ${melding} wordt opnieuw naar de aanbieder verstuurd. De taak is afgehandeld.`;
  }
  if (u.status === 409) {
    return u.reden === 'al een bericht onderweg'
      ? `Voor melding ${melding} is al een nieuw bericht naar de aanbieder onderweg. Er is niets verstuurd.`
      : `De toewijzing van melding ${melding} was al opnieuw verstuurd.`;
  }
  if (u.status === 422) {
    if (u.reden === 'cliënt zonder BSN') {
      return `De cliënt van melding ${melding} heeft geen BSN. De toewijzing is niet verstuurd.`;
    }
    if (u.reden === 'cliënt niet in de BRP') {
      return `De BRP kent de cliënt van melding ${melding} niet. De toewijzing is niet verstuurd.`;
    }
    return `De toewijzing van melding ${melding} kan nu niet worden verstuurd. Neem contact op met beheer.`;
  }
  if (u.status === 404) return `Melding ${melding} is niet (meer) aan jou toegewezen. Er is niets verstuurd.`;
  if (u.status === 503) {
    return u.opnieuwNa === null
      ? `Melding ${melding} is even bezet. Probeer het zo opnieuw.`
      : `Melding ${melding} is even bezet. Probeer het over ${u.opnieuwNa} seconden opnieuw.`;
  }
  return `Opnieuw versturen van de toewijzing van melding ${melding} is niet gelukt. Probeer het opnieuw.`;
}
