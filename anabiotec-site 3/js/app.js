// Rubriques de calcul du semestre 1 de physique-chimie.
const RUBRIQUES = [
  {
    id: "mesure",
    menu: "Mesure et qualité",
    titre: "Erreurs de mesure, indicateurs qualité, incertitude de mesure",
    pages: [PAGE_ERREURS, PAGE_QUALITE, PAGE_INCERTITUDE, PAGE_ETALONNAGE_SOLUTION],
  },
  {
    id: "solutions",
    menu: "Solutions",
    titre: "Préparation de solutions",
    pages: [PAGE_DISSOLUTION, PAGE_DILUTION],
  },
  {
    id: "chromatographie",
    menu: "Chromatographie",
    titre: "Chromatographie",
    pages: [PAGE_CHROMATOGRAMME, PAGE_QUANTITATIF],
  },
];

const SEMESTRES = [1, 2, 3, 4];
const MATIERES = [
  { id: "physique-chimie", titre: "Physique-chimie", semestres: { 1: RUBRIQUES } },
  { id: "biochimie", titre: "Biochimie", semestres: {} },
  { id: "biologie", titre: "Biologie", semestres: {} },
  { id: "microbiologie", titre: "Microbiologie", semestres: {} },
  { id: "mathematiques", titre: "Mathématiques", semestres: {} },
];
const COURS_PHYSIQUE_CHIMIE = [
  { id: "preparation-de-solutions", titre: "Préparation de solutions", pages: [PAGE_DISSOLUTION, PAGE_DILUTION] },
  { id: "chromatographie", titre: "Chromatographie", pages: [PAGE_CHROMATOGRAMME, PAGE_QUANTITATIF] },
  {
    id: "metrologie", titre: "Métrologie", sections: [
      { id: "analyse", titre: "Analyse", pages: [PAGE_ETALONNAGE_SOLUTION] },
      { id: "erreur-de-mesure", titre: "Erreur de mesure", pages: [PAGE_ERREURS] },
      { id: "indicateurs-de-qualite", titre: "Indicateurs de qualité", pages: [PAGE_QUALITE] },
      { id: "incertitude-de-mesure", titre: "Incertitude de mesure", pages: [PAGE_INCERTITUDE] },
    ],
  },
];
const CREDITS_FONDS = [
  ["Physique-chimie", "Verrerie graduée d’Alessandri (1895)", "valeg96", "Graduated_chemical_glassware_(Alessandri_1895.1).png", "Domaine public"],
  ["Biochimie", "Myoglobine", "AzaToth", "Myoglobin.png", "Domaine public"],
  ["Biologie", "Épiderme végétal au microscope", "Moonchan93", "Plant_Epidermis_Microscopy.jpg", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0/"],
  ["Microbiologie", "Saccharomyces cerevisiae au microscope électronique", "Mogana Das Murtey et Patchamuthu Ramasamy", "Saccharomyces_cerevisiae_SEM.jpg", "CC BY 3.0", "https://creativecommons.org/licenses/by/3.0/"],
];
const PAGES = MATIERES.flatMap((matiere) => Object.values(matiere.semestres).flatMap(
  (rubriques) => rubriques.flatMap((rubrique) => rubrique.pages),
));

// Les identifiants servent d'ancres et de cibles aux boutons : un doublon casserait la navigation.
const IDENTIFIANTS = PAGES.flatMap((page) => [page.id, ...page.outils.map((outil) => outil.id)]);
const DOUBLONS = IDENTIFIANTS.filter((id, index) => IDENTIFIANTS.indexOf(id) !== index);
if (DOUBLONS.length > 0) throw new Error(`Identifiants en double dans le catalogue : ${DOUBLONS.join(", ")}`);

const TYPES_OUTILS = {
  formule: OutilFormule,
  serie: OutilSerie,
  ecarts: OutilEcarts,
  aberrants: OutilAberrants,
  etalonnage: OutilEtalonnage,
  composee: OutilComposee,
  etalonnageSolution: OutilEtalonnageSolution,
};

// Liste des pages d'une rubrique et de leurs calculs.
function plan(rubrique, classe) {
  const conteneur = creer("div", { classe });
  for (const page of rubrique.pages) {
    const colonne = creer("div", { classe: "plan-colonne" });
    const titre = creer("a", { classe: "plan-page", texte: page.titre, attributs: { href: `#/${page.id}` } });
    colonne.append(titre, listeCalculs(page));
    conteneur.append(colonne);
  }
  return conteneur;
}

function onglets(rubrique) {
  const nav = creer("nav", { classe: "onglets", attributs: { "aria-label": rubrique.titre } });
  for (const page of rubrique.pages) {
    nav.append(creer("a", { texte: page.titre, attributs: { href: `#/${page.id}`, "data-lien-page": page.id } }));
  }
  return nav;
}

function listeCalculs(page) {
  const liste = creer("ul");
  for (const definition of page.outils) {
    const item = creer("li");
    item.append(creer("a", { texte: definition.titre, attributs: { href: lienOutil(page, definition) } }));
    liste.append(item);
  }
  return liste;
}

function construirePage(rubrique, page, matiere, semestre) {
  const section = creer("section", { classe: "page", attributs: { "aria-labelledby": `titre-${page.id}`, "data-navigation": "calcul" } });
  section.dataset.matiere = matiere.id;
  const sommaire = creer("nav", { classe: "sommaire", attributs: { "aria-label": "Calculs de la rubrique" } });
  sommaire.append(listeCalculs(page));
  section.append(
    creer("a", { classe: "retour-rubrique", texte: `${matiere.titre} · Semestre ${semestre}`, attributs: { href: `#/${matiere.id}/semestre-${semestre}` } }),
    onglets(rubrique), creer("h1", { texte: page.titre, attributs: { id: `titre-${page.id}` } }), sommaire,
  );
  return section;
}

function construireCalcul(page, definition, sources, matiere) {
  const outil = new TYPES_OUTILS[definition.type](definition, sources, page);
  const retour = creer("a", { classe: "retour-rubrique", texte: page.titre, attributs: { href: `#/${page.id}` } });
  outil.element.prepend(retour);
  outil.element.dataset.navigation = "calcul";
  outil.element.dataset.matiere = matiere.id;
  return outil;
}

function liensMatieres() {
  return MATIERES.map(({ id, titre }) => creer("a", {
    texte: titre, attributs: { href: `#/${id}/semestre-1`, "data-lien-page": id },
  }));
}

function construireAccueil() {
  const section = creer("section", { classe: "accueil" });
  const entete = creer("div", { classe: "entete-accueil entete-matieres" });
  const navigation = creer("nav", { classe: "acces-accueil acces-matieres", attributs: { "aria-label": "Choisir une matière" } });
  navigation.append(...liensMatieres());
  entete.append(creer("h1", { texte: "BTSa ANABIOTEC" }), navigation);
  section.append(entete);
  return section;
}

function ongletsMatiere(matiere, actif, semestre) {
  return ongletsRessources([
    { id: "calcul", titre: "Calculs" },
    { id: "cours", titre: "Cours" },
    { id: "travaux-pratiques", titre: "Travaux pratiques" },
    { id: "historique", titre: "Historique" }
  ], actif, "Rubriques de la matière", (id) => id === "calcul"
    ? `#/${matiere.id}/semestre-${semestre}`
    : id === "historique" ? "#/historique" : `#/${id}/${matiere.id}-semestre-${semestre}`);
}

function semestresMatiere(matiere, actif, semestre) {
  const nav = creer("nav", { classe: "onglets onglets-semestres", attributs: { "aria-label": "Semestres" } });
  for (const numero of SEMESTRES) {
    const href = actif === "calcul" ? `#/${matiere.id}/semestre-${numero}` : `#/${actif}/${matiere.id}-semestre-${numero}`;
    const lien = creer("a", { texte: `Semestre ${numero}`, attributs: { href } });
    if (numero === semestre) lien.setAttribute("aria-current", "page");
    nav.append(lien);
  }
  return nav;
}

function construireMatiere(matiere, semestre) {
  const rubriques = matiere.semestres[semestre] ?? [];
  const section = creer("section", { classe: "accueil" });
  section.dataset.matiere = matiere.id;
  if (rubriques.length) section.dataset.navigation = "calcul";
  const entete = creer("div", { classe: "entete-accueil" });
  const introduction = creer("div");
  introduction.append(creer("h1", { texte: matiere.titre }));
  const acces = creer("nav", { classe: "acces-accueil", attributs: { "aria-label": "Accès directs" } });
  if (rubriques.length) {
    introduction.append(document.getElementById("recherche-accueil-modele").content.cloneNode(true));
  }
  acces.append(creer("a", { texte: "Toutes les matières", attributs: { href: "#/" } }));
  entete.append(introduction, acces);
  section.append(entete, ongletsMatiere(matiere, "calcul", semestre), semestresMatiere(matiere, "calcul", semestre));
  if (!rubriques.length) section.append(creer("p", { texte: "Aucune fiche pour ce semestre." }));
  for (const rubrique of rubriques) {
    const catalogue = creer("section", { classe: "catalogue-accueil" });
    catalogue.append(creer("h2", { classe: "plan-titre", texte: rubrique.menu }), plan(rubrique, "plan"));
    section.append(catalogue);
  }
  return section;
}

function ongletsRessources(liste, actif, libelle, route) {
  const nav = creer("nav", { classe: "onglets onglets-ressources", attributs: { "aria-label": libelle } });
  for (const { id, titre } of liste) {
    const lien = creer("a", { texte: titre, attributs: { href: route(id) } });
    if (id === actif) lien.setAttribute("aria-current", "page");
    nav.append(lien);
  }
  return nav;
}

function construireRessources(titre, route, matiere, semestre = 1) {
  const section = creer("section", { classe: "accueil ressources" });
  section.dataset.matiere = matiere.id;
  const entete = creer("div", { classe: "entete-accueil" });
  const introduction = creer("div");
  introduction.append(creer("h1", { texte: matiere.titre }));
  introduction.append(creer("p", { texte: titre }));
  const acces = creer("nav", { classe: "acces-accueil", attributs: { "aria-label": "Accès directs" } });
  acces.append(creer("a", { texte: "Toutes les matières", attributs: { href: "#/" } }));
  entete.append(introduction, acces);
  section.append(entete, ongletsMatiere(matiere, route, semestre), semestresMatiere(matiere, route, semestre));
  return section;
}

function construireCours(matiere, theme, chapitre, semestre = 1) {
  const section = construireRessources("Cours", "cours", matiere, semestre);
  if (!theme) {
    section.append(creer("p", { texte: "Aucun cours pour le moment." }));
    return section;
  }
  section.append(ongletsRessources(COURS_PHYSIQUE_CHIMIE, theme.id, "Cours de physique-chimie", (id) => `#/cours/${id}`));
  if (theme.sections) {
    section.append(ongletsRessources(theme.sections, chapitre.id, "Sous-thèmes de métrologie", (id) => `#/cours/metrologie-${id}`));
  }
  const bloc = creer("section", { classe: "catalogue-accueil" });
  bloc.append(creer("h2", { classe: "titre-semestre-cours", texte: "Semestre 1" }));
  for (const page of chapitre.pages) {
    const fiche = creer("details", { classe: "chapitre-cours" });
    fiche.append(creer("summary", { texte: page.titre }));
    const liste = creer("ul");
    for (const definition of page.outils) {
      const element = creer("li");
      element.append(creer("a", { texte: definition.titre, attributs: { href: `${lienOutil(page, definition)}/formules` } }));
      liste.append(element);
    }
    fiche.append(liste);
    bloc.append(fiche);
  }
  section.append(bloc);
  return section;
}

const COMPTES_RENDUS_TP = [
  [1, "Spectrométrie d'absorption atomique (SAA)", "Dosage du sodium, du potassium et du magnésium d'un lait"],
  [2, "Titrages automatisés : pH-métrie et conductimétrie", "Dosage de l'acide citrique dans un citron et d'acide acétique dans un vinaigre"],
  [3, "Chromatographie liquide haute performance (CLHP)", "Dosage de caféine dans un cola"],
  [5, "Chromatographie ionique", "Dosage d'acide phosphorique dans un cola"],
  [6, "Spectrométrie UV", "Extraction liquide-liquide de la caféine et étalonnage de micropipette"],
];

function construireTravauxPratiques(matiere, semestre = 1) {
  const section = construireRessources("Travaux pratiques", "travaux-pratiques", matiere, semestre);
  if (matiere.id !== "physique-chimie" || semestre !== 1) {
    section.append(creer("p", { texte: "Aucun travail pratique publié pour le moment." }));
    return section;
  }
  const liste = creer("div", { classe: "liste-tp" });
  liste.style.cssText = "display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,190px),1fr));gap:1rem";
  const dialogue = document.createElement("dialog");
  dialogue.style.cssText = "width:min(1100px,96vw);height:90vh;max-height:90vh;padding:1rem;border:1px solid #c9bba8;border-radius:16px;background:#faf7f0;color:#302b25";
  const barre = document.createElement("div");
  barre.style.cssText = "display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:12px";
  const titreLecteur = document.createElement("strong");
  titreLecteur.style.flex = "1";
  const ouvrir = creer("a", { texte: "Plein écran / ouvrir le PDF", attributs: { target:"_blank", rel:"noopener" } });
  const fermer = creer("button", { texte:"Fermer", attributs:{type:"button"} });
  const lecteur = document.createElement("iframe");
  lecteur.title = "Lecteur du compte rendu";
  lecteur.style.cssText = "width:100%;height:calc(100% - 85px);border:0;background:white";
  fermer.addEventListener("click", () => dialogue.close());
  dialogue.addEventListener("close", () => lecteur.removeAttribute("src"));
  barre.append(titreLecteur, ouvrir, fermer);
  dialogue.append(barre, lecteur);
  const icones = {1:"⚗️",2:"🧪",3:"📈",5:"🔬",6:"💧"};
  for (const [numero, titre, detail] of COMPTES_RENDUS_TP) {
    const url = "documents/tp-physique-chimie/tp" + numero + ".pdf";
    const bloc = creer("button", { classe:"fiche-tp", attributs:{type:"button", "aria-label":"Consulter TP"+numero+" : "+titre} });
    bloc.style.cssText = "display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;min-height:180px;padding:20px;text-align:center;cursor:pointer;font:inherit;color:inherit";
    const icone = creer("span", { texte:icones[numero], attributs:{"aria-hidden":"true"} });
    icone.style.fontSize = "3rem";
    bloc.append(icone, creer("strong",{texte:"TP"+numero}), creer("span",{texte:titre}), creer("small",{texte:detail}));
    bloc.addEventListener("click", () => {
      titreLecteur.textContent = "TP"+numero+" : "+titre;
      ouvrir.href = url;
      lecteur.src = url;
      dialogue.showModal();
    });
    liste.append(bloc);
  }
  section.append(liste, dialogue);
  return section;
}

function construireCreditsImages() {
  const section = creer("section", { classe: "page" });
  const liste = creer("ul");
  for (const [matiere, titre, auteur, fichier, licence, adresseLicence] of CREDITS_FONDS) {
    const item = creer("li");
    const source = creer("a", { texte: titre, attributs: { href: `https://commons.wikimedia.org/wiki/File:${fichier}` } });
    const droit = adresseLicence ? creer("a", { texte: licence, attributs: { href: adresseLicence } }) : licence;
    item.append(`${matiere} · `, source, ` · ${auteur} · `, droit);
    liste.append(item);
  }
  section.append(
    creer("h1", { texte: "Crédits des images" }),
    creer("p", { texte: "Images adaptées en tons beiges à partir de Wikimedia Commons. Les adaptations sont distribuées sous les licences indiquées." }),
    liste,
  );
  return section;
}

function demarrer() {
  const sources = new Sources();
  const vues = new Map([["", construireAccueil()]]);
  const calculs = new Map();
  const historique = new HistoriqueCalculs(calculs);
  vues.set("historique", historique.element);
  vues.set("credits-images", construireCreditsImages());
  const physique = MATIERES[0];
  for (const theme of COURS_PHYSIQUE_CHIMIE) {
    const chapitres = theme.sections ?? [theme];
    for (const chapitre of chapitres) {
      const id = theme.sections ? `${theme.id}-${chapitre.id}` : theme.id;
      const vue = construireCours(physique, theme, chapitre);
      vues.set(`cours/${id}`, vue);
      if (theme.sections && chapitre === chapitres[0]) vues.set(`cours/${theme.id}`, vue);
    }
  }
  const coursPhysique = vues.get(`cours/${COURS_PHYSIQUE_CHIMIE[0].id}`);
  vues.set("cours", coursPhysique);
  vues.set(`cours/${physique.id}`, coursPhysique);
  for (const matiere of MATIERES) {
    if (matiere !== physique) vues.set(`cours/${matiere.id}`, construireCours(matiere));
    const travaux = construireTravauxPratiques(matiere);
    vues.set(`travaux-pratiques/${matiere.id}`, travaux);
    if (matiere === physique) vues.set("travaux-pratiques", travaux);
    for (const semestre of SEMESTRES) {
      vues.set(`cours/${matiere.id}-semestre-${semestre}`, semestre === 1 ? vues.get(`cours/${matiere.id}`) : construireCours(matiere, undefined, undefined, semestre));
      vues.set(`travaux-pratiques/${matiere.id}-semestre-${semestre}`, semestre === 1 ? travaux : construireTravauxPratiques(matiere, semestre));
      const vue = construireMatiere(matiere, semestre);
      vues.set(`${matiere.id}/semestre-${semestre}`, vue);
      if (semestre === 1) vues.set(matiere.id, vue);
      for (const rubrique of matiere.semestres[semestre] ?? []) {
        for (const page of rubrique.pages) {
          vues.set(page.id, construirePage(rubrique, page, matiere, semestre));
          for (const definition of page.outils) {
            const route = `${page.id}/${definition.id}`;
            const outil = construireCalcul(page, definition, sources, matiere);
            outil.enregistrer = () => historique.enregistrer(route);
            calculs.set(route, outil);
            historique.ajouterComparaison(route, outil);
            vues.set(route, outil.element);
          }
        }
      }
    }
  }
  vues.set("calcul", vues.get("physique-chimie/semestre-1"));
  document.querySelector("main").append(...new Set(vues.values()));

  const menuMatieres = document.getElementById("menu-matieres");
  menuMatieres.append(...liensMatieres());
  new MenuDeroulant(document.getElementById("bouton-matieres"), menuMatieres);
  const navigation = [
  ];
  document.getElementById("menus").append(...navigation.map(([id, titre]) => creer("a", {
    classe: "menu-bouton lien-entete", texte: titre, attributs: { href: `#/${id}`, "data-lien-page": id },
  })));
  new Recherche(document.getElementById("recherche"), document.getElementById("recherche-liste"), PAGES);
  new Recherche(document.getElementById("recherche-accueil"), document.getElementById("recherche-accueil-liste"), PAGES);
  document.querySelector(".evitement").addEventListener("click", (e) => {
    e.preventDefault();
    document.querySelector("main").focus();
  });
  const routeur = new Routeur(vues, (ancienneRoute, nouvelleRoute, panneau) => {
    historique.enregistrer(ancienneRoute);
    if (nouvelleRoute === "historique") historique.afficher();
    if (panneau === "formules") calculs.get(nouvelleRoute)?.afficherPanneau(panneau);
  });
  window.addEventListener("pagehide", () => historique.enregistrer(routeur.route));
  routeur.afficher();
}

demarrer();
