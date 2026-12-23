// La salle de nuit, courant coupé : la lampe « jour » (même lampe, même ombre, aucune de plus) descend à la hauteur du lampadaire du trottoir
// et prend sa teinte. Les mêmes réglages servent à l'intro et à la première nuit : on passe de l'une à l'autre sans que l'image bouge.
// high : hauteur (m) ; side : décalage depuis le milieu de la façade (m) ; lamp : force ; ambient : part de l'environnement photo gardée ;
// exposure : l'œil habitué au noir.
export const ROOM_NIGHT = Object.freeze({ hour: 20, high: 3.3, side: 4.6, lamp: 0.5, color: 0xffb87c, ambient: 0.26, exposure: 2.1 });
// « Revoir l'intro » : la salle d'aujourd'hui, vue du trottoir par la vitrine, reste dans le noir.
export const ROOM_ASLEEP = Object.freeze({ ...ROOM_NIGHT, ambient: 0.04, dark: true });
