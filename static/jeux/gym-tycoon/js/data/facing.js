// Sens des machines. La zone d'usage et le point d'accès (sim/geometry.js) sont devant la machine, du côté +z à la rotation 0. Le modèle .glb
// a son avant en −z, donc de ce côté-là : on arrive devant un râtelier, un casier, une assise. Pour trois machines, l'avant du fichier est ce
// qu'on a devant soi une fois installé (barre du banc, console du tapis, guidon du vélo) : on y arrive par l'arrière. Leur modèle est donc
// dessiné tourné d'un demi-tour à plat. Affichage seulement : la partie garde x, z et rot. Tout ce qui passe du plan au repère du modèle
// (modèle, personnes, pièces à essuyer, fantôme de pose) lit modelRot.
const FROM_BEHIND = Object.freeze(['bench', 'treadmill', 'bike_upright']);
export const halfTurn = (def) => (FROM_BEHIND.includes(def) ? 2 : 0);
// Quarts de tour du modèle d'un objet posé { def, rot }, de 0 à 3.
export const modelRot = ({ def, rot }) => ((((rot + halfTurn(def)) % 4) + 4) % 4);
// Côté du modèle par où l'on arrive : −1, son avant (−z) ; +1, son arrière.
export const accessSide = (def) => (halfTurn(def) ? 1 : -1);
