import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
// Een mededeling, zoals een fout; niet te verwarren met een Wmo-melding.
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Tabel } from '@uitvoeringsplatform/design-system/tabel';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { type FormEvent, type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { Schermkop } from './Schermkop';
import {
  geefAkkoord,
  haalVernietigingslijst,
  type Lijstregel,
  type Oordeeluitkomst,
  REDEN_UITZONDERING_MAX,
  type Vernietigingslijst,
  zonderUit,
} from './bff/vernietigingslijst';
import { datum } from './opmaak';
import './verslag.css';

// De vernietigingslijst (R-035, ADR-0041): de afgeronde zaken van jouw teams die voorbij de vroegste dag van
// vernietigen zijn en niet zijn uitgezonderd, uit één verzoek (`GET /api/vernietigingslijst`), in de volgorde van de
// API (de vroegste dag eerst). Per zaak alleen de vaste velden: het nummer, de categorie uit het selectiebesluit, de
// grondslag, de laatste wijziging, de vroegste dag, het einde van de toekenning en de stand van de controle; geen inhoud
// en geen link naar de zaak, want het doel `bewaartermijn bewaken` geeft de teamleider geen toegang tot de zaak zelf. Per zaak geef je
// akkoord, met één klik [P], of zonder je haar uit: dan vraagt een formulier onder de tabel om de reden en de
// einddatum (beide verplicht). De werkplek vernietigt niets (R-036): dat doet beheer, alleen voor zaken met akkoord.
// Een oordeel geldt altijd op de dag van vandaag; met een peildatum in het adres (ADR-0015) is de lijst daarom
// alleen-lezen.

const KOLOMMEN = [
  { kop: 'Zaak', smal: 'vrij', heel: true },
  { kop: 'Categorie' },
  { kop: 'Grondslag' },
  { kop: 'Laatste wijziging' },
  { kop: 'Vernietigen vanaf' },
  { kop: 'Toegekend tot en met' },
  { kop: 'Controle' },
  { kop: 'Actie', verborgen: true, smal: 'acties' },
] as const;

const STAND: Record<Lijstregel['stand'], string> = {
  'wacht op controle': 'Wacht op controle',
  akkoord: 'Akkoord',
};

type Stand = { soort: 'laden' } | { soort: 'gevonden'; lijst: Vernietigingslijst } | { soort: 'fout' };

export function VernietigingslijstScherm({ peildatum }: { peildatum: string | undefined }) {
  const [stand, zetStand] = useState<Stand>({ soort: 'laden' });
  const [bericht, zetBericht] = useState('');
  const [bezig, zetBezig] = useState<string | undefined>();
  // De zaak waarvoor het formulier "uitzonderen" openstaat.
  const [uitzonderen, zetUitzonderen] = useState<Lijstregel | undefined>();
  const [reden, zetReden] = useState('');
  const [einddatum, zetEinddatum] = useState('');
  const [redenFout, zetRedenFout] = useState<string | undefined>();
  const [einddatumFout, zetEinddatumFout] = useState<string | undefined>();
  const redenveld = useRef<HTMLTextAreaElement>(null);
  const einddatumveld = useRef<HTMLInputElement>(null);

  const laad = useCallback(async () => {
    try {
      zetStand({ soort: 'gevonden', lijst: await haalVernietigingslijst(peildatum) });
    } catch {
      zetStand({ soort: 'fout' });
    }
  }, [peildatum]);

  useEffect(() => {
    void laad();
  }, [laad]);

  // Het formulier verschijnt onder de tabel: de focus gaat naar het eerste veld, na een fout naar het veld met de fout.
  useEffect(() => {
    if (uitzonderen === undefined) return;
    if (redenFout === undefined && einddatumFout !== undefined) einddatumveld.current?.focus();
    else redenveld.current?.focus();
  }, [uitzonderen, redenFout, einddatumFout]);

  // NL Design System schakelt een knop uit met aria-disabled: de klik komt nog binnen. Zolang een verzoek loopt,
  // doet een klik daarom niets; anders zou het antwoord van de ene zaak in het formulier van de andere landen.
  function openUitzonderen(regel: Lijstregel) {
    if (bezig !== undefined) return;
    zetReden('');
    zetEinddatum('');
    zetRedenFout(undefined);
    zetEinddatumFout(undefined);
    zetUitzonderen(regel);
  }

  async function akkoord(regel: Lijstregel) {
    if (bezig !== undefined) return;
    zetBezig(regel.zaak);
    const uitkomst = await geefAkkoord(regel.zaak).catch(() => MISLUKT);
    zetBericht(berichtNaAkkoord(regel.zaaknummer, uitkomst));
    await laad();
    zetBezig(undefined);
  }

  async function zonderZaakUit(gebeurtenis: FormEvent) {
    gebeurtenis.preventDefault();
    const regel = uitzonderen;
    if (regel === undefined || bezig !== undefined) return;
    const fouten = { reden: redenfout(reden), einddatum: einddatum === '' ? EINDDATUM_ONTBREEKT : undefined };
    zetRedenFout(fouten.reden);
    zetEinddatumFout(fouten.einddatum);
    if (fouten.reden !== undefined || fouten.einddatum !== undefined) return;
    zetBezig(regel.zaak);
    const uitkomst = await zonderUit(regel.zaak, reden, einddatum).catch(() => MISLUKT);
    if (uitkomst.status === 422 && uitkomst.reden !== null && uitkomst.reden in FOUT_BIJ_VELD) {
      // De API vond de reden of de einddatum niet goed: het formulier blijft open, met de fout bij het veld.
      const fout = FOUT_BIJ_VELD[uitkomst.reden as keyof typeof FOUT_BIJ_VELD];
      zetRedenFout(fout.veld === 'reden' ? fout.tekst : undefined);
      zetEinddatumFout(fout.veld === 'einddatum' ? fout.tekst : undefined);
      zetBezig(undefined);
      return;
    }
    zetBericht(berichtNaUitzonderen(regel.zaaknummer, einddatum, uitkomst));
    // Even bezet: het formulier blijft open met de invoer, zodat opnieuw proberen één klik is.
    if (uitkomst.status !== 503) zetUitzonderen(undefined);
    await laad();
    zetBezig(undefined);
  }

  /** Wat je met de zaak kunt: akkoord geven zolang dat er niet is, en uitzonderen. Met een peildatum niets. */
  function actieBij(regel: Lijstregel): ReactNode {
    if (peildatum !== undefined) return false;
    return (
      <div key="actie" className="uitvoeringsplatform-verslag__knoppen">
        {regel.stand === 'wacht op controle' && (
          <Button
            purpose="secondary"
            aria-label={`Akkoord op het vernietigen van zaak ${regel.zaaknummer}`}
            disabled={bezig !== undefined}
            onClick={() => void akkoord(regel)}
          >
            Akkoord
          </Button>
        )}
        <Button
          purpose="secondary"
          aria-label={`Uitzonderen: zaak ${regel.zaaknummer} nog niet vernietigen`}
          disabled={bezig !== undefined}
          onClick={() => openUitzonderen(regel)}
        >
          Uitzonderen
        </Button>
      </div>
    );
  }

  return (
    <>
      <Schermkop titel="Vernietigingslijst" />
      <Paragraph>
        Dit zijn de afgeronde zaken van jouw teams waarvan de bewaartermijn en de toekenning voorbij zijn. Geef akkoord
        als een zaak vernietigd mag worden, of zonder haar uit als ze langer bewaard moet blijven. Hier wordt niets
        vernietigd: dat doet beheer, en alleen voor zaken met akkoord.
      </Paragraph>
      {peildatum !== undefined && (
        <Paragraph>
          Je ziet de lijst van {datum(peildatum)}. Een akkoord of een uitzondering geef je op de lijst van vandaag.
        </Paragraph>
      )}
      <div role="status">{bericht && <Mededeling soort="info">{bericht}</Mededeling>}</div>
      {stand.soort === 'laden' && <Paragraph>Bezig met laden…</Paragraph>}
      {stand.soort === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          De vernietigingslijst kon niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.
        </Mededeling>
      )}
      {stand.soort === 'gevonden' && stand.lijst.zaken.length === 0 && (
        <Paragraph>Er staan geen zaken van jouw teams op de vernietigingslijst.</Paragraph>
      )}
      {stand.soort === 'gevonden' && stand.lijst.zaken.length > 0 && (
        <Tabel
          variant="overzicht"
          bijschrift="Vernietigingslijst: de zaken van jouw teams voorbij de bewaartermijn, de vroegste eerst"
          kolommen={KOLOMMEN}
          rijen={stand.lijst.zaken.map((z) => ({
            sleutel: z.zaak,
            cellen: [
              z.zaaknummer,
              `${z.categorie.nummer} ${z.categorie.omschrijving}`,
              z.grondslag,
              datum(z.laatsteWijziging),
              datum(z.vroegsteDagVanVernietigen),
              z.toegekendTot === null ? 'Niet bekend' : datum(z.toegekendTot),
              STAND[z.stand],
              actieBij(z),
            ],
          }))}
        />
      )}
      {uitzonderen !== undefined && (
        <form noValidate onSubmit={(e) => void zonderZaakUit(e)}>
          <Heading level={2}>Zaak {uitzonderen.zaaknummer} uitzonderen van vernietigen</Heading>
          <Paragraph>
            Tot en met de einddatum staat de zaak niet op de lijst. Daarna komt ze terug en beoordeel je haar opnieuw.
          </Paragraph>
          <Veld
            id="uitzonderen-reden"
            label="Reden"
            uitleg={`Waarom moet de zaak langer bewaard blijven? Hoogstens ${REDEN_UITZONDERING_MAX} tekens.`}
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
          <Veld
            id="uitzonderen-einddatum"
            label="Einddatum"
            uitleg="De laatste dag van de uitzondering; een dag na vandaag."
            fout={einddatumFout}
          >
            {(koppeling) => (
              <input
                {...koppeling}
                ref={einddatumveld}
                type="date"
                className="uitvoeringsplatform-veld__kort"
                required
                value={einddatum}
                onChange={(e) => zetEinddatum(e.target.value)}
              />
            )}
          </Veld>
          <div className="uitvoeringsplatform-verslag__knoppen">
            <Button type="submit" purpose="primary" disabled={bezig !== undefined}>
              Zaak uitzonderen
            </Button>
            <Button
              type="button"
              purpose="secondary"
              disabled={bezig !== undefined}
              onClick={() => zetUitzonderen(undefined)}
            >
              Annuleren
            </Button>
          </div>
        </form>
      )}
    </>
  );
}

