// ============================================================
// Goal Live — administration : connexion, menu, navigation
// ============================================================

import { afficher, enClair, html, informer, lire, occuper, sb } from "./outils.js";
import * as pages from "./pages.js";

const app = document.getElementById("app");

const MENU = [
  ["tableau", "Tableau de bord", "📊"],
  ["partenaires", "Partenaires", "🤝"],
  ["publicites", "Publicités", "📢"],
  ["matchs", "Matchs à la une", "⚽"],
  ["messages", "Messages reçus", "✉️"],
  ["envoyer", "Envoyer un message", "🔔"],
  ["reglages", "Réglages", "⚙️"],
];

function changerTheme() {
  const sombre = document.documentElement.dataset.theme
    ? document.documentElement.dataset.theme === "dark"
    : matchMedia("(prefers-color-scheme: dark)").matches;
  const t = sombre ? "light" : "dark";
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem("theme", t); } catch { /* sans importance */ }
}

// ---------- Connexion ----------

function ecranConnexion(erreur = "") {
  afficher(app, html`<div class="connexion"><form class="carte">
    <img src="assets/goal-live-logo.png" alt="">
    <h1>Administration Goal Live</h1>
    ${erreur && html`<p class="erreur" role="alert">${erreur}</p>`}
    <label class="champ">E-mail<input type="email" name="email" autocomplete="username" required></label>
    <label class="champ">Mot de passe<input type="password" name="mdp" autocomplete="current-password" required></label>
    <button class="principal">Se connecter</button>
    <button type="button" id="oubli">Mot de passe oublié</button>
  </form></div>`);
  const f = app.querySelector("form");
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    const b = f.querySelector("button");
    b.disabled = true;
    const { error } = await sb.auth.signInWithPassword({ email: f.email.value.trim(), password: f.mdp.value });
    if (error) return ecranConnexion(enClair(error));
    ouvrir();
  });
  app.querySelector("#oubli").addEventListener("click", (e) => occuper(e.target, async () => {
    if (!f.email.reportValidity()) return;
    await lire(sb.auth.resetPasswordForEmail(f.email.value.trim(), { redirectTo: location.origin + location.pathname }));
    informer("Si ce compte existe, un e-mail vient d'être envoyé.");
  }));
}

function ecranNouveauMotDePasse() {
  afficher(app, html`<div class="connexion"><form class="carte">
    <h1>Nouveau mot de passe</h1>${pages.champsMotDePasse()}
    <button class="principal">Enregistrer</button></form></div>`);
  pages.brancherMotDePasse(app.querySelector("form"), ouvrir);
}

// ---------- Navigation ----------

let numero = 0;

async function montrerPage() {
  const nom = MENU.some(([id]) => id === location.hash.slice(1)) ? location.hash.slice(1) : "tableau";
  const cadre = app.querySelector("main");
  if (!cadre) return;
  app.querySelectorAll(".menu a").forEach((a) => {
    if (a.hash === `#${nom}`) { a.setAttribute("aria-current", "page"); a.scrollIntoView({ block: "nearest", inline: "nearest" }); }
    else a.removeAttribute("aria-current");
  });
  const moi = ++numero;
  // Chaque page a son propre conteneur : une réponse lente d'une page
  // quittée ne s'affiche jamais par-dessus la nouvelle.
  const zone = document.createElement("div");
  cadre.replaceChildren(zone);
  afficher(zone, html`<p class="attente">Chargement…</p>`);
  try {
    await pages[nom](zone);
  } catch (e) {
    if (moi !== numero) return;
    afficher(zone, html`<p class="erreur" role="alert">${enClair(e)}</p><button>Réessayer</button>`);
    zone.querySelector("button").addEventListener("click", montrerPage);
  }
  pages.nonLus().then((n) => {
    const p = app.querySelector("#nonlus");
    if (p) { p.hidden = !n; p.textContent = n; }
  }).catch(() => {});
}

async function ouvrir() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return ecranConnexion();

  // Contrôle d'accès : la base décide (et protège aussi chaque donnée).
  const { data: admin, error } = await sb.rpc("est_super_admin");
  if (error) return ecranConnexion(enClair(error));
  if (admin !== true) {
    await sb.auth.signOut();
    return ecranConnexion("Ce compte n'est pas autorisé.");
  }

  afficher(app, html`<div class="cadre">
    <nav class="menu" aria-label="Menu principal">
      <div class="marque"><img src="assets/goal-live-logo.png" alt=""><span>Goal Live</span></div>
      ${MENU.map(([id, nom, icone]) => html`<a href="#${id}"><span aria-hidden="true">${icone}</span>${nom}
        ${id === "messages" && html`<span class="pastille" id="nonlus" hidden></span>`}</a>`)}
      <div class="pied"><button id="theme">Clair / sombre</button><button id="sortir">Déconnexion</button></div>
    </nav><main></main></div>`);
  app.querySelector("#theme").addEventListener("click", changerTheme);
  app.querySelector("#sortir").addEventListener("click", async () => {
    await sb.auth.signOut();
    ecranConnexion();
  });
  montrerPage();
}

window.addEventListener("hashchange", montrerPage);

let recuperation = false;
sb.auth.onAuthStateChange((evenement) => {
  if (evenement === "PASSWORD_RECOVERY") {
    recuperation = true;
    setTimeout(ecranNouveauMotDePasse);
  }
  if (evenement === "SIGNED_OUT" && app.querySelector("main")) setTimeout(ecranConnexion);
});
sb.auth.getSession().then(() => setTimeout(() => { if (!recuperation) ouvrir(); }, 50));
