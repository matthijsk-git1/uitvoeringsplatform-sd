// Wat de stappen van een scenario met elkaar delen: wie het laatst iets deed, met welke melding,
// wat voor poging het was en met welk doel er werd geraadpleegd. Alleen namen uit de
// specificatie; geen HTTP of database.

export const laatste: {
  consulent?: string;
  melding?: string;
  /**
   * Inzien, oppakken, een correctie verwerken, herverdelen, een document toevoegen of vrijgeven of een contactmoment als
   * melding registreren in de werkplek, of in het portaal een melding van een inwoner bekijken, een document ophalen of op
   * het verslag reageren, of werk overdragen. `verschillen`, `verstrekken` en `corrigeren op het verslag` staan in de audit op het
   * verslag, niet op de melding (verslag-versies.feature).
   * Bij een document is `melding` het document, bij een bericht het bericht, bij registreren het contactmoment.
   */
  poging?:
    | 'inzien'
    | 'oppakken'
    | 'corrigeren'
    | 'herverdelen'
    // ander-team.feature: de weigering staat op de melding (R-010, AUD-017).
    | 'aan ander team overdragen'
    | 'toevoegen'
    | 'vrijgeven'
    | 'registreren'
    | 'portaal'
    | 'document'
    | 'beheer'
    | 'reageren'
    | 'verschillen'
    | 'verstrekken'
    | 'corrigeren op het verslag'
    | 'bericht'
    | 'kennisgeving'
    | 'overdragen'
    // afwezigheid.feature: de weigering staat op het team (R-009, AUD-069).
    | 'afwezigheid vastleggen'
    // waar-ligt-het-werk.feature: de weigering staat op het team (R-083).
    | 'stap bekijken'
    // aanvragen-en-beschikken.feature: aanvragen staat op de melding, toetsen en vaststellen op de beschikking.
    | 'aanvragen'
    | 'toetsen'
    | 'vaststellen'
    // toewijzing-naar-aanbieder.feature: de weigering staat op de melding (R-033).
    | 'opnieuw versturen';
  /** Het team bij werk overdragen: een weigering staat op het team (R-010; ADR-0027). */
  team?: string;
  /** Bij een poging `beheer`: de handeling zoals de audit haar noemt, zonder `geweigerd` (R-023). */
  beheerhandeling?: string;
  /** Bij een poging `beheer`: het doel in de audit, als dat niet `toegang inrichten` is (AUD-017). */
  beheerdoel?: string;
  /** Bij een poging `beheer`: over wie of welk team de weigering gaat. */
  beheerobject?: string;
  /** De inwoner die zich het laatst meldde, of van wie iemand de melding probeerde te bekijken. */
  inwoner?: string;
  /** De inwoner die het laatst bekeek wie zijn gegevens zag (R-024). */
  kijker?: string;
  /** De consulent aan wie de melding van de inwoner in dit scenario is toegewezen. */
  toegewezenAan?: string;
} = {};

/** Het bestand van de specificatie waaruit het scenario komt, zonder map (zie serenity.ts). */
export const scenario: { bestand: string } = { bestand: '' };

/** Wie de achtergrond van het scenario noemt: de inwoners met hun gemeente, en de consulenten. */
export const achtergrond: { inwoners: { naam: string; gemeente: string }[]; consulenten: string[] } = {
  inwoners: [],
  consulenten: [],
};

/** Het doel van de laatste raadpleging per medewerker, zoals de audittrail het vastlegt. */
export const raadpleegdoel = new Map<string, string>();

export function nieuwScenario(): void {
  delete laatste.consulent;
  delete laatste.melding;
  delete laatste.poging;
  delete laatste.team;
  delete laatste.inwoner;
  delete laatste.toegewezenAan;
  delete laatste.kijker;
  delete laatste.beheerhandeling;
  delete laatste.beheerdoel;
  delete laatste.beheerobject;
  raadpleegdoel.clear();
  achtergrond.inwoners.length = 0;
  achtergrond.consulenten.length = 0;
}

export const bekend = (waarde: string | undefined, wat: string): string => {
  if (!waarde) throw new Error(`Geen ${wat} uit een eerdere stap`);
  return waarde;
};
