// ============================================================
// Goal Live — administration : contenu de chaque page
// ============================================================

import {
  afficher, confirmer, dateHeure, effacerImage, enClair, envoyerImage, filtrerMatchs, html,
  informer, jourLocal, lire, matchsDu, nombre, nomLangue, nomPays, occuper, pourChamp, sb, serveur,
} from "./outils.js";

const $ = (zone, s) => zone.querySelector(s);
const surClic = (zone, s, f) => zone.querySelectorAll(s).forEach((b) => b.addEventListener("click", () => occuper(b, () => f(b))));

export async function nonLus() {
  const { count } = await sb.from("contact_messages").select("id", { count: "exact", head: true }).eq("lu", false);
  return count ?? 0;
}

// ============================================================
// TABLEAU DE BORD
// ============================================================

function barresJours(jours) {
  const L = 720, H = 190, bas = 160, haut = 16, pas = (L - 34) / jours.length;
  const max = Math.max(4, ...jours.map((j) => j.total));
  const y = (v) => bas - (v / max) * (bas - haut);
  const court = (d) => new Date(`${d}T12:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
  return html`<svg class="graphe" viewBox="0 0 ${L} ${H}" role="img" aria-label="Nouvelles installations par jour, 30 derniers jours">
    ${[0, max / 2, max].map((v) => html`<line x1="34" x2="${L}" y1="${y(v)}" y2="${y(v)}"/>
      <text x="28" y="${y(v) + 4}" text-anchor="end">${Number.isInteger(v) ? v : ""}</text>`)}
    ${jours.map((j, i) => {
      const x = 34 + i * pas, h = bas - y(j.total), l = pas - 4, r = Math.min(4, h);
      return html`<g class="zone" data-lecture="${court(j.jour)} : ${j.total} installation${j.total > 1 ? "s" : ""}">
        <rect class="fond" x="${x}" y="${haut}" width="${pas}" height="${bas - haut}"/>
        ${j.total > 0 && html`<path class="barre" d="M${x + 2} ${bas}v${-(h - r)}q0 ${-r} ${r} ${-r}h${l - 2 * r}q${r} 0 ${r} ${r}v${h - r}z"/>`}
        ${i % 7 === 1 && html`<text x="${i > 26 ? L : x + pas / 2}" y="${bas + 20}" text-anchor="${i > 26 ? "end" : "middle"}">${court(j.jour)}</text>`}</g>`;
    })}</svg>`;
}

function classement(titre, liste, nommer = (x) => x) {
  const total = liste.reduce((s, x) => s + x.total, 0);
  const tete = liste.slice(0, 7);
  const reste = total - tete.reduce((s, x) => s + x.total, 0);
  const rangs = [...tete.map((x) => [nommer(x.nom), x.total]), ...(reste ? [["Autres", reste]] : [])];
  return html`<section class="carte"><h2>${titre}</h2>
    ${rangs.length ? rangs.map(([n, t]) => html`<div class="rang"><div><span>${n}</span>
      <span><b>${nombre(t)}</b> <span class="discret">(${Math.round((t / total) * 100)} %)</span></span></div>
      <progress max="${total}" value="${t}" aria-label="${n}"></progress></div>`) : html`<p class="discret">Pas encore de données.</p>`}
  </section>`;
}

export async function tableau(zone) {
  const s = await lire(sb.rpc("statistiques_admin"));
  const chiffre = (nom, v, aide) => html`<div class="chiffre"><span class="discret">${nom}</span><b>${nombre(v)}</b><span class="discret">${aide}</span></div>`;
  afficher(zone, html`<div class="entete"><h1>Tableau de bord</h1><button id="maj">Actualiser</button></div>
    <div class="chiffres">
      ${chiffre("Installations", s.installations, "depuis le début")}
      ${chiffre("Actifs aujourd'hui", s.actifs_jour, "depuis minuit (UTC)")}
      ${chiffre("Actifs 7 jours", s.actifs_7j, "ont ouvert l'app")}
      ${chiffre("Actifs 30 jours", s.actifs_30j, "ont ouvert l'app")}
      ${chiffre("Inactifs", s.inactifs, "plus de 30 jours")}
      ${chiffre("Notifications", s.notifications, "téléphones joignables")}
    </div>
    <section class="carte"><h2>Nouvelles installations, 30 derniers jours</h2>
      ${barresJours(s.nouveaux)}
      <p class="lecture discret" aria-live="polite">Touchez une barre pour lire sa valeur.</p>
      <details><summary>Voir le tableau</summary><div class="defile"><table><tr><th>Jour</th><th>Installations</th></tr>
        ${[...s.nouveaux].reverse().map((j) => html`<tr><td>${new Date(`${j.jour}T12:00`).toLocaleDateString("fr-FR")}</td><td>${j.total}</td></tr>`)}
      </table></div></details></section>
    <div class="trois">${classement("Pays", s.pays, nomPays)}${classement("Langues", s.langues, nomLangue)}${classement("Versions", s.versions, (v) => (v === "??" ? "Inconnue" : v))}</div>`);
  zone.querySelectorAll(".zone").forEach((g) => ["pointerenter", "click"].forEach((e) =>
    g.addEventListener(e, () => { $(zone, ".lecture").textContent = g.dataset.lecture; })));
  surClic(zone, "#maj", () => tableau(zone));
}

// ============================================================
// PARTENAIRES
// ============================================================

const PAGES = { accueil: "Accueil", match: "Page d'un match" };

function etatPartenaire(p) {
  const n = Date.now();
  if (!p.actif) return ["Désactivé", "non"];
  if (Date.parse(p.date_debut) > n) return ["Programmé", ""];
  if (p.date_fin && Date.parse(p.date_fin) <= n) return ["Terminé", ""];
  return ["Affiché", "oui"];
}

export async function partenaires(zone) {
  const liste = await lire(sb.from("partenaires").select("*").order("cree_le", { ascending: false }));
  const recharger = () => partenaires(zone);
  afficher(zone, html`<div class="entete"><h1>Partenaires</h1><button class="principal" id="ajouter">Ajouter un partenaire</button></div>
    <section class="carte">${liste.length ? liste.map((p) => {
      const [etat, classe] = etatPartenaire(p);
      return html`<div class="ligne" data-id="${p.id}">
        ${p.image_url && html`<img class="vignette" src="${p.image_url}" alt="">`}
        <div class="corps"><b>${p.titre}</b> <span class="etat ${classe}">${etat}</span>
          <div>${p.texte}</div>
          <div class="discret">${p.pages.map((x) => PAGES[x]).join(" + ")} · du ${dateHeure(p.date_debut)}
            ${p.date_fin ? `au ${dateHeure(p.date_fin)}` : "(sans date de fin)"}</div></div>
        <div class="actions"><button data-a="basculer">${p.actif ? "Désactiver" : "Activer"}</button>
          <button data-a="modifier">Modifier</button><button class="danger" data-a="supprimer">Supprimer</button></div></div>`;
    }) : html`<p class="discret">Aucun partenaire. Sans partenaire, l'app affiche les publicités AdMob normales.</p>`}</section>
    <p class="discret">Un changement arrive dans l'app à sa prochaine ouverture (10 minutes au plus tôt après la précédente).</p>`);

  const de = (b) => liste.find((p) => p.id === b.closest(".ligne").dataset.id);
  surClic(zone, "#ajouter", () => formulairePartenaire(null, recharger));
  surClic(zone, "[data-a=modifier]", (b) => formulairePartenaire(de(b), recharger));
  surClic(zone, "[data-a=basculer]", async (b) => {
    await lire(sb.from("partenaires").update({ actif: !de(b).actif }).eq("id", de(b).id));
    await recharger();
  });
  surClic(zone, "[data-a=supprimer]", async (b) => {
    const p = de(b);
    if (!await confirmer(html`<h2>Supprimer « ${p.titre} » ?</h2><p>Cette action est définitive.</p>`, "Supprimer", true)) return;
    await lire(sb.from("partenaires").delete().eq("id", p.id));
    await effacerImage(p.image_url);
    await recharger();
  });
}

function formulairePartenaire(p, fini) {
  const d = document.createElement("dialog");
  afficher(d, html`<form><h2>${p ? "Modifier le partenaire" : "Nouveau partenaire"}</h2>
    <label class="champ">Titre<input name="titre" maxlength="60" required value="${p?.titre}"></label>
    <label class="champ">Texte<small>140 caractères au maximum</small><textarea name="texte" maxlength="140">${p?.texte}</textarea></label>
    <label class="champ">Image<small>JPG, PNG ou WebP ; carrée de préférence. ${p?.image_url && "Laissez vide pour garder l'image actuelle."}</small>
      <input type="file" name="image" accept="image/jpeg,image/png,image/webp"></label>
    <div class="deux">
      <label class="champ">Ouvre<select name="type"><option value="lien">Un site web</option>
        <option value="whatsapp" ${p?.lien_type === "whatsapp" && "selected"}>WhatsApp</option></select></label>
      <label class="champ"><span id="nomlien"></span><input name="lien" required value="${p?.lien}"></label>
      <label class="champ">Début<input type="datetime-local" name="debut" required value="${pourChamp(p?.date_debut ?? Date.now())}"></label>
      <label class="champ">Fin (facultative)<input type="datetime-local" name="fin" value="${pourChamp(p?.date_fin)}"></label></div>
    <b>Pages</b>${Object.entries(PAGES).map(([id, nom]) => html`<label class="case"><input type="checkbox" name="pages" value="${id}"
      ${(!p || p.pages.includes(id)) && "checked"}>${nom}</label>`)}
    <label class="case"><input type="checkbox" name="actif" ${(!p || p.actif) && "checked"}><b>Actif</b></label>
    <p class="erreur" role="alert" hidden></p>
    <div class="actions"><button type="button" id="annuler">Annuler</button><button class="principal">Enregistrer</button></div></form>`);
  document.body.append(d);
  const f = $(d, "form"), erreur = $(d, ".erreur");
  const type = () => {
    const w = f.type.value === "whatsapp";
    $(d, "#nomlien").textContent = w ? "Numéro WhatsApp (avec l'indicatif)" : "Adresse du site";
    f.lien.placeholder = w ? "+243 900 000 000" : "https://…";
  };
  type();
  f.type.addEventListener("change", type);
  $(d, "#annuler").addEventListener("click", () => d.close());
  d.addEventListener("close", () => d.remove());
  d.showModal();

  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    const bouton = $(f, "button.principal");
    erreur.hidden = true;
    bouton.disabled = true;
    let nouvelle = null;
    try {
      const pages = [...f.querySelectorAll("[name=pages]:checked")].map((c) => c.value);
      if (!pages.length) throw new Error("Choisissez au moins une page.");
      let lien = f.lien.value.trim();
      if (f.type.value === "whatsapp") {
        lien = lien.replace(/\D/g, "").replace(/^00/, "");
        if (!/^[1-9]\d{7,14}$/.test(lien)) throw new Error("Numéro invalide : commencez par l'indicatif du pays, par exemple +243…");
      } else {
        if (!/^https?:\/\//i.test(lien)) lien = `https://${lien}`;
        if (!URL.canParse(lien) || !lien.startsWith("https://")) throw new Error("L'adresse doit commencer par https://");
      }
      const debut = new Date(f.debut.value), fin = f.fin.value ? new Date(f.fin.value) : null;
      if (fin && fin <= debut) throw new Error("La date de fin doit être après la date de début.");
      if (f.image.files[0]) nouvelle = await envoyerImage(f.image.files[0], "partenaires");

      const ligne = {
        titre: f.titre.value.trim(), texte: f.texte.value.trim(), lien_type: f.type.value, lien, pages,
        date_debut: debut.toISOString(), date_fin: fin?.toISOString() ?? null, actif: f.actif.checked,
        modifie_le: new Date().toISOString(), ...(nouvelle ? { image_url: nouvelle } : {}),
      };
      await lire(p ? sb.from("partenaires").update(ligne).eq("id", p.id) : sb.from("partenaires").insert(ligne));
      if (nouvelle && p) await effacerImage(p.image_url);
      d.close();
      informer("Partenaire enregistré.");
      await fini();
    } catch (x) {
      if (nouvelle) await effacerImage(nouvelle);
      erreur.textContent = enClair(x);
      erreur.hidden = false;
      bouton.disabled = false;
    }
  });
}

