# ADR-0005: Infrastructure as code: OpenTofu

- Status: besloten
- Datum: 2026-10-15
- Beslisser: Matthijs

## Context

De soevereiniteitsclaim is alleen te bewijzen als de hele omgeving in code staat. Opties: OpenTofu of Terraform. OpenTofu heeft een open licentie (MPL 2.0), valt onder de Linux Foundation, is een CNCF Sandbox-project en is een drop-in voor Terraform. Sinds versie 1.7 versleutelt OpenTofu state- en planbestanden client-side. [F]

## Besluit

OpenTofu voor het aanmaken van infrastructuur bij een hostingpartij. Kustomize en Flux voor wat er in het cluster draait. Policies met Kyverno of OPA; Checkov-scans op de IaC in de pipeline. Secrets nooit leesbaar in de repo (SOPS of externe secrets-manager). State versleuteld in eigen S3-compatibele opslag. Alleen functionaliteit die ook Terraform heeft, met één bewuste uitzondering: de state-versleuteling.

Voor de PoC: week 1 docker compose; week 4 Kustomize en Flux op een lokaal cluster; OpenTofu pas bij echte hosting. Claude Code schrijft en reviewt IaC, maar krijgt nooit apply-rechten.

Aanvulling (2026-10-17, ADR-0021 en ADR-0022): voor de manifests in `infra/k8s/` gebruiken we de
bestaande Trivy-scan op misconfiguraties in plaats van Checkov; één scangereedschap minder. Bij
OpenTofu voor echte hosting opnieuw bekijken of Trivy de IaC-regels dekt die we nodig hebben. [P]

Aanvulling (2026-11-12, ADR-0023, #157): de policies in het cluster draaien op de policy-controller
van Sigstore, niet op Kyverno of OPA. ADR-0023 koos die om handtekeningen af te dwingen; de regels
staan als code in `infra/k8s/overlays/lokaal/beleid-regels/` en de controller in
`infra/k8s/base/beleid/`. [F]

## Gevolgen

- Positief: open licentie, versleutelde state, reproduceerbare omgevingen, exit in het klein te bewijzen door weggooien en opnieuw opbouwen.
- Negatief: terug naar Terraform kost één keer de state ontsleutelen.
- Omkeerbaarheid: hoog.
