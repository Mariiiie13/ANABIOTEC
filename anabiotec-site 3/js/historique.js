// Les saisies et résultats restent dans ce navigateur.
class HistoriqueCalculs {
  static CLE = "anabiotec.historique.v1";

  constructor(calculs) {
    this.calculs = calculs;
    this.element = creer("section", { classe: "page historique", attributs: { "aria-labelledby": "titre-historique" } });
    this.liste = creer("ol");
    this.etat = creer("p", { classe: "detail", attributs: { "aria-live": "polite" } });
    this.element.append(
      creer("h1", { texte: "Historique des calculs", attributs: { id: "titre-historique" } }),
      creer("p", { texte: "Les calculs sont conservés dans ce navigateur. Sélectionnez un résultat pour retrouver sa saisie." }),
      this.etat, this.liste,
    );
    this.entrees = [];
  }

  #lire() {
    try {
      const entrees = JSON.parse(localStorage.getItem(HistoriqueCalculs.CLE) ?? "[]");
      if (Array.isArray(entrees)) this.entrees = entrees;
    } catch {
      // L’historique de l’onglet reste utilisable quand le stockage est indisponible.
    }
    return this.entrees;
  }

  #pourRoute(route) {
    return (this.stockageIndisponible ? this.entrees : this.#lire())
      .filter((entree) => entree?.route === route && Array.isArray(entree.valeurs));
  }

  ajouterComparaison(route, outil) {
    const bloc = creer("details", { classe: "comparaison-calcul", attributs: { hidden: "" } });
    const choix = creer("select", { attributs: { "aria-label": "Échantillon de référence" } });
    const resultats = creer("div", { attributs: { "aria-live": "polite" } });
    const date = new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "medium" });
    let precedents = [];

    const comparer = () => {
      if (!bloc.open) return;
      const precedent = choix.value === "" ? null : precedents[Number(choix.value)];
      if (!precedent) {
        resultats.textContent = precedents.length
          ? "Choisissez l’échantillon enregistré à comparer à la saisie actuelle."
          : "Aucun résultat enregistré pour ce calcul.";
        return;
      }
      const actuel = outil.lireResultat();
      const valeurs = creer("dl");
      valeurs.append(
        creer("dt", { texte: precedent.echantillon || "Échantillon enregistré" }), creer("dd", { texte: precedent.resultat }),
        creer("dt", { texte: "Calcul actuel" }), creer("dd", { texte: actuel || "Complétez la saisie pour comparer." }),
      );
      const ecart = actuel && outil.ecartResultats?.(actuel, precedent.resultat);
      if (ecart) valeurs.append(creer("dt", { texte: "Écart actuel − enregistré" }), creer("dd", { texte: ecart }));
      resultats.replaceChildren(valeurs);
    };

    const actualiser = () => {
      if (!bloc.open) return;
      const selection = choix.value === "" ? null : precedents[Number(choix.value)];
      precedents = this.#pourRoute(route);
      const conserve = selection
        ? precedents.findIndex((entree) => entree.date === selection.date && JSON.stringify(entree.valeurs) === JSON.stringify(selection.valeurs))
        : -1;
      choix.replaceChildren(creer("option", { texte: "Choisir un échantillon", attributs: { value: "" } }), ...precedents.map((entree, index) => creer("option", {
        texte: [entree.echantillon, date.format(entree.date), entree.resultat.slice(0, 90)].filter(Boolean).join(" · "),
        attributs: { value: index },
      })));
      choix.value = conserve >= 0 ? String(conserve) : "";
      choix.hidden = precedents.length === 0;
      comparer();
    };
    bloc.addEventListener("toggle", actualiser);
    outil.actualiserComparaison = actualiser;
    choix.addEventListener("change", comparer);
    new MutationObserver(comparer).observe(outil.resultat, { childList: true });
    bloc.append(creer("summary", { texte: "Comparer à un échantillon enregistré" }), choix, resultats);
    outil.ajouterComparaison(bloc);
  }

  enregistrer(route) {
    const outil = this.calculs.get(route);
    if (!outil) return;
    const resultat = outil.lireResultat();
    if (!resultat) return;
    const valeurs = outil.lireSaisie();
    const entrees = this.stockageIndisponible ? this.entrees : this.#lire();
    if (entrees.some((entree) => entree.route === route && JSON.stringify(entree.valeurs) === JSON.stringify(valeurs))) return;
    this.entrees = [{ route, valeurs, resultat, date: Date.now(), echantillon: outil.lireNomEchantillon?.() }, ...entrees];
    try {
      localStorage.setItem(HistoriqueCalculs.CLE, JSON.stringify(this.entrees));
      this.stockageIndisponible = false;
    } catch {
      this.stockageIndisponible = true;
    }
    outil.actualiserComparaison?.();
  }

  afficher() {
    const entrees = (this.stockageIndisponible ? this.entrees : this.#lire())
      .filter((entree) => this.calculs.has(entree?.route) && Array.isArray(entree.valeurs));
    this.etat.textContent = this.stockageIndisponible
      ? "Le stockage du navigateur est indisponible. Les calculs de cet onglet sont encore consultables."
      : entrees.length ? "" : "Aucun calcul enregistré.";
    const formaterDate = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" });
    this.liste.replaceChildren(...entrees.map(({ route, valeurs, resultat, date, echantillon }) => {
      const outil = this.calculs.get(route);
      const lien = creer("a", { texte: outil.definition.titre, attributs: { href: `#/${route}` } });
      lien.addEventListener("click", () => {
        outil.restaurerSaisie(valeurs);
        outil.afficherPanneau("resultat");
      });
      const item = creer("li");
      item.append(lien, creer("span", { classe: "historique-date", texte: formaterDate.format(date) }));
      if (echantillon) item.append(creer("span", { classe: "historique-echantillon", texte: echantillon }));
      item.append(creer("p", { texte: resultat }));
      return item;
    }));
  }
}