// ============================================================
// PUBLICITÉS
// ============================================================

const FORMATS = [
  ["banniere_accueil", "Bannière des onglets", "En bas de l'accueil et des autres onglets."],
  ["banniere_match", "Bannière d'un match", "En bas de la page d'un match (sans partenaire)."],
  ["native", "Annonces dans les listes", "Matchs, compétitions et actualités.", "Une toutes les … cartes", 4, 50],
  ["interstitiel", "Plein écran", "Au retour d'un match.", "Au plus une toutes les … minutes", 1, 120],
  ["ouverture", "À l'ouverture de l'app", "Au retour après une longue absence.", "Après … heures d'absence", 1, 72],
  ["recompense", "Vidéo avec récompense", "« 6 h sans pub plein écran », dans les Réglages de l'app."],
];

export async function publicites(zone) {
  const lignes = Object.fromEntries((await lire(sb.from("reglages_pubs").select("*"))).map((l) => [l.format, l]));
  afficher(zone, html`<h1>Publicités AdMob</h1><form class="carte">
    ${FORMATS.map(([id, nom, aide, unite, min, max]) => html`<div class="reglage"><div><b>${nom}</b><div class="discret">${aide}</div></div>
      ${unite ? html`<label class="discret">${unite}<input type="number" name="f_${id}" min="${min}" max="${max}" step="1" required value="${lignes[id].frequence}"></label>` : html`<span></span>`}
      <label class="case"><input type="checkbox" name="a_${id}" ${lignes[id].actif && "checked"}>Active</label></div>`)}
    <div class="actions"><button class="principal">Enregistrer</button></div></form>
    <p class="discret">Attention : des publicités plein écran trop fréquentes font fuir les utilisateurs et peuvent être sanctionnées par AdMob. Réglages conseillés : 6 cartes, 3 minutes, 4 heures.</p>`);
  const f = $(zone, "form");
  f.addEventListener("submit", (e) => {
    e.preventDefault();
    occuper($(f, "button"), async () => {
      await lire(sb.from("reglages_pubs").upsert(FORMATS.map(([id, , , unite]) => ({
        format: id, actif: f[`a_${id}`].checked, frequence: unite ? Number(f[`f_${id}`].value) : null,
        modifie_le: new Date().toISOString(),
      }))));
      informer("Réglages enregistrés. L'app les lira à sa prochaine ouverture.");
    });
  });
}

