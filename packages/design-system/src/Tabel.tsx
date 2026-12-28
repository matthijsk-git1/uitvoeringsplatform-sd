import { Fragment, type ReactNode } from 'react';
import './tabel.css';

// Een tabel met een bijschrift en kolomkoppen (ADR-0007: NL Design System heeft nog geen kandidaat voor een
// tabel). Het bijschrift is de toegankelijke naam van de tabel; elke kolom heeft een kopcel met `scope="col"`.
// Alle cellen zijn gewone cellen (`td`), ook de eerste. Een rij kan iets onder zich hebben, zoals een formulier voor
// die rij: een eigen rij direct eronder, met één cel over alle kolommen.

export interface Kolom {
  kop: string;
  /** De kop alleen voor schermlezers, zoals bij een kolom met knoppen. */
  verborgen?: boolean;
  /** In een smal overzicht krijgt een cel standaard een eigen regel met label. 'vrij' laat
   * de inhoud los staan, 'accent' staat rechtsboven en 'acties' sluit de regel rechts af. */
  smal?: 'vrij' | 'accent' | 'acties';
  /** Kort label bij een eigen regel, standaard de kolomkop. */
  labelSmal?: string;
  /** De inhoud breekt niet af, zoals een zaaknummer: over twee regels leest dat slecht. */
  heel?: boolean;
}

export interface Rij {
  /** Uniek binnen de tabel, zoals het ID van wat de rij toont. */
  sleutel: string;
  /** Eén cel per kolom, in dezelfde volgorde. */
  cellen: readonly ReactNode[];
  /** Iets dat bij deze rij hoort en eronder staat, over de hele breedte, zoals een formulier. */
  onder?: ReactNode;
}

export interface TabelProps {
  bijschrift: string;
  /** Het bijschrift alleen voor schermlezers, als een kop erboven al zegt wat de tabel is. */
  bijschriftVerborgen?: boolean;
  /** Laat een overzicht bij weinig ruimte per rij doorlopen, met dezelfde cellen in dezelfde volgorde. */
  variant?: 'standaard' | 'overzicht';
  kolommen: readonly Kolom[];
  rijen: readonly Rij[];
}

function klassen(kolom: Kolom, overzicht: boolean): string | undefined {
  const namen = [overzicht && (kolom.smal ?? 'regel'), kolom.heel && 'heel'].filter((naam) => typeof naam === 'string');
  return namen.length === 0 ? undefined : namen.map((naam) => `uitvoeringsplatform-tabel__${naam}`).join(' ');
}

export function Tabel({ bijschrift, bijschriftVerborgen = false, variant, kolommen, rijen }: TabelProps) {
  const overzicht = variant === 'overzicht';
  const tabel = (
    <table
      className={
        overzicht ? 'uitvoeringsplatform-tabel uitvoeringsplatform-tabel--overzicht' : 'uitvoeringsplatform-tabel'
      }
    >
      {bijschriftVerborgen ? (
        <caption className="uitvoeringsplatform-tabel__bijschrift--verborgen">
          <span className="uitvoeringsplatform-verborgen">{bijschrift}</span>
        </caption>
      ) : (
        <caption>{bijschrift}</caption>
      )}
      <thead>
        <tr>
          {kolommen.map((kolom) => (
            <th key={kolom.kop} scope="col">
              {kolom.verborgen ? <span className="uitvoeringsplatform-verborgen">{kolom.kop}</span> : kolom.kop}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rijen.map((rij) => (
          <Fragment key={rij.sleutel}>
            <tr>
              {kolommen.map((kolom, i) => (
                <td key={kolom.kop} className={klassen(kolom, overzicht)}>
                  {overzicht && !kolom.smal && !kolom.verborgen && (
                    <span className="uitvoeringsplatform-tabel__label" aria-hidden="true">
                      {kolom.labelSmal ?? kolom.kop}{' '}
                    </span>
                  )}
                  {overzicht && kolom.smal === 'acties' ? (
                    <div className="uitvoeringsplatform-tabel__knoppen">{rij.cellen[i]}</div>
                  ) : (
                    rij.cellen[i]
                  )}
                </td>
              ))}
            </tr>
            {rij.onder !== undefined && rij.onder !== null && rij.onder !== false && (
              <tr className="uitvoeringsplatform-tabel__onder">
                <td colSpan={kolommen.length}>{rij.onder}</td>
              </tr>
            )}
          </Fragment>
        ))}
      </tbody>
    </table>
  );
  return overzicht ? <div className="uitvoeringsplatform-tabelruimte">{tabel}</div> : tabel;
}
