import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
// Een mededeling, zoals een fout; niet te verwarren met een Wmo-melding.
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Tabel } from '@uitvoeringsplatform/design-system/tabel';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { type FormEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import { Schermkop } from './Schermkop';
import { metPeildatum } from './adres';
import { correctieverzoekAnker, taakAnker } from './anker';
import { toegangVerloren } from './ConceptVergelijken';
import { DubbeleBeoordelen } from './DubbeleBeoordelen';
import {
  haalTaken,
  handelAfZonderVersturen,
  handelOverdrachtAf,
  type MijnTaak,
  type MijnTaken,
  REDEN_NIET_OPNIEUW_VERSTUREN_MAX,
  verstuurOpnieuw,
} from './bff/taken';
import { aanleidingVan, heeftAfkeur, isBesluittaak, taaksoort, tijdstip } from './opmaak';
import { useWaarschuwBijVertrek } from './useWaarschuwBijVertrek';
import './overzicht.css';
import './taken.css';

// Mijn taken (W7; lofi-walking-skeleton.md): de open taken van de meldingen die aan jou zijn toegewezen, uit één
// verzoek (`GET /api/taken`), in de volgorde van de API (de oudste eerst). Per taak de soort, de melding, de aanleiding
// en sinds wanneer. Een overdracht handel je
// hier af, met één klik en zonder vraag vooraf [P] (besluit 6, R-010); daarna de lijst opnieuw en een zin in de
// statusregio. Een correctieverzoek handel je af op het verslag (R-017), een mogelijke dubbele persoon onder de taak (`DubbeleBeoordelen`, R-006).
// Bij een retourbericht bepalen de aanleiding en R-033 of opnieuw versturen kan. Afhandelen met een reden
// gebeurt direct onder de betreffende taak (ADR-0038, aanvulling 2026-12-20).

const KOLOMMEN = [
  { kop: 'Taak', smal: 'vrij' },
  { kop: 'Melding', smal: 'accent', heel: true },
  { kop: 'Aanleiding' },
  { kop: 'Sinds' },
  { kop: 'Actie', smal: 'acties' },
] as const;

async function laad(): Promise<MijnTaken | 'fout'> {
  return haalTaken().catch(() => 'fout' as const);
}

/** Het bericht is nog niet weg en het systeem probeert het zelf (R-032). Na een afkeur kan de consulent wel opnieuw versturen (R-033). */
const wachtOpVerzenden = ({ retourbericht }: MijnTaak): boolean =>
  retourbericht?.aanleiding === 'niet verzonden' && !heeftAfkeur(retourbericht);

export function TakenScherm({ peildatum }: { peildatum: string | undefined }) {
  const [stand, zetStand] = useState<MijnTaken | 'fout'>();
  const [bericht, zetBericht] = useState('');
  const [bezig, zetBezig] = useState(false);
  const [formulier, zetFormulier] = useState<string>();
  const [reden, zetReden] = useState('');
  const [redenFout, zetRedenFout] = useState<string | undefined>();
  const redenveld = useRef<HTMLTextAreaElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const statusregio = useRef<HTMLDivElement>(null);
  const focusVoorVernieuwen = useRef<Element | null>(null);
  const naarTaak = useRef<string>(undefined);
  const geblokkeerd = bezig || formulier !== undefined;
  useWaarschuwBijVertrek(reden !== '');

  useEffect(() => {
    let actief = true;
    void laad().then((lijst) => {
      if (!actief) return;
      const anker = window.location.hash.slice(1);
      if (lijst !== 'fout' && anker.startsWith(taakAnker(''))) {
        const gekozen = lijst.taken.find((t) => encodeURIComponent(taakAnker(t.id)) === anker);
        if (gekozen) naarTaak.current = taakAnker(gekozen.id);
        else zetBericht('Deze taak staat niet meer in Mijn taken.');
      }
      zetStand(lijst);
    });
    return () => {
      actief = false;
    };
  }, []);

  // Alleen bij binnenkomst vanuit de zaak. Focus op de taaknaam laat alle handelingen expliciet.
  useEffect(() => {
    const anker = naarTaak.current;
    naarTaak.current = undefined;
    if (anker && document.activeElement === document.body) document.getElementById(anker)?.focus();
  }, [stand]);

  useEffect(() => {
    if (formulier !== undefined) redenveld.current?.focus();
  }, [formulier, redenFout]);

  // Alleen als de vernieuwing de focus liet verdwijnen, gaat die naar het resultaat.
  useEffect(() => {
    const vorige = focusVoorVernieuwen.current;
    focusVoorVernieuwen.current = null;
    if (vorige && !vorige.isConnected && document.activeElement === document.body) statusregio.current?.focus();
  }, [stand]);

  function sluitFormulier() {
    zetFormulier(undefined);
    zetReden('');
    zetRedenFout(undefined);
  }

  async function vernieuw(zin: string, behoudReden = false) {
    const lijst = await haalTaken().catch((fout: unknown) =>
      behoudReden && !toegangVerloren(fout) ? undefined : ('fout' as const),
    );
    if (lijst === undefined) {
      // Een storing zegt niets over de taak of de toegang: de lijst en de getypte reden blijven staan (AUD-021).
      zetBericht(`${zin} De lijst kon ook niet worden vernieuwd.`);
      zetBezig(false);
      return;
    }
    focusVoorVernieuwen.current = document.activeElement;
    // De reden mag alleen bij dezelfde, nog toegewezen taak blijven staan.
    if (!behoudReden || lijst === 'fout' || !lijst.taken.some((t) => t.id === formulier)) sluitFormulier();
    zetStand(lijst);
    zetBericht(zin);
    zetBezig(false);
  }

  function openFormulier(taak: MijnTaak, knop: HTMLButtonElement) {
    if (geblokkeerd) return;
    opener.current = knop;
    zetBericht('');
    zetFormulier(taak.id);
  }

  async function afhandelenZonderVersturen(gebeurtenis: FormEvent, taak: MijnTaak) {
    gebeurtenis.preventDefault();
    if (taak.id !== formulier || bezig) return;
    const fout = redenfout(reden);
    if (fout !== undefined) {
      zetRedenFout(fout);
      redenveld.current?.focus();
      return;
    }
    zetRedenFout(undefined);
    zetBezig(true);
    zetBericht('');
    const uitkomst = await handelAfZonderVersturen(taak.melding, taak.id, reden).catch(() => ({
      status: 0,
      reden: null,
      opnieuwNa: null,
    }));
    if (uitkomst.status === 422 && (uitkomst.reden === 'reden ontbreekt' || uitkomst.reden === 'reden te lang')) {
      // De API vond de reden niet goed: het formulier blijft open, met de fout bij het veld.
      zetRedenFout(uitkomst.reden === 'reden ontbreekt' ? REDEN_ONTBREEKT : REDEN_TE_LANG);
      zetBezig(false);
      return;
    }
    await vernieuw(berichtNaNietVersturen(taak.zaaknummer, uitkomst), ![200, 404, 409].includes(uitkomst.status));
  }

  async function afhandelen(taak: MijnTaak) {
    // De NL-knop blijft bij aria-disabled focusbaar. Blokkeer ook een tweede klik.
    if (geblokkeerd) return;
    zetBezig(true);
    zetBericht('');
    const { status, opnieuwNa } = await handelOverdrachtAf(taak.melding, taak.id).catch(() => ({
      status: 0,
      opnieuwNa: null,
    }));
    await vernieuw(berichtNaAfhandelen(taak.zaaknummer, status, opnieuwNa));
  }

  async function opnieuwVersturen(taak: MijnTaak) {
    if (geblokkeerd) return;
    zetBezig(true);
    zetBericht('');
    const uitkomst = await verstuurOpnieuw(taak.melding, taak.id).catch(() => ({
      status: 0,
      reden: null,
      opnieuwVerstuurd: null,
      opnieuwNa: null,
    }));
    await vernieuw(berichtNaOpnieuwVersturen(taak.zaaknummer, uitkomst));
  }

  function actieBij(t: MijnTaak): ReactNode {
    if (isBesluittaak(t.soort))
      return (
        <Link
          key="besluit"
          href={metPeildatum(`/meldingen/${encodeURIComponent(t.melding)}/besluit`, peildatum)}
          aria-label={`Bekijk besluit bij melding ${t.zaaknummer}`}
        >
          Bekijk besluit
        </Link>
      );
    if (t.soort === 'mogelijke dubbele persoon') {
      return (
        <Button
          key="beoordelen"
          purpose="secondary"
          aria-label={`Mogelijke dubbele persoon bij melding ${t.zaaknummer} beoordelen`}
          disabled={geblokkeerd}
          onClick={(e) => openFormulier(t, e.currentTarget)}
        >
          Beoordelen
        </Button>
      );
    }
    if (t.soort === 'correctieverzoek' && t.correctieverzoek !== null) {
      const adres = metPeildatum(`/meldingen/${encodeURIComponent(t.melding)}/verslag`, peildatum);
      return (
        <Link
          key="verzoek"
          href={`${adres}#${correctieverzoekAnker(t.correctieverzoek)}`}
          aria-label={`Bekijk correctieverzoek bij melding ${t.zaaknummer}`}
        >
          Bekijk correctieverzoek
        </Link>
      );
    }
    if (t.soort === 'overdracht') {
      return (
        <Button
          key="afhandelen"
          purpose="secondary"
          aria-label={`Overdracht van melding ${t.zaaknummer} van ${tijdstip(t.sinds)} afhandelen`}
          disabled={geblokkeerd}
          onClick={() => void afhandelen(t)}
        >
          Afhandelen
        </Button>
      );
    }
    if (t.soort === 'retourbericht' && wachtOpVerzenden(t)) {
      // R-032: het systeem biedt dit bericht zelf opnieuw aan; opnieuw versturen kan niet (R-033). De consulent
      // handelt de taak af met een reden, bijvoorbeeld nadat de zorg anders is geregeld.
      return (
        <Button
          key="niet-verzonden"
          purpose="secondary"
          aria-label={`Taak afhandelen bij melding ${t.zaaknummer}, de toewijzing is niet verzonden`}
          disabled={geblokkeerd}
          onClick={(e) => openFormulier(t, e.currentTarget)}
        >
          Taak afhandelen
        </Button>
      );
    }
    if (t.soort === 'retourbericht') {
      return (
        <>
          <Button
            purpose="secondary"
            aria-label={`Toewijzing van melding ${t.zaaknummer} opnieuw versturen naar de aanbieder`}
            disabled={geblokkeerd}
            onClick={() => void opnieuwVersturen(t)}
          >
            Opnieuw versturen
          </Button>
          <Button
            purpose="secondary"
            aria-label={`Niet opnieuw versturen: taak bij melding ${t.zaaknummer} afhandelen met een reden`}
            disabled={geblokkeerd}
            onClick={(e) => openFormulier(t, e.currentTarget)}
          >
            Niet opnieuw versturen
          </Button>
        </>
      );
    }
    return false;
  }

  function annuleer() {
    sluitFormulier();
    opener.current?.focus();
  }

  const beoordelen = (taak: MijnTaak) => (
    <DubbeleBeoordelen
      taak={taak}
      bezig={bezig}
      zetBezig={zetBezig}
      onAnnuleren={annuleer}
      onKlaar={(zin) => vernieuw(zin)}
    />
  );

  function redenformulier(taak: MijnTaak) {
    const nietVerzonden = wachtOpVerzenden(taak);
    return (
      <form noValidate onSubmit={(e) => void afhandelenZonderVersturen(e, taak)}>
        <Heading level={3}>
          Taak bij melding {taak.zaaknummer} afhandelen{!nietVerzonden && ' zonder opnieuw te versturen'}
        </Heading>
        <Paragraph>
          {nietVerzonden
            ? 'Je handelt alleen de taak af. Het systeem blijft proberen de toewijzing te versturen.'
            : 'De aanbieder krijgt geen nieuw bericht. De taak is daarna afgehandeld.'}
        </Paragraph>
        <Veld
          id="niet-opnieuw-versturen-reden"
          label="Reden"
          uitleg={`${nietVerzonden ? 'Waarom handel je de taak af?' : 'Waarom is opnieuw versturen niet nodig?'} Hoogstens ${REDEN_NIET_OPNIEUW_VERSTUREN_MAX} tekens.`}
          fout={redenFout}
        >
          {(koppeling) => (
            <textarea
              {...koppeling}
              ref={redenveld}
              rows={3}
              required
              readOnly={bezig}
              value={reden}
              onChange={(e) => zetReden(e.target.value)}
            />
          )}
        </Veld>
        <div className="mijn-taken__knoppen">
          <Button type="submit" purpose="primary" disabled={bezig}>
            Taak afhandelen
          </Button>
          <Button
            type="button"
            purpose="secondary"
            disabled={bezig}
            onClick={() => {
              if (!bezig) annuleer();
            }}
          >
            Annuleren
          </Button>
        </div>
      </form>
    );
  }

  return (
    <div className="uitvoeringsplatform-thema uitvoeringsplatform-werkplek werkplek-overzicht mijn-taken">
      <Schermkop titel="Mijn taken" />
      <div role="status" ref={statusregio} tabIndex={-1}>
        {stand === undefined && <Paragraph>Bezig met laden…</Paragraph>}
        {bezig && <Paragraph>Bezig met verwerken en vernieuwen…</Paragraph>}
        {bericht && <Mededeling soort="info">{bericht}</Mededeling>}
      </div>
      {stand === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          De taken konden niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.
        </Mededeling>
      )}
      {stand && stand !== 'fout' && (
        <Kaart variant="overzicht" titel="Open taken">
          {stand.taken.length === 0 ? (
            <Paragraph>Er zijn geen open taken bij de meldingen die aan jou zijn toegewezen.</Paragraph>
          ) : (
            <>
              <p className="mijn-taken__uitleg">
                De oudste taak staat bovenaan. Ook bij een afgeronde melding kan nog een taak openstaan.
              </p>
              <Tabel
                variant="overzicht"
                bijschrift="Mijn taken: de open taken bij jouw meldingen, de oudste eerst"
                bijschriftVerborgen
                kolommen={KOLOMMEN}
                rijen={stand.taken.map((t) => ({
                  sleutel: t.id,
                  cellen: [
                    <strong key="taak" id={taakAnker(t.id)} tabIndex={-1}>
                      {taaksoort[t.soort]}
                    </strong>,
                    <Link key="melding" href={metPeildatum(`/meldingen/${encodeURIComponent(t.melding)}`, peildatum)}>
                      {t.zaaknummer}
                    </Link>,
                    aanleidingVan(t),
                    <time key="sinds" dateTime={t.sinds}>
                      {tijdstip(t.sinds)}
                    </time>,
                    actieBij(t),
                  ],
                  onder: formulier === t.id && (t.soort === 'retourbericht' ? redenformulier(t) : beoordelen(t)),
                }))}
              />
            </>
          )}
        </Kaart>
      )}
    </div>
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
  zaaknummer: string,
  u: { status: number; reden: string | null; opnieuwNa: number | null },
): string {
  if (u.status === 200) return `De taak bij melding ${zaaknummer} is afgehandeld. Er is niets opnieuw verstuurd.`;
  if (u.status === 409) return `De taak bij melding ${zaaknummer} was al afgehandeld.`;
  if (u.status === 404) return `Melding ${zaaknummer} is niet (meer) aan jou toegewezen. De taak is niet afgehandeld.`;
  if (u.status === 503) {
    return u.opnieuwNa === null
      ? `Melding ${zaaknummer} is even bezet. Probeer het zo opnieuw.`
      : `Melding ${zaaknummer} is even bezet. Probeer het over ${u.opnieuwNa} seconden opnieuw.`;
  }
  return `Afhandelen van de taak bij melding ${zaaknummer} is niet gelukt. Probeer het opnieuw.`;
}

/** Wat er na afhandelen gebeurde, in een zin; de lijst komt daarna opnieuw uit de API. */
function berichtNaAfhandelen(zaaknummer: string, status: number, opnieuwNa: number | null): string {
  if (status === 200) return `De overdracht van melding ${zaaknummer} is afgehandeld.`;
  if (status === 409) return `De overdracht van melding ${zaaknummer} was al afgehandeld.`;
  if (status === 404)
    return `Melding ${zaaknummer} is niet (meer) aan jou toegewezen. De overdracht is niet afgehandeld.`;
  if (status === 503) {
    return opnieuwNa === null
      ? `Melding ${zaaknummer} is even bezet. Probeer het zo opnieuw.`
      : `Melding ${zaaknummer} is even bezet. Probeer het over ${opnieuwNa} seconden opnieuw.`;
  }
  return `Afhandelen van de overdracht van melding ${zaaknummer} is niet gelukt. Probeer het opnieuw.`;
}

/** De zin in de statusregio na opnieuw versturen (R-033); de redenen zijn die van de API. */
function berichtNaOpnieuwVersturen(
  zaaknummer: string,
  u: { status: number; reden: string | null; opnieuwVerstuurd: boolean | null; opnieuwNa: number | null },
): string {
  if (u.status === 200) {
    return u.opnieuwVerstuurd === false
      ? `De aanbieder keurde de toewijzing van melding ${zaaknummer} intussen goed. Er is niets opnieuw verstuurd; de taak is afgehandeld.`
      : `De toewijzing van melding ${zaaknummer} wordt opnieuw naar de aanbieder verstuurd. De taak is afgehandeld.`;
  }
  if (u.status === 409) {
    return u.reden === 'al een bericht onderweg'
      ? `Voor melding ${zaaknummer} is al een nieuw bericht naar de aanbieder onderweg. Er is niets verstuurd.`
      : `De toewijzing van melding ${zaaknummer} was al opnieuw verstuurd.`;
  }
  if (u.status === 422) {
    if (u.reden === 'cliënt zonder BSN') {
      return `De cliënt van melding ${zaaknummer} heeft geen BSN. De toewijzing is niet verstuurd.`;
    }
    if (u.reden === 'cliënt niet in de BRP') {
      return `De BRP kent de cliënt van melding ${zaaknummer} niet. De toewijzing is niet verstuurd.`;
    }
    if (u.reden === 'bericht niet geldig') {
      return `De gegevens van de cliënt van melding ${zaaknummer} passen niet in het bericht aan de aanbieder. De toewijzing is niet verstuurd. Neem contact op met beheer.`;
    }
    return `De toewijzing van melding ${zaaknummer} kan nu niet worden verstuurd. Neem contact op met beheer.`;
  }
  if (u.status === 404) return `Melding ${zaaknummer} is niet (meer) aan jou toegewezen. Er is niets verstuurd.`;
  if (u.status === 503) {
    return u.opnieuwNa === null
      ? `Melding ${zaaknummer} is even bezet. Probeer het zo opnieuw.`
      : `Melding ${zaaknummer} is even bezet. Probeer het over ${u.opnieuwNa} seconden opnieuw.`;
  }
  return `Opnieuw versturen van de toewijzing van melding ${zaaknummer} is niet gelukt. Probeer het opnieuw.`;
}
