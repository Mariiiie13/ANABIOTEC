const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const scripts = [
  "nombre", "texte", "calculs", "chimie", "mathml",
  "etalonnage-solution", "catalogue/etalonnage-solution",
];
const source = scripts.map((nom) => fs.readFileSync(path.join(__dirname, "..", "js", nom + ".js"), "utf8")).join("\n");
const { Nombre, EtalonnageSolution, donnees } = vm.runInNewContext(source + `
  const definition = PAGE_ETALONNAGE_SOLUTION.outils[0];
  const donnees = Object.fromEntries([...definition.champs, ...definition.incertitudesReference]
    .filter(({ nom }) => nom in definition.jeuValidation)
    .map(({ nom, type }) => {
      const texte = definition.jeuValidation[nom];
      return [nom, type === "liste" ? Nombre.lireListe(texte) : Nombre.lire(texte)];
    }));
  const hpk = Molecules.chercher("HPK")[0];
  donnees.masseMolaire = Number(hpk.masseMolaire.toFixed(2));
  donnees.rapportStoechiometrique = hpk.z;
  ({ Nombre, EtalonnageSolution, donnees });
`);

test("Le jeu HPK retrouve les valeurs affichées sur la feuille", () => {
  const etalonnage = new EtalonnageSolution(donnees);
  const decimales = Nombre.formaterDecimales;
  assert.equal(decimales(etalonnage.masseVolumique, 5), "0,99777");
  assert.equal(decimales(etalonnage.fiole.repetabilite, 4), "0,0075");
  assert.equal(decimales(etalonnage.pipette.repetabilite, 4), "0,0054");
  assert.equal(decimales(etalonnage.burette.repetabilite, 4), "0,0101");
  assert.equal(decimales(etalonnage.volumeEquivalence, 3), "10,112");
  assert.equal(decimales(100 * etalonnage.incertitudeRelative, 2), "0,33");
  assert.equal(
    Array.from(etalonnage.contributions, ({ symbole, part }) => `${symbole} ${decimales(part, 1)}`).join("; "),
    "Veq 75,6; Va 15,8; V 5,3; P 3,1; m 0,2",
  );
  const resultat = Nombre.formaterAvecIncertitude(etalonnage.concentration, 2 * etalonnage.incertitude);
  assert.equal(resultat.valeur, "0,09904");
  assert.equal(resultat.incertitude, "0,00065");
});

test("Le bilan standard reste calculable sans les incertitudes de référence", () => {
  const {
    incertitudeFioleReference, incertitudePipetteReference, incertitudeEquivalenceReference, ...mesures
  } = donnees;
  const etalonnage = new EtalonnageSolution(mesures);
  assert.ok(Math.abs(etalonnage.volumeEquivalence - 10.112) < 1e-12);
  assert.equal(etalonnage.concentration, new EtalonnageSolution(donnees).concentration);
  assert.ok(Number.isFinite(etalonnage.incertitude));
  assert.notEqual(etalonnage.incertitudeEquivalence, incertitudeEquivalenceReference);
});

test("Le jeu HPK donne le même résultat si les volumes à l’équivalence sont saisis en litres", () => {
  const volumesEquivalence = donnees.volumesEquivalence.map((volume) => volume / 1000);
  const enLitres = new EtalonnageSolution({ ...donnees, volumesEquivalence, uniteEquivalence: "L" });
  const enMillilitres = new EtalonnageSolution(donnees);
  assert.equal(enLitres.volumeEquivalence, enMillilitres.volumeEquivalence);
  assert.equal(enLitres.concentration, enMillilitres.concentration);
  assert.equal(enLitres.incertitude, enMillilitres.incertitude);
});

test("Pour une saisie de 0,0102 L, l’incertitude de burette est rapportée à 10,2 mL", () => {
  const mesures = {
    ...donnees, volumesEquivalence: [0.0102], toleranceBurette: 0, graduationBurette: 0,
    incertitudeFioleReference: null, incertitudePipetteReference: null, incertitudeEquivalenceReference: null,
  };
  const enLitres = new EtalonnageSolution({ ...mesures, uniteEquivalence: "L" });
  const enMillilitres = new EtalonnageSolution(mesures);
  assert.ok(Math.abs(enLitres.volumeEquivalence - 10.2) < 1e-12);
  assert.equal(enLitres.incertitudeEquivalence, enMillilitres.incertitudeEquivalence);
  assert.equal(Nombre.formaterPrecis(enLitres.concentration), "0,098181");
  assert.ok(enLitres.incertitudeRelative < 0.002);
  const resultatSansConversion = Nombre.formaterAvecIncertitude(enMillilitres.concentration, 2 * enMillilitres.incertitude);
  assert.equal(resultatSansConversion.valeur, "98");
  assert.equal(resultatSansConversion.incertitude, "195");
});
