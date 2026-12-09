// Concentration d'une solution, étalonnée par titrage d'un étalon pesé, avec bilan d'incertitude.

const Eau = {
  // Masse volumique de l'eau en g/mL, formule de Tanaka et al. (Metrologia, 2001), valable de 0 à 40 °C.
  masseVolumique(temperature) {
    if (temperature < 0 || temperature > 40) {
      throw new Error("La température doit être comprise entre 0 et 40 °C pour calculer la masse volumique de l'eau.");
    }
    const t = temperature;
    return 0.99997495 * (1 - ((t - 3.983035) ** 2 * (t + 301.797)) / (522528.9 * (t + 69.34881)));
  },
};

// La répétabilité d’une délivrance est l’écart-type des volumes déduits des pesées d’eau.
class VerrerieEtalonnee {
  constructor(nom, pesees, masseVolumique) {
    if (pesees.length < 2) throw new Error(`${nom} : il faut au moins 2 pesées pour estimer la répétabilité.`);
    this.serie = new Serie(pesees.map((masse) => masse / masseVolumique));
  }

  get repetabilite() {
    return this.serie.ecartType;
  }
}

class EtalonnageSolution {
  constructor({
    masseMolaire, rapportStoechiometrique, masse, purete, demiEtenduePurete,
    resolutionBalance, lineariteBalance, repetabiliteBalance, temperature,
    volumeFiole, toleranceFiole, volumePipette, tolerancePipette, toleranceBurette, graduationBurette,
    peseesFiole, peseesPipette, peseesBurette, volumesEquivalence, uniteEquivalence = "mL",
    incertitudeFioleReference, incertitudePipetteReference, incertitudeEquivalenceReference,
  }) {
    exigerNonNul(masseMolaire, "La masse molaire M de l'étalon");
    exigerNonNul(rapportStoechiometrique, "Le rapport stœchiométrique z");
    this.masseMolaire = masseMolaire;
    this.rapportStoechiometrique = rapportStoechiometrique;
    if (purete <= 0 || purete > 100) throw new Error("La pureté P doit être comprise entre 0 et 100 %.");
    exigerNonNul(masse, "La masse pesée m");
    exigerNonNul(volumeFiole, "Le volume de la fiole");
    exigerNonNul(volumePipette, "Le volume de la pipette");
    if (volumesEquivalence.length === 0) throw new Error("Saisissez au moins un volume à l'équivalence.");

    this.masse = masse;
    this.purete = purete;
    this.incertitudeMasse = Math.hypot(
      Incertitudes.pourLectures(Incertitudes.resolution(resolutionBalance), 2),
      Incertitudes.limitesRectangulaires(lineariteBalance),
      repetabiliteBalance,
    );
    this.demiEtenduePurete = demiEtenduePurete;
    this.masseVolumique = Eau.masseVolumique(temperature);
    this.fiole = new VerrerieEtalonnee("Fiole", peseesFiole, this.masseVolumique);
    this.pipette = new VerrerieEtalonnee("Pipette", peseesPipette, this.masseVolumique);
    this.burette = new VerrerieEtalonnee("Burette", peseesBurette, this.masseVolumique);
    this.volumeFiole = volumeFiole;
    this.volumePipette = volumePipette;
    const volumesEnMl = uniteEquivalence === "L" ? volumesEquivalence.map((volume) => volume * 1000) : volumesEquivalence;
    const serieEquivalence = volumesEnMl.length > 1 ? new Serie(volumesEnMl) : null;
    this.volumeEquivalence = serieEquivalence?.moyenne ?? volumesEnMl[0];

    const typeA = serieEquivalence?.incertitudeTypeA ?? 0;
    this.incertitudeEquivalence = incertitudeEquivalenceReference ?? Math.hypot(
      this.burette.repetabilite,
      Incertitudes.toleranceVerrerie(toleranceBurette),
      Incertitudes.pourLectures(Incertitudes.resolution(graduationBurette), 2),
      typeA,
    );
    this.incertitudeFiole = incertitudeFioleReference ?? Math.hypot(
      this.fiole.repetabilite, Incertitudes.toleranceVerrerie(toleranceFiole),
    );
    this.incertitudePipette = incertitudePipetteReference ?? Math.hypot(
      this.pipette.repetabilite, Incertitudes.toleranceVerrerie(tolerancePipette),
    );
  }

  // Cb = z × (m × P/100 / M) × (Va / V) / Veq, volumes en mL ; z = mol de solution titrante par mol d'étalon
  get concentration() {
    const quantiteEtalon = (this.masse * this.purete) / 100 / this.masseMolaire;
    const quantitePrelevee = (quantiteEtalon * this.volumePipette) / this.volumeFiole;
    exigerNonNul(this.volumeEquivalence, "Le volume à l'équivalence");
    return (this.rapportStoechiometrique * quantitePrelevee) / (this.volumeEquivalence / 1000);
  }

  get grandeurs() {
    return [
      { symbole: "Veq", libelle: "Volume moyen à l'équivalence", valeur: this.volumeEquivalence, incertitude: this.incertitudeEquivalence },
      { symbole: "Va", libelle: "Volume prélevé à la pipette", valeur: this.volumePipette, incertitude: this.incertitudePipette },
      { symbole: "V", libelle: "Volume de la fiole", valeur: this.volumeFiole, incertitude: this.incertitudeFiole },
      { symbole: "P", libelle: "Pureté de l'étalon", valeur: this.purete, incertitude: Incertitudes.limitesRectangulaires(this.demiEtenduePurete) },
      { symbole: "m", libelle: "Masse d'étalon pesée", valeur: this.masse, incertitude: this.incertitudeMasse },
    ];
  }

  get incertitudeRelative() {
    return Incertitudes.composeeRelative(this.grandeurs.map(({ valeur, incertitude }) => ({ valeur, incertitude })));
  }

  get incertitude() {
    return this.incertitudeRelative * this.concentration;
  }

  // Part de chaque grandeur dans la variance relative, en %, de la plus forte à la plus faible.
  get contributions() {
    const variance = this.incertitudeRelative ** 2;
    return this.grandeurs
      .map(({ symbole, valeur, incertitude }) => ({ symbole, part: variance === 0 ? 0 : ((incertitude / valeur) ** 2 / variance) * 100 }))
      .sort((a, b) => b.part - a.part);
  }
}
