// Thème choisi (clair / sombre), appliqué avant l'affichage.
try {
  const t = localStorage.getItem("theme");
  if (t) document.documentElement.dataset.theme = t;
} catch { /* stockage bloqué : thème du système */ }