// ============================================================
// RECHERCHE D'UN MATCH (page « à la une » et page d'envoi)
// ============================================================

function rechercheMatch(zone, bouton, choisir) {
  afficher(zone, html`<div class="deux"><label class="champ">Date<input type="date" id="jour" value="${jourLocal()}"></label>
    <label class="champ">Équipe ou compétition<input type="search" id="mots" placeholder="Ex. Real Madrid"></label></div><div id="resultats"></div>`);
  const resultats = $(zone, "#resultats");
  let tour = 0;
  const chercher = async () => {
    const moi = ++tour;
    const jour = $(zone, "#jour").value;
    if (!jour) return;
    if (!resultats.children.length) afficher(resultats, html`<p class="discret">Recherche…</p>`);
    try {
      const tous = await matchsDu(jour);
      if (moi !== tour) return;
      const liste = filtrerMatchs(tous, $(zone, "#mots").value);
      afficher(resultats, html`${liste.slice(0, 30).map((f) => html`<div class="ligne"><div class="corps">
          <img class="logo" src="${f.teams.home.logo}" alt=""> <b>${f.teams.home.name} – ${f.teams.away.name}</b> <img class="logo" src="${f.teams.away.logo}" alt="">
          <div class="discret">${f.league.name} (${f.league.country}) · ${dateHeure(f.fixture.date)}</div></div>
          <button type="button" data-id="${f.fixture.id}">${bouton}</button></div>`)}
        ${!liste.length && html`<p class="discret">Aucun match trouvé à cette date.</p>`}
        ${liste.length > 30 && html`<p class="discret">${liste.length} matchs trouvés : précisez la recherche.</p>`}`);
      surClic(resultats, "button", (b) => choisir(liste.find((f) => String(f.fixture.id) === b.dataset.id)));
    } catch (e) {
      if (moi === tour) afficher(resultats, html`<p class="erreur">${enClair(e)}</p>`);
    }
  };
  let attente;
  $(zone, "#mots").addEventListener("input", () => { clearTimeout(attente); attente = setTimeout(chercher, 250); });
  $(zone, "#mots").addEventListener("keydown", (e) => { if (e.key === "Enter") e.preventDefault(); });
  $(zone, "#jour").addEventListener("change", chercher);
  chercher();
}

