# Pellicule · 01 — La galerie

## Préparer Supabase

1. Utiliser un projet dédié, sans anciennes politiques Storage permissives. Conserver la confirmation des e-mails et les protections existantes.
2. Dans Authentication → Sign In / Providers, activer Allow anonymous sign-ins et enregistrer. L’organisateur et les invités reçoivent chacun une session anonyme. Le créateur est enregistré comme propriétaire. Effacer les données du navigateur fait perdre cette identité. Conserver le lien pour rejoindre la galerie.
3. Dans SQL Editor → New query, copier tout le fichier supabase/migrations/001_pellicule.sql et cliquer sur Run une fois. Le script s’exécute en transaction. Ne pas ignorer une erreur. Vérifier les tables events, participants et photos avec RLS activée, puis Storage → pellicule, privé, 5 Mio (5 242 880 octets), JPEG/PNG/WebP. Ne pas ajouter de politique générale.
4. Dans Connect, copier Project URL. Dans Settings → API Keys, copier la clé Publishable qui commence par sb_publishable_. Ne jamais saisir de secret, de clé service_role ni de mot de passe dans le projet.
5. Avec Node 22.12+ ou 24 LTS, dans le dossier du projet, exécuter npm install puis cp .env.example .env.local. Remplir les deux lignes du fichier .env.local avec respectivement l’URL et la clé publique. Redémarrer Vite après toute modification.
6. Lancer npm run build puis npm run dev. Ouvrir l’adresse affichée. Après validation, versionner package-lock.json avec Git.

## Recette sur données réelles

- Créer une soirée, copier le lien complet avec son fragment #. Toute personne disposant de ce lien peut rejoindre et repartager la soirée. La révocation de l’invitation bloque les nouvelles adhésions, les membres conservent leurs droits.
- Ouvrir en navigation privée, choisir une vraie photo JPEG de moins de 5 Mo. Vérifier sa présence après rechargement et chez le créateur sous 30 secondes. Contrôler dans Supabase deux participants distincts, une ligne photos et le fichier correspondant dans Storage.
- Tester un lien avec un caractère modifié dans une session vierge, puis une image de plus de 5 Mo. Vérifier les refus. Pour vérifier RLS indépendamment du navigateur, utiliser SQL Editor avec le script ci-dessous en remplaçant le texte entre chevrons par l’UUID d’un utilisateur Auth qui n’a rejoint aucune soirée. Les trois résultats doivent être vides.

```sql
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','<UUID>',true);
select * from public.events;
select * from public.photos;
select name from storage.objects where bucket_id='pellicule';
rollback;
```

- Pour un téléphone sur le même Wi-Fi privé de confiance, lancer npm run dev -- --host 0.0.0.0 et ouvrir l’adresse Network sur le Mac avant de créer la soirée. Copier manuellement le lien si HTTP empêche l’accès au presse-papiers. Ne pas exposer Vite sur Internet.

## Limites du palier

Les liens signés expirent après 90 secondes. La galerie recharge toutes les 30 secondes. Le navigateur vérifie le décodage, Storage applique la taille et le type MIME déclaré, sans inspection approfondie du contenu. Si la seconde écriture échoue, finaliser l’ajout avant de quitter la page pour éviter un fichier orphelin. Le palier 2 ajoute le QR et la publication Vercel. La modération arrive au palier 3. Avant ouverture publique, prévoir une protection anti-abus pour les connexions anonymes.

## Palier 2 — Vercel

Avec .env.local renseigné, lancer npm run deploy. Choisir son compte personnel et créer un projet statique pellicule-xavier à la première publication. Garder le dossier ./ et le préréglage Other, sans commande de build distante. Le dossier .publish contient la copie du build et le lien au projet Vercel pour les publications suivantes. Ne jamais le versionner. Conserver le même dossier local. Si un autre nom est nécessaire, utiliser le domaine Production indiqué par Vercel.

Pour retrouver une soirée existante, remplacer uniquement http://localhost:5173 dans son lien par l’origine HTTPS de production. Garder le fragment # complet. Le navigateur utilise une session différente sur ce domaine. Le créateur d’une soirée locale conserve donc son identité sur localhost. Pour un nouvel événement, créer la soirée directement en production.

Afficher le QR code sur le Mac depuis cette page HTTPS. Sur un téléphone en 4G, scanner, envoyer une image et vérifier son arrivée sur le Mac dans les 30 secondes. Ne diffuser le QR qu’aux invités.

## Palier 3 — Modération

Dans Supabase, exécuter supabase/migrations/002_moderation.sql après 001. Le test intégré annule ses changements de visibilité et de participation. Si le résultat indique un test en attente, rejoindre depuis un deuxième navigateur, ajouter une photo puis relancer 002. En cas d’erreur, ne pas déployer.

Lancer npm run deploy. Depuis le navigateur créateur, masquer une photo et actualiser la galerie invitée. Vérifier son absence puis la restaurer depuis Photos masquées. Les liens déjà émis restent valides jusqu’à expiration (15 minutes pour la version précédente). Les copies téléchargées restent accessibles.
