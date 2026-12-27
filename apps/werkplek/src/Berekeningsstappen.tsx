import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { toonBedrag } from '@uitvoeringsplatform/design-system/bedrag';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import type { Bijstandsberekening } from './bff/bijstandsbeoordeling';
import { datum } from './opmaak';

// Een berekening in stappen, zodat de consulent haar kan narekenen (R-065 tot en met R-067 van inkomen). Elk bedrag komt uit de API.

const precies = new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR', maximumFractionDigits: 6 });
/** Een tienduizendste van een cent in euro's; afgeronde bedragen houden twee cijfers, een tussenstap alles wat ze heeft. */
const toonPrecies = (tienduizendsten: number) => precies.format(tienduizendsten / 1_000_000);
const procent = (honderdsten: number) => `${(honderdsten / 100).toLocaleString('nl-NL')}%`;

export function Berekeningsstappen({ berekening: b }: { berekening: Bijstandsberekening }) {
  const { invoer, parameters: p, stappen, lopend } = b;
  const vrijgesteld = `${procent(p['vrijgesteld percentage'].waarde)} van de norm van ${toonBedrag(p['norm alleenstaande'].waarde)}`;
  const deel = `${procent(p.draagkrachtpercentage.waarde)} daarvan over ${p.draagkrachtperiode.waarde} maanden`;
  return (
    <>
      <dl className="uitvoeringsplatform-gegevens">
        <dt>Inkomen per maand</dt>
        <dd>{toonBedrag(invoer.maandinkomen)}</dd>
        <dt>Vrijgesteld: {vrijgesteld}</dt>
        <dd>{toonPrecies(stappen.vrijgesteldInkomenInTienduizendsten)}</dd>
        <dt>Inkomen daarboven</dt>
        <dd>{toonPrecies(stappen.inkomenDaarbovenInTienduizendsten)}</dd>
        <dt>Draagkracht uit inkomen: {deel}, naar beneden afgerond</dt>
        <dd>{toonBedrag(stappen.uitInkomen)}</dd>
        <dt>Vermogen</dt>
        <dd>
          {invoer.vermogen.bovenDeGrens
            ? toonBedrag(invoer.vermogen.bedrag)
            : `niet meer dan ${toonBedrag(invoer.vermogen.getoondeGrens)}`}
        </dd>
        <dt>Draagkracht uit vermogen: wat boven {toonBedrag(p['vermogensgrens alleenstaande'].waarde)} ligt</dt>
        <dd>{toonBedrag(stappen.uitVermogen)}</dd>
        {lopend && (
          <>
            <dt>Draagkracht met de gegevens van nu</dt>
            <dd>{toonBedrag(b.draagkracht)}</dd>
          </>
        )}
        <dt>
          Draagkracht van {datum(b.periode.begin)} tot en met {datum(b.periode.einde)}
          {lopend && ', vastgesteld bij een eerder besluit'}
        </dt>
        <dd>{toonBedrag(lopend?.bedrag ?? b.draagkracht)}</dd>
        {lopend && invoer.verlaging !== null && (
          <>
            <dt>Op verzoek verlaagd: {invoer.verlaging}</dt>
            <dd>{toonBedrag(b.geldendeDraagkracht)}</dd>
          </>
        )}
        {lopend && (
          <>
            <dt>Al verbruikt door eerdere besluiten</dt>
            <dd>{toonBedrag(lopend.verbruikt)}</dd>
          </>
        )}
        {invoer.andereKosten.map((kosten, i) => [
          <dt key={`kosten-${i}`}>Al betaald aan andere kosten: {kosten.herkomst}</dt>,
          <dd key={i}>{toonBedrag(kosten.bedrag)}</dd>,
        ])}
        <dt>Draagkracht die nog over is</dt>
        <dd>{toonBedrag(b.draagkrachtNogOver)}</dd>
        <dt>Noodzakelijke kosten: de eigen bijdrage</dt>
        <dd>{toonBedrag(invoer.noodzakelijkeKosten)}</dd>
        <dt>Draagt de inwoner zelf</dt>
        <dd>{toonBedrag(b.zelfTeDragen)}</dd>
        <dt>
          <strong>Bijstand</strong>
        </dt>
        <dd>
          <strong>{toonBedrag(b.bijstand)}</strong>
        </dd>
      </dl>
      <Voorstel berekening={b} />
      <details>
        <summary>Gebruikte regels en bedragen</summary>
        <Paragraph>Rekenregels: {b.regels}.</Paragraph>
        <ul>
          {Object.values(p).flatMap((rij) =>
            rij === null
              ? []
              : [
                  <li key={rij.id}>
                    {rij.naam}: {waardeInWoorden(rij)}, geldt van {datum(rij.geldtVan)} tot en met{' '}
                    {datum(rij.geldtTotEnMet)}. Bron: {rij.bron}
                  </li>,
                ],
          )}
        </ul>
      </details>
    </>
  );
}

function waardeInWoorden({
  naam,
  waarde,
}: NonNullable<Bijstandsberekening['parameters'][keyof Bijstandsberekening['parameters']]>) {
  switch (naam) {
    case 'vrijgesteld percentage':
    case 'draagkrachtpercentage':
      return procent(waarde);
    case 'draagkrachtperiode':
      return `${waarde} maanden`;
    case 'drempelbedrag toepassen':
      return waarde === 1 ? 'ja' : 'nee';
    default:
      return toonBedrag(waarde);
  }
}

/** Wat er uit de berekening volgt. De drempel is een bevoegdheid: het systeem stelt voor, een mens besluit (R-066). */
function Voorstel({ berekening: { bijstand, drempel, invoer } }: { berekening: Bijstandsberekening }) {
  if (drempel.uitkomst === 'eerdere kosten nodig') {
    return (
      <Mededeling>
        De kosten komen niet boven het drempelbedrag van {toonBedrag(drempel.drempelbedrag)} uit. Vul de eerdere
        noodzakelijke kosten in en reken opnieuw.
      </Mededeling>
    );
  }
  return (
    <Mededeling>
      {bijstand === 0
        ? 'De inwoner kan de kosten zelf dragen. Daaruit volgt een voorstel om af te wijzen, vanwege de draagkracht.'
        : `Daaruit volgt een voorstel om ${toonBedrag(bijstand)} toe te kennen.`}
      {drempel.uitkomst === 'weigeren kan' &&
        ` De kosten${
          invoer.eerdereKosten ? `, met ${toonBedrag(invoer.eerdereKosten.bedrag)} aan eerdere kosten,` : ''
        } komen niet boven het drempelbedrag van ${toonBedrag(drempel.drempelbedrag)} uit. De gemeente kan daarom weigeren; dat hoeft niet.`}
    </Mededeling>
  );
}
