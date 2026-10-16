# LES-0001: `pnpm ci` is een gereserveerd commando

- Context: ontwikkelomgeving
- Categorie: aanname-zonder-bron
- Herhaling van: nee
- Status: goedgekeurd

## Wat ging er mis

Het script dat alle controles draait heette `ci` in `package.json`. `pnpm ci` voerde dat
script niet uit, maar gaf de fout `ERR_PNPM_CI_NOT_IMPLEMENTED`. De pipeline zou daardoor
falen zonder dat er een controle had gedraaid.

## Hoe ontdekt

Bij het lokaal draaien van het startpakket, voor de eerste commit.

## Oorzaak

Aangenomen dat een scriptnaam altijd via `pnpm <naam>` aan te roepen is. pnpm reserveert
een aantal namen voor eigen commando's, waaronder `ci`.

## Oplossing

Script hernoemd naar `controle`. Verwijzingen bijgewerkt in `package.json`, `README.md`,
`CLAUDE.md`, `docs/eerste-opdracht.md`, `.claude/settings.json` en de workflow.

## Les

Een nieuw script altijd één keer echt aanroepen voordat het in documentatie of pipeline komt.
Vermijd scriptnamen die ook een pnpm- of npm-commando zijn.

## Borging

- Gekozen borging: pipeline-controle. De workflow roept `pnpm controle` aan; een niet
  uitgevoerd script laat de pipeline falen.
- Waar: `.github/workflows/ci.yml`