// ============================================================
// MATCHS À LA UNE
// ============================================================

export async function matchs(zone) {
  const liste = await lire(sb.from("matchs_mis_en_avant").select("*").order("ordre").order("date_match"));
  afficher(zone, html`<h1>Matchs à la une</h1>
    <section class="carte"><h2>En haut de l'accueil</h2>
      ${liste.length ? liste.map((m) => {
        const visible = Date.parse(m.visible_jusqu_a) > Date.now();
        return html`<div class="ligne" data-id="${m.match_id}"><div class="corps"><b>${m.equipe_dom} – ${m.equipe_ext}</b>
          <span class="etat ${visible && "oui"}">${visible ? "Affiché" : "Terminé"}</span>
          <div class="discret">${m.competition} · ${dateHeure(m.date_match)} · affiché jusqu'au ${dateHeure(m.visible_jusqu_a)}</div></div>
          <button class="danger" data-a="retirer">Retirer</button></div>`;
      }) : html`<p class="discret">Aucun match mis en avant.</p>`}</section>
    <section class="carte"><h2>Chercher un match</h2><div id="recherche"></div></section>`);
  surClic(zone, "[data-a=retirer]", async (b) => {
    await lire(sb.from("matchs_mis_en_avant").delete().eq("match_id", b.closest(".ligne").dataset.id));
    await matchs(zone);
  });
  rechercheMatch($(zone, "#recherche"), "Mettre à la une", async (f) => {
    // Affiché jusqu'à 6 h après le coup d'envoi (24 h si le match est déjà joué).
    const debut = Date.parse(f.fixture.date);
    const fin = Math.max(debut + 6 * 3600e3, debut < Date.now() - 3 * 3600e3 ? Date.now() + 24 * 3600e3 : 0);
    await lire(sb.from("matchs_mis_en_avant").upsert({
      match_id: f.fixture.id, equipe_dom: f.teams.home.name, equipe_ext: f.teams.away.name,
      logo_dom: f.teams.home.logo, logo_ext: f.teams.away.logo, competition: f.league.name,
      date_match: f.fixture.date, visible_jusqu_a: new Date(fin).toISOString(), ordre: liste.length,
    }));
    informer("Match mis à la une.");
    await matchs(zone);
  });
}

