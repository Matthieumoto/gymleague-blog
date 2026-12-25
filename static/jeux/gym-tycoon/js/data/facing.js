// Sens des machines. La zone d'usage et le point d'accès (sim/geometry.js) sont devant la machine, du côté +z à la rotation 0. Le modèle .glb
// a son avant en −z, donc de ce côté-là : on arrive devant un râtelier, un casier, une assise. Pour les machines ci-dessous, l'avant du fichier est
// ce qu'on a devant soi une fois installé (barre du banc, console du tapis, guidon du vélo, colonne de la poulie) : on y arrive par l'arrière. Leur modèle est donc
// dessiné tourné d'un demi-tour à plat. Affichage seulement : la partie garde x, z et rot. Tout ce qui passe du plan au repère du modèle
// (modèle, personnes, pièces à essuyer, fantôme de pose) lit modelRot.
const FROM_BEHIND = Object.freeze(['bench', 'treadmill', 'bike_upright', 'cable_station', 'rower', 'pullup_bar', 'incline_bench']);
export const halfTurn = (def) => (FROM_BEHIND.includes(def) ? 2 : 0);
// Quarts de tour du modèle d'un objet posé { def, rot }, de 0 à 3.
export const modelRot = ({ def, rot }) => ((((rot + halfTurn(def)) % 4) + 4) % 4);
// Décalage du modèle dans son emprise (m, repère du modèle) : la cabine déborde de 1 cm d'un côté, les bras du tirage de 3 cm derrière en bout de
// course. Affichage seulement : la voisine collée, ou le mur, n'est jamais traversée.
const NUDGE = Object.freeze({ wc: Object.freeze({ x: 0.005, z: 0 }), lat_pulldown: Object.freeze({ x: 0, z: -0.015 }) }); const CENTRED = Object.freeze({ x: 0, z: 0 });
export const nudge = (def) => (Object.hasOwn(NUDGE, def) ? NUDGE[def] : CENTRED);
// Côté du modèle par où l'on arrive : −1, son avant (−z) ; +1, son arrière.
export const accessSide = (def) => (halfTurn(def) ? 1 : -1);
