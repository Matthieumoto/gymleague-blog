"""Assemble toute la rue : décor fixe, découpes, voiture qui passe, passant. Aucun appel à Blender : utilisable pour compter."""
from rue_commun import SOL, Decoupes, Maille
from rue_decor import decor
from rue_gens import passant
from rue_mobilier import mobilier
from rue_sol import FIL, sol
from rue_voiture import voiture

# Stationnement côté façades, dans le sens de la marche (vers la gauche vu de la salle) : modèle, u, d, teinte, version proche.
GAREES = (('citadine', -2.35, 7.98, 0x27394F, True), ('break', -7.35, 8.02, 0x8F9598, True), ('citadine', -12.3, 8.0, 0x5A2E2F, False),
          ('fourgonnette', 15.75, 8.0, 0xD6D5CF, True), ('break', 20.8, 8.02, 0x2B2D30, False))


def construire():
    fixe, decoupes = Maille(3), Decoupes(4)
    sol(fixe)
    decor(fixe, decoupes)
    mobilier(fixe, decoupes)
    for modele, u, d, teinte, fin in GAREES:
        voiture(fixe, SOL.dans(u, FIL + .012, -d, 180 + fixe.g.uniform(-1.2, 1.2)), modele, teinte, fin)
    mobile = Maille(5)
    voiture(mobile, SOL, 'citadine', 0xFFFFFF, True)
    return dict(fixe=fixe, decoupes=decoupes, voiture=mobile, passant=passant())
