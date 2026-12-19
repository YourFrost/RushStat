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
| Données réelles | **non** — données de démo fictives uniquement |
| Mode Multi (groupes, pronostics de tournoi, classement) | **non** — page « prévu » seulement |

## Lancer

```bash
npm install
npm run dev     # http://localhost:3000
npm test        # modèle + données
npm run build
```

## Brancher de vraies données

Implémenter `DataProvider` (`src/lib/types.ts`) — PandaScore, FACEIT, import CSV — et l'assigner dans
`src/lib/data/index.ts`. HLTV n'a pas d'API publique et interdit le scraping : à éviter.

## Modèle (`src/lib/model`)

Elo global par série + décalage par carte (réduit si peu de parties), veto simplifié, probabilité Bo1/Bo3/Bo5,
fourchette selon le volume de matchs. `SCALE` (compression des écarts) a été réglé sur des données **fictives** :
à recaler sur de vraies données via le backtest.
Non modélisé : changements de roster, LAN/online, enjeu, stats individuelles.