const MISLUKT: Oordeeluitkomst = { status: 0, reden: null, opnieuwNa: null };

const REDEN_ONTBREEKT = 'Vul een reden in.';
const REDEN_TE_LANG = `De reden is te lang: hoogstens ${REDEN_UITZONDERING_MAX} tekens.`;
const EINDDATUM_ONTBREEKT = 'Vul een einddatum in.';

/** De redenen van een 422 van de API (R-035), elk bij het veld waar ze over gaan. */
const FOUT_BIJ_VELD = {
  'reden ontbreekt': { veld: 'reden', tekst: REDEN_ONTBREEKT },
  'reden te lang': { veld: 'reden', tekst: REDEN_TE_LANG },
  'einddatum ontbreekt': { veld: 'einddatum', tekst: EINDDATUM_ONTBREEKT },
  'einddatum niet in de toekomst': { veld: 'einddatum', tekst: 'Kies een einddatum na vandaag.' },
} as const;

/** Wat er mis is met de reden, of undefined; de API toetst hetzelfde, en ook de einddatum tegen vandaag. */
function redenfout(reden: string): string | undefined {
  const schoon = reden.trim();
  if (schoon === '') return REDEN_ONTBREEKT;
  return schoon.length > REDEN_UITZONDERING_MAX ? REDEN_TE_LANG : undefined;
}

