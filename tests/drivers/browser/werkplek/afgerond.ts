import type { AfgerondeZaak } from '../../../dsl/poorten.ts';
import { idUitSpecificatie, isVanDitScenario } from '../../context.ts';
import { kalenderdatum } from '../datum.ts';
import { idsBijNummers, type IngelogdePagina, werkplek } from './browser.ts';
import { volgendePagina } from './lijst.ts';

// De lijst Afgerond van de consulent: het tabblad naast het open werk (R-004). Via het tabblad, zoals de consulent.

export async function afgerondeZaken(ingelogd: IngelogdePagina): Promise<readonly AfgerondeZaak[]> {
  const pagina = await ingelogd();
  await pagina.goto(werkplek('/'));
  await pagina.getByRole('link', { name: 'Afgerond', exact: true }).click();
  const tabel = pagina.getByRole('table', { name: /^Afgeronde meldingen/ });
  const leeg = pagina.getByText('Er zijn geen meldingen van jou die de afgelopen zes weken zijn afgerond.');
  await tabel.or(leeg).waitFor();
  if (await leeg.isVisible()) return [];
  const zaken: AfgerondeZaak[] = [];
  do {
    const rijen = (
      await tabel
        .getByRole('row')
        .filter({ has: pagina.getByRole('cell') })
        .all()
    ).map((rij) => rij.getByRole('cell').allInnerTexts());
    const cellen = (await Promise.all(rijen)).map((rij) => rij.map((cel) => cel.trim()));
    const ids = await idsBijNummers(
      pagina,
      cellen.map(([nummer = '']) => nummer),
    );
    for (const [nummer = '', , afgerondOp = '', wijze = ''] of cellen) {
      const id = ids.get(nummer) ?? '';
      if (isVanDitScenario(id))
        zaken.push({ melding: idUitSpecificatie(id), afgerondOp: kalenderdatum(afgerondOp), wijze });
    }
  } while (await volgendePagina(pagina));
  return zaken;
}
