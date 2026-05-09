# urssaf-mcp — Serveur MCP pour les barèmes URSSAF

Serveur MCP exposant les barèmes et taux officiels URSSAF à Claude.
Développé pour **ADALTA** — Perpignan.

## Outils exposés

| Outil | Description |
|-------|-------------|
| `fetch_bareme_urssaf` | Accès direct à un barème par nom court |
| `fetch_page_urssaf` | Contenu d'une page URSSAF par URL |
| `recherche_urssaf` | Recherche dans urssaf.fr |

## Barèmes disponibles (fetch_bareme_urssaf)

| Clé courte | Contenu |
|-----------|---------|
| `pass` / `plafond-secu` | Plafond annuel Sécurité Sociale |
| `smic` | SMIC en vigueur |
| `taux-cotisations` | Taux de cotisations salariés |
| `taux-tns` / `gerant-majoritaire` | Cotisations TNS indépendants |
| `reforme-assiette` | Réforme assiette unique TNS 2025-2026 |
| `fillon` / `reduction-generale` | Réduction générale de cotisations |
| `hs` / `heures-supplementaires` | Exonération heures supplémentaires |
| `aen` / `avantages-en-nature` | Avantages en nature |
| `ik` / `indemnites-kilometriques` | Barème kilométrique |
| `micro-entrepreneur` / `ae` | Taux auto-entrepreneur |
| `apprentissage` / `alternance` | Exonérations alternance |

## Déploiement Render

**Aucune variable d'environnement requise** (pas de clé API — fetch sur urssaf.fr).

1. GitHub → repo `urssaf-mcp` → uploader les 3 fichiers
2. Render → New Web Service
   - Build : `npm install` / Start : `npm start` / Instance : Free
3. Claude.ai → Connectors :
   - Name : `URSSAF Barèmes`
   - URL : `https://urssaf-mcp.onrender.com/sse`

## Exemples

```
Donne-moi le PASS 2026
```
```
Taux de cotisations TNS gérant majoritaire 2026
```
```
Barème kilométrique 2026 URSSAF
```