/** Een weigering die voor akkoord en uitzonderen hetzelfde is, of undefined. */
function weigering(zaak: string, u: Oordeeluitkomst): string | undefined {
  if (u.status === 409 && u.reden === 'niet op de lijst') {
    return `Zaak ${zaak} staat niet meer op de vernietigingslijst. Er is niets vastgelegd.`;
  }
  if (u.status === 404) return `Zaak ${zaak} is niet (meer) van een van jouw teams. Er is niets vastgelegd.`;
  if (u.status === 503) {
    return u.opnieuwNa === null
      ? `Zaak ${zaak} is even bezet. Probeer het zo opnieuw.`
      : `Zaak ${zaak} is even bezet. Probeer het over ${u.opnieuwNa} seconden opnieuw.`;
  }
  return undefined;
}

/** De zin in de statusregio na een akkoord; de lijst komt daarna opnieuw uit de API. */
function berichtNaAkkoord(zaak: string, u: Oordeeluitkomst): string {
  if (u.status === 200)
    return `Akkoord op het vernietigen van zaak ${zaak} is vastgelegd. Beheer kan de zaak vernietigen.`;
  if (u.status === 409 && u.reden === 'al akkoord') return `Zaak ${zaak} had al akkoord.`;
  return weigering(zaak, u) ?? `Akkoord geven op zaak ${zaak} is niet gelukt. Probeer het opnieuw.`;
}

/** De zin in de statusregio na uitzonderen. */
function berichtNaUitzonderen(zaak: string, einddatum: string, u: Oordeeluitkomst): string {
  if (u.status === 200) return `Zaak ${zaak} is uitgezonderd van vernietigen tot en met ${datum(einddatum)}.`;
  return weigering(zaak, u) ?? `Uitzonderen van zaak ${zaak} is niet gelukt. Probeer het opnieuw.`;
}
