// Lecture d'un champ selon son type : un nombre, ou une liste de valeurs séparées par « ; » ou des espaces.
const LECTEURS_CHAMP = {
  nombre: (texte) => Nombre.lire(texte),
  liste: (texte) => {
    const valeurs = Nombre.lireListe(texte);
    return valeurs.length === 0 ? null : valeurs;
  },
};

// Ordre et unité de masse utilisés dans les historiques déjà enregistrés.
const CHAMPS_HISTORIQUE_ETALONNAGE = [
  "masseMolaire", "rapportStoechiometrique", "purete", "demiEtenduePurete",
  "masse", "temperature", "resolutionBalance", "lineariteBalance", "repetabiliteBalance",
  "volumeFiole", "toleranceFiole", "volumePipette", "tolerancePipette",
  "peseesFiole", "peseesPipette", "peseesBurette", "toleranceBurette", "graduationBurette",
  "uniteEquivalence", "volumesEquivalence",
];
const CHAMPS_ETALONNAGE_MG = new Set([
  "masseMolaire", "masse", "resolutionBalance", "lineariteBalance", "repetabiliteBalance",
  "peseesFiole", "peseesPipette", "peseesBurette",
]);
const CRITERES_ETALONNAGE = [
  { nom: "seuilIncertitude", type: "nombre", libelle: "Incertitude relative maximale <var>u</var>(<var>C</var><sub>b</sub>)/<var>C</var><sub>b</sub> (%)" },
  { nom: "concentrationAttendue", type: "nombre", libelle: "Concentration attendue (mol/L)" },
  { nom: "ecartMaximal", type: "nombre", libelle: "Écart relatif maximal à la cible (%)" },
];
const CHAMPS_STRICTEMENT_POSITIFS = new Set([
  "masseMolaire", "rapportStoechiometrique", "masse", "purete", "volumeFiole", "volumePipette", "concentrationAttendue",
]);

// Calcul complet de l'étalonnage : concentration, incertitude élargie et bilan des contributions.
class OutilEtalonnageSolution extends Outil {
  constructor(definition, sources) {
    super(definition, sources);
    this.comparaisonEnSaisie = true;
    this.saisie.classList.add("saisie-etalonnage");
    this.formulaire = creer("form", { classe: "formulaire-etalonnage", attributs: { novalidate: "" } });
    this.formulaire.addEventListener("submit", (e) => e.preventDefault());
    this.formulaire.addEventListener("input", () => this.calculer());

    const charger = creer("button", {
      classe: "reprendre", texte: "Charger le jeu de test HPK", attributs: { type: "button" },
    });

    this.resumeSaisie = creer("output", { classe: "resume-etalonnage", attributs: { "aria-label": "Résultat du calcul" } });
    this.verdictSaisie = creer("div", { classe: "verdicts-etalonnage", attributs: { "aria-live": "polite", hidden: "" } });
    const barre = creer("div", { classe: "barre-etalonnage" });
    barre.append(charger, this.resumeSaisie, this.verdictSaisie);
    this.formulaire.append(barre);
    this.#ajouterChamps();
    charger.addEventListener("click", () => {
      this.enregistrer?.();
      this.formulaire.elements.nomEchantillon.value = "";
      for (const [nom, valeur] of Object.entries(definition.jeuValidation)) {
        this.formulaire.elements[nom].value = OutilEtalonnageSolution.#afficherValeur(nom, valeur);
      }
      this.#selectionnerEtalon(Molecules.chercher("HPK")[0]);
      this.enregistrer?.();
    });
    this.saisie.append(this.formulaire);
    this.#ajouterRaccourcis();
    this.vider();
  }

