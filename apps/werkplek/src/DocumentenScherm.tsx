import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
// Een mededeling, zoals een fout of een bevestiging; niet te verwarren met een Wmo-melding.
import { Melding as Mededeling } from '@uitvoeringsplatform/design-system/melding';
import { Tabel } from '@uitvoeringsplatform/design-system/tabel';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { type FormEvent, type ReactNode, useCallback, useEffect, useId, useRef, useState } from 'react';
import { metPeildatum } from './adres';
import {
  type Document,
  DOCUMENTSOORTEN,
  documentAdres,
  type Documentsoort,
  geefDocumentVrij,
  haalDocumenten,
  type Herkomst,
  HERKOMSTEN,
  MAX_DOCUMENT_BYTES,
  MAX_OMSCHRIJVING,
  MEDIATYPES,
  voegDocumentToe,
} from './bff/documenten';
import { EIS_VAN_DE_API, type Fouten, type Veldnaam } from './documenteisen';
import './documenten.css';

// De documenten bij een melding (W5; R-018, R-020; plan-werkplek-documenten.md): de lijst, ophalen, toevoegen en
// vrijgeven aan de inwoner. Een eigen scherm: de lijst schrijft een auditregel per document, dus de zaak vraagt
// haar niet op. Na toevoegen of vrijgeven zet het scherm het antwoord van de API in de lijst, zonder de lijst
// opnieuw op te halen; alleen na een 409 haalt het hem opnieuw (plan). De inhoud van een document leest het scherm
// alleen om hem te versturen; ophalen is een gewone link en de browser slaat het bestand op (DOC5). Niets in
// browseropslag of in een log. Geen werkaantekeningen, geen bewaartermijn, geen koppeling met een onderwerp van het
// verslag: daar is geen route voor (plan, "Wat erbuiten blijft").

type Stand =
  { soort: 'laden' } | { soort: 'gevonden'; documenten: Document[] } | { soort: 'niet gevonden' } | { soort: 'fout' };

const SOORT: Record<Documentsoort, string> = {
  'medisch advies': 'Medisch advies',
  offerte: 'Offerte',
  'persoonlijk plan': 'Persoonlijk plan',
  overig: 'Overig',
};

const HERKOMST: Record<Herkomst, string> = {
  inwoner: 'Inwoner',
  consulent: 'Consulent',
  'externe partij': 'Externe partij',
};

const TYPE: Record<Document['mediatype'], string> = {
  'application/pdf': 'PDF',
  'image/jpeg': 'JPEG',
  'image/png': 'PNG',
};

const dagOpmaak = new Intl.DateTimeFormat('nl-NL', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'Europe/Amsterdam',
});

/** De dag van een tijdstip (ISO), in Nederlandse tijd. */
const dagVan = (tijdstip: string): string => dagOpmaak.format(new Date(tijdstip));

const MB = 1024 * 1024;
const megabytes = new Intl.NumberFormat('nl-NL', { maximumFractionDigits: 1 });

/**
 * De grootte zoals de consulent hem leest: onder een MB in kB, daarboven in MB met één decimaal. Een harde spatie
 * tussen getal en eenheid, zodat die in een smalle kolom bij elkaar blijven.
 */
const grootte = (bytes: number): string =>
  bytes < MB ? `${Math.max(1, Math.round(bytes / 1024))}\u00a0kB` : `${megabytes.format(bytes / MB)}\u00a0MB`;

const NIET_GEVONDEN = 'Deze melding is niet gevonden of niet aan jou toegewezen.';

const bezet = (wat: string, opnieuwNa: number | null) =>
  `De melding is even bezet. Het document is niet ${wat}; probeer het ${
    opnieuwNa === null ? 'zo' : `over ${opnieuwNa} ${opnieuwNa === 1 ? 'seconde' : 'seconden'}`
  } opnieuw.`;

/**
 * Er kwam geen duidelijk antwoord (504, 502, een verbinding die wegviel): de API kan het wel gedaan hebben. Geen
 * "niet", maar "niet zeker", en de lijst opnieuw ophalen, zoals na een 409. Dat schrijft opnieuw een auditregel per
 * document; liever dat dan een tweede document dat niet weg kan, of een vrijgave die de consulent niet kent (review
 * PR #241, M1; DOC12).
 */
const onzeker = (wat: string) =>
  `Het is niet zeker of ${wat}: er kwam geen duidelijk antwoord. De lijst is opnieuw opgehaald; kijk daar eerst voordat je het opnieuw probeert.`;

/** Het ID van de link naar een document, voor de focus na een handeling. */
const linkId = (document: Document) => `document-${document.id}`;

