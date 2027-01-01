import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { toonBedrag } from '@uitvoeringsplatform/design-system/bedrag';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Tabel } from '@uitvoeringsplatform/design-system/tabel';
import { type ComponentProps, type ReactNode, useEffect, useState } from 'react';
import { Schermkop } from './Schermkop';
import { DOMEINWOORD } from './beheerhandeling';
import { BffFout } from './bff/basis';
import { haalInrichting, type Inrichting } from './bff/inrichting';
import { datum, tijdstip } from './opmaak';
import { procent } from './opmaak-bijstand';
import { ofMinder, TERMIJN } from './signaalwoorden';

// Hoe de gemeente is ingericht (`/beheer/inrichting`; R-050, AUD-014). Dit scherm zelf is om te lezen; wat de beheerder al kan wijzigen, heeft een
// eigen scherm met een link hiervandaan: wie een besluit ondertekent (`BeheerOndertekeningScherm.tsx`, R-074), welke aanbieder welke hulp levert
// (`BeheerAanbodScherm.tsx`, R-075) hoe een team nieuwe meldingen verdeelt (`BeheerVerdeelregelScherm.tsx`, R-076), vanaf hoeveel dagen een
// termijn op `let op` staat (`BeheerSignaalgrenzenScherm.tsx`, R-077) en welke controles er aan staan (`BeheerControlesScherm.tsx`, R-078)
// en het beleid voor bijzondere bijstand (`BeheerBeleidScherm.tsx`, R-080). Per onderdeel staat wanneer het voor het laatst
// veranderde. Welk team nieuwe zaken krijgt, staat bij de teams (`BeheerScherm.tsx`).

type Gegevens = { soort: 'laden' } | { soort: 'binnen'; inrichting: Inrichting } | { soort: 'geweigerd' | 'fout' };

const WAAROM_NIET: Partial<Record<Gegevens['soort'], string>> = {
  geweigerd: 'Alleen een beheerder kan de inrichting bekijken.',
  fout: 'De inrichting kon niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.',
};

export function BeheerInrichtingScherm() {
  const [gegevens, zetGegevens] = useState<Gegevens>({ soort: 'laden' });

  useEffect(() => {
    void haalInrichting()
      .then((inrichting) => zetGegevens({ soort: 'binnen', inrichting }))
      .catch((fout: unknown) =>
        zetGegevens({ soort: fout instanceof BffFout && fout.status === 403 ? 'geweigerd' : 'fout' }),
      );
  }, []);

  const waaromNiet = WAAROM_NIET[gegevens.soort];
  return (
    <>
      <Schermkop titel="Inrichting van de gemeente" />
      <Paragraph>
        Hier zie je hoe je gemeente vandaag is ingericht. Wie een besluit ondertekent, welke aanbieder welke hulp
        levert, hoe een team van de Wmo nieuwe meldingen verdeelt en wanneer een termijn op “Let op” staat, wijzig je
        zelf. Een controle zet je zelf aan; uitzetten gaat met een voorstel aan een goedkeurder, en nieuw beleid voor
        bijzondere bijstand ook. Klopt er iets anders niet, geef dat dan door aan de leverancier.
      </Paragraph>
      {gegevens.soort === 'laden' && <Paragraph>Bezig met laden…</Paragraph>}
      {waaromNiet !== undefined && (
        <Mededeling soort="fout" rol="alert">
          {waaromNiet}
        </Mededeling>
      )}
      {gegevens.soort === 'binnen' && <Onderdelen {...gegevens.inrichting} />}
    </>
  );
}

const VERDEELT = {
  caseload: 'De consulent met de minste open meldingen',
  geen: 'De teamleider wijst elke melding toe',
} as const;
const NIET_INGESTELD = 'Nog niet ingesteld';
const jaNee = (ja: boolean): string => (ja ? 'Ja' : 'Nee');
const laatsteDagInWoorden = (dag: string | null): string => (dag === null ? 'Geen' : datum(dag));

/** De API geeft een termijn in jaren of in weken. */
const termijnInWoorden = ({ jaren, weken }: { jaren: number | null; weken: number | null }): string =>
  jaren === null ? `${String(weken)} weken` : `${jaren} jaar`;

