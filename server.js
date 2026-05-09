/**
 * Serveur MCP – URSSAF (Barèmes et taux officiels)
 * ADALTA – Perpignan
 *
 * Source : urssaf.fr — pages officielles de barèmes, taux, PASS, SMIC
 * Pas d'API officielle URSSAF : fetch intelligent sur les pages officielles
 * Transport : SSE pour Claude.ai Connectors
 * Déployé sur : Render
 *
 * Aucune variable d'environnement requise.
 *
 * Outils exposés :
 *   1. fetch_bareme_urssaf    → barème officiel par thème (PASS, SMIC, taux TNS…)
 *   2. fetch_page_urssaf      → contenu d'une page URSSAF par URL
 *   3. recherche_urssaf       → recherche dans le moteur urssaf.fr
 */

import express from "express";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { SSEServerTransport } from "@modelcontextprotocol/sdk/server/sse.js";
import { z } from "zod";

// ─────────────────────────────────────────────
// 1. CONFIGURATION
// ─────────────────────────────────────────────

const PORT        = process.env.PORT || 3000;
const URSSAF_BASE = "https://www.urssaf.fr";

const HEADERS = {
  "User-Agent":      "Mozilla/5.0 (compatible; ADALTA-MCP/1.0)",
  "Accept":          "text/html,application/xhtml+xml",
  "Accept-Language": "fr-FR,fr;q=0.9",
};

// ─────────────────────────────────────────────
// 2. CATALOGUE DES BARÈMES URSSAF
//    Clé courte → chemin URL sur urssaf.fr
// ─────────────────────────────────────────────

const BAREMES = {
  // Plafonds et seuils de référence
  "pass":                    "/accueil/taux-et-baremes/plafond-de-la-securite-sociale.html",
  "plafond-secu":            "/accueil/taux-et-baremes/plafond-de-la-securite-sociale.html",
  "smic":                    "/accueil/taux-et-baremes/smic.html",

  // Cotisations salariés (régime général)
  "taux-salaries":           "/accueil/taux-et-baremes/taux-de-cotisations.html",
  "taux-cotisations":        "/accueil/taux-et-baremes/taux-de-cotisations.html",
  "taux-employeur":          "/accueil/taux-et-baremes/taux-de-cotisations/taux-de-cotisations-sur-les-salaires.html",

  // Cotisations TNS / indépendants
  "taux-tns":                "/accueil/independant/comprendre-payer-cotisations/les-cotisations-des-independants.html",
  "cotisations-independants":"/accueil/independant/comprendre-payer-cotisations/les-cotisations-des-independants.html",
  "tns":                     "/accueil/independant/comprendre-payer-cotisations/les-cotisations-des-independants.html",
  "gerant-majoritaire":      "/accueil/independant/comprendre-payer-cotisations/les-cotisations-des-independants.html",
  "assiette-tns":            "/accueil/independant/comprendre-payer-cotisations/reforme-cotisations-independants.html",
  "reforme-assiette":        "/accueil/independant/comprendre-payer-cotisations/reforme-cotisations-independants.html",

  // Réduction générale Fillon
  "fillon":                  "/accueil/employeur/calculer-les-cotisations/les-taux-de-cotisations/la-reduction-generale.html",
  "reduction-generale":      "/accueil/employeur/calculer-les-cotisations/les-taux-de-cotisations/la-reduction-generale.html",

  // Heures supplémentaires
  "heures-supplementaires":  "/accueil/employeur/calculer-les-cotisations/exonerations/heures-supplementaires.html",
  "hs":                      "/accueil/employeur/calculer-les-cotisations/exonerations/heures-supplementaires.html",

  // Frais professionnels
  "frais-professionnels":    "/accueil/employeur/calculer-les-cotisations/elements-de-remuneration/frais-professionnels.html",
  "indemnites-kilomestriques":"/accueil/employeur/calculer-les-cotisations/elements-de-remuneration/frais-professionnels/indemnites-kilometriques.html",
  "ik":                      "/accueil/employeur/calculer-les-cotisations/elements-de-remuneration/frais-professionnels/indemnites-kilometriques.html",

  // Avantages en nature
  "avantages-en-nature":     "/accueil/employeur/calculer-les-cotisations/elements-de-remuneration/avantages-en-nature.html",
  "aen":                     "/accueil/employeur/calculer-les-cotisations/elements-de-remuneration/avantages-en-nature.html",

  // Apprentissage / alternance
  "apprentissage":           "/accueil/employeur/calculer-les-cotisations/exonerations/alternance.html",
  "alternance":              "/accueil/employeur/calculer-les-cotisations/exonerations/alternance.html",

  // Auto-entrepreneur / micro
  "micro-entrepreneur":      "/accueil/auto-entrepreneur/mes-cotisations/les-taux-de-cotisations.html",
  "auto-entrepreneur":       "/accueil/auto-entrepreneur/mes-cotisations/les-taux-de-cotisations.html",
  "ae":                      "/accueil/auto-entrepreneur/mes-cotisations/les-taux-de-cotisations.html",
};