// ============================================================
// MESSAGES REÇUS
// ============================================================

export async function messages(zone, limite = 50) {
  const liste = await lire(sb.from("contact_messages").select("*").order("created_at", { ascending: false }).limit(limite));
  const recharger = () => messages(zone, limite);
  afficher(zone, html`<h1>Messages reçus</h1><section class="carte">${liste.length ? liste.map((m) => html`<div class="ligne" data-id="${m.id}">
      <div class="corps"><b>${m.name}</b> ${!m.lu && html`<span class="etat oui">Nouveau</span>`}
        <div class="discret">${m.email} · ${dateHeure(m.created_at)}</div><p class="message">${m.message}</p></div>
      <div class="actions"><a class="bouton" href="mailto:${encodeURIComponent(m.email)}?subject=${encodeURIComponent("Goal Live : réponse à votre message")}">Répondre</a>
        <button data-a="lu">${m.lu ? "Marquer non lu" : "Marquer lu"}</button><button class="danger" data-a="supprimer">Supprimer</button></div></div>`)
    : html`<p class="discret">Aucun message pour le moment.</p>`}</section>
    ${liste.length === limite && html`<button id="plus">Voir plus</button>`}`);
  const de = (b) => liste.find((m) => m.id === b.closest(".ligne").dataset.id);
  surClic(zone, "#plus", () => messages(zone, limite + 50));
  surClic(zone, "[data-a=lu]", async (b) => {
    await lire(sb.from("contact_messages").update({ lu: !de(b).lu }).eq("id", de(b).id));
    await recharger();
  });
  surClic(zone, "[data-a=supprimer]", async (b) => {
    if (!await confirmer(html`<h2>Supprimer le message de ${de(b).name} ?</h2><p>Cette action est définitive.</p>`, "Supprimer", true)) return;
    await lire(sb.from("contact_messages").delete().eq("id", de(b).id));
    await recharger();
  });
}

