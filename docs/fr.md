# LaCrosse View

Retrouvez vos capteurs et stations météo LaCrosse View dans Gladys : température, humidité, pression atmosphérique, vent, pluie et sondes de fuite d’eau, lus depuis le cloud LaCrosse.

## Avant de commencer

- Vos capteurs doivent déjà être installés dans l’application mobile **LaCrosse View**, avec une passerelle LaCrosse ou une station connectée qui envoie leurs mesures dans le cloud.
- Il vous faut l’e-mail et le mot de passe de votre compte LaCrosse View. Il n’existe pas d’API locale : Gladys a besoin d’Internet pour lire les capteurs.

## Installation

1. Dans Gladys, ouvrez **Intégrations**, puis le store des intégrations externes.
2. Cherchez **LaCrosse View** et cliquez sur **Installer**.
3. Attendez le démarrage du conteneur : l’intégration apparaît dans la liste.

## Configuration

Ouvrez l’onglet **Configuration** de l’intégration :

- **E-mail** et **Mot de passe** : ceux de l’application LaCrosse View.
- **Emplacement** (facultatif) : le nom de l’emplacement LaCrosse View à importer, par exemple `Maison`. Laissez vide pour importer les capteurs de tous les emplacements.
- **Intervalle de rafraîchissement (s)** : fréquence de lecture de chaque capteur dans le cloud (120 s par défaut, 60 s minimum). Les capteurs LaCrosse envoient eux-mêmes une nouvelle mesure toutes les quelques minutes.
- **Hors ligne après (min)** : un capteur sans nouvelle mesure depuis cette durée est signalé hors ligne (60 min par défaut).

Enregistrez, puis cliquez sur **Tester la connexion** : le message indique le nombre de capteurs trouvés, ou la raison de l’échec de connexion.

## Appareils

Ouvrez l’onglet **Découverte** et ajoutez les capteurs voulus. Chaque capteur devient un appareil, avec une fonctionnalité par mesure qu’il fournit :

| Mesure LaCrosse                                                  | Fonctionnalité Gladys             |
| ---------------------------------------------------------------- | --------------------------------- |
| Température, indice de chaleur, ressenti, refroidissement éolien | Température (°C ou °F)            |
| Humidité                                                         | Humidité (%)                      |
| Pression atmosphérique                                           | Pression (hPa)                    |
| Vitesse / direction du vent                                      | Vitesse (km/h ou mph) / angle (°) |
| Pluie                                                            | Précipitations (mm ou pouces)     |
| Sonde humide/sec                                                 | Fuite d’eau (binaire)             |

Les unités sont celles choisies dans l’application LaCrosse View au moment de l’ajout de l’appareil. Une mesure plus ancienne que le délai hors ligne n’est pas publiée : une vieille valeur ne passe jamais pour une nouvelle.

## Scènes et tableaux de bord

**Déclencheurs de scène**

- **Capteur LaCrosse hors ligne** : un capteur n’a envoyé aucune nouvelle mesure pendant la durée configurée (pile vide, hors de portée…). Filtre sur un capteur, ou vide pour n’importe lequel. Variables : nom du capteur, minutes sans mesure.
- **Capteur LaCrosse de retour en ligne** : un capteur hors ligne envoie de nouveau des mesures. Variable : nom du capteur.
- **Connexion au cloud LaCrosse View perdue** : le compte ne peut plus être lu. Filtre sur la raison (connexion refusée, cloud injoignable). Variables : raison, message d’erreur.

Pour réagir à une valeur (trop chaud, eau détectée…), utilisez le déclencheur standard « état d’un appareil » sur la fonctionnalité.

**Action de scène**

- **Actualiser les capteurs LaCrosse** : lit maintenant un capteur, ou tous. Sorties : capteurs lus, en ligne et hors ligne.

**Widget de tableau de bord**

- **Capteurs LaCrosse View** : sans capteur choisi, une ligne par capteur avec sa température et son humidité (ou « Hors ligne », ou l’état de la sonde de fuite) ; avec un capteur choisi, ses mesures en direct, son état, l’âge de sa dernière mesure, son modèle et son emplacement. Le bouton **Actualiser** lit les capteurs tout de suite.

## Aide

Une question, un problème ? Posez-la sur le [forum de la communauté Gladys](https://community.gladysassistant.com) ou ouvrez une issue sur le [dépôt GitHub](https://github.com/prohand/gladys-lacrosse-view/issues).
