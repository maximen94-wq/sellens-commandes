# SELLENS V7 — version de test
Base V6 conservée. Déployer les fichiers du ZIP à la racine du dépôt. Ne pas supprimer les secrets ACCESS_USER / ACCESS_PASSWORD.

## D1
Créer une base sellens-commercial dans Cloudflare > D1. Exécuter schema.sql dans la console SQL. Ajouter une liaison D1 nommée DB au Worker (ou ajouter d1_databases dans wrangler.jsonc avec le véritable database_id). Redéployer. Sans liaison, la génération V6 reste disponible mais le référentiel ne fonctionne pas.

## Utilisation
Analyser le BDC, vérifier les données, cliquer Préparer la marge, rechercher les aides, sélectionner et contrôler les montants, cocher la validation, puis générer le ZIP. Sans préparation de marge, le ZIP contient les deux documents V6.
Les campagnes sont importées en JSON (tableau de lignes model, code, kind [rate/aid/charte], value [euros ou pourcentage entier], start/end ISO, source, conditions). Les archives Toyota originales sont incluses hors public pour consultation, mais ne sont pas automatiquement converties en barèmes. Aucun barème historique n'est prévalidé. Les taux proposés depuis Parametrage sont indicatifs. Les dates, cumuls, financement, accessoires, reprises et MAD doivent être contrôlés. Les anciennes lignes restent conservées; les versions concurrentes sont proposées à la sélection. Aucun non-gage automatique.

## Contrôles
Syntaxe JS vérifiée, cellules du modèle vérifiées. Déploiement Cloudflare et génération réelle à tester. Excel recalcule les formules à l'ouverture. Ne pas utiliser en production avant comparaison avec les quatre dossiers de référence.

## V11 — reprise (version de test)
Déployer les fichiers du ZIP à la racine du dépôt existant, sans recréer D1 ni les secrets. Le Worker V10.2 et ses modèles de vente sont conservés. Le non-gage est désactivé (route 503), prototype isolé dans experimental/. OCR navigateur via Tesseract CDN, saisie et contrôle manuels obligatoires si extraction incomplète. Aucun envoi de photo au Worker. DA 13751*02 et cession 15776*01 (ancien modèle fourni, à remplacer par 15776*02 avant utilisation administrative). Les attestations non vérifiées et signatures restent vides. Tests de syntaxe uniquement ; déploiement, OCR réel et rendu PDF généré non validés. Ne pas utiliser en production avant contrôle.

V11.1 : accessoires BDC supplementaires dans les lignes libres 24-30 de la MAD ; au-dela, erreur explicite. Non-gage toujours inactif.

## V12 — robot SIV actif en test
Route POST /api/non-gage intégrée derrière l'authentification Basic existante et le contrôle Origin. Aucun nouveau secret. Une demande par génération, sans relance automatique. Le navigateur vérifie le titre, la plaque et le VIN du PDF avant inclusion dans le ZIP. Ne déduit pas l'absence de gage. En cas d'échec, les CERFA restent téléchargeables et le lien officiel est disponible. Ne pas utiliser en production avant test SIV réel depuis Cloudflare et validation des autorisations, quotas et limites de fréquence. Cession 15776*01 héritée, à remplacer par *02. Aucun changement de D1 ni de ses imports historiques. Les archives décembre ne sont pas converties dans cette livraison.

V12.1 : intégration automatique des 744 lignes novembre/décembre à la première lecture du référentiel D1. Ajout uniquement, déduplication exacte, aucune suppression. Les imports ultérieurs restent possibles.

V14 : OCR zonal expérimental, aperçu, lecture du coupon et tentative ZXing. Le format 2D brut est affiché sans interprétation non vérifiée. Tests unitaires de formats seulement ; navigateur et SIV non validés.

## V15 AI
Workers AI binding `AI`, Gemma 4, aucun modèle de secours payant. Rester sur Workers Free impérativement. Compteur D1 séparé `cg_ai_quota` : 10 tentatives par jour UTC; les campagnes existantes ne sont pas modifiées. Les images JPEG sont envoyées à Cloudflare uniquement pour lecture et ne sont pas écrites dans D1. Vérifier la conformité RGPD avant usage réel et désactiver logs de requêtes contenant les documents. Le test fournisseur réel et la qualité sur carte grise restent à valider après déploiement. La limite applicative ne garantit pas à elle seule une absence de coûts sur un compte Paid. Les anciens fichiers OCR sont conservés mais non chargés par Reprise. Le robot SIV et le moteur Vente restent inchangés.
