const lienOutil = (page, outil) => `#/${page.id}/${outil.id}`;

// Va vers un lien interne, même si c'est déjà l'adresse courante (pour remontrer l'outil).
function allerA(lien) {
  if (location.hash === lien) window.dispatchEvent(new HashChangeEvent("hashchange"));
  else location.hash = lien;
}

// Adresses : #/ (accueil), #/page, #/page/outil.
class Routeur {
  constructor(vues, avantNavigation) {
    this.vues = vues;
    this.avantNavigation = avantNavigation;
    this.route = "";
    window.addEventListener("hashchange", () => this.afficher());
  }

  afficher() {
    const [pageId = "", outilId, panneau] = location.hash.replace(/^#\/?/, "").split("/");
    const routeCalcul = outilId && `${pageId}/${outilId}`;
    const route = this.vues.has(routeCalcul) ? routeCalcul : this.vues.has(pageId) ? pageId : "";
    if (route !== this.route || panneau) this.avantNavigation(this.route, route, panneau);
    this.route = route;
    const vue = this.vues.get(route);
    for (const element of this.vues.values()) element.hidden = element !== vue;
    const calcul = vue.classList.contains("outil");
    document.body.classList.toggle("vue-calcul", calcul);
    if (vue.dataset.matiere) document.body.dataset.matiere = vue.dataset.matiere;
    else delete document.body.dataset.matiere;
    for (const lien of document.querySelectorAll("[data-lien-page]")) {
      if (lien.dataset.lienPage === pageId || lien.dataset.lienPage === vue.dataset.navigation) lien.setAttribute("aria-current", "page");
      else lien.removeAttribute("aria-current");
    }
    document.title = route ? `${vue.querySelector("h1").textContent} – BTSa ANABIOTEC` : "BTSa ANABIOTEC";
    window.scrollTo(0, 0);
    if (calcul) vue.focus({ preventScroll: true });
  }
}

class MenuDeroulant {
  constructor(bouton, panneau) {
    this.bouton = bouton;
    this.panneau = panneau;
    bouton.addEventListener("click", () => this.basculer(bouton.getAttribute("aria-expanded") !== "true"));
    panneau.addEventListener("click", (e) => {
      if (e.target.closest("a")) this.basculer(false);
    });
    document.addEventListener("click", (e) => {
      if (!bouton.contains(e.target) && !panneau.contains(e.target)) this.basculer(false);
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !panneau.hidden) {
        this.basculer(false);
        bouton.focus();
      }
    });
  }

  basculer(ouvert) {
    this.bouton.setAttribute("aria-expanded", String(ouvert));
    this.panneau.hidden = !ouvert;
  }
}

// Recherche d'un calcul dans tout le site.
class Recherche {
  static MAX_RESULTATS = 8;

  constructor(champ, liste, pages) {
    this.index = pages.flatMap((page) =>
      page.outils.map((outil) => ({
        titre: outil.titre,
        page: page.titre,
        lien: lienOutil(page, outil),
        motsTitre: mots(outil.titre),
        motsTexte: mots(`${outil.titre} ${outil.motsCles} ${page.titre}`),
      })),
    );
    new ListeSuggestions(champ, liste, {
      chercher: (texte) => this.#chercher(texte),
      rendre: (resultat) => [creer("span", { classe: "option-titre", texte: resultat.titre }), creer("span", { classe: "option-page", texte: resultat.page })],
      choisir: (resultat) => {
        champ.value = "";
        allerA(resultat.lien);
      },
      messageVide: "Aucun calcul ne correspond. Essayez « biais », « LQ » ou « type B ».",
    });
  }

  #chercher(texte) {
    const termes = mots(texte);
    return this.index
      .filter((entree) => termes.every((terme) => commenceUnMot(entree.motsTexte, terme)))
      .sort((a, b) => this.#pertinence(b, termes) - this.#pertinence(a, termes))
      .slice(0, Recherche.MAX_RESULTATS);
  }

  #pertinence(entree, termes) {
    return termes.filter((terme) => commenceUnMot(entree.motsTitre, terme)).length;
  }
}
