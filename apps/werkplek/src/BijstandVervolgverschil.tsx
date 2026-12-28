import { toonBedrag } from '@uitvoeringsplatform/design-system/bedrag';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import type { ReactNode } from 'react';
import type { Vervolg } from './bff/bijstandsvervolg';

// Wat er na een toekenning terug te vorderen is (R-070 van inkomen), voor de consulent en voor wie het besluit vaststelt. Elk bedrag komt uit de API.

export function Vervolgverschil({ vervolg: v, children }: { vervolg: Vervolg; children?: ReactNode }) {
  return (
    <Kaart variant="overzicht" titel="Wat er terug te vorderen is">
      <dl className="uitvoeringsplatform-gegevens">
        <dt>Eigen bijdrage bij de toekenning</dt>
        <dd>{toonBedrag(v.eigenBijdrageToen)}</dd>
        <dt>Eigen bijdrage nu</dt>
        <dd>{toonBedrag(v.eigenBijdrageNu)}</dd>
        <dt>Toegekende bijstand</dt>
        <dd>{toonBedrag(v.toegekend)}</dd>
        <dt>Bijstand bij de eigen bijdrage van nu</dt>
        <dd>{toonBedrag(v.bijstandNu)}</dd>
        <dt>Verschil</dt>
        <dd>{toonBedrag(v.verschil)}</dd>
        <dt>Teruggekregen door de inwoner</dt>
        <dd>{toonBedrag(v.teruggekregen)}</dd>
        {v.eerderBesloten > 0 && (
          <>
            <dt>Daarover is al eerder besloten</dt>
            <dd>{toonBedrag(v.eerderBesloten)}</dd>
          </>
        )}
        <dt>Hoogstens terug te vorderen</dt>
        <dd>{toonBedrag(v.hoogstens)}</dd>
      </dl>
      <p className="uitvoeringsplatform-uitleg">
        Terugvorderen kan tot het verschil, en nooit meer dan de inwoner terugkreeg. De gemeente kan er om dringende
        redenen ook geheel of deels van afzien (Participatiewet, art. 58).
      </p>
      {children}
    </Kaart>
  );
}
