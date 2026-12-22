"""Cases des deux planches de détails de la rue, en pixels d'une planche de 512 : x, y (depuis le haut), largeur, hauteur."""
PLANCHE = 512
CASES = {
    'persienne': (0, 0, 96, 256), 'volet': (96, 0, 96, 256), 'porte': (192, 0, 128, 256), 'cochere': (320, 0, 128, 256),
    'phare': (448, 0, 64, 64), 'feu': (448, 64, 64, 64), 'uni': (448, 128, 64, 128),
    'rideau': (0, 256, 128, 128), 'garage': (128, 256, 128, 128), 'jante': (256, 256, 128, 128), 'lambris': (384, 256, 128, 128),
    'optique': (384, 384, 128, 64), 'plaque': (384, 448, 128, 28),
    'roulant': (0, 384, 128, 128), 'calandre': (128, 384, 128, 64), 'avaloir': (128, 448, 128, 64), 'regard': (256, 384, 128, 128),
}
DECOUPES = {
    'rameau-a': (0, 0, 256, 256), 'rameau-b': (256, 0, 256, 256), 'balcon-ancien': (0, 264, 256, 116), 'balcon-simple': (256, 264, 256, 116),
    'antenne': (0, 392, 96, 112), 'panneau': (104, 392, 96, 96),
}
