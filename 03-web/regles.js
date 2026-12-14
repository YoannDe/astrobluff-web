// Généré par outils/sync_regles.py depuis regles.json : ne pas modifier à la main.
window.ASTRO_REGLES = {
 "version": "0.8",
 "meta": {
  "name": "AstroBluff",
  "playersBase": [
   2,
   4
  ],
  "playersWithConvoy": [
   2,
   6
  ],
  "durationMin": 20,
  "minAge": 10,
  "bluffTokens": {
   "count": 30,
   "value": 1,
   "fr": "30 jetons Bluff recto +1 / verso −1 (ou des pièces)",
   "en": "30 Bluff tokens, +1 front / −1 back (or coins)"
  }
 },
 "deckBase": {
  "Colon": 8,
  "Habitat": 7,
  "Minerai": 9,
  "Terraformeur": 6,
  "Avarie": 8,
  "Propulseur": 4,
  "Sonde": 6,
  "Grappin": 6,
  "Abordage": 4
 },
 "deckConvoyExtra": {
  "Colon": 3,
  "Habitat": 3,
  "Minerai": 3,
  "Terraformeur": 2,
  "Avarie": 3,
  "Propulseur": 2,
  "Sonde": 2,
  "Grappin": 1,
  "Abordage": 1
 },
 "deckContrebandeExtra": {
  "Leurre": 4,
  "Contrebandier": 4
 },
 "duos": [
  "Propulseur",
  "Sonde",
  "Grappin",
  "Abordage",
  "Contrebandier"
 ],
 "colonyFamilies": [
  "Colon",
  "Habitat",
  "Minerai",
  "Terraformeur"
 ],
 "announceLabels": [
  "Colon",
  "Habitat",
  "Minerai",
  "Terraformeur",
  "Duo",
  "Avarie"
 ],
 "scoring": {
  "colonScale": [
   0,
   0,
   1,
   3,
   6,
   10,
   15,
   21,
   28,
   36,
   45,
   55
  ],
  "habitatMin": 3,
  "habitatMinThalassa": 2,
  "habitatPointsEach": 2,
  "mineraiPointsEach": 1,
  "mineraiKeplerMin": 3,
  "mineraiKeplerPointsEach": 2,
  "terraformeurPointsEach": 1,
  "terraformeurMajorityMin": 2,
  "terraformeurMajorityBonus": 4,
  "terraformeurMajorityBonusCendre": 6,
  "terraformeurFantomeMin": 2,
  "terraformeurFantomePointsEach": 3,
  "avariePointsEach": -2,
  "avarieMarchePointsEach": -3,
  "avarieFosseMin": 3,
  "avarieFossePointsEach": 3,
  "colonyBonus": 2,
  "colonyBonusArche": 4,
  "colonyBonusCristal": 5,
  "duoPointsBase": 3,
  "duoPointsMarche": 4,
  "duoSalvageOrionPoints": 2,
  "poseBonusSoloFirst": 1,
  "orbitBonusSoloFirst": 2,
  "thresholdDeltaHyperion": -1,
  "thresholdDeltaCristal": 1,
  "gravityColonPointsEach": 2,
  "majorityTieRule": "strict"
 },
 "bluff": {
  "blindBetBonus": 2,
  "blindBetBonusVoileOrEclipse": 3,
  "trapRewardPoser": 2,
  "trapRewardNova": 3,
  "inspectLieInspector": 2,
  "inspectLiePoser": -2,
  "inspectTruthInspector": -2,
  "inspectTruthInspectorKael": -1,
  "inspectTruthPoser": 2,
  "decoyInspectPoser": 3,
  "decoyInspectInspector": -2
 },
 "duosEffects": {
  "Propulseur": {
   "fr": "Largage express : larguez gratuitement 1 carte de votre main face cachée sur le Sas scellé avec une annonce (ou piochez 1 carte).",
   "en": "Express Jettison: dump 1 card from your hand face-down onto the Sealed Airlock with a claim for free (or draw 1 card)."
  },
  "Sonde": {
   "fr": "Espionnez en secret le dessus du Sas scellé et regardez les 2 premières cartes de la pioche pour en garder 1 (3 cartes si le Sas scellé est vide).",
   "en": "Secretly peek at the top Sealed Airlock card and draw 1 from the top 2 deck cards (top 3 if Sealed Airlock is empty)."
  },
  "Grappin": {
   "fr": "Fouillez un sas (ouvert ou scellé) en secret, prenez 1 carte, remettez les autres dans le même ordre et sens.",
   "en": "Secretly search either Airlock, take 1 card, and return the rest in the same order and facing."
  },
  "Abordage": {
   "fr": "Piratez le Sas scellé : regardez secrètement sa carte du dessus, remplacez son annonce et devenez l'annonceur (si vide : volez 1 carte au hasard).",
   "en": "Hijack the Sealed Airlock: secretly peek at its top card, replace its claim and become the claimer (if empty: steal 1 random card)."
  }
 },
 "playersConfig": {
  "2": {
   "threshold": 11,
   "target": 46,
   "round1Comp": [
    0,
    0
   ]
  },
  "3": {
   "threshold": 10,
   "target": 38,
   "round1Comp": [
    0,
    0,
    1
   ]
  },
  "4": {
   "threshold": 9,
   "target": 32,
   "round1Comp": [
    0,
    0,
    1,
    2
   ]
  },
  "5": {
   "threshold": 8,
   "target": 28,
   "round1Comp": [
    0,
    0,
    1,
    1,
    2
   ]
  },
  "6": {
   "threshold": 8,
   "target": 26,
   "round1Comp": [
    0,
    0,
    1,
    1,
    2,
    2
   ]
  }
 },
 "planetsBase": [
  {
   "id": "aurore",
   "fr": "Aurore IV",
   "en": "Aurora IV",
   "ruleFr": "Règles standard sans modificateur.",
   "ruleEn": "Standard rules with no modifier."
  },
  {
   "id": "thalassa",
   "fr": "Thalassa",
   "en": "Thalassa",
   "ruleFr": "Habitats dès 2 modules (2:4, 3:6, 4:8…).",
   "ruleEn": "Habitats score 2 pts each from 2+ modules."
  },
  {
   "id": "kepler",
   "fr": "Képler-Or",
   "en": "Kepler-Gold",
   "ruleFr": "Dès 3 Minerais en main, chacun vaut 2 points.",
   "ruleEn": "With 3+ Ore in hand, each Ore is worth 2 pts."
  },
  {
   "id": "cendre",
   "fr": "Cendre Rouge",
   "en": "Red Ash",
   "ruleFr": "Majorité stricte des Terraformeurs = +6.",
   "ruleEn": "Strict Terraformer majority pays +6 pts."
  },
  {
   "id": "voile",
   "fr": "Nébuleuse Voile",
   "en": "Veil Nebula",
   "ruleFr": "Prime de pari sur le Sas scellé = +3 en Bluff.",
   "ruleEn": "Blind Bet on the Sealed Airlock pays +3 Bluff."
  },
  {
   "id": "orion",
   "fr": "Épave d'Orion",
   "en": "Orion's Wreck",
   "ruleFr": "2 Duos différents = paire à 2 pts (sans effet). Paires identiques : 3 pts + effet.",
   "ruleEn": "Any 2 different Duos can pair for 2 pts (no effect). Matching pairs: 3 pts + effect."
  },
  {
   "id": "fosse",
   "fr": "Fosse Solaire",
   "en": "Solar Rift",
   "ruleFr": "3 Avaries ou plus en main s'inversent et valent +3 pts chacune (au lieu de −2) !",
   "ruleEn": "3+ Malfunctions in hand flip and score +3 pts each (instead of −2)!"
  },
  {
   "id": "arche",
   "fr": "Arche Nouvelle",
   "en": "New Ark",
   "ruleFr": "Bonus Colonie autonome = +4 points.",
   "ruleEn": "Complete Colony bonus increases to +4 pts."
  },
  {
   "id": "hyperion",
   "fr": "Hyperion",
   "en": "Hyperion",
   "ruleFr": "À la révélation, chacun passe 1 carte à gauche ; seuil −1 (vérifié à l'annonce).",
   "ruleEn": "At reveal, everyone passes 1 card left; threshold −1 (checked when called)."
  }
 ],
 "planetsExt1": [
  {
   "id": "eclipse",
   "fr": "Éclipse Totale",
   "en": "Total Eclipse",
   "ruleFr": "Tout rejet de Scan va face cachée sur le Sas scellé. Prime de pari = +3.",
   "ruleEn": "All Scan discards go face-down to Sealed Airlock. Blind Bet = +3."
  },
  {
   "id": "marche",
   "fr": "Marché Noir",
   "en": "Black Market",
   "ruleFr": "Tous les Duos valent +4 pts, mais chaque Avarie vaut −3 pts.",
   "ruleEn": "All matching Duos score +4 pts, but Malfunctions cost −3 pts each."
  },
  {
   "id": "gravite",
   "fr": "Gravité Zéro",
   "en": "Zero Gravity",
   "ruleFr": "Chaque Colon vaut 2 points fixes (au lieu du barème progressif).",
   "ruleEn": "Each Colonist is worth a flat 2 pts (replaces progressive scale)."
  },
  {
   "id": "miroir",
   "fr": "Planète Miroir",
   "en": "Mirror Planet",
   "ruleFr": "Tous les gains et pertes de Bluff sont doublés (×2) cette manche.",
   "ruleEn": "All Bluff gains and losses are doubled (×2) this round."
  },
  {
   "id": "fantome",
   "fr": "Station Fantôme",
   "en": "Ghost Station",
   "ruleFr": "Pas de majorité Terraformeurs ; dès 2 Terraformeurs en main, chacun vaut 3 pts.",
   "ruleEn": "No Terraformer majority; with 2+ Terraformers, each scores 3 pts."
  },
  {
   "id": "cristal",
   "fr": "Ceinture de Cristal",
   "en": "Crystal Belt",
   "ruleFr": "Colonie autonome = +5 points, mais le seuil augmente de +1.",
   "ruleEn": "Complete Colony = +5 pts, but the threshold rises by +1."
  }
 ],
 "famEn": {
  "Colon": "Colonist",
  "Habitat": "Habitat",
  "Minerai": "Ore",
  "Terraformeur": "Terraformer",
  "Avarie": "Malfunction",
  "Propulseur": "Thruster",
  "Sonde": "Probe",
  "Grappin": "Grapple",
  "Abordage": "Boarding",
  "Leurre": "Decoy",
  "Contrebandier": "Smuggler",
  "Duo": "Duo"
 },
 "vocab": {
  "safePoints": {
   "fr": "Points sûrs",
   "en": "Safe Points"
  },
  "hiddenBonus": {
   "fr": "Bonus cachés",
   "en": "Hidden Bonuses"
  },
  "fullScore": {
   "fr": "Score complet",
   "en": "Full Score"
  },
  "threshold": {
   "fr": "seuil",
   "en": "threshold"
  }
 },
 "duosCard": {
  "Propulseur": {
   "titleFr": "Largage express",
   "titleEn": "Express Jettison",
   "fr": "Largue gratuitement 1 carte de ta main sur le Sas scellé, face cachée avec une annonce (sinon : pioche 1).",
   "en": "Jettison 1 hand card face-down onto the Sealed Airlock with a claim, for free (or draw 1 card)."
  },
  "Sonde": {
   "titleFr": "Espionnage",
   "titleEn": "Spy",
   "fr": "Regarde en secret la carte scellée du dessus, puis 2 cartes de la pioche : gardes-en 1 (3 si rien à espionner).",
   "en": "Secretly peek at the top sealed card, then look at 2 deck cards and keep 1 (3 if nothing to peek)."
  },
  "Grappin": {
   "titleFr": "Fouille de sas",
   "titleEn": "Airlock Search",
   "fr": "Fouille un sas en secret (même face cachée), prends-en 1, remets les autres dans le même ordre et sens.",
   "en": "Secretly search either Airlock (even face-down), take 1, return the rest in the same order and facing."
  },
  "Abordage": {
   "titleFr": "Piratage d'annonce",
   "titleEn": "Claim Hijack",
   "fr": "Regarde en secret la carte scellée du dessus et remplace son annonce par la tienne (sinon : vole 1 carte).",
   "en": "Secretly peek at the top sealed card and replace its claim with yours (else: steal 1 random card)."
  }
 }
};
