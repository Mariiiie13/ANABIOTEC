// Une colonne avec un défaut est pré-remplie et ne compte pas pour savoir si la ligne est entamée.
const COLONNE_LECTURES = { nom: "lectures", libelle: "Lectures n<sub>i</sub>", defaut: "1" };

// Colonnes de saisie selon le modèle : l'additif n'a besoin que de u(xi).
const MODELES_COMPOSEE = {
  additif: {
    colonnes: [{ nom: "incertitude", libelle: "u(x<sub>i</sub>) d'une lecture" }, COLONNE_LECTURES],
  },
  multiplicatif: {
    colonnes: [
      { nom: "valeur", libelle: "Valeur x<sub>i</sub>" },
      { nom: "incertitude", libelle: "u(x<sub>i</sub>) d'une lecture" },
      COLONNE_LECTURES,
    ],
  },
};

class OutilComposee extends Outil {
  static LIGNES_INITIALES = 3;

  constructor(definition, sources) {
    super(definition, sources);
    this.modele = MODELES_COMPOSEE[definition.modele];
    this.formulaire = creer("form", { attributs: { novalidate: "" } });
    this.formulaire.addEventListener("submit", (e) => e.preventDefault());
    this.formulaire.addEventListener("input", () => this.calculer());
    this.page = 0;
    this.precedent = creer("button", { texte: "Précédentes", attributs: { type: "button" } });
    this.suivant = creer("button", { texte: "Suivantes", attributs: { type: "button" } });
    this.position = creer("span", { attributs: { "aria-live": "polite" } });
    const pagination = creer("div", { classe: "commandes-etapes pagination-sources" });
    pagination.append(this.precedent, this.position, this.suivant);
    this.precedent.addEventListener("click", () => {
      this.#afficherPage(this.page - 1);
      if (this.precedent.disabled) this.suivant.focus();
    });
    this.suivant.addEventListener("click", () => {
      this.#afficherPage(this.page + 1);
      if (this.suivant.disabled) this.precedent.focus();
    });

    this.corps = creer("tbody");
    const tableau = creer("table", { classe: "tableau-sources" });
    const entetes = this.modele.colonnes.map((c) => `<th scope="col">${c.libelle}</th>`).join("");
    tableau.innerHTML = `<thead><tr><th scope="col">Source (facultatif)</th>${entetes}<th><span class="visuellement-cache">Retirer</span></th></tr></thead>`;
    tableau.append(this.corps);

    const ajouter = creer("button", { classe: "reprendre", texte: "Ajouter une source", attributs: { type: "button" } });
    ajouter.addEventListener("click", () => {
      const ligne = this.#ajouterLigne();
      this.#afficherPage(this.#dernierePage());
      ligne.querySelector("input").focus({ preventScroll: true });
    });
    this.formulaire.append(pagination, tableau, ajouter);

    if (definition.modele === "multiplicatif") {
      const label = creer("label", { classe: "champ-resultat", html: "Valeur du résultat <var>y</var> (pour obtenir <var>u<sub>c</sub>(y)</var>)" });
      label.append(creer("input", { attributs: { name: "resultat", inputmode: "decimal", autocomplete: "off" } }));
      this.formulaire.append(label);
    }

    for (let i = 0; i < OutilComposee.LIGNES_INITIALES; i++) this.#ajouterLigne();
    this.#afficherPage(0);
    this.saisie.append(this.formulaire);
    this.vider();
  }

