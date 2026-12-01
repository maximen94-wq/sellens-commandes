# SELLENS COMMANDES — Cloudflare
Prérequis : Node 22, compte Cloudflare, clé API OpenAI autorisée par l'entreprise. Aucun Supabase.

```
npm install
npx wrangler login
npx wrangler secret put ACCESS_USER
npx wrangler secret put ACCESS_PASSWORD
npx wrangler secret put OPENAI_API_KEY
npm run deploy
```
Choisir un mot de passe fort ASCII. Le déploiement renvoie une URL HTTPS workers.dev. Si la création des secrets demande de créer le Worker, accepter ou lancer d'abord npm run deploy (il refuse alors tout accès jusqu'à configuration).

V1 sans stockage permanent : les fichiers transitent par le Worker et l'API OpenAI (store:false ne garantit pas une absence totale de rétention). Authentification partagée provisoire, pas de comptes individuels. Ne pas utiliser avec de vrais clients avant validation RGPD, contrôle des accès et tests de documents. Les modèles sont ceux de la V1. Le non-gage reste manuel via SIV ; aucune simulation de certificat. D1/R2 et rôles seront ajoutés après validation du moteur. Vérifier visuellement le mandat et la MAD, notamment les coordonnées et les formules, avant signature. Aucun test de déploiement ni appel API réel effectué dans cet environnement.
Premier déploiement SELLENS COMMANDES.