/** De API geeft een heel getal in een eenheid (ADR-0048). */
function waardeInWoorden({ eenheid, waarde }: Inrichting['inkomensbedragen'][number]): string {
  switch (eenheid) {
    case 'centen':
      return toonBedrag(waarde);
    case 'honderdste procent':
      return procent(waarde);
    case 'maanden':
      return waarde === 1 ? '1 maand' : `${waarde} maanden`;
    case 'ja of nee':
      return jaNee(waarde === 1);
  }
}

/** Eén onderdeel, met onder de titel wanneer het voor het laatst veranderde. */
function Onderdeel({ titel, gewijzigd, children }: { titel: string; gewijzigd: string | null; children: ReactNode }) {
  return (
    <Kaart titel={titel}>
      <Paragraph>
        {gewijzigd === null
          ? 'Niet gewijzigd sinds het platform dat bijhoudt.'
          : `Laatst gewijzigd: ${tijdstip(gewijzigd)}.`}
      </Paragraph>
      {children}
    </Kaart>
  );
}

/** De voorzieningen, de producten en de aanbieders wijzigt de beheerder op één scherm. */
const NaarHetAanbod = ({ wat }: { wat: string }) => (
  <Paragraph>
    <Link href="/beheer/inrichting/aanbod">{wat} wijzigen</Link>
  </Paragraph>
);

/** De controles staan op één scherm: twee bij het toetsen en vaststellen, een bij het melden. */
const NaarDeControles = ({ wat }: { wat: string }) => (
  <Paragraph>
    <Link href="/beheer/inrichting/controles">{wat}</Link>
  </Paragraph>
);

type Tabelprops = ComponentProps<typeof Tabel>;

/** Een lijst als tabel, of een zin als er niets in staat. De naam van de tabel is die van het onderdeel. */
function Lijst({
  naam,
  leeg,
  kolommen,
  rijen,
}: {
  naam: string;
  leeg: string;
  kolommen: readonly string[];
  rijen: readonly (readonly ReactNode[])[];
}) {
  if (rijen.length === 0) return <Paragraph>{leeg}</Paragraph>;
  return (
    <Tabel
      variant="overzicht"
      bijschrift={naam}
      bijschriftVerborgen
      kolommen={kolommen.map((kop, i): Tabelprops['kolommen'][number] => (i === 0 ? { kop, smal: 'vrij' } : { kop }))}
      // De lijst verandert niet terwijl je kijkt: de plek is de sleutel.
      rijen={rijen.map((cellen, i) => ({ sleutel: String(i), cellen: [...cellen] }))}
    />
  );
}

