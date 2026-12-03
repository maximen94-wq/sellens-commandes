# SELLENS V16 — Vente uniquement / Netlify

Deux onglets : Vente et Archives commerciales. Suppression des lecteurs CG, IA, DA, cession et non-gage. Les informations de reprise présentes dans le BDC restent utilisées pour les calculs commerciaux. Le moteur de vente et les modèles sont repris de V15 sans modification métier. D1 reste sur Cloudflare avec le même identifiant et les mêmes secrets. Ne pas supprimer la base ni réimporter les archives.

1. Remplacer les fichiers du dépôt Cloudflare existant par ceux de ce dossier (supprimer les anciens fichiers de reprise). Déployer sur le Worker existant. Vérifier mandat, MAD, marge et archives sur son URL habituelle.
2. Dans Netlify, importer ce même dépôt GitHub comme nouveau site. Laisser la configuration netlify.toml définir le dossier publié et les fonctions. Aucun secret supplémentaire : la passerelle transmet l'identifiant et le mot de passe au Worker existant, sans les stocker. Ne pas utiliser un simple dépôt glisser-déposer : la fonction doit être déployée.
3. Tester l'URL Netlify, l'authentification, les trois téléchargements et les archives. La passerelle utilise le Worker existant ; elle n'est pas une migration complète vers Netlify. Les quotas gratuits des deux services s'appliquent.

Le déploiement réel, la génération des documents et l'authentification via Netlify restent à vérifier. Les barèmes intégrés sont ceux de V15, sans nouvel audit. La MAD conserve sa limite de sept accessoires supplémentaires et signale tout dépassement.

V16.3 : base V16.1 validée en ligne. EASY conditionnel non bloquant, avertissement dans la fiche et référentiel intégré en secours. Déployer public/marge.js, public/index.html et worker.js.
