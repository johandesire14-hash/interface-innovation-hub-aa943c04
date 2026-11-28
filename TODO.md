# Avancement

- [x] **Importer le dépôt GitHub fourni dans le projet web Manus.** Les fichiers du dépôt ont été importés dans le projet.
- [x] **Lancer l’application importée et afficher son interface dans l’aperçu web Manus.** Le serveur est actif et l’origine de l’aperçu répond HTTP 200.
- [x] **Renouveler une session Supabase expirée au retour dans l’application au lieu de la supprimer immédiatement.** L’écran « Préparation de votre espace » suivi d’une déconnexion n’apparaît désormais que si le renouvellement échoue réellement. Test de régression ciblé et compilation réussis.

- [x] **Consommer l’état de navigation `openStudio` après l’ouverture initiale du formulaire afin qu’un rechargement après veille ne le rouvre pas indéfiniment.** Après enregistrement du produit, un réveil de l’aperçu ne doit pas réinitialiser l’utilisateur dans le formulaire de création. Cause : `openStudio: true` restait dans l’état d’historique après la fermeture locale du studio; le rechargement rejouait donc ce drapeau. La route le remplace maintenant par `false` dès son premier usage, en préservant les autres données de navigation. Test ciblé (4 tests) et compilation réussis.

- [x] **Séparer clairement la vue Parrains de l’entreprise de la vue personnelle de parrainage.** En entreprise, le créateur voit les personnes qui partagent les liens de ses produits sous le nom « Parrains ». En personnel, le parrain retrouve tous ses liens parrainés et, dans Revenus, voit chaque personne apportée, le produit associé et le gain calculé sur ses achats confirmés; remplacer « Taux de conversion » par « Produit » sans inventer de données de conversion. Les achats confirmés sont groupés par personne et produit; les achats en attente n’ajoutent aucun gain.