// ─────────────────────────────────────────────
// 3. UTILITAIRES D'EXTRACTION HTML
// ─────────────────────────────────────────────

function stripHtml(html) {
  return html
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/\s{2,}/g, " ").trim();
}

function extractUrssafContent(html, url) {
  const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  const title = titleMatch ? titleMatch[1].trim() : "Sans titre";

  let content = "";
  const mainMatch = html.match(/<main[^>]*>([\s\S]*?)<\/main>/i);
  if (mainMatch) content = mainMatch[1];
  if (!content) {
    const articleMatch = html.match(/<article[^>]*>([\s\S]*?)<\/article>/i);
    if (articleMatch) content = articleMatch[1];
  }
  if (!content) {
    const bodyMatch = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
    if (bodyMatch) content = bodyMatch[1];
  }

  const text = stripHtml(content || html);
  const truncated = text.length > 7000
    ? text.slice(0, 7000) + "\n\n[… contenu tronqué — consultez l'URL pour la suite]"
    : text;

  return [
    `**Source URSSAF officielle** (urssaf.fr)`,
    `**Titre :** ${title}`,
    `**URL :** ${url}`,
    `\n---\n`,
    truncated,
  ].join("\n");
}

// ─────────────────────────────────────────────
// 4. CRÉATION DU SERVEUR MCP
// ─────────────────────────────────────────────

