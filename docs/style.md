# Charte « Clariv POV » (figée pour toutes les vidéos)

Un seul style, une seule mascotte, un seul éclairage. Toute nouvelle scène réutilise les composants de `src/pov/`.

## Image
- **Caméra = les yeux du spectateur** : hauteur 1,22 m (assis), focale 66°, légère « respiration » (oscillation lente ±6 mm, période ~4 s) et micro-décalages entre étapes. Jamais de plan extérieur au POV.
- **Mascotte unique : Léo**, mentor assis en face, qui parle à la caméra. Hoodie violet Clariv `#5B3FD0` avec logo « C », casque audio blanc autour du cou, cheveux bruns avec mèche, grands yeux simples, aucune texture réaliste de visage.
- **Mains du spectateur** : toujours la même peau `#E3AD87` et le même pull gris anthracite `#3A3D4A` à poignets côtelés. Elles tiennent / utilisent un objet par scène : téléphone, ordinateur, carnet, tasse, tablette.
- **Rendu** : 3D stylisé doux, formes arrondies, matières mates (tissu avec reflet de velours, peau satinée, écrans brillants), éclairage direct uniquement : ciel/sol doux + lumière clé chaude côté fenêtre + contre-jour froid, tonemapping ACES appliqué à chaque image (pas de lumière d'environnement : elle délave l'image).
- **Profondeur de champ** : décor rendu dans un calque séparé et flouté (10 px) ; table, Léo et mains nets.
- **Décors** (même kit de formes) : bureau à domicile, café, train, coworking, salle de visio, chambre d'étudiant.
- **Couleurs** : violet `#5B3FD0`, violet profond `#331F7C`, encre `#191B1D`, blanc ; couleurs des parcours (vidéo `#CD3A51`, sites `#1A76C4`, dev `#198268`) en accent selon le thème.
- **Cartes** (astuce / étape / checklist / chiffre sourcé) : blanc, coins 30 px, pastille violette, Inter 800. En haut de l'écran.
- **Sous-titres** : un mot à la fois, Inter 900, 112 px, blanc contour encre, au niveau du buste de Léo.

## Son (POV)
Tout est **généré par script** (aucun extrait de banque de sons → aucun problème de droits), graine fixe : même rendu à chaque fois.
- **Respiration du spectateur** : très discrète, inspiration/expiration lente sous la voix ; petite inspiration avant le hook, souffle bref à la réception d'un message.
- **Ambiance par décor** : bureau (silence de pièce, oiseaux lointains), café (brouhaha inintelligible, tasses, machine à café), train (roulement + rythme des rails), coworking (clavier lointain, ventilation), chambre (pluie sur la vitre).
- **Bruitages synchronisés** sur les actions : notification de téléphone, frappe au clavier, tasse posée, page tournée.
- **Mixage** : voix à -16 LUFS ; ambiance et bruitages baissés automatiquement sous la voix (ducking), jamais gênants pour la compréhension.