/**
 * Zet na de volgende render de focus op het element met dit ID: een knop die dan weer aan staat, of een link die er
 * dan is. Een knop die uit gaat terwijl hij de focus heeft, laat de focus anders op de pagina vallen (WCAG 2.4.3).
 */
function useFocusNa(): (elementId: string) => void {
  const [doel, zetDoel] = useState<{ elementId: string } | null>(null);
  useEffect(() => {
    if (doel) window.document.getElementById(doel.elementId)?.focus();
  }, [doel]);
  return useCallback((elementId: string) => zetDoel({ elementId }), []);
}

/** De API beslist of je de melding mag zien; niet toegewezen is hetzelfde als niet gevonden (zoals de zaak). */
export function DocumentenScherm({ id, peildatum }: { id: string; peildatum: string | undefined }) {
  const [stand, zetStand] = useState<Stand>({ soort: 'laden' });
  // Een bevestiging in het live-gebied, of een fout die verschijnt na een handeling.
  const [bevestiging, zetBevestiging] = useState('');
  const [fout, zetFout] = useState('');

  const laad = useCallback(async () => {
    try {
      const documenten = await haalDocumenten(id);
      zetStand(documenten ? { soort: 'gevonden', documenten } : { soort: 'niet gevonden' });
    } catch {
      zetStand({ soort: 'fout' });
    }
  }, [id]);

  useEffect(() => {
    void laad();
  }, [laad]);

  /** Zet een document uit een antwoord van de API in de lijst: vervangt hetzelfde document, of voegt het toe. */
  function zetInDeLijst(document: Document) {
    zetStand((huidig) => {
      if (huidig.soort !== 'gevonden') return huidig;
      const bestaat = huidig.documenten.some((d) => d.id === document.id);
      return {
        soort: 'gevonden',
        documenten: bestaat
          ? huidig.documenten.map((d) => (d.id === document.id ? document : d))
          : [...huidig.documenten, document],
      };
    });
  }

  function meld({ bevestiging: tekst = '', fout: fouttekst = '' }: { bevestiging?: string; fout?: string }) {
    zetBevestiging(tekst);
    zetFout(fouttekst);
  }

  return (
    <>
      <Paragraph>
        <Link href={metPeildatum(`/meldingen/${encodeURIComponent(id)}`, peildatum)}>Terug naar de zaak</Link>
      </Paragraph>
      <Heading level={1}>Documenten bij melding {id}</Heading>
      <div role="status">{bevestiging && <Mededeling soort="info">{bevestiging}</Mededeling>}</div>
      {fout && (
        <Mededeling soort="fout" rol="alert">
          {fout}
        </Mededeling>
      )}
      {stand.soort === 'laden' && <Paragraph>Bezig met laden…</Paragraph>}
      {stand.soort === 'niet gevonden' && (
        <Mededeling soort="fout" rol="alert">
          {NIET_GEVONDEN}
        </Mededeling>
      )}
      {stand.soort === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          De documenten konden niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.
        </Mededeling>
      )}
      {stand.soort === 'gevonden' && (
        <>
          <Lijst
            id={id}
            documenten={stand.documenten}
            onVrijgegeven={(document) => {
              zetInDeLijst(document);
              meld({ bevestiging: `Het document "${document.onderwerp}" is vrijgegeven aan de inwoner.` });
            }}
            onAlVrijgegeven={(document) => {
              meld({ bevestiging: `Het document "${document.onderwerp}" was al vrijgegeven aan de inwoner.` });
              void laad();
            }}
            onOnzeker={(document) => {
              meld({ fout: onzeker(`het document "${document.onderwerp}" is vrijgegeven`) });
              void laad();
            }}
            onNietGevonden={() => {
              meld({});
              zetStand({ soort: 'niet gevonden' });
            }}
            onFout={(tekst) => meld({ fout: tekst })}
          />
          <Toevoegen
            id={id}
            onToegevoegd={(document) => {
              zetInDeLijst(document);
              meld({
                bevestiging: `Het document "${document.onderwerp}" is toegevoegd. De inwoner ziet het pas als je het vrijgeeft.`,
              });
            }}
            onOnzeker={() => {
              meld({ fout: onzeker('het document is toegevoegd') });
              void laad();
            }}
            onNietGevonden={() => {
              meld({});
              zetStand({ soort: 'niet gevonden' });
            }}
            onFout={(tekst) => meld({ fout: tekst })}
          />
        </>
      )}
    </>
  );
}

// --- De lijst en vrijgeven ---------------------------------------------------------------------------------