// ============================================================
// ENVOYER UN MESSAGE
// ============================================================

const cibleEnClair = (c) => ({
  tous: "Tout le monde", inactifs: `Inactifs depuis ${c.valeur} jours`,
  pays: `Pays : ${nomPays(c.valeur)}`, langue: `Langue : ${nomLangue(c.valeur)}`,
})[c.type];

const apercu = (m) => html`<div class="apercu"><div class="haut"><img src="assets/goal-live-logo.png" alt="">Goal Live · maintenant</div>
  <b>${m.titre || "Titre"}</b><div class="message">${m.texte || "Texte du message"}</div>
  ${m.image && html`<img src="${m.image}" alt="">`}</div>`;

export async function envoyer(zone) {
  const [etat, stats] = await Promise.all([serveur("etat"), lire(sb.rpc("statistiques_admin"))]);
  const pays = stats.pays.filter((x) => x.nom !== "??"), langues = stats.langues.filter((x) => x.nom !== "??");
  let match = null, image = null;

  afficher(zone, html`<h1>Envoyer un message</h1>
    ${!etat.firebase && html`<p class="erreur">Les notifications ne sont pas encore prêtes : il faut terminer la configuration de Firebase (voir <a href="#reglages">Réglages</a>).</p>`}
    <p class="avis">Il reste <b>${etat.restants}</b> envoi${etat.restants > 1 ? "s" : ""} sur 2 aujourd'hui (remise à zéro à minuit UTC).</p>
    <form class="carte">
      <label class="champ">Titre<input name="titre" maxlength="80" required></label>
      <label class="champ">Texte<small>300 caractères au maximum</small><textarea name="texte" maxlength="300" required></textarea></label>
      <label class="champ">Image (facultative)<input type="file" name="image" accept="image/jpeg,image/png,image/webp"></label>
      <b>Lien vers un match (facultatif)</b><p id="match"></p><details><summary>Chercher un match</summary><div id="recherche"></div></details><br>
      <div class="deux"><label class="champ">Destinataires<select name="type"><option value="tous">Tout le monde</option>
        <option value="inactifs">Les inactifs depuis…</option><option value="pays">Un pays</option><option value="langue">Une langue</option></select></label>
        <label class="champ" id="valeur" hidden></label></div>
      <b>Aperçu</b><div id="apercu"></div>
      <div class="actions"><button class="principal" ${(!etat.firebase || !etat.restants) && "disabled"}>Vérifier et envoyer</button></div></form>
    <section class="carte"><h2>Historique</h2><div id="historique"></div></section>`);

  const f = $(zone, "form");
  const contenu = () => ({ titre: f.titre.value.trim(), texte: f.texte.value.trim(), image });
  const rafraichir = () => afficher($(zone, "#apercu"), apercu(contenu()));
  const montrerMatch = () => {
    afficher($(zone, "#match"), match ? html`${match.nom} <button type="button">Retirer</button>` : html`<span class="discret">Aucun</span>`);
    surClic($(zone, "#match"), "button", () => { match = null; montrerMatch(); });
  };
  rafraichir();
  montrerMatch();
  f.addEventListener("input", rafraichir);
  f.image.addEventListener("change", () => {
    if (image) URL.revokeObjectURL(image);
    image = f.image.files[0] ? URL.createObjectURL(f.image.files[0]) : null;
    rafraichir();
  });
  const details = $(zone, "details");
  details.addEventListener("toggle", () => {
    if (details.open && !$(zone, "#jour")) {
      rechercheMatch($(zone, "#recherche"), "Choisir", (x) => {
        match = { id: x.fixture.id, nom: `${x.teams.home.name} – ${x.teams.away.name}` };
        details.open = false;
        montrerMatch();
      });
    }
  });
  f.type.addEventListener("change", () => {
    const v = $(zone, "#valeur"), t = f.type.value;
    v.hidden = t === "tous";
    const choix = (l, nommer) => html`<select name="valeur" required>${l.map((x) => html`<option value="${x.nom}">${nommer(x.nom)}</option>`)}</select>`;
    afficher(v, t === "inactifs" ? html`Nombre de jours<input type="number" name="valeur" min="1" max="365" value="7" required>`
      : t === "pays" ? html`Pays${choix(pays, nomPays)}` : t === "langue" ? html`Langue${choix(langues, nomLangue)}` : "");
  });

  f.addEventListener("submit", (e) => {
    e.preventDefault();
    occuper($(f, "button.principal"), async () => {
      const t = f.type.value;
      const cible = t === "tous" ? { type: t } : { type: t, valeur: t === "inactifs" ? Number(f.valeur.value) : f.valeur.value };
      const { vises } = await serveur("compter", { cible });
      if (!vises) throw new Error("Aucun téléphone ne correspond à ces destinataires.");
      const ok = await confirmer(html`<h2>Envoyer ce message ?</h2>${apercu(contenu())}<br>
        <p><b>${cibleEnClair(cible)}</b> : ${nombre(vises)} téléphone${vises > 1 ? "s" : ""}.
        ${match && html`<br>Ouvre le match ${match.nom}.`}</p><p class="discret">Un message envoyé ne peut pas être annulé.</p>`, "Envoyer maintenant");
      if (!ok) return;
      const fichier = f.image.files[0];
      const adresse = fichier ? await envoyerImage(fichier, "messages") : null;
      await serveur("envoyer", { titre: f.titre.value, texte: f.texte.value, image_url: adresse, match_id: match?.id ?? null, cible });
      informer("Envoi commencé. L'historique se met à jour tout seul.");
      await envoyer(zone);
    });
  });
  await historique($(zone, "#historique"));
}

