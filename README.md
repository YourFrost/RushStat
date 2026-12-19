# RushStat

Application web mobile-first d'analyse et de prédiction de matchs Counter-Strike.
Next.js 16 (App Router) + TypeScript + Tailwind. Graphiques en SVG maison (aucune dépendance de chart).

## État

| Fonction | État |
|---|---|
| Matchs à venir + probabilités, résultats récents | fait |
| Classement Elo, page équipe (courbe Elo, forme, winrate par carte) | fait |
| Page match (veto simplifié, proba par carte, forme, face-à-face) | fait |
| Page « Modèle » : backtest walk-forward + calibration | fait |
| Données réelles (PandaScore, via cache partagé Supabase) | **fait** (`DATA_SOURCE=pandascore`), sans détail par carte |
| Mode Multi (comptes, groupes, pronos verrouillés au début du match, classement) | **fait**, mais les matchs en base sont ceux de la démo : synchro PandaScore → table `matches` à faire |
| Accès par mot de passe partagé | **fait** (`ACCESS_PASSWORD`, `ACCESS_SECRET`) |

## Lancer

```bash
npm install
npm run dev     # http://localhost:3000
npm test        # modèle + données
npm run build
```

## Données réelles (PandaScore)

Tout passe par l'Edge Function Supabase `supabase/functions/pandascore` : cache partagé en base (TTL), réponse périmée
servie en cas d'erreur, plafond quotidien d'appels. Secret requis : `PANDASCORE_TOKEN` (Dashboard → Edge Functions → Secrets).
`npm run warm` remplit le cache séquentiellement (à lancer avant le premier build). L'offre gratuite ne fournit pas les
cartes ni les scores en rounds : le modèle par carte est désactivé sur données réelles.

## Brancher une autre source

Implémenter `DataProvider` (`src/lib/types.ts`) — PandaScore, FACEIT, import CSV — et l'assigner dans
`src/lib/data/index.ts`. HLTV n'a pas d'API publique et interdit le scraping : à éviter.

## Modèle (`src/lib/model`)

Elo global par série + décalage par carte (réduit si peu de parties), veto simplifié, probabilité Bo1/Bo3/Bo5,
fourchette selon le volume de matchs. `SCALE` (compression des écarts) a été réglé sur des données **fictives** :
à recaler sur de vraies données via le backtest.
Non modélisé : changements de roster, LAN/online, enjeu, stats individuelles.
