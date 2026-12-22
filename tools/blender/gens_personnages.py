"""Distribution des personnages de Gym Tycoon : d'où viennent la tête, le haut, le bas et les chaussures, et les retouches.

Les avatars Rocketbox d'un même sexe ont exactement le même squelette : leurs pièces se combinent sans retouche des os.
Couleurs sRVB. `qualites` : WebP des cartes couleur, normale, orm. `teintes` : tissus reteints à la conversion. `effacer` : motifs, logos ou textes retirés de la texture.
`sport` : bas transformés en maille de sport unie ; `plein` : tissu uni, trous du masque bouchés ; `doublure` : doublure claire jamais reteinte ;
`bouche` : garde l'intérieur de la bouche, quand les lèvres de l'avatar ne se touchent pas ;
`paupiere` : hauteur (texels) où prendre la peau de la paupière fermée, au-dessus du pli (11 sans indication ; négatif : sous l'œil, quand une frange couvre le dessus) ;
`boucles` : bandes de cheveux crépus fondues dans la coiffure. Clés « -tete » et « -meches » de RETOUCHES : images de la tête et des mèches.
`symetrie` : la moitié droite de l'image reprend la gauche. Rectangles en pixels de la texture source (2048 x 2048) : x0, y0, x1, y1 ; `miroir` traite aussi le côté opposé,
`relief` efface aussi la carte de relief.
"""

A = {'f006': 'Female_Adult_17', 'f009': 'Female_Adult_09', 'f012': 'Female_Adult_12', 'f013': 'Sports_Female_02', 'f022': 'Female_Party_02',
     'm002': 'Male_Adult_01', 'm006': 'Male_Adult_04', 'm011': 'Male_Adult_06', 'm012': 'Male_Adult_14', 'm023': 'Male_Adult_18',
     'm024': 'Male_Adult_10', 'm026': 'Sports_Male_04', 'm027': 'Male_Adult_20'}

# Retouches par texture source. couleur : seuls les texels de cette teinte sont retirés ; rect seul : tout le rectangle.
RETOUCHES = {
    'f006': [{'nom': 'signature brodée', 'rect': (1062, 1132, 1150, 1188), 'relief': True}],
    'f009-tete': [{'nom': 'épingle à cheveux', 'rect': (1350, 56, 1430, 276)}, {'nom': 'élastique du chignon', 'couleur': 'turquoise', 'rect': (1030, 1500, 2048, 2048)}],
    'f009-meches': [{'nom': 'élastique du chignon', 'couleur': 'turquoise', 'rect': (100, 100, 1400, 1500)}],
    'f012': [{'nom': 'dessin sur la poitrine', 'symetrie': True, 'rect': (700, 1000, 1000, 1600)}, {'nom': 'fil cousu des manches et du dos', 'couleur': 'fil violet', 'rect': (0, 560, 2048, 1060)}, {'nom': 'fil cousu en haut du dos', 'couleur': 'fil violet', 'rect': (660, 0, 1388, 560)}, {'nom': 'étiquettes violettes', 'couleur': 'violet', 'rect': (0, 1000, 2048, 1560)}, {'nom': 'texte des semelles', 'couleur': 'violet', 'rect': (500, 0, 640, 280), 'miroir': True},
             {'nom': 'dessin sur le mollet', 'rect': (306, 1930, 402, 2022)}, {'nom': 'dessin sur la cheville', 'rect': (494, 494, 566, 556), 'miroir': True}],
    'm006': [{'nom': 'motif du tee-shirt', 'couleur': 'rose', 'rect': (900, 960, 1150, 1240)}],
    'm011': [{'nom': 'petit écusson', 'rect': (1190, 1620, 1300, 1712), 'relief': True}],
    'm023': [{'nom': 'texte des semelles', 'rect': (512, 1590, 600, 1672), 'miroir': True}, {'nom': 'étiquette de languette', 'rect': (556, 1990, 640, 2036), 'miroir': True}],
    'm024': [{'nom': 'bandes multiples', 'bandes': True}],
}

# Bas courts : ligne de l'image où finit le tissu ; dessous, c'est la peau du genou, que l'ombre fait confondre avec du tissu.
OURLETS = {'f012': 1556}

ANTHRACITE, NOIR, MARINE = 0x3A3D42, 0x1D1F23, 0x232C3D

# Cou et buste empruntés à l'avatar dont vient le tee-shirt (la tête choisie n'a pas de peau sous ce décolleté).
# coupe : hauteur du raccord dans le cou (m) ; uv : décalage x, y et échelle du morceau dans l'image du corps ; boite : place occupée.
GREFFE = {'de': 'f006', 'coupe': 1.462, 'uv': (0.20, 0.502, 0.60), 'boite': (0.30, 0.865, 0.70, 1.0)}

PERSONNAGES = {
    'femme-debardeur': {'sexe': 'f', 'tete': 'f013', 'haut': 'f013', 'bas': 'f006', 'pieds': 'f013', 'teintes': {'bas': NOIR}, 'sport': ['bas']},
    'femme-capuche': {'sexe': 'f', 'tete': 'f012', 'haut': 'f012', 'bas': 'f012', 'pieds': 'f012', 'teintes': {'bas': ANTHRACITE}, 'sport': ['bas'], 'paupiere': -36},
    'femme-tshirt': {'sexe': 'f', 'tete': 'f006', 'haut': 'f006', 'bas': 'f006', 'pieds': 'f013', 'teintes': {'bas': NOIR}, 'sport': ['bas']},
    'femme-afro': {'sexe': 'f', 'tete': 'f022', 'haut': 'f022', 'bas': 'f006', 'pieds': 'f013', 'teintes': {'bas': ANTHRACITE}, 'sport': ['bas'], 'boucles': 'pleines', 'paupiere': 3, 'qualites': (74, 74, 70)},
    'femme-mure': {'sexe': 'f', 'tete': 'f009', 'haut': 'f006', 'bas': 'f006', 'pieds': 'f013', 'teintes': {'haut': 0x6E7F96, 'bas': MARINE}, 'sport': ['bas'], 'gris': 0.32, 'sans_meches': {'x': 0.045, 'y': 1.612, 'haut': 1.655}, 'greffe': GREFFE},
    'homme-debardeur': {'sexe': 'h', 'tete': 'm026', 'haut': 'm026', 'bas': 'm026', 'pieds': 'm026'},
    'homme-survetement': {'sexe': 'h', 'tete': 'm024', 'haut': 'm024', 'bas': 'm024', 'pieds': 'm024'},
    'homme-capuche': {'sexe': 'h', 'tete': 'm023', 'haut': 'm023', 'bas': 'm023', 'pieds': 'm023'},
    'homme-veste': {'sexe': 'h', 'tete': 'm006', 'haut': 'm006', 'bas': 'm024', 'pieds': 'm024', 'teintes': {'bas': 0x4A4C50}, 'doublure': ['haut'], 'boucles': 'rompues'},
    'homme-mur': {'sexe': 'h', 'tete': 'm012', 'haut': 'm011', 'bas': 'm024', 'pieds': 'm011', 'teintes': {'haut': 0x2F5A66, 'bas': 0x2B2E33}, 'plein': ['haut'], 'bouche': True},
    'heros': {'sexe': 'h', 'tete': 'm002', 'haut': 'm027', 'bas': 'm024', 'pieds': 'm027', 'teintes': {'haut': 0x3B5068, 'bas': 0x5A5D62}, 'heros': True},
}


def rvb(code):
    return [(code >> 16 & 255) / 255, (code >> 8 & 255) / 255, (code & 255) / 255]