function buildMcpServer() {
  const server = new McpServer({ name: "urssaf-mcp", version: "1.0.0" });

  const baremesList = Object.keys(BAREMES).join(", ");

  // ── Outil 1 : fetch_bareme_urssaf ─────────────────────────────────────

  server.tool(
    "fetch_bareme_urssaf",
    `Accède directement à une page de barème ou de taux officiel URSSAF par son nom court.
Indispensable pour vérifier les taux et seuils en vigueur avant tout calcul de paie ou de cotisations TNS.

Barèmes disponibles :
${baremesList}

Exemples : "pass", "smic", "taux-tns", "fillon", "hs", "aen", "micro-entrepreneur", "reforme-assiette"`,
    {
      bareme: z.string().min(2, "Nom de barème requis"),
    },
    async ({ bareme }) => {
      const slug = bareme.toLowerCase().trim();
      const path = BAREMES[slug];

      if (!path) {
        const proches = Object.keys(BAREMES)
          .filter(k => k.includes(slug.split("-")[0]) || slug.includes(k.split("-")[0]))
          .slice(0, 6);
        return {
          content: [{
            type: "text",
            text: `Barème "${bareme}" non reconnu.\nBarèmes proches : ${proches.join(", ") || "aucun"}\nDisponibles : ${baremesList}`,
          }],
        };
      }

      const url  = URSSAF_BASE + path;
      const resp = await fetch(url, { headers: HEADERS });
      if (!resp.ok) {
        return { content: [{ type: "text", text: `Erreur HTTP ${resp.status} pour le barème "${bareme}".` }] };
      }

      const html = await resp.text();
      return { content: [{ type: "text", text: extractUrssafContent(html, url) }] };
    }
  );

  // ── Outil 2 : fetch_page_urssaf ───────────────────────────────────────

  server.tool(
    "fetch_page_urssaf",
    `Récupère le contenu d'une page URSSAF à partir de son URL complète (https://www.urssaf.fr/...).
Utiliser quand vous connaissez l'URL exacte d'une page URSSAF à consulter.`,
    {
      url: z.string().url("URL URSSAF complète requise"),
    },
    async ({ url }) => {
      if (!url.includes("urssaf.fr")) {
        return { content: [{ type: "text", text: "L'URL doit pointer vers urssaf.fr" }] };
      }
      const resp = await fetch(url, { headers: HEADERS });
      if (!resp.ok) {
        return { content: [{ type: "text", text: `Erreur HTTP ${resp.status} pour : ${url}` }] };
      }
      const html = await resp.text();
      return { content: [{ type: "text", text: extractUrssafContent(html, url) }] };
    }
  );

  // ── Outil 3 : recherche_urssaf ────────────────────────────────────────

  server.tool(
    "recherche_urssaf",
    `Recherche dans le site URSSAF (urssaf.fr) à partir d'un terme ou d'une question.
Exemples : "taux cotisation retraite 2026", "PASS 2026", "assiette TNS réforme", "exonération TPE".`,
    {
      query: z.string().min(3, "Requête trop courte"),
    },
    async ({ query }) => {
      const searchUrl = `${URSSAF_BASE}/accueil/recherche.html?q=${encodeURIComponent(query)}`;
      const resp = await fetch(searchUrl, { headers: HEADERS });

      if (!resp.ok) {
        // Fallback : suggestions depuis le catalogue
        const mots = query.toLowerCase().split(" ");
        const suggestions = Object.entries(BAREMES)
          .filter(([k]) => mots.some(m => k.includes(m) || m.includes(k.split("-")[0])))
          .slice(0, 5)
          .map(([k, p]) => `- **${k}** → ${URSSAF_BASE + p}`);

        return {
          content: [{
            type: "text",
            text: suggestions.length
              ? `Suggestions URSSAF pour "${query}" :\n\n${suggestions.join("\n")}`
              : `Aucune page URSSAF trouvée pour "${query}". Utilisez fetch_bareme_urssaf avec un nom de barème.`,
          }],
        };
      }

      const html = await resp.text();
      // Extraction des liens résultats
      const results = [];
      const linkPattern = /<a[^>]+href=["']([^"']*urssaf\.fr[^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi;
      let match;
      while ((match = linkPattern.exec(html)) !== null && results.length < 8) {
        const href  = match[1];
        const label = stripHtml(match[2]).trim();
        if (label.length < 5 || results.some(r => r.url === href)) continue;
        results.push({ titre: label, url: href });
      }

      if (!results.length) {
        return {
          content: [{
            type: "text",
            text: `Aucun résultat URSSAF pour "${query}". Essayez fetch_bareme_urssaf.`,
          }],
        };
      }

      const lines = results.map((r, i) => `${i + 1}. **${r.titre}**\n   🔗 ${r.url}`);
      return {
        content: [{
          type: "text",
          text: `**Résultats URSSAF pour "${query}" :**\n\n` + lines.join("\n\n"),
        }],
      };
    }
  );

  return server;
}

// ─────────────────────────────────────────────
// 5. SERVEUR EXPRESS + SSE
// ─────────────────────────────────────────────

const app = express();
app.use(express.json());
const transports = new Map();

app.get("/sse", async (req, res) => {
  const transport = new SSEServerTransport("/messages", res);
  const sessionId = transport.sessionId;
  transports.set(sessionId, transport);
  res.on("close", () => transports.delete(sessionId));
  await buildMcpServer().connect(transport);
  console.log(`Session ${sessionId} ouverte.`);
});

app.post("/messages", async (req, res) => {
  const transport = transports.get(req.query.sessionId);
  if (!transport) return res.status(404).json({ error: "Session introuvable." });
  await transport.handlePostMessage(req, res, req.body);
});

app.get("/health", (_req, res) => {
  res.json({ status: "ok", service: "urssaf-mcp", timestamp: new Date().toISOString() });
});

// ─────────────────────────────────────────────
// 6. DÉMARRAGE
// ─────────────────────────────────────────────

app.listen(PORT, () => {
  console.log(`✅ Serveur MCP URSSAF démarré sur le port ${PORT}`);
  console.log(`   SSE   → http://localhost:${PORT}/sse`);
  console.log(`   Santé → http://localhost:${PORT}/health`);
});