interface LijstProps {
  id: string;
  documenten: readonly Document[];
  onVrijgegeven: (document: Document) => void;
  onAlVrijgegeven: (document: Document) => void;
  onOnzeker: (document: Document) => void;
  onNietGevonden: () => void;
  onFout: (tekst: string) => void;
}

const knopId = (document: Document) => `vrijgeven-${document.id}`;

function Lijst({ id, documenten, onVrijgegeven, onAlVrijgegeven, onOnzeker, onNietGevonden, onFout }: LijstProps) {
  // Het document waarvoor de bevestiging open staat; vrijgeven kan niet terug, dus eerst bevestigen [P].
  const [bevestigen, zetBevestigen] = useState<Document | null>(null);
  const [bezig, zetBezig] = useState(false);
  const focusNa = useFocusNa();

  /** Sluit de bevestiging, met de focus terug op de knop van het document. */
  function sluit(document: Document) {
    window.document.getElementById(knopId(document))?.focus();
    zetBevestigen(null);
  }

  /**
   * Na bevestigen gaat de bevestiging weg. De focus: naar de link van het document als de knop weg is of kan zijn
   * (vrijgegeven, al vrijgegeven, niet zeker), en terug naar de knop als opnieuw proberen kan (bezet, fout).
   */
  async function geefVrij(document: Document) {
    zetBezig(true);
    try {
      const uitkomst = await geefDocumentVrij(id, document.id);
      zetBevestigen(null);
      if (uitkomst.soort === 'niet gevonden') {
        onNietGevonden();
        return;
      }
      focusNa(uitkomst.soort === 'bezet' ? knopId(document) : linkId(document));
      if (uitkomst.soort === 'vrijgegeven') onVrijgegeven(uitkomst.document);
      else if (uitkomst.soort === 'al vrijgegeven') onAlVrijgegeven(document);
      else if (uitkomst.soort === 'onzeker') onOnzeker(document);
      else onFout(bezet('vrijgegeven', uitkomst.opnieuwNa));
    } catch {
      zetBevestigen(null);
      focusNa(knopId(document));
      onFout('Het document is niet vrijgegeven. Probeer het opnieuw.');
    } finally {
      zetBezig(false);
    }
  }

  return (
    <Kaart titel="Documenten">
      {documenten.length === 0 ? (
        <Paragraph>Er zijn nog geen documenten bij deze melding.</Paragraph>
      ) : (
        <>
          <Paragraph>
            Een document opent niet in de werkplek: de browser slaat het op. Een nieuw document ziet de inwoner pas als
            je het vrijgeeft.
          </Paragraph>
          <Tabel
            bijschrift={`Documenten bij melding ${id}`}
            bijschriftVerborgen
            kolommen={[
              { kop: 'Omschrijving' },
              { kop: 'Soort' },
              { kop: 'Herkomst' },
              { kop: 'Toegevoegd op' },
              { kop: 'Bestand' },
              { kop: 'Ziet de inwoner het?' },
              { kop: 'Vrijgeven', verborgen: true },
            ]}
            rijen={documenten.map((d) => ({
              sleutel: d.id,
              cellen: [
                <Link key="link" id={linkId(d)} href={documentAdres(id, d.id)} download>
                  {d.onderwerp}
                </Link>,
                SOORT[d.soort],
                HERKOMST[d.herkomst],
                dagVan(d.toegevoegdOp),
                `${TYPE[d.mediatype]}, ${grootte(d.grootte)}`,
                d.zichtbaarVoorDeInwoner,
                d.zichtbaarVoorDeInwoner === 'nee' && (
                  <Button
                    key="knop"
                    id={knopId(d)}
                    purpose="secondary"
                    aria-label={`Vrijgeven: ${d.onderwerp}`}
                    disabled={bezig}
                    onClick={() => zetBevestigen(d)}
                  >
                    Vrijgeven
                  </Button>
                ),
              ],
            }))}
          />
        </>
      )}
      {bevestigen && (
        <Bevestiging
          document={bevestigen}
          bezig={bezig}
          onJa={() => void geefVrij(bevestigen)}
          onAnnuleren={() => sluit(bevestigen)}
        />
      )}
    </Kaart>
  );
}

