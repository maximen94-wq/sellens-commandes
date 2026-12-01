# SELLENS V7 — version de test
Base V6 conservée. Déployer les fichiers du ZIP à la racine du dépôt. Ne pas supprimer les secrets ACCESS_USER / ACCESS_PASSWORD.

## D1
Créer une base sellens-commercial dans Cloudflare > D1. Exécuter schema.sql dans la console SQL. Ajouter une liaison D1 nommée DB au Worker (ou ajouter d1_databases dans wrangler.jsonc avec le véritable database_id). Redéployer. Sans liaison, la génération V6 reste disponible mais le référentiel ne fonctionne pas.

## Utilisation
Analyser le BDC, vérifier les données, cliquer Préparer la marge, rechercher les aides, sélectionner et contrôler les montants, cocher la validation, puis générer le ZIP. Sans préparation de marge, le ZIP contient les deux documents V6.
Les campagnes sont importées en JSON (tableau de lignes model, code, kind [rate/aid/charte], value [euros ou pourcentage entier], start/end ISO, source, conditions). Les archives Toyota originales sont incluses hors public pour consultation, mais ne sont pas automatiquement converties en barèmes. Aucun barème historique n'est prévalidé. Les taux proposés depuis Parametrage sont indicatifs. Les dates, cumuls, financement, accessoires, reprises et MAD doivent être contrôlés. Les anciennes lignes restent conservées; les versions concurrentes sont proposées à la sélection. Aucun non-gage automatique.

## Contrôles
Syntaxe JS vérifiée, cellules du modèle vérifiées. Déploiement Cloudflare et génération réelle à tester. Excel recalcule les formules à l'ouverture. Ne pas utiliser en production avant comparaison avec les quatre dossiers de référence.
