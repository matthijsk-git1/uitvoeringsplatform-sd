import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Keuzegroep } from '@uitvoeringsplatform/design-system/keuzegroep';
// Een mededeling, zoals een fout of een bevestiging; niet te verwarren met een Wmo-melding.
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { type FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { Cliëntregel } from './Clientregel';
import { Schermkop } from './Schermkop';
import { metPeildatum } from './adres';
import { datum } from './opmaak';
import {
  type Document,
  DOCUMENTSOORTEN,
  documentAdres,
  type Documenten,
  type Documentsoort,
  geefDocumentVrij,
  haalDocumenten,
  type Herkomst,
  HERKOMSTEN,
  MAX_OMSCHRIJVING,
  voegDocumentToe,
} from './bff/documenten';
import { eisBijReden, type Fouten, type Veldnaam } from './documenteisen';
import { bestandInWoorden, bezet, dagVan, foutInBestand, onzeker } from './documentweergave';
import { useFocusNa } from './focus-na';
import { documentlinkId, type Vrijgeefafloop, Vrijgeeflijst } from './Vrijgeeflijst';
import { useInzending } from './useInzending';
import { useWaarschuwBijVertrek } from './useWaarschuwBijVertrek';
import './documenten.css';

// De documenten bij een melding (W5; R-018, R-020; plan-werkplek-documenten.md): de lijst, ophalen, toevoegen en
// vrijgeven aan de inwoner. Een eigen scherm: de lijst schrijft een auditregel per document, dus de zaak vraagt
// haar niet op. Na toevoegen of vrijgeven zet het scherm het antwoord van de API in de lijst, zonder de lijst
// opnieuw op te halen; alleen na een 409 haalt het hem opnieuw (plan). De inhoud van een document leest het scherm
// alleen om hem te versturen; ophalen is een gewone link en de browser slaat het bestand op (DOC5). Niets in
// browseropslag of in een log. Geen werkaantekeningen, geen bewaartermijn, geen koppeling met een onderwerp van het
// verslag: daar is geen route voor (plan, "Wat erbuiten blijft").

type Stand = { soort: 'laden' } | ({ soort: 'gevonden' } & Documenten) | { soort: 'niet gevonden' } | { soort: 'fout' };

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

const NIET_GEVONDEN = 'Deze melding is niet gevonden of niet aan jou toegewezen.';

/** De API beslist of je de melding mag zien; niet toegewezen is hetzelfde als niet gevonden (zoals de zaak). */
export function DocumentenScherm({ id, peildatum }: { id: string; peildatum: string | undefined }) {
  const [stand, zetStand] = useState<Stand>({ soort: 'laden' });
  // Een bevestiging in het live-gebied, of een fout die verschijnt na een handeling.
  const [bevestiging, zetBevestiging] = useState('');
  const [fout, zetFout] = useState('');

  const laad = useCallback(async () => {
    try {
      const gevonden = await haalDocumenten(id);
      zetStand(gevonden ? { soort: 'gevonden', ...gevonden } : { soort: 'niet gevonden' });
    } catch {
      zetStand({ soort: 'fout' });
    }
  }, [id]);

  useEffect(() => {
    void laad();
  }, [laad]);

  /**
   * Zet een document uit een antwoord van de API in de lijst: vervangt hetzelfde document, of voegt het toe. Het
   * antwoord op vrijgeven of toevoegen heeft geen `bewaring`; dan blijft wat de lijst voor dat document gaf, zodat
   * de bewaring niet van het scherm verdwijnt als het enige document wordt vrijgegeven.
   */
  function zetInDeLijst(document: Document) {
    zetStand((huidig) => {
      if (huidig.soort !== 'gevonden') return huidig;
      const bestaat = huidig.documenten.some((d) => d.id === document.id);
      return {
        ...huidig,
        documenten: bestaat
          ? huidig.documenten.map((d) =>
              d.id === document.id ? { ...document, bewaring: document.bewaring ?? d.bewaring } : d,
            )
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
      <Schermkop
        titel="Documenten"
        bij="bij melding"
        zaaknummer={stand.soort === 'gevonden' ? stand.zaaknummer : undefined}
      />
      {stand.soort === 'gevonden' && <Cliëntregel cliënt={stand.cliënt} />}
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
            zaaknummer={stand.zaaknummer}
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
            onAlOntvangen={() => {
              meld({
                fout: 'Je vorige document was al toegevoegd en staat in de lijst. Dit document is nog niet toegevoegd. Wil je dit ook toevoegen? Kies dan nog een keer "Document toevoegen".',
              });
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

interface LijstProps extends Vrijgeefafloop<Document> {
  id: string;
  zaaknummer: string;
  documenten: readonly Document[];
}

// R-034 van archief (B-052 par. 1.5): een document heeft geen eigen bewaartermijn; het neemt de categorie, de
// grondslag en de vroegste dag van vernietigen van de zaak over. De API geeft dat per document in de lijst, voor elk
// document hetzelfde; het scherm toont het één keer en rekent niets uit. Een document dat net is toegevoegd of
// vrijgegeven, komt uit een ander antwoord en heeft het veld niet: dan telt wat de lijst gaf.
function BewarenVanDeDocumenten({ documenten }: { documenten: readonly Document[] }) {
  const bewaring = documenten.find((d) => d.bewaring !== undefined)?.bewaring;
  if (bewaring === undefined) return null;
  if (bewaring === null) {
    return (
      <Paragraph>
        Bewaren en vernietigen: geen categorie. De documenten volgen de zaak, en die heeft nog geen bewaartermijn.
      </Paragraph>
    );
  }
  return (
    <>
      <Paragraph>Bewaren en vernietigen: de documenten volgen de zaak.</Paragraph>
      <dl className="uitvoeringsplatform-gegevens">
        <dt>Categorie</dt>
        <dd>{`${bewaring.categorie.nummer} ${bewaring.categorie.omschrijving}`}</dd>
        <dt>Grondslag</dt>
        <dd>{bewaring.grondslag}</dd>
        <dt>Vroegste dag van vernietigen</dt>
        <dd>{datum(bewaring.vroegsteDagVanVernietigen)}</dd>
      </dl>
    </>
  );
}

function Lijst({ id, zaaknummer, documenten, ...afloop }: LijstProps) {
  return (
    <Kaart titel="Documenten">
      <Vrijgeeflijst
        documenten={documenten}
        leeg="Er zijn nog geen documenten bij deze melding."
        uitleg="Een document opent niet in de werkplek: de browser slaat het op. Een nieuw document ziet de inwoner pas als je het vrijgeeft."
        bijschrift={`Documenten bij melding ${zaaknummer}`}
        kolommen={[
          { kop: 'Omschrijving', smal: 'vrij' },
          { kop: 'Soort' },
          { kop: 'Herkomst' },
          { kop: 'Toegevoegd op' },
          { kop: 'Bestand' },
          { kop: 'Ziet de inwoner het?' },
        ]}
        naam={(d) => d.onderwerp}
        adres={(d) => documentAdres(id, d.id)}
        cellen={(d) => [
          SOORT[d.soort],
          HERKOMST[d.herkomst],
          dagVan(d.toegevoegdOp),
          bestandInWoorden(d),
          d.zichtbaarVoorDeInwoner,
        ]}
        isVrijgegeven={(d) => d.zichtbaarVoorDeInwoner === 'ja'}
        aanWie="de inwoner"
        gevolg="De inwoner ziet het daarna bij de melding in het portaal en kan het ophalen."
        zaakwoord="melding"
        geefVrij={(d) => geefDocumentVrij(id, d.id)}
        {...afloop}
      />
      {documenten.length > 0 && <BewarenVanDeDocumenten documenten={documenten} />}
    </Kaart>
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
  const bestandsfout = foutInBestand(bestand);
  if (bestandsfout !== undefined) fouten.bestand = bestandsfout;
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
  onAlOntvangen: () => void;
  onNietGevonden: () => void;
  onFout: (tekst: string) => void;
}

function Toevoegen({ id, onToegevoegd, onOnzeker, onAlOntvangen, onNietGevonden, onFout }: ToevoegenProps) {
  const [soort, zetSoort] = useState('');
  const [herkomst, zetHerkomst] = useState('');
  const [omschrijving, zetOmschrijving] = useState('');
  const [metBestand, zetMetBestand] = useState(false);
  useWaarschuwBijVertrek(metBestand || omschrijving !== '');
  const [fouten, zetFouten] = useState<Fouten>({});
  const [bezig, zetBezig] = useState(false);
  const [inzending, vernieuwInzending] = useInzending();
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
    if (bezig) return;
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
        inzending,
      });
      if (uitkomst.soort === 'toegevoegd') {
        vernieuwInzending();
        toon({});
        zetSoort('');
        zetHerkomst('');
        zetOmschrijving('');
        if (bestandsveld.current) bestandsveld.current.value = '';
        zetMetBestand(false);
        focusNa(documentlinkId(uitkomst.document));
        onToegevoegd(uitkomst.document);
      } else if (uitkomst.soort === 'niet gevonden') onNietGevonden();
      else if (uitkomst.soort === 'te groot') {
        toon({ bestand: 'Het bestand is te groot om te versturen: hoogstens 5 MB.' });
        onFout(NIET_TOEGEVOEGD);
      } else if (uitkomst.soort === 'ongeldig') {
        const eis = eisBijReden(uitkomst.reden);
        if (eis) toon(eis);
        else focusNa(TOEVOEGKNOP);
        onFout(eis ? NIET_TOEGEVOEGD : 'Het document is niet toegevoegd: het voldoet niet aan de eisen.');
      } else if (uitkomst.soort === 'onzeker') {
        focusNa(TOEVOEGKNOP);
        onOnzeker();
      } else if (uitkomst.soort === 'al ontvangen') {
        vernieuwInzending();
        focusNa(TOEVOEGKNOP);
        onAlOntvangen();
      } else {
        focusNa(TOEVOEGKNOP);
        onFout(bezet('melding', 'toegevoegd', uitkomst.opnieuwNa));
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
              <input
                ref={bestandsveld}
                type="file"
                accept="application/pdf,image/jpeg,image/png"
                onChange={(e) => zetMetBestand((e.target.files?.length ?? 0) > 0)}
                {...koppeling}
              />
            )}
          </Veld>
        </div>
        <div data-veld="soort">
          <Keuzegroep<string>
            id="document-soort"
            legenda="Soort"
            opties={DOCUMENTSOORTEN.map((s) => ({ waarde: s, label: SOORT[s] }))}
            gekozen={soort || undefined}
            fout={fouten.soort}
            onKies={zetSoort}
          />
        </div>
        <div data-veld="herkomst">
          <Keuzegroep<string>
            id="document-herkomst"
            legenda="Herkomst"
            uitleg="Van wie het document komt."
            opties={HERKOMSTEN.map((h) => ({ waarde: h, label: HERKOMST[h] }))}
            gekozen={herkomst || undefined}
            fout={fouten.herkomst}
            onKies={zetHerkomst}
          />
        </div>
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