async function historique(zone) {
  const liste = await lire(sb.from("notifications_envoyees").select("*").order("cree_le", { ascending: false }).limit(50));
  const noms = { en_cours: ["Envoi en cours", ""], termine: ["Envoyé", "oui"], echec: ["Échec (non décompté)", "non"] };
  afficher(zone, liste.length ? html`${liste.map((n) => html`<div class="ligne"><div class="corps"><b>${n.titre}</b>
      <span class="etat ${noms[n.statut][1]}">${noms[n.statut][0]}</span><div>${n.texte}</div>
      <div class="discret">${dateHeure(n.cree_le)} · ${cibleEnClair(n.cible)}</div>${n.erreur && html`<div class="discret">Détail : ${n.erreur}</div>`}</div>
      <div><b>${nombre(n.touches)}</b> / ${nombre(n.vises)} <span class="discret">téléphones touchés</span></div></div>`)}`
    : html`<p class="discret">Aucun message envoyé.</p>`);
  // Suivi pendant 5 minutes au plus, et seulement si la page est affichée.
  const recent = liste.some((n) => n.statut === "en_cours" && Date.now() - Date.parse(n.cree_le) < 300e3);
  if (recent) setTimeout(() => { if (zone.isConnected) historique(zone).catch(() => {}); }, 3000);
}