function Bevestiging({
  document,
  bezig,
  onJa,
  onAnnuleren,
}: {
  document: Document;
  bezig: boolean;
  onJa: () => void;
  onAnnuleren: () => void;
}) {
  const kopId = useId();
  const kop = useRef<HTMLHeadingElement>(null);
  // De focus naar de vraag, zodat wie met het toetsenbord of een schermlezer werkt, hem meteen hoort.
  useEffect(() => kop.current?.focus(), [document.id]);

  return (
    <section aria-labelledby={kopId}>
      <Mededeling soort="info">
        <h3 id={kopId} ref={kop} tabIndex={-1}>
          Vrijgeven aan de inwoner
        </h3>
        <p>
          Je geeft het document {`"${document.onderwerp}"`} vrij aan de inwoner. De inwoner ziet het daarna bij de
          melding in het portaal en kan het ophalen. Vrijgeven kan niet worden teruggedraaid.
        </p>
        <div className="uitvoeringsplatform-documenten__knoppen">
          <Button purpose="primary" disabled={bezig} onClick={onJa}>
            Ja, vrijgeven
          </Button>
          <Button purpose="secondary" disabled={bezig} onClick={onAnnuleren}>
            Annuleren
          </Button>
        </div>
      </Mededeling>
    </section>
  );
}

// --- Toevoegen ---------------------------------------------------------------------------------------------

const VOLGORDE: readonly Veldnaam[] = ['bestand', 'soort', 'herkomst', 'omschrijving'];

/** De knop van het formulier, voor de focus na een fout die niet bij een veld hoort. */
const TOEVOEGKNOP = 'document-toevoegen';

const NIET_TOEGEVOEGD = 'Het document is niet toegevoegd. Bekijk wat er bij de velden staat.';

/** Toetst de invoer vooraf, alleen als hulp; de API beslist (413, 422). */
function toets(bestand: File | undefined, soort: string, herkomst: string, omschrijving: string): Fouten {
  const fouten: Fouten = {};
  if (bestand === undefined) fouten.bestand = 'Kies een bestand.';
  else if (bestand.size === 0) fouten.bestand = 'Het bestand is leeg.';
  else if (bestand.size > MAX_DOCUMENT_BYTES) fouten.bestand = 'Het bestand is groter dan 5 MB.';
  // Zonder type van de browser beslist de API, aan de eerste bytes.
  else if (bestand.type !== '' && !(MEDIATYPES as readonly string[]).includes(bestand.type))
    fouten.bestand = 'Alleen PDF, JPEG of PNG.';
  if (soort === '') fouten.soort = 'Kies de soort.';
  if (herkomst === '') fouten.herkomst = 'Kies de herkomst.';
  if (omschrijving === '') fouten.omschrijving = 'Vul een omschrijving in.';
  else if (omschrijving.length > MAX_OMSCHRIJVING)
    fouten.omschrijving = `De omschrijving is langer dan ${MAX_OMSCHRIJVING} tekens.`;
  return fouten;
}

interface ToevoegenProps {
  id: string;
  onToegevoegd: (document: Document) => void;
  onOnzeker: () => void;
  onNietGevonden: () => void;
  onFout: (tekst: string) => void;
}