function Onderdelen({
  instelling,
  voorzieningen,
  producten,
  aanbieders,
  bewaartermijnen,
  inkomensbedragen,
  verdeelregels,
  signaalgrenzen,
  laatstGewijzigd: gewijzigd,
}: Inrichting) {
  return (
    <>
      <Onderdeel titel="Toetsen en vaststellen" gewijzigd={gewijzigd.toets}>
        {instelling === null ? (
          <Paragraph>{NIET_INGESTELD}.</Paragraph>
        ) : (
          <dl className="uitvoeringsplatform-gegevens">
            <dt>Een collega toetst elk besluit van de Wmo vóór het vaststellen</dt>
            <dd>{instelling.toets === 'altijd' ? 'Ja, altijd' : 'Nee, nooit'}</dd>
            <dt>Wie een besluit van de Wmo voorbereidde, mag het vaststellen</dt>
            <dd>{jaNee(instelling.voorbereiderMagVaststellen)}</dd>
          </dl>
        )}
        <Paragraph>
          Bij Jeugd en Inkomen is er geen toets, en stelt altijd een ander het besluit vast dan wie het voorbereidde.
          Dat is voor elke gemeente gelijk.
        </Paragraph>
        <NaarDeControles wat="Controles op een besluit bekijken of wijzigen" />
      </Onderdeel>
      <Onderdeel titel="Ondertekening" gewijzigd={gewijzigd.ondertekening}>
        {(instelling?.ondertekening ?? [null]).some((o) => o?.functie == null || o.mandaatbesluit === null) && (
          <Paragraph>Zonder functie en mandaatbesluit kan niemand een besluit van dat domein vaststellen.</Paragraph>
        )}
        <Lijst
          naam="Ondertekening"
          leeg={`${NIET_INGESTELD}.`}
          kolommen={['Domein', 'Functie onder het besluit', 'Mandaatbesluit', 'Wijzigen']}
          rijen={(instelling?.ondertekening ?? []).map((o) => [
            DOMEINWOORD[o.domein],
            o.functie ?? NIET_INGESTELD,
            o.mandaatbesluit ?? NIET_INGESTELD,
            <Link
              key="wijzigen"
              href={`/beheer/inrichting/ondertekening/${o.domein}`}
              aria-label={`Ondertekening van ${DOMEINWOORD[o.domein]} wijzigen`}
            >
              Wijzigen
            </Link>,
          ])}
        />
      </Onderdeel>
      <Onderdeel titel="Melden en berichten" gewijzigd={gewijzigd.melden}>
        {instelling === null ? (
          <Paragraph>{NIET_INGESTELD}.</Paragraph>
        ) : (
          <dl className="uitvoeringsplatform-gegevens">
            <dt>Een inwoner mag melden voor iemand anders</dt>
            <dd>{jaNee(instelling.meldenNamensAnder)}</dd>
            <dt>Gemeentecode in berichten aan aanbieders</dt>
            <dd>{instelling.gemeentecode ?? NIET_INGESTELD}</dd>
          </dl>
        )}
        <NaarDeControles wat="Controle op melden voor iemand anders bekijken of wijzigen" />
      </Onderdeel>
      {instelling?.eigenMogelijkheden && (
        <Onderdeel titel="Jeugdhulp afwijzen" gewijzigd={gewijzigd.afwijzen}>
          <dl className="uitvoeringsplatform-gegevens">
            <dt>Artikel in de verordening over eigen mogelijkheden</dt>
            <dd>{instelling.eigenMogelijkheden.artikel ?? NIET_INGESTELD}</dd>
          </dl>
          <Paragraph>
            {instelling.eigenMogelijkheden.artikel === null
              ? 'Zolang dit artikel er niet staat, kan een consulent jeugdhulp niet afwijzen omdat het gezin het zelf kan oplossen.'
              : 'Dit artikel staat in het besluit als een consulent jeugdhulp afwijst omdat het gezin het zelf kan oplossen. Of de verordening genoeg uitwerkt, toetst het systeem niet.'}{' '}
            Wijzigen kan nog niet op dit scherm.
          </Paragraph>
        </Onderdeel>
      )}
      <Onderdeel titel="Voorzieningen" gewijzigd={gewijzigd.voorzieningen}>
        <Paragraph>De voorzieningen van Jeugd zijn voor elke gemeente gelijk.</Paragraph>
        <NaarHetAanbod wat="Voorzieningen" />
        <Lijst
          naam="Voorzieningen"
          leeg="Er zijn nog geen voorzieningen."
          kolommen={['Voorziening', 'Domein']}
          rijen={voorzieningen.map((v) => [v.naam, DOMEINWOORD[v.domein]])}
        />
      </Onderdeel>
      <Onderdeel titel="Producten" gewijzigd={gewijzigd.producten}>
        <Paragraph>
          Stopt een product of een aanbieder, dan staat de laatste dag erbij. Nieuwe hulp kan ingaan tot en met die dag.
          Hulp die al is toegekend, loopt door.
        </Paragraph>
        <Paragraph>Een wijziging die later ingaat, staat bij het aanbod.</Paragraph>
        <NaarHetAanbod wat="Producten" />
        <Lijst
          naam="Producten"
          leeg="Er zijn nog geen producten."
          kolommen={['Voorziening', 'Domein', 'Aanbieder', 'Productcategorie', 'Productcode', 'Laatste dag']}
          rijen={producten.map((p) => [
            p.voorziening,
            DOMEINWOORD[p.domein],
            p.aanbieder,
            p.categorie,
            p.code,
            laatsteDagInWoorden(p.laatsteDag),
          ])}
        />
      </Onderdeel>
      <Onderdeel titel="Aanbieders" gewijzigd={gewijzigd.aanbieders}>
        <NaarHetAanbod wat="Aanbieders" />
        <Lijst
          naam="Aanbieders"
          leeg="Er zijn nog geen aanbieders."
          kolommen={['Aanbieder', 'AGB-code', 'Laatste dag']}
          rijen={aanbieders.map((a) => [a.naam, a.agbCode, laatsteDagInWoorden(a.laatsteDag)])}
        />
      </Onderdeel>
      <Onderdeel titel="Bewaartermijnen" gewijzigd={gewijzigd.bewaartermijnen}>
        <Lijst
          naam="Bewaartermijnen"
          leeg="Er zijn nog geen bewaartermijnen."
          kolommen={['Soort zaak', 'Domein', 'Termijn', 'Nummer in de selectielijst', 'Grondslag']}
          rijen={bewaartermijnen.map((b) => [
            b.omschrijving,
            DOMEINWOORD[b.domein],
            termijnInWoorden(b),
            b.nummer,
            b.grondslag,
          ])}
        />
      </Onderdeel>
      <Onderdeel titel="Bedragen voor bijzondere bijstand" gewijzigd={gewijzigd.inkomensbedragen}>
        <Paragraph>
          Hier staat wat nu geldt en wat nog komt. Voor een aanvraag telt wat geldt op de eerste dag van die maand.
          Ontbreekt er een bedrag, dan kan de consulent niet rekenen.
        </Paragraph>
        <Paragraph>
          <Link href="/beheer/inrichting/beleid">Beleid voor bijzondere bijstand bekijken of wijzigen</Link>
        </Paragraph>
        <Lijst
          naam="Bedragen voor bijzondere bijstand"
          leeg="Er zijn nog geen bedragen."
          kolommen={['Gegeven', 'Waarde', 'Van', 'Tot en met', 'Vastgesteld door', 'Bron']}
          rijen={inkomensbedragen.map((b) => [
            b.naam,
            waardeInWoorden(b),
            datum(b.geldtVan),
            datum(b.geldtTotEnMet),
            b.niveau === 'landelijk' ? 'Het Rijk' : 'De gemeente',
            b.bron,
          ])}
        />
      </Onderdeel>
      <Onderdeel titel="Verdeelregels" gewijzigd={gewijzigd.verdeelregels}>
        <Paragraph>
          Zo krijgt een nieuwe melding van de Wmo een consulent. Vindt het systeem niemand, dan wijst de teamleider haar
          toe.
        </Paragraph>
        <Lijst
          naam="Verdeelregels"
          leeg="Er is nog geen team van de Wmo."
          kolommen={['Team', 'Wie krijgt een nieuwe melding', 'Versie', 'Wijzigen']}
          rijen={verdeelregels.map(({ team, soort, versie }) => [
            <Link key="team" href={`/beheer/teams/${encodeURIComponent(team.id)}`}>
              {team.naam}
            </Link>,
            VERDEELT[soort],
            versie ?? 'Geen',
            <Link
              key="wijzigen"
              href={`/beheer/inrichting/verdeelregel/${encodeURIComponent(team.id)}`}
              aria-label={`Verdeelregel van ${team.naam} wijzigen`}
            >
              Wijzigen
            </Link>,
          ])}
        />
      </Onderdeel>
      <Kaart titel="Wijken">
        <Paragraph>
          Een melding van de Wmo gaat eerst naar het team van de wijk waar de inwoner woont, en daarna verdeelt dat team
          haar.
        </Paragraph>
        <Paragraph>
          <Link href="/beheer/inrichting/wijken">Wijken bekijken of aan een team koppelen</Link>
        </Paragraph>
      </Kaart>
      <Kaart titel="Gebruik van schermen">
        <Paragraph>
          Je kunt laten tellen hoe vaak de schermen van de werkplek worden gebruikt, zonder te zien door wie. Standaard
          staat dat uit.
        </Paragraph>
        <Paragraph>
          <Link href="/beheer/inrichting/gebruik">Gebruik van schermen bekijken, aanzetten of uitzetten</Link>
        </Paragraph>
      </Kaart>
      <Onderdeel titel="Signaalgrenzen" gewijzigd={gewijzigd.signaalgrenzen}>
        <Paragraph>Bij zoveel dagen over staat een termijn in de werkvoorraad op “Let op”.</Paragraph>
        <Paragraph>
          <Link href="/beheer/inrichting/signaalgrenzen">Signaalgrenzen wijzigen</Link>
        </Paragraph>
        <Lijst
          naam="Signaalgrenzen"
          leeg="Er zijn nog geen signaalgrenzen."
          kolommen={['Termijn', '“Let op” bij']}
          rijen={signaalgrenzen.map(({ termijn, dagen }) => [TERMIJN[termijn].titel, ofMinder(dagen)])}
        />
      </Onderdeel>
    </>
  );
}
