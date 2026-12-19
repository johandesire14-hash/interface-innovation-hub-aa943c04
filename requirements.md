# Exigences actuelles — Messagerie et affichage

- À chaque ouverture de l’onglet Messages ou de la messagerie Assistance / support, afficher d’abord la liste des conversations sans conversation sélectionnée. Les rafraîchissements ne choisissent jamais la première conversation automatiquement; une conversation ne s’ouvre qu’après une action explicite, et le retour ramène à la liste.
- Sur mobile, les champs de saisie textuelle utilisés par la messagerie ont une taille de texte d’au moins 16 px afin d’éviter le zoom automatique iOS.
- Préserver la charte Mansa / afhub dans la messagerie : fond `#050505`, surfaces `#111214`, bordures `#222429`, rayons de 16 px et vert actif unique `#00C805`.
- Le bouton retour reste circulaire et mesure 36 × 36 px; l’en-tête demeure transparent, sans bandeau distinct.
- Ne pas présenter d’écran ou d’indicateur de chargement à l’ouverture de la messagerie.
- Dans toute l’application, ne jamais remplacer une page ou une vue par un écran plein écran, un splash, un skeleton ou un message de transition « Chargement… ». Les données peuvent continuer à se charger en arrière-plan; conserver uniquement les états utiles à l’intérieur d’une action en cours, ainsi que les erreurs, validations et états vides.