function Toevoegen({ id, onToegevoegd, onOnzeker, onNietGevonden, onFout }: ToevoegenProps) {
  const [soort, zetSoort] = useState('');
  const [herkomst, zetHerkomst] = useState('');
  const [omschrijving, zetOmschrijving] = useState('');
  const [fouten, zetFouten] = useState<Fouten>({});
  const [bezig, zetBezig] = useState(false);
  const bestandsveld = useRef<HTMLInputElement>(null);
  const formulier = useRef<HTMLFormElement>(null);
  // De knop gaat uit tijdens het versturen; daarna de focus naar de link van het nieuwe document, een veld of de knop.
  const focusNa = useFocusNa();

  /** Toont de fouten en zet de focus op het eerste veld met een fout. */
  function toon(nieuw: Fouten) {
    zetFouten(nieuw);
    const eerste = VOLGORDE.find((veld) => nieuw[veld]);
    if (eerste !== undefined) formulier.current?.querySelector<HTMLElement>(`[data-veld="${eerste}"] input`)?.focus();
  }

  async function verstuur(gebeurtenis: FormEvent) {
    gebeurtenis.preventDefault();
    const bestand = bestandsveld.current?.files?.[0];
    const tekst = omschrijving.trim();
    const vooraf = toets(bestand, soort, herkomst, tekst);
    if (bestand === undefined || Object.keys(vooraf).length > 0) {
      toon(vooraf);
      onFout(NIET_TOEGEVOEGD);
      return;
    }
    zetBezig(true);
    try {
      const uitkomst = await voegDocumentToe(id, {
        soort,
        herkomst,
        onderwerp: tekst,
        inhoud: new Uint8Array(await bestand.arrayBuffer()),
      });
      if (uitkomst.soort === 'toegevoegd') {
        toon({});
        zetSoort('');
        zetHerkomst('');
        zetOmschrijving('');
        if (bestandsveld.current) bestandsveld.current.value = '';
        focusNa(linkId(uitkomst.document));
        onToegevoegd(uitkomst.document);
      } else if (uitkomst.soort === 'niet gevonden') onNietGevonden();
      else if (uitkomst.soort === 'te groot') {
        toon({ bestand: 'Het bestand is te groot om te versturen: hoogstens 5 MB.' });
        onFout(NIET_TOEGEVOEGD);
      } else if (uitkomst.soort === 'ongeldig') {
        const eis = EIS_VAN_DE_API[uitkomst.fout];
        if (eis) toon(eis);
        else focusNa(TOEVOEGKNOP);
        onFout(eis ? NIET_TOEGEVOEGD : 'Het document is niet toegevoegd: het voldoet niet aan de eisen.');
      } else if (uitkomst.soort === 'onzeker') {
        focusNa(TOEVOEGKNOP);
        onOnzeker();
      } else {
        focusNa(TOEVOEGKNOP);
        onFout(bezet('toegevoegd', uitkomst.opnieuwNa));
      }
    } catch {
      focusNa(TOEVOEGKNOP);
      onFout('Het document is niet toegevoegd. Probeer het opnieuw.');
    } finally {
      zetBezig(false);
    }
  }

  return (
    <Kaart titel="Document toevoegen">
      <form ref={formulier} noValidate onSubmit={(e) => void verstuur(e)}>
        <div data-veld="bestand">
          <Veld
            id="document-bestand"
            label="Bestand"
            uitleg="PDF, JPEG of PNG, hoogstens 5 MB. Proof of concept: gebruik alleen verzonnen gegevens."
            fout={fouten.bestand}
          >
            {(koppeling) => (
              <input ref={bestandsveld} type="file" accept="application/pdf,image/jpeg,image/png" {...koppeling} />
            )}
          </Veld>
        </div>
        <Keuzes
          naam="soort"
          legenda="Soort"
          keuzes={DOCUMENTSOORTEN.map((s) => [s, SOORT[s]])}
          gekozen={soort}
          fout={fouten.soort}
          onKies={zetSoort}
        />
        <Keuzes
          naam="herkomst"
          legenda="Herkomst"
          uitleg="Van wie het document komt."
          keuzes={HERKOMSTEN.map((h) => [h, HERKOMST[h]])}
          gekozen={herkomst}
          fout={fouten.herkomst}
          onKies={zetHerkomst}
        />
        <div data-veld="omschrijving">
          <Veld
            id="document-omschrijving"
            label="Omschrijving van het document"
            uitleg={`Kort, hoogstens ${MAX_OMSCHRIJVING} tekens, zoals "offerte traplift". De inwoner ziet de omschrijving als je het document vrijgeeft.`}
            fout={fouten.omschrijving}
          >
            {(koppeling) => (
              <input
                type="text"
                className="uitvoeringsplatform-documenten__tekst"
                value={omschrijving}
                onChange={(e) => zetOmschrijving(e.target.value)}
                {...koppeling}
              />
            )}
          </Veld>
        </div>
        <Button id={TOEVOEGKNOP} type="submit" purpose="primary" disabled={bezig}>
          {bezig ? 'Bezig met toevoegen…' : 'Document toevoegen'}
        </Button>
      </form>
    </Kaart>
  );
}

/** Een keuze uit een paar rondjes, met een legenda, uitleg en fout, zoals het veld (`Veld`) dat doet. */
function Keuzes({
  naam,
  legenda,
  uitleg,
  keuzes,
  gekozen,
  fout,
  onKies,
}: {
  naam: Veldnaam;
  legenda: string;
  uitleg?: ReactNode;
  keuzes: readonly (readonly [string, string])[];
  gekozen: string;
  fout: string | undefined;
  onKies: (waarde: string) => void;
}) {
  const id = `document-${naam}`;
  const beschrijving = [uitleg ? `${id}-uitleg` : '', fout ? `${id}-fout` : ''].filter(Boolean).join(' ');
  return (
    <fieldset className="uitvoeringsplatform-keuzes" data-veld={naam} aria-describedby={beschrijving || undefined}>
      <legend>{legenda}</legend>
      {uitleg && (
        <p id={`${id}-uitleg`} className="uitvoeringsplatform-veld__uitleg">
          {uitleg}
        </p>
      )}
      {fout && (
        <p id={`${id}-fout`} className="uitvoeringsplatform-veld__fout">
          {fout}
        </p>
      )}
      {keuzes.map(([waarde, tekst]) => (
        <label key={waarde}>
          <input type="radio" name={id} value={waarde} checked={gekozen === waarde} onChange={() => onKies(waarde)} />
          {tekst}
        </label>
      ))}
    </fieldset>
  );
}
