import { Button } from '@nl-design-system-candidate/button-react';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Keuzegroep } from '@uitvoeringsplatform/design-system/keuzegroep';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { useEffect, useRef, useState } from 'react';
import { AlOntvangen } from './AlOntvangen';
import { leesBedrag, toonBedrag } from '@uitvoeringsplatform/design-system/bedrag';
import {
  BffFout,
  bezetTekst,
  type BijstandAangevraagd,
  type Bijstandsformulier,
  haalBijstandsformulier,
  LEEFVORMEN,
  type Leefvorm,
  stelVoorkeurIn,
  vraagBijstandAan,
} from './bff';
import { BesluitVanDeRaad, KOSTENSOORT, LEEFVORMTEKST, Vervolg } from './BijstandsaanvraagScherm';
import { EersteEmailadres, EMAILADRES_ID, useVraagtOmEmailadres } from './EersteEmailadres';
import { datum, maand } from './opmaak';
import { Schermkop } from './Schermkop';
import { useFocusOpInvoer } from './useFocusOpInvoer';
import { useInzending } from './useInzending';
import { useVerzending } from './useVerzending';

// Een inwoner vraagt bijzondere bijstand aan voor de eigen bijdrage bij een toevoeging (R-060 tot en met R-062 van inkomen; ADR-0047, ADR-0050).
// - Het formulier vraagt niet meer dan nodig: bij vermogen eerst alleen of het boven de grens ligt, en over een ander in huis niets.
// - Het vraagt niet waar de rechtszaak over gaat. Het besluit van de Raad volgt na het versturen, of later bij de aanvraag.
// - Het e-mailadres gaat apart naar de voorkeur onder Berichten: de databaserol van Inkomen leest die alleen (ADR-0050).

type Stand =
  | { soort: 'laden' }
  | { soort: 'fout' }
  | { soort: 'niet mogelijk' }
  | { soort: 'formulier'; formulier: Bijstandsformulier }
  | { soort: 'ontvangen'; aangevraagd: BijstandAangevraagd; adresNietOpgeslagen: boolean };

type Veldnaam = 'leefvorm' | 'maandinkomen' | 'boven-de-grens' | 'vermogen' | 'rekeningnummer' | typeof EMAILADRES_ID;
/** In deze volgorde krijgt het eerste veld met een fout de focus. */
const VELDEN: readonly Veldnaam[] = [
  'leefvorm',
  'maandinkomen',
  'boven-de-grens',
  'vermogen',
  'rekeningnummer',
  EMAILADRES_ID,
];

type Verzendfout = 'veranderd' | 'al ontvangen' | 'fout' | { bezet: string } | null;

