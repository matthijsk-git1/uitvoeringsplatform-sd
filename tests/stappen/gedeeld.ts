// Wat de stappen van een scenario met elkaar delen: wie het laatst iets deed, met welke melding,
// wat voor poging het was en met welk doel er werd geraadpleegd. Alleen namen uit de
// specificatie; geen HTTP of database.

export const laatste: {
  consulent?: string;
  melding?: string;
  /**
   * Inzien, oppakken, een correctie verwerken of herverdelen in de werkplek, of in het portaal een melding van een inwoner
   * bekijken.
   */
  poging?: 'inzien' | 'oppakken' | 'corrigeren' | 'herverdelen' | 'portaal';
  /** De inwoner die zich het laatst meldde, of van wie iemand de melding probeerde te bekijken. */
  inwoner?: string;
} = {};

/** Het doel van de laatste raadpleging per medewerker, zoals de audittrail het vastlegt. */
export const raadpleegdoel = new Map<string, string>();

export function nieuwScenario(): void {
  delete laatste.consulent;
  delete laatste.melding;
  delete laatste.poging;
  delete laatste.inwoner;
  raadpleegdoel.clear();
}

export const bekend = (waarde: string | undefined, wat: string): string => {
  if (!waarde) throw new Error(`Geen ${wat} uit een eerdere stap`);
  return waarde;
};
