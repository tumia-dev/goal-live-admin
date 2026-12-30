// ============================================================
// Outils communs : Supabase, affichage sûr, dates, images
// ============================================================

export const URL_SUPABASE = "https://hpbgpmgceyajpskovllh.supabase.co";
// Clé PUBLIQUE (publishable) : elle ne donne aucun droit par elle-même.
const CLE_PUBLIQUE = "sb_publishable_DNp8u2YGfDf2a3ZIIDLcmw_cvBhmHCk";

export const sb = window.supabase.createClient(URL_SUPABASE, CLE_PUBLIQUE);

/** HTML dont toutes les valeurs insérées sont échappées. */
class Brut {
  constructor(t) { this.t = t; }
  toString() { return this.t; }
}
const echapper = (v) => {
  if (v instanceof Brut) return v.t;
  if (Array.isArray(v)) return v.map(echapper).join("");
  if (v === null || v === undefined || v === false) return "";
  return String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
};
export const html = (textes, ...valeurs) =>
  new Brut(textes.reduce((r, t, i) => r + echapper(valeurs[i - 1]) + t));

export const afficher = (noeud, contenu) => {
  noeud.innerHTML = echapper(contenu);
  // Image introuvable : cachée (la CSP interdit onerror="…").
  noeud.querySelectorAll("img").forEach((i) => i.addEventListener("error", () => { i.hidden = true; }));
  return noeud;
};

let minuterie;
export function informer(texte) {
  afficher(document.getElementById("info"), html`<p>${texte}</p>`);
  clearTimeout(minuterie);
  minuterie = setTimeout(() => afficher(document.getElementById("info"), ""), 5000);
}

export function enClair(e) {
  const m = String(e?.message ?? e);
  if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return "Pas de connexion internet. Réessayez.";
  if (/Invalid login credentials/i.test(m)) return "E-mail ou mot de passe incorrect.";
  if (/Email not confirmed/i.test(m)) return "Cette adresse e-mail n'est pas encore confirmée.";
  if (/rate limit/i.test(m)) return "Trop d'essais. Patientez quelques minutes.";
  if (/should be different/i.test(m)) return "Choisissez un mot de passe différent de l'ancien.";
  if (/weak|at least \d+ char/i.test(m)) return "Mot de passe trop faible.";
  if (/JWT|session/i.test(m)) return "Votre connexion a expiré. Reconnectez-vous.";
  if (/exceeded the maximum allowed size/i.test(m)) return "Image trop lourde (2 Mo au maximum).";
  return m;
}

/** Résultat Supabase : données, ou erreur levée. */
export async function lire(requete) {
  const { data, error } = await requete;
  if (error) throw error;
  return data;
}

/** Appel de l'Edge Function « notifications » (routes administrateur). */
export async function serveur(route, corps = {}) {
  const { data: { session } } = await sb.auth.getSession();
  const r = await fetch(`${URL_SUPABASE}/functions/v1/notifications/admin/${route}`, {
    method: "POST",
    headers: {
      apikey: CLE_PUBLIQUE,
      Authorization: `Bearer ${session?.access_token ?? ""}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(corps),
  });
  const json = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(json.erreur ?? `Erreur du serveur (${r.status}).`);
  return json;
}

const matchsParJour = new Map();
/** Matchs d'une date (AAAA-MM-JJ), lus sur le serveur Goal Live. */
export async function matchsDu(jour) {
  if (matchsParJour.has(jour)) return matchsParJour.get(jour);
  const r = await fetch(`${URL_SUPABASE}/functions/v1/api/football/fixtures?date=${jour}`, {
    headers: { apikey: CLE_PUBLIQUE },
  });
  const json = await r.json();
  const erreurs = Object.values(json.errors ?? {});
  if (!json.response?.length && erreurs.length) {
    throw new Error("Les matchs de cette date ne sont pas disponibles avec l'abonnement API-Football actuel.");
  }
  matchsParJour.set(jour, json.response);
  return json.response;
}

const sansAccent = (t) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
export function filtrerMatchs(liste, texte) {
  const mots = sansAccent(texte).split(/\s+/).filter(Boolean);
  return liste.filter((f) => {
    const t = sansAccent(`${f.teams.home.name} ${f.teams.away.name} ${f.league.name} ${f.league.country}`);
    return mots.every((m) => t.includes(m));
  });
}

export const nombre = (n) => Number(n ?? 0).toLocaleString("fr-FR");
export const dateHeure = (d) => new Date(d).toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" });
/** Valeur d'un champ datetime-local, à l'heure de l'ordinateur. */
export const pourChamp = (d) => {
  if (!d) return "";
  const x = new Date(d);
  return new Date(x - x.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
export const jourLocal = (decalage = 0) => pourChamp(Date.now() + decalage * 86400000).slice(0, 10);

const regions = new Intl.DisplayNames(["fr"], { type: "region" });
const langues = new Intl.DisplayNames(["fr"], { type: "language" });
export const nomPays = (c) => { try { return c === "??" ? "Inconnu" : regions.of(c); } catch { return c; } };
export const nomLangue = (c) => { try { return c === "??" ? "Inconnue" : langues.of(c); } catch { return c; } };

/** Réduit une image (connexion lente) puis l'envoie. Renvoie son adresse. */
export async function envoyerImage(fichier, dossier) {
  let image;
  try {
    image = await createImageBitmap(fichier);
  } catch {
    throw new Error("Ce fichier n'est pas une image lisible (JPG, PNG ou WebP).");
  }
  const echelle = Math.min(1, 800 / Math.max(image.width, image.height));
  const toile = document.createElement("canvas");
  toile.width = Math.round(image.width * echelle);
  toile.height = Math.round(image.height * echelle);
  const ctx = toile.getContext("2d");
  ctx.fillStyle = "#fff"; // fond des images transparentes
  ctx.fillRect(0, 0, toile.width, toile.height);
  ctx.drawImage(image, 0, 0, toile.width, toile.height);
  const blob = await new Promise((ok) => toile.toBlob(ok, "image/jpeg", 0.85));
  const chemin = `${dossier}/${crypto.randomUUID()}.jpg`;
  await lire(sb.storage.from("images").upload(chemin, blob, { contentType: "image/jpeg", cacheControl: "31536000" }));
  return sb.storage.from("images").getPublicUrl(chemin).data.publicUrl;
}

/** Efface une image envoyée depuis ce site (sans gêner en cas d'échec). */
export async function effacerImage(adresse) {
  const chemin = adresse?.split("/storage/v1/object/public/images/")[1];
  if (chemin) await sb.storage.from("images").remove([decodeURIComponent(chemin)]).catch(() => {});
}

/** Fenêtre de confirmation. Renvoie true si l'action est confirmée. */
export function confirmer(contenu, bouton, danger = false) {
  return new Promise((ok) => {
    const d = document.createElement("dialog");
    afficher(d, html`${contenu}<div class="actions"><button value="non">Annuler</button>
      <button value="oui" class="${danger ? "danger" : "principal"}">${bouton}</button></div>`);
    document.body.append(d);
    d.querySelectorAll(".actions button").forEach((b) => b.addEventListener("click", () => d.close(b.value)));
    d.addEventListener("close", () => { ok(d.returnValue === "oui"); d.remove(); });
    d.showModal();
  });
}

/** Bouton occupé pendant une action ; l'erreur est montrée en clair. */
export async function occuper(bouton, action) {
  bouton.disabled = true;
  try {
    return await action();
  } catch (e) {
    informer(enClair(e));
  } finally {
    bouton.disabled = false;
  }
}
