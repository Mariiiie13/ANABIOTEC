function creer(balise, { classe, texte, html, attributs } = {}) {
  const element = document.createElement(balise);
  if (classe) element.className = classe;
  if (texte !== undefined) element.textContent = texte;
  if (html !== undefined) element.innerHTML = html;
  for (const [nom, valeur] of Object.entries(attributs ?? {})) element.setAttribute(nom, valeur);
  return element;
}

// Remplit les champs nommés d'un formulaire puis relance son calcul.
function remplirFormulaire(formulaire, valeurs) {
  for (const [champ, valeur] of Object.entries(valeurs)) {
    const input = formulaire.elements[champ];
    if (input) input.value = Nombre.formaterPrecis(valeur);
  }
  formulaire.dispatchEvent(new Event("input"));
}

// Coque commune : une page par calcul, avec la saisie, le résultat et les formules.
class Outil {
  constructor(definition, sources) {
    this.definition = definition;
    this.sources = sources;
    this.element = creer("article", { classe: "outil", attributs: { id: definition.id, tabindex: "-1" } });
    const titreId = `${definition.id}-titre`;
    this.element.setAttribute("aria-labelledby", titreId);
    this.element.append(creer("h1", { classe: "outil-titre", texte: definition.titre, attributs: { id: titreId } }));

    const theorie = creer("div", { classe: "outil-theorie", html: definition.formules.join("") });
    if (definition.aide) theorie.append(creer("p", { classe: "aide", html: definition.aide }));

    this.saisie = creer("div", { classe: "outil-saisie" });
    this.resultat = creer("div", { classe: "outil-resultat", attributs: { "aria-live": "polite" } });
    this.panneauResultat = creer("div");
    this.panneauResultat.append(this.resultat);
    const commandes = creer("div", { classe: "panneaux-calcul", attributs: { role: "group", "aria-label": "Vues du calcul" } });
    this.contenu = creer("div", { classe: "contenu-calcul" });
    this.panneaux = new Map();
    for (const [nom, libelle, panneau] of [
      ["saisie", "Saisie", this.saisie],
      ["resultat", "Résultat", this.panneauResultat],
      ["formules", "Formules", theorie],
    ]) {
      panneau.id = `${definition.id}-${nom}`;
      const bouton = creer("button", {
        texte: libelle, attributs: { type: "button", "aria-controls": panneau.id },
      });
      bouton.addEventListener("click", () => this.afficherPanneau(nom));
      commandes.append(bouton);
      this.contenu.append(panneau);
      this.panneaux.set(nom, { bouton, panneau });
    }
    this.element.append(commandes, this.contenu);
    this.afficherPanneau("saisie");
  }

  ajouterComparaison(bloc) {
    this.comparaison = bloc;
    this.comparaison.hidden = !this.comparaisonEnSaisie;
    this.contenu.append(bloc);
  }

  afficherPanneau(nom, placerFocus = false) {
    for (const [cle, { bouton, panneau }] of this.panneaux) {
      const actif = nom === cle;
      panneau.hidden = !actif;
      bouton.setAttribute("aria-pressed", String(actif));
      if (actif && placerFocus) bouton.focus({ preventScroll: true });
    }
    if (this.comparaison) this.comparaison.hidden = nom !== "resultat" && !(nom === "saisie" && this.comparaisonEnSaisie);
    this.contenu.scrollTop = 0;
    if (nom === "resultat") this.enregistrer?.();
  }

  champsSaisie() {
    return [...this.saisie.querySelectorAll("input, textarea, select[name]")];
  }

  lireSaisie() {
    return this.champsSaisie().map((champ) => champ.value);
  }

  restaurerSaisie(valeurs) {
    const champs = this.champsSaisie();
    if (champs.length !== valeurs.length) return;
    champs.forEach((champ, index) => { champ.value = valeurs[index]; });
    // Les formulaires écoutent la saisie au niveau du formulaire, les outils de séries sur leur zone de texte.
    const declencheur = this.formulaire ?? champs[0];
    declencheur?.dispatchEvent(new Event("input", { bubbles: true }));
  }

  lireResultat() {
    if (this.resultat.firstElementChild?.matches(".attente") ||
        (this.resultat.children.length === 1 && this.resultat.firstElementChild.matches(".message-erreur"))) return "";
    const elements = this.resultat.querySelectorAll(".resultat-mesure strong, .ligne-resultat strong, .indicateurs dd, .verdict");
    return [...elements].slice(0, 4).map((element) => element.textContent.trim()).join(" · ");
  }

  afficherErreur(message) {
    this.resultat.replaceChildren(creer("p", { classe: "message-erreur", texte: message }));
  }

  // Ligne « nom = détail = valeur », la valeur en grand.
  static ligneResultat(nom, detail, valeur) {
    const ligne = creer("p", { classe: "ligne-resultat" });
    const texte = detail ? `${nom} = ${detail} =` : `${nom} =`;
    ligne.append(creer("span", { classe: "detail", texte }), " ", creer("strong", { texte: valeur }));
    return ligne;
  }

  static verdict(niveau, texte) {
    return creer("p", { classe: `verdict verdict-${niveau}`, texte });
  }

  // Zone de texte pour coller une série depuis Excel ; appelle surSaisie à chaque frappe.
  zoneTexte({ libelle, placeholder, lignes = 7 }, surSaisie) {
    const id = `${this.definition.id}-donnees`;
    const zone = creer("textarea", {
      attributs: { id, rows: lignes, spellcheck: "false", placeholder },
    });
    zone.addEventListener("input", () => surSaisie(zone.value));
    this.saisie.append(creer("label", { texte: libelle, attributs: { for: id } }), zone);
    return zone;
  }

  vider() {
    this.resultat.replaceChildren(creer("p", { classe: "attente", texte: "Le résultat s'affiche ici dès que les données sont saisies." }));
  }
}