  #ajouterRaccourcis() {
    const navigation = creer("div", {
      classe: "raccourcis-etalonnage", attributs: { role: "group", "aria-label": "Aller à un groupe de saisie" },
    });
    const groupes = [...this.formulaire.querySelectorAll(".groupe-etalonnage")];
    for (const [libelle, cible] of [
      ["Haut", this.formulaire.querySelector(".barre-etalonnage")],
      ...groupes.map((groupe) => [groupe.querySelector("legend").textContent, groupe]),
      ["Options", this.formulaire.querySelector(".criteres-etalonnage")],
    ]) {
      const bouton = creer("button", {
        texte: libelle === "Burette et titrage" ? "Burette" : libelle,
        attributs: { type: "button" },
      });
      cible.tabIndex = -1;
      bouton.addEventListener("click", () => {
        const debut = cible.getBoundingClientRect().top - this.contenu.getBoundingClientRect().top;
        this.contenu.scrollTop = libelle === "Haut" ? 0 : this.contenu.scrollTop + debut - 5;
        cible.focus({ preventScroll: true });
      });
      navigation.append(bouton);
    }
    this.contenu.before(navigation);

    const mesurer = () => {
      const hauteurSansRaccourcis = this.contenu.clientHeight + navigation.offsetHeight;
      const deborde = !this.saisie.hidden && this.contenu.scrollHeight > hauteurSansRaccourcis + 1;
      this.element.classList.toggle("saisie-deborde", deborde);
    };
    const observateur = new ResizeObserver(mesurer);
    observateur.observe(this.contenu);
    observateur.observe(this.formulaire);
    this.contenu.addEventListener("toggle", mesurer, true);
  }

  ajouterComparaison(bloc) {
    super.ajouterComparaison(bloc);
    this.optionsSaisie.append(bloc);
    bloc.addEventListener("input", (e) => e.stopPropagation());
  }

  afficherPanneau(nom, placerFocus) {
    super.afficherPanneau(nom, placerFocus);
    if (this.comparaison) {
      const zone = nom === "saisie" ? this.optionsSaisie : this.contenu;
      zone.append(this.comparaison);
    }
  }

  #ajouterChamps() {
    const champs = new Map(this.definition.champs.map((champ) => [champ.nom, OutilEtalonnageSolution.#champ(champ)]));
    const groupe = (titre, classe, ...elements) => {
      const bloc = creer("fieldset", { classe: `groupe-etalonnage ${classe}` });
      const grille = creer("div", { classe: "champs" });
      grille.append(...elements.map((element) => champs.get(element) ?? element));
      bloc.append(creer("legend", { texte: titre }), grille);
      return bloc;
    };
    const unite = creer("input", { attributs: { name: "uniteEquivalence", type: "hidden", value: "mL" } });
    const nom = creer("label", { texte: "Échantillon (facultatif)" });
    nom.append(creer("input", { attributs: { name: "nomEchantillon", autocomplete: "off", maxlength: "80" } }));

    const grille = creer("div", { classe: "groupes-etalonnage" });
    grille.append(
      groupe("Étalon", "groupe-etalon", this.#choixEtalon(), "masseMolaire", "rapportStoechiometrique", "purete", "demiEtenduePurete"),
      groupe("Balance", "groupe-balance", "masse", "resolutionBalance", "lineariteBalance", "repetabiliteBalance"),
      groupe("Laboratoire", "groupe-eau", "temperature", nom),
      groupe("Fiole", "groupe-fiole", "volumeFiole", "toleranceFiole", "peseesFiole"),
      groupe("Pipette", "groupe-pipette", "volumePipette", "tolerancePipette", "peseesPipette"),
      groupe("Burette et titrage", "groupe-burette", "toleranceBurette", "graduationBurette", unite, "volumesEquivalence", "peseesBurette"),
    );
    const reference = creer("details", { classe: "reference-etalonnage" });
    const champsReference = creer("div", { classe: "champs" });
    champsReference.append(...this.definition.incertitudesReference.map(OutilEtalonnageSolution.#champ));
    reference.append(
      creer("summary", { texte: "Incertitudes de référence (facultatif)" }),
      creer("p", { classe: "aide", texte: "Le jeu HPK utilise des incertitudes-types reconstituées à partir des contributions de la feuille. Videz ces champs pour calculer le bilan à partir des pesées et de la verrerie." }),
      champsReference,
    );
    const criteres = creer("details", { classe: "reference-etalonnage criteres-etalonnage" });
    const champsCriteres = creer("div", { classe: "champs" });
    champsCriteres.append(...CRITERES_ETALONNAGE.map(OutilEtalonnageSolution.#champ));
    criteres.append(creer("summary", { texte: "Critères de conformité" }), champsCriteres);
    this.optionsSaisie = creer("div", { classe: "options-etalonnage" });
    this.optionsSaisie.append(criteres, reference);
    this.formulaire.append(grille, this.optionsSaisie);
  }

  champsSaisie() {
    const { elements } = this.formulaire;
    return [
      this.champEtalon,
      ...CHAMPS_HISTORIQUE_ETALONNAGE.map((nom) => elements[nom]),
      ...this.definition.incertitudesReference.map(({ nom }) => elements[nom]),
      ...CRITERES_ETALONNAGE.map(({ nom }) => elements[nom]),
      elements.nomEchantillon,
    ];
  }

  lireSaisie() {
    const valeurs = super.lireSaisie();
    CHAMPS_HISTORIQUE_ETALONNAGE.forEach((nom, index) => {
      if (CHAMPS_ETALONNAGE_MG.has(nom)) valeurs[index + 1] = OutilEtalonnageSolution.#convertir(valeurs[index + 1], 0.001, nom.startsWith("pesees"));
    });
    return valeurs;
  }

  lireNomEchantillon() {
    return this.formulaire.elements.nomEchantillon.value.trim();
  }

  restaurerSaisie(valeurs) {
    const saisie = [...valeurs];
    const longueur = this.champsSaisie().length;
    if ([longueur - 1, longueur - 1 - CRITERES_ETALONNAGE.length].includes(saisie.length)) {
      while (saisie.length < longueur) saisie.push("");
    }
    if (saisie.length !== longueur) return;
    CHAMPS_HISTORIQUE_ETALONNAGE.forEach((nom, index) => {
      saisie[index + 1] = OutilEtalonnageSolution.#afficherValeur(nom, saisie[index + 1]);
    });
    const unite = 1 + CHAMPS_HISTORIQUE_ETALONNAGE.indexOf("uniteEquivalence");
    const volumes = 1 + CHAMPS_HISTORIQUE_ETALONNAGE.indexOf("volumesEquivalence");
    if (saisie[unite] === "L") saisie[volumes] = OutilEtalonnageSolution.#convertir(saisie[volumes], 1000, true);
    saisie[unite] = "mL";
    super.restaurerSaisie(saisie);
  }

  static #afficherValeur(nom, texte) {
    return CHAMPS_ETALONNAGE_MG.has(nom) ? this.#convertir(texte, 1000, nom.startsWith("pesees"), "\n") : texte;
  }

  static #convertir(texte, facteur, liste, separateur = " ; ") {
    try {
      const nombres = liste ? Nombre.lireListe(texte) : [Nombre.lire(texte)];
      return nombres
        .filter((nombre) => nombre !== null)
        .map((nombre) => String(Number((nombre * facteur).toPrecision(15))).replace(".", ","))
        .join(separateur);
    } catch {
      return texte;
    }
  }

  static #champ(champ) {
    if (champ.masque) return creer("input", { attributs: { name: champ.nom, type: "hidden", value: champ.defaut } });
    const pesee = champ.nom.startsWith("pesees");
    const label = creer("label", { classe: pesee ? "champ-large champ-pesees" : champ.type === "liste" ? "champ-large" : undefined });
    const attributs = { name: champ.nom, inputmode: champ.type === "liste" ? "text" : "decimal", autocomplete: "off" };
    const input = pesee
      ? creer("textarea", { attributs: { ...attributs, rows: 5, spellcheck: "false" } })
      : creer("input", { attributs });
    if (champ.defaut) input.value = OutilEtalonnageSolution.#afficherValeur(champ.nom, champ.defaut);
    if (champ.exemple) input.placeholder = OutilEtalonnageSolution.#afficherValeur(champ.nom, champ.exemple);
    label.append(creer("span", { html: champ.libelle }), input);
    return label;
  }

  // On tape un nom, un synonyme ou une formule : M (et z pour les étalons courants) se remplissent.
  #choixEtalon() {
    const id = `${this.definition.id}-etalon`;
    const bloc = creer("div", { classe: "champ-large champ-molecule" });
    const champ = this.champEtalon = creer("input", { attributs: { id, type: "search", autocomplete: "off", spellcheck: "false", placeholder: "Nom ou formule : HPK, acide oxalique, Na2CO3…" } });
    const liste = creer("ul", { classe: "suggestions", attributs: { id: `${id}-liste`, "aria-label": "Molécules trouvées" } });
    const zone = creer("div", { classe: "recherche-champ" });
    zone.append(champ, liste);
    this.descriptionEtalon = creer("p", { classe: "description-molecule", attributs: { "aria-live": "polite" } });
    bloc.append(creer("label", { texte: "Étalon", attributs: { for: id } }), zone, this.descriptionEtalon);

    champ.addEventListener("input", () => {
      this.descriptionEtalon.textContent = "";
      this.formulaire.elements.rapportStoechiometrique.value = "1";
    });
    new ListeSuggestions(champ, liste, {
      chercher: (texte) => Molecules.chercher(texte),
      rendre: (molecule) => [
        creer("span", { classe: "option-titre", texte: molecule.nom }),
        creer("span", { classe: "option-page", texte: OutilEtalonnageSolution.#decrire(molecule) }),
      ],
      choisir: (molecule) => this.#selectionnerEtalon(molecule),
      messageVide: "Aucune molécule trouvée. Tapez sa formule brute (C8H5KO4) ou saisissez M à la main.",
    });
    return bloc;
  }

  #selectionnerEtalon(molecule) {
    this.champEtalon.value = molecule.nom === "Formule saisie" ? Formule.ecrire(molecule.formule) : molecule.nom;
    this.descriptionEtalon.textContent = OutilEtalonnageSolution.#decrire(molecule);
    const { elements } = this.formulaire;
    elements.masseMolaire.value = OutilEtalonnageSolution.#afficherValeur("masseMolaire", molecule.masseMolaire.toFixed(2));
    elements.rapportStoechiometrique.value = Nombre.formaterPrecis(molecule.z ?? 1);
    this.formulaire.dispatchEvent(new Event("input"));
  }

  static #decrire(molecule) {
    const masse = this.#afficherValeur("masseMolaire", molecule.masseMolaire.toFixed(2));
    const base = `${Formule.ecrire(molecule.formule)}, M = ${masse} mg/mol`;
    if (!molecule.titrant) return base;
    const titrant = Formule.ecrire(molecule.titrant);
    if (molecule.z === 1) return `${base}, titré par ${titrant}`;
    return `${base}, ${Nombre.formaterPrecis(molecule.z)} mol de ${titrant} par mol d’étalon`;
  }

  calculer() {
    this.resumeSaisie.value = "";
    this.resumeSaisie.className = "resume-etalonnage";
    this.verdictSaisie.replaceChildren();
    this.verdictSaisie.hidden = true;
    try {
      const donnees = this.#lireChamps();
      if (donnees === null) return this.vider();
      this.#afficher(new EtalonnageSolution(donnees), donnees);
    } catch (erreur) {
      this.resumeSaisie.value = erreur.message;
      this.afficherErreur(erreur.message);
    }
  }

  ecartResultats(actuel, precedent) {
    const lireMesure = (texte) => texte.match(/Cb = \(([0-9,.-]+) ± ([0-9,.]+)\) mol\/L/)?.slice(1).map((valeur) => Nombre.lire(valeur));
    const mesure = lireMesure(actuel);
    const reference = lireMesure(precedent);
    if (!mesure || !reference) return "";
    const ecarts = mesure.map((valeur, index) => {
      const ecart = valeur - reference[index];
      return (ecart > 0 ? "+" : "") + f(ecart);
    });
    return `Cb ${ecarts[0]} mol/L · U(Cb) ${ecarts[1]} mol/L`;
  }

  // null tant qu'un champ est vide : on attend la saisie plutôt que d'afficher une erreur.
  #lireChamps() {
    const donnees = { uniteEquivalence: this.formulaire.elements.uniteEquivalence.value };
    let premiereErreur;
    let incomplet = false;
    for (const champ of [
      ...this.definition.champs,
      ...this.definition.incertitudesReference.map((champ) => ({ ...champ, facultatif: true })),
      ...CRITERES_ETALONNAGE.map((champ) => ({ ...champ, facultatif: true })),
    ]) {
      const { nom, type, facultatif } = champ;
      const entree = this.formulaire.elements[nom];
      this.#signalement(entree, "");
      try {
        const valeur = LECTEURS_CHAMP[type](entree.value);
        if (valeur === null) {
          if (!facultatif) incomplet = true;
          donnees[nom] = null;
          continue;
        }
        this.#verifierValeur(nom, valeur);
        if (type === "liste") this.#signalerMesureAtypique(entree, valeur);
        donnees[nom] = valeur;
        if (CHAMPS_ETALONNAGE_MG.has(nom)) {
          donnees[nom] = type === "liste" ? valeur.map((masse) => masse / 1000) : valeur / 1000;
        }
      } catch (erreur) {
        this.#signalement(entree, erreur.message, true);
        premiereErreur ??= erreur;
      }
    }
    if (premiereErreur) throw premiereErreur;
    return incomplet ? null : donnees;
  }

  #verifierValeur(nom, valeur) {
    if (Array.isArray(valeur)) {
      const invalide = valeur.findIndex((mesure) => mesure <= 0);
      if (invalide >= 0) throw new Error(`Mesure ${invalide + 1} (${f(valeur[invalide])}) : entrez une valeur supérieure à zéro.`);
      if (nom.startsWith("pesees") && valeur.length < 2) throw new Error("Saisissez au moins deux pesées.");
      return;
    }
    if (nom === "temperature" && (valeur < 0 || valeur > 40)) throw new Error("Saisissez une température entre 0 et 40 °C.");
    if (nom === "purete" && valeur > 100) throw new Error("La pureté ne peut pas dépasser 100 %.");
    if (CHAMPS_STRICTEMENT_POSITIFS.has(nom) && valeur <= 0) throw new Error("Saisissez une valeur supérieure à zéro.");
    if (valeur < 0) throw new Error("Saisissez une valeur positive ou nulle.");
  }

  #signalerMesureAtypique(entree, valeurs) {
    if (!TABLE_GRUBBS[valeurs.length] || valeurs.every((mesure) => mesure === valeurs[0])) return;
    const { verdict, suspecte } = new TestsAberrants(valeurs).grubbs();
    if (verdict === Verdict.CONSERVEE) return;
    const index = valeurs.indexOf(suspecte) + 1;
    const unite = entree.name === "volumesEquivalence" ? "mL" : "mg";
    this.#signalement(entree, `Mesure ${index} à vérifier (Grubbs à 5 %) : ${Nombre.formaterPrecis(suspecte)} ${unite}.`);
  }

  #signalement(entree, texte, invalide = false) {
    if (entree.type === "hidden") return;
    entree.parentElement.querySelector(".signalement-etalonnage")?.remove();
    entree.removeAttribute("aria-describedby");
    entree.toggleAttribute("data-mesure-a-verifier", Boolean(texte));
    if (invalide) entree.setAttribute("aria-invalid", "true");
    else entree.removeAttribute("aria-invalid");
    if (!texte) return;
    const id = `${this.definition.id}-${entree.name}-signalement`;
    entree.setAttribute("aria-describedby", id);
    entree.after(creer("span", { classe: "signalement-etalonnage", texte, attributs: { id, "aria-hidden": "true" } }));
  }

  #afficher(etalonnage, criteres) {
    const k = 2;
    const incertitude = etalonnage.incertitude;
    const resultat = Nombre.formaterAvecIncertitude(etalonnage.concentration, k * incertitude);
    const mesure = `Cb = (${resultat.valeur} ± ${resultat.incertitude}) mol/L`;
    const precis = (valeur) => Nombre.formaterPrecis(valeur);
    const facteur = etalonnage.rapportStoechiometrique === 1 ? "" : `${precis(etalonnage.rapportStoechiometrique)} × `;
    const masse = precis(etalonnage.masse * 1000);
    const masseMolaire = precis(etalonnage.masseMolaire * 1000);

    const calculs = [
      Outil.ligneResultat(
        "Cb",
        `${facteur}${masse} × ${precis(etalonnage.purete)}/100 / ${masseMolaire} × ${precis(etalonnage.volumePipette)} / ${precis(etalonnage.volumeFiole)} / (${precis(etalonnage.volumeEquivalence)} / 1000)`,
        `${resultat.valeur} mol/L`,
      ),
      Outil.ligneResultat("u(Cb)", `${Nombre.formaterDecimales(etalonnage.incertitudeRelative * 100, 2)} % × Cb`, `${f(incertitude)} mol/L`),
      Outil.ligneResultat("U(Cb)", `${k} × u(Cb)`, `${resultat.incertitude} mol/L`),
    ];

    const principal = creer("p", { classe: "resultat-mesure" });
    const concentration = creer("strong", { texte: mesure });
    principal.append(
      creer("span", { classe: "detail", texte: `Résultat (k = ${k})` }),
      concentration,
    );

    const lignes = [
      `ρ(eau à θ) = ${precis(etalonnage.masseVolumique * 1000)} mg/mL`,
      `Veq moyen = ${precis(etalonnage.volumeEquivalence)} mL`,
      ...[["fiole", etalonnage.fiole], ["pipette", etalonnage.pipette], ["burette", etalonnage.burette]]
        .map(([nom, verrerie]) => `u rép. ${nom} = ${Nombre.formaterDecimales(verrerie.repetabilite, 4)} mL`),
    ].map((texte) => creer("p", { classe: "detail", texte }));

    this.resultat.replaceChildren(principal, ...calculs, ...lignes, this.#tableauGrandeurs(etalonnage), this.#bilan(etalonnage));
    if (k * etalonnage.incertitudeEquivalence >= Math.abs(etalonnage.volumeEquivalence)) {
      this.resultat.prepend(creer("p", {
        classe: "message-erreur",
        texte: "L’incertitude élargie du volume atteint ou dépasse le volume moyen. Vérifiez que les volumes sont en mL. Par exemple, saisissez 10,12 mL pour 0,01012 L.",
      }));
      this.resumeSaisie.value = `${mesure} · Vérifiez l’unité de Veq.`;
    } else {
      this.resumeSaisie.value = mesure;
    }
    this.#afficherVerdicts(etalonnage, criteres, calculs[1], concentration, k);
  }

  #afficherVerdicts(etalonnage, { seuilIncertitude, concentrationAttendue, ecartMaximal }, ligneIncertitude, concentration, k) {
    const relative = etalonnage.incertitudeRelative * 100;
    const pourcentage = (valeur) => `${Nombre.formaterDecimales(valeur, 2)} %`;
    let incertitudeConforme = null;
    let mention = `Incertitude relative ${pourcentage(relative)}`;
    if (k * etalonnage.incertitudeEquivalence >= etalonnage.volumeEquivalence || k * relative >= 100) {
      incertitudeConforme = false;
      mention += " · intervalle trop large";
    } else if (seuilIncertitude !== null) {
      incertitudeConforme = relative <= seuilIncertitude;
      mention += incertitudeConforme ? " · sous le seuil" : " · seuil dépassé";
    } else {
      mention += " · seuil à renseigner";
    }

    const verdicts = [[mention, incertitudeConforme]];
    if (incertitudeConforme !== null) {
      ligneIncertitude.classList.add(incertitudeConforme ? "valeur-conforme" : "valeur-non-conforme");
    }
    if (concentrationAttendue !== null) {
      const ecart = Math.abs(etalonnage.concentration / concentrationAttendue - 1) * 100;
      const conforme = ecartMaximal === null ? null : ecart <= ecartMaximal;
      const verdict = conforme === null ? " · écart maximal à renseigner" : conforme ? " · dans la tolérance" : " · hors tolérance";
      verdicts.push([`Écart à la cible ${pourcentage(ecart)}${verdict}`, conforme]);
      if (conforme !== null) {
        const classe = conforme ? "valeur-conforme" : "valeur-non-conforme";
        concentration.classList.add(classe);
        this.resumeSaisie.classList.add(classe);
      }
    }
    const afficher = () => verdicts.map(([texte, conforme]) => {
      const couleur = conforme === null ? "" : conforme ? " verdict-ok" : " verdict-alerte";
      return creer("span", { classe: `indication-etalonnage${couleur}`, texte });
    });
    this.verdictSaisie.replaceChildren(...afficher());
    this.verdictSaisie.hidden = false;
    const bloc = creer("div", { classe: "verdicts-etalonnage" });
    bloc.append(...afficher());
    concentration.parentElement.after(bloc);
  }

  #tableauGrandeurs(etalonnage) {
    const tableau = creer("table", { classe: "tableau-grandeurs" });
    tableau.innerHTML = "<caption>Grandeurs d'entrée</caption><thead><tr><th scope=\"col\">Grandeur</th><th scope=\"col\">Valeur</th><th scope=\"col\">u</th><th scope=\"col\">u / valeur</th></tr></thead>";
    const corps = creer("tbody");
    for (const { symbole, libelle, valeur, incertitude } of etalonnage.grandeurs) {
      const facteur = symbole === "m" ? 1000 : 1;
      const unite = symbole === "m" ? " mg" : "";
      const ligne = creer("tr");
      const nom = creer("th", { attributs: { scope: "row", title: libelle } });
      nom.append(creer("var", { texte: symbole }), creer("span", { classe: "libelle-grandeur", texte: ` ${libelle}` }));
      ligne.append(
        nom,
        creer("td", { texte: Nombre.formaterPrecis(valeur * facteur) + unite }),
        creer("td", { texte: f(incertitude * facteur) + unite }),
        creer("td", { texte: `${f((incertitude / valeur) * 100)}\u00a0%` }),
      );
      corps.append(ligne);
    }
    tableau.append(corps);
    return tableau;
  }

  #bilan(etalonnage) {
    const bloc = creer("figure", { classe: "bilan" });
    bloc.append(creer("figcaption", { texte: "Bilan des contributions à la variance" }));
    const liste = creer("ul");
    for (const { symbole, part } of etalonnage.contributions) {
      const item = creer("li");
      const barre = creer("span", { classe: "barre-contribution" });
      barre.style.width = `${part}%`;
      const piste = creer("span", { classe: "piste-contribution" });
      piste.append(barre);
      item.append(creer("var", { texte: symbole }), piste, creer("span", { classe: "part", texte: `${Nombre.formaterDecimales(part, 1)}\u00a0%` }));
      liste.append(item);
    }
    bloc.append(liste);
    return bloc;
  }
}