const GEEN_BEDRAG = 'Vul een bedrag in, bijvoorbeeld 1448,05.';
/** Alleen de vorm; de API toetst het adres zelf. */
const LIJKT_OP_EEN_ADRES = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function BijstandAanvragenScherm() {
  const [stand, zetStand] = useState<Stand>({ soort: 'laden' });
  const [leefvorm, zetLeefvorm] = useState<Leefvorm | undefined>(undefined);
  const [maandinkomen, zetMaandinkomen] = useState('');
  const [bovenDeGrens, zetBovenDeGrens] = useState<'ja' | 'nee' | undefined>(undefined);
  const [vermogen, zetVermogen] = useState('');
  const [rekeningnummer, zetRekeningnummer] = useState('');
  /** Het nummer dat de API weigerde: de fout blijft staan tot de inwoner het verandert. */
  const [geweigerdNummer, zetGeweigerdNummer] = useState<string | null>(null);
  const [instemming, zetInstemming] = useState(false);
  const vraagtOmEmailadres = useVraagtOmEmailadres();
  const [emailadres, zetEmailadres] = useState('');
  const [geprobeerd, zetGeprobeerd] = useState(false);
  const [verzendfout, zetVerzendfout] = useState<Verzendfout>(null);
  const { bezig, verzend } = useVerzending();
  const [inzending] = useInzending();
  const focusOpInvoer = useFocusOpInvoer();
  const kop = useRef<HTMLDivElement>(null);

  const zetFormulier = (formulier: Bijstandsformulier | null) =>
    zetStand(formulier === null ? { soort: 'niet mogelijk' } : { soort: 'formulier', formulier });
  useEffect(() => {
    haalBijstandsformulier().then(zetFormulier, () => zetStand({ soort: 'fout' }));
  }, []);

  // Na het versturen de focus op de kop, zodat een schermlezer meldt wat er is gebeurd.
  useEffect(() => {
    if (geprobeerd && (stand.soort === 'ontvangen' || stand.soort === 'niet mogelijk')) kop.current?.focus();
  }, [stand.soort, geprobeerd]);

  const adres = instemming && vraagtOmEmailadres ? emailadres.trim() : '';

  function foutenBij({ vermogensgrens }: Bijstandsformulier): Partial<Record<Veldnaam, string>> {
    const bedrag = leesBedrag(vermogen);
    return {
      ...(leefvorm === undefined ? { leefvorm: 'Kies met wie u woont.' } : {}),
      ...(leesBedrag(maandinkomen) === null ? { maandinkomen: GEEN_BEDRAG } : {}),
      ...(bovenDeGrens === undefined ? { 'boven-de-grens': 'Kies ja of nee.' } : {}),
      ...(bovenDeGrens !== 'ja'
        ? {}
        : bedrag === null
          ? { vermogen: GEEN_BEDRAG }
          : bedrag <= vermogensgrens
            ? {
                vermogen: `Dit is niet meer dan ${toonBedrag(vermogensgrens)}. Klopt het bedrag? Kies dan bij de vraag hierboven nee.`,
              }
            : {}),
      ...(rekeningnummer.trim() === '' || rekeningnummer === geweigerdNummer
        ? { rekeningnummer: 'Vul een rekeningnummer (IBAN) in dat klopt, bijvoorbeeld NL91 ABNA 0417 1643 00.' }
        : {}),
      ...(adres !== '' && !LIJKT_OP_EEN_ADRES.test(adres) ? { [EMAILADRES_ID]: 'ongeldig' } : {}),
    };
  }

  async function versturen(formulier: Bijstandsformulier) {
    zetGeprobeerd(true);
    zetVerzendfout(null);
    const fouten = foutenBij(formulier);
    const eerste = VELDEN.find((naam) => fouten[naam] !== undefined);
    const inkomen = leesBedrag(maandinkomen);
    if (eerste !== undefined || leefvorm === undefined || inkomen === null) {
      if (eerste !== undefined) focusOpInvoer(eerste);
      return;
    }
    let naarVeld: Veldnaam | undefined;
    await verzend(async () => {
      try {
        const aangevraagd = await vraagBijstandAan({
          leefvorm,
          inkomensmaand: formulier.inkomensmaand,
          maandinkomen: inkomen,
          getoondeGrens: formulier.vermogensgrens,
          vermogen: bovenDeGrens === 'ja' ? leesBedrag(vermogen) : null,
          rekeningnummer: rekeningnummer.trim(),
          instemmingPortaal: instemming,
          inzending,
        });
        // Pas na de aanvraag: daarvoor kent de gemeente de inwoner misschien nog niet. Lukt het niet, dan staat de aanvraag er wel.
        const adresNietOpgeslagen =
          adres !== '' &&
          !(await stelVoorkeurIn({ adres, wilKennisgeving: true }).then(
            () => true,
            () => false,
          ));
        zetStand({ soort: 'ontvangen', aangevraagd, adresNietOpgeslagen });
      } catch (fout) {
        naarVeld = await verwerkFout(fout);
      }
    });
    // Pas na het verzenden: tot dan staat het veld uit en neemt het geen focus aan.
    if (naarVeld !== undefined) focusOpInvoer(naarVeld);
  }

  /** Geeft het veld dat de inwoner moet nakijken, als dat er is. */
  async function verwerkFout(fout: unknown): Promise<Veldnaam | undefined> {
    const bezet = bezetTekst(fout, 'Uw aanvraag is niet verstuurd', 'Het portaal');
    if (bezet !== null) zetVerzendfout({ bezet });
    else if (fout instanceof BffFout && fout.status === 409) zetVerzendfout('al ontvangen');
    else if (fout instanceof BffFout && fout.reden === 'geen geldig rekeningnummer') {
      zetGeweigerdNummer(rekeningnummer);
      return 'rekeningnummer';
    } else if (fout instanceof BffFout && fout.reden === 'gemeente niet ingesteld')
      zetStand({ soort: 'niet mogelijk' });
    else if (fout instanceof BffFout && (fout.reden === 'andere maand' || fout.reden === 'grens gewijzigd')) {
      // De vraag is veranderd terwijl het scherm openstond: opnieuw ophalen, en de antwoorden die daarbij horen leegmaken.
      const nieuw = await haalBijstandsformulier().catch(() => undefined);
      if (nieuw === undefined) zetVerzendfout('fout');
      else {
        zetFormulier(nieuw);
        if (nieuw === null) return undefined;
        zetVerzendfout('veranderd');
        if (fout.reden === 'andere maand') zetMaandinkomen('');
        zetBovenDeGrens(undefined);
        zetVermogen('');
        return fout.reden === 'andere maand' ? 'maandinkomen' : 'boven-de-grens';
      }
    } else zetVerzendfout('fout');
    return undefined;
  }

  const fouten = geprobeerd && stand.soort === 'formulier' ? foutenBij(stand.formulier) : {};
  return (
    <>
      <Paragraph>
        <Link href="/">Terug naar mijn zaken</Link>
      </Paragraph>
      {stand.soort !== 'ontvangen' && (
        <div ref={stand.soort === 'niet mogelijk' ? kop : undefined} tabIndex={-1}>
          <Schermkop titel="Bijzondere bijstand aanvragen" />
        </div>
      )}
      {stand.soort === 'laden' && <Paragraph>Bezig met laden…</Paragraph>}
      {stand.soort === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          Het formulier kon niet worden opgehaald. Probeer het later opnieuw.
        </Mededeling>
      )}
      {stand.soort === 'niet mogelijk' && (
        <Mededeling rol="status">
          U kunt nu niet via dit portaal bijzondere bijstand aanvragen. Neem contact op met de gemeente.
        </Mededeling>
      )}
      {stand.soort === 'formulier' && (
        <>
          <Paragraph>
            Krijgt u een advocaat met een toevoeging van de Raad voor Rechtsbijstand? Dan betaalt u meestal zelf een
            deel: de eigen bijdrage. Kunt u die niet betalen, dan kunt u hier bijzondere bijstand aanvragen. Dat kan ook
            als u het besluit van de Raad nog niet heeft. Waar uw rechtszaak over gaat, vragen wij niet.
          </Paragraph>
          <Keuzegroep
            id="leefvorm"
            legenda="Met wie woont u?"
            uitgeschakeld={bezig}
            fout={fouten.leefvorm}
            opties={LEEFVORMEN.map((waarde) => ({ waarde, label: LEEFVORMTEKST[waarde] }))}
            gekozen={leefvorm}
            onKies={zetLeefvorm}
          />
          <Bedragveld
            id="maandinkomen"
            label={`Wat was uw inkomen in ${maand(stand.formulier.inkomensmaand)}?`}
            uitleg="Alles wat u die maand netto kreeg, zoals loon of een uitkering, met het vakantiegeld over die maand erbij. Vul 0 in als u geen inkomen had."
            fout={fouten.maandinkomen}
            uitgeschakeld={bezig}
            waarde={maandinkomen}
            onWijzig={zetMaandinkomen}
          />
          <Keuzegroep
            id="boven-de-grens"
            legenda={`Is uw vermogen nu meer dan ${toonBedrag(stand.formulier.vermogensgrens)}?`}
            uitleg="Uw vermogen is wat u heeft aan spaargeld en andere bezittingen, min uw schulden."
            uitgeschakeld={bezig}
            fout={fouten['boven-de-grens']}
            opties={[
              { waarde: 'nee', label: 'Nee' },
              { waarde: 'ja', label: 'Ja' },
            ]}
            gekozen={bovenDeGrens}
            onKies={zetBovenDeGrens}
          />
          {bovenDeGrens === 'ja' && (
            <Bedragveld
              id="vermogen"
              label="Hoe hoog is uw vermogen?"
              fout={fouten.vermogen}
              uitgeschakeld={bezig}
              waarde={vermogen}
              onWijzig={zetVermogen}
            />
          )}
          <Veld
            id="rekeningnummer"
            label="Op welk rekeningnummer wilt u het geld krijgen?"
            uitleg="Het IBAN van uw eigen rekening. Proof of concept: gebruik alleen een verzonnen nummer, zoals NL91 ABNA 0417 1643 00."
            fout={fouten.rekeningnummer}
          >
            {(koppeling) => (
              <input
                type="text"
                autoComplete="off"
                spellCheck={false}
                maxLength={64}
                value={rekeningnummer}
                disabled={bezig}
                {...koppeling}
                onChange={(e) => zetRekeningnummer(e.target.value)}
              />
            )}
          </Veld>
          <Veld
            id="instemming"
            uitleg="De gemeente mag u alleen via dit portaal berichten sturen als u dat zelf aangeeft, zoals het besluit op deze aanvraag (Awb, art. 2:8). Zonder uw instemming krijgt u het besluit per post. Uw keuze geldt alleen voor deze aanvraag."
          >
            {/* Het keuzevakje binnen zijn eigen label; geen ID nodig. */}
            {({ 'aria-describedby': beschrijving }) => (
              <label>
                <input
                  type="checkbox"
                  checked={instemming}
                  disabled={bezig}
                  aria-describedby={beschrijving}
                  onChange={(e) => zetInstemming(e.target.checked)}
                />{' '}
                Ik ontvang berichten over deze aanvraag via dit portaal
              </label>
            )}
          </Veld>
          {instemming && vraagtOmEmailadres && (
            <EersteEmailadres
              adres={emailadres}
              onWijzig={zetEmailadres}
              ongeldig={fouten[EMAILADRES_ID] !== undefined}
              uitgeschakeld={bezig}
            />
          )}
          {verzendfout === 'al ontvangen' && <AlOntvangen wat="aanvraag" />}
          {verzendfout !== null && verzendfout !== 'al ontvangen' && (
            <Mededeling soort="fout" rol="alert">
              {verzendfout === 'veranderd'
                ? 'Uw aanvraag is nog niet verstuurd. Terwijl u dit invulde, is een vraag veranderd. Kijk de vragen over uw inkomen en vermogen na, en verstuur daarna opnieuw.'
                : verzendfout === 'fout'
                  ? 'Uw aanvraag kon niet worden verstuurd. Probeer het opnieuw.'
                  : verzendfout.bezet}
            </Mededeling>
          )}
          <Paragraph>Na het versturen kunt u het besluit van de Raad voor Rechtsbijstand toevoegen.</Paragraph>
          <Button purpose="primary" disabled={bezig} onClick={() => void versturen(stand.formulier)}>
            Aanvraag versturen
          </Button>
        </>
      )}
      {stand.soort === 'ontvangen' && (
        <>
          <div ref={kop} tabIndex={-1}>
            <Schermkop titel="Uw aanvraag is ontvangen" />
          </div>
          <dl className="uitvoeringsplatform-gegevens">
            <dt>Zaaknummer</dt>
            <dd>{stand.aangevraagd.zaaknummer}</dd>
            <dt>Aangevraagd</dt>
            <dd>{KOSTENSOORT}</dd>
            <dt>Ontvangen op</dt>
            <dd>{datum(stand.aangevraagd.ontvangstbevestiging.datumVanOntvangst)}</dd>
            <dt>Beslissing uiterlijk op</dt>
            <dd>{datum(stand.aangevraagd.ontvangstbevestiging.beslissing.einddatum)}</dd>
          </dl>
          {stand.adresNietOpgeslagen && (
            <Mededeling soort="fout" rol="alert">
              <Paragraph>
                Uw e-mailadres kon niet worden opgeslagen. Vul het opnieuw in bij{' '}
                <Link href="/berichten#kennisgeving">Berichten</Link>. Uw aanvraag is wel ontvangen.
              </Paragraph>
            </Mededeling>
          )}
          <BesluitVanDeRaad aanvraag={stand.aangevraagd.id} documenten={[]} />
          <Vervolg {...stand.aangevraagd.ontvangstbevestiging} />
          <Paragraph>
            <Link href={`/bijstand/aanvragen/${encodeURIComponent(stand.aangevraagd.id)}`}>Bekijk uw aanvraag</Link>
          </Paragraph>
        </>
      )}
    </>
  );
}

function Bedragveld({
  waarde,
  onWijzig,
  uitgeschakeld,
  ...veld
}: {
  id: string;
  label: string;
  uitleg?: string;
  fout: string | undefined;
  waarde: string;
  onWijzig: (waarde: string) => void;
  uitgeschakeld: boolean;
}) {
  return (
    <Veld {...veld}>
      {(koppeling) => (
        <input
          type="text"
          inputMode="decimal"
          autoComplete="off"
          value={waarde}
          disabled={uitgeschakeld}
          {...koppeling}
          onChange={(e) => onWijzig(e.target.value)}
        />
      )}
    </Veld>
  );
}