// ============================================================
// RÉGLAGES
// ============================================================

const PAQUET = "com.nsanza.goallive.goal_live";

/** google-services.json → identifiants publics utiles à l'app. */
export function lireGoogleServices(texte) {
  let j;
  try { j = JSON.parse(texte); } catch { throw new Error("Ce fichier n'est pas un fichier JSON valide."); }
  if (j.private_key) throw new Error("Attention : c'est la clé SECRÈTE du compte de service. Elle ne va pas ici, mais dans les secrets Supabase. Choisissez google-services.json.");
  const client = j.client?.find((c) => c.client_info?.android_client_info?.package_name === PAQUET);
  if (!client) throw new Error(`Ce fichier n'est pas celui de Goal Live (nom de l'application attendu : ${PAQUET}).`);
  const v = {
    apiKey: client.api_key?.[0]?.current_key, appId: client.client_info.mobilesdk_app_id,
    messagingSenderId: j.project_info?.project_number, projectId: j.project_info?.project_id,
  };
  if (Object.values(v).some((x) => typeof x !== "string" || !x)) throw new Error("Fichier incomplet : téléchargez-le de nouveau depuis Firebase.");
  return v;
}

export const champsMotDePasse = () => html`<label class="champ">Nouveau mot de passe<small>12 caractères au minimum</small>
    <input type="password" name="m1" minlength="12" autocomplete="new-password" required></label>
  <label class="champ">Répétez le mot de passe<input type="password" name="m2" autocomplete="new-password" required></label>`;

export function brancherMotDePasse(f, fini) {
  f.addEventListener("submit", (e) => {
    e.preventDefault();
    occuper($(f, "button.principal"), async () => {
      if (f.m1.value !== f.m2.value) throw new Error("Les deux mots de passe sont différents.");
      await lire(sb.auth.updateUser({ password: f.m1.value }));
      f.reset();
      informer("Mot de passe changé.");
      fini?.();
    });
  });
}

export async function reglages(zone) {
  const [etat, config] = await Promise.all([
    serveur("etat"), lire(sb.from("config_app").select("valeur").eq("cle", "firebase").maybeSingle()),
  ]);
  const fait = (ok) => html`<span class="etat ${ok ? "oui" : "non"}">${ok ? "Fait" : "À faire"}</span>`;
  afficher(zone, html`<h1>Réglages</h1>
    <section class="carte"><h2>Notifications (Firebase)</h2>
      <div class="ligne"><div class="corps"><b>1. Fichier google-services.json</b> ${fait(config)}
        <div class="discret">${config ? `Projet : ${config.valeur.projectId}` : "Firebase → Paramètres du projet → Général → Vos applications."}</div></div>
        <label class="champ">Choisir le fichier<input type="file" id="gs" accept=".json,application/json"></label></div>
      <div class="ligne"><div class="corps"><b>2. Clé secrète du serveur</b> ${fait(etat.firebase)}
        <div class="discret">Elle se met uniquement dans Supabase → Edge Functions → Secrets, sous le nom FIREBASE_SERVICE_ACCOUNT. Jamais dans ce site.</div></div></div></section>
    <section class="carte"><h2>Changer mon mot de passe</h2><form>${champsMotDePasse()}<button class="principal">Changer</button></form></section>`);
  brancherMotDePasse($(zone, "form"));
  $(zone, "#gs").addEventListener("change", (e) => occuper(e.target, async () => {
    const fichier = e.target.files[0];
    if (!fichier) return;
    const valeur = lireGoogleServices(await fichier.text());
    await lire(sb.from("config_app").upsert({ cle: "firebase", valeur, modifie_le: new Date().toISOString() }));
    informer("Identifiants Firebase enregistrés.");
    await reglages(zone);
  }));
}