  #dernierePage() {
    return Math.max(0, Math.ceil(this.corps.rows.length / OutilComposee.LIGNES_INITIALES) - 1);
  }

  #afficherPage(page) {
    this.page = Math.max(0, Math.min(page, this.#dernierePage()));
    [...this.corps.rows].forEach((ligne, index) => {
      ligne.hidden = Math.floor(index / OutilComposee.LIGNES_INITIALES) !== this.page;
    });
    this.precedent.disabled = this.page === 0;
    this.suivant.disabled = this.page === this.#dernierePage();
    this.position.textContent = `${this.page + 1} / ${this.#dernierePage() + 1}`;
  }

  restaurerSaisie(valeurs) {
    const largeur = this.modele.colonnes.length + 1;
    const nombre = (valeurs.length - (this.modele === MODELES_COMPOSEE.multiplicatif ? 1 : 0)) / largeur;
    if (!Number.isInteger(nombre) || nombre < 0) return;
    while (this.corps.rows.length > nombre) this.corps.lastElementChild.remove();
    while (this.corps.rows.length < nombre) this.#ajouterLigne();
    this.#afficherPage(0);
    super.restaurerSaisie(valeurs);
  }

  #ajouterLigne() {
    const ligne = creer("tr");
    const numero = this.corps.children.length + 1;
    const nom = creer("td");
    nom.append(creer("input", { attributs: { "aria-label": `Nom de la source ${numero}`, autocomplete: "off", placeholder: `x${numero}` } }));
    ligne.append(nom);
    for (const colonne of this.modele.colonnes) {
      const cellule = creer("td");
      const entree = creer("input", {
        attributs: { "data-colonne": colonne.nom, inputmode: "decimal", autocomplete: "off", "aria-label": `${colonne.libelle.replace(/<[^>]+>/g, "")}, source ${numero}` },
      });
      if (colonne.defaut) entree.value = colonne.defaut;
      cellule.append(entree);
      ligne.append(cellule);
    }
    const retirer = creer("button", { classe: "retirer", texte: "×", attributs: { type: "button", "aria-label": `Retirer la source ${numero}` } });
    retirer.addEventListener("click", () => {
      ligne.remove();
      this.#afficherPage(this.page);
      this.calculer();
    });
    const cellule = creer("td");
    cellule.append(retirer);
    ligne.append(cellule);
    this.corps.append(ligne);
    return ligne;
  }

  calculer() {
    try {
      const sources = this.#lireSources();
      if (sources.length === 0) return this.#effacer(() => this.vider());
      this.#afficher(sources);
    } catch (erreur) {
      this.#effacer(() => this.afficherErreur(erreur.message));
    }
  }

  // Une ligne vide est ignorée ; une ligne entamée doit être complète.
  #lireSources() {
    const sources = [];
    [...this.corps.rows].forEach((ligne, index) => {
      const valeurs = {};
      let remplies = 0;
      let obligatoires = 0;
      for (const colonne of this.modele.colonnes) {
        const valeur = Nombre.lire(ligne.querySelector(`[data-colonne="${colonne.nom}"]`).value);
        if (colonne.defaut) {
          valeurs[colonne.nom] = valeur ?? Nombre.lire(colonne.defaut);
          continue;
        }
        obligatoires++;
        if (valeur !== null) remplies++;
        valeurs[colonne.nom] = valeur;
      }
      if (remplies === 0) return;
      if (remplies < obligatoires) throw new Error(`Ligne ${index + 1} : complétez toutes les valeurs.`);
      sources.push(valeurs);
    });
    return sources;
  }

  // « 2 × 0,03² » si la source est lue deux fois, « 0,03² » sinon.
  static #terme(lectures, carre) {
    return lectures === 1 ? carre : `${f(lectures)} × ${carre}`;
  }

  #afficher(sources) {
    if (this.definition.modele === "additif") return this.#afficherAdditif(sources);
    this.#afficherMultiplicatif(sources);
  }

  #afficherAdditif(sources) {
    const uc = Incertitudes.composeeAdditive(sources);
    const detail = `√(${sources.map((s) => OutilComposee.#terme(s.lectures, `${f(s.incertitude)}²`)).join(" + ")})`;
    this.resultat.replaceChildren(Outil.ligneResultat("uc(y)", detail, f(uc)));
    this.sources.publier(this.definition.source, { incertitudeComposee: uc });
  }

  #afficherMultiplicatif(sources) {
    const relative = Incertitudes.composeeRelative(sources);
    const detail = `√(${sources.map((s) => OutilComposee.#terme(s.lectures, `(${f(s.incertitude)} / ${f(s.valeur)})²`)).join(" + ")})`;
    const lignes = [
      Outil.ligneResultat("uc(y) / y", detail, f(relative)),
      Outil.ligneResultat("uc(y) / y × 100", null, `${f(relative * 100)} %`),
    ];
    const resultat = Nombre.lire(this.formulaire.elements.resultat.value);
    if (resultat === null) {
      lignes.push(creer("p", { classe: "detail", texte: "Saisissez y pour obtenir uc(y) en valeur absolue." }));
      this.sources.publier(this.definition.source, null);
    } else {
      const uc = relative * Math.abs(resultat);
      lignes.push(Outil.ligneResultat("uc(y)", `${f(relative)} × ${f(Math.abs(resultat))}`, f(uc)));
      this.sources.publier(this.definition.source, { incertitudeComposee: uc });
    }
    this.resultat.replaceChildren(...lignes);
  }

  #effacer(afficherEtat) {
    afficherEtat();
    this.sources.publier(this.definition.source, null);
  }
}
