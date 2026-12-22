"""Poser un personnage par le calcul : cinématique directe, cinématique inverse à deux os (bras, jambes), prises de main.

Une pose = pour chaque os, une rotation A « depuis le repos », dans le repère du jeu. Un os non réglé suit son parent.
Position d'un os : t = t_parent + A_parent · (repos - repos_parent). Un point de peau : A · (point - repos_os) + t.
"""
import numpy as np

from gens_commun import DOIGTS, OS, PARENTS, RANG, lire_avatar, rotation

REFERENCE = {'h': 'Sports_Male_04', 'f': 'Sports_Female_02'}
X, Y, Z = np.eye(3)
AVANT = -Z
BARRE = (0.082, 0.030)             # prise : distance poignet-barre le long des doigts, puis devant la paume (m)
# Flexion des doigts pour tenir une barre de 28 à 33 mm (degrés, par phalange) ; pouce à part.
SERRE = {1: (52, 78, 42), 2: (56, 80, 44), 3: (58, 80, 46), 4: (60, 76, 46)}
# Pouce fermé sur une barre : direction de chaque phalange dans le repère de la main (vers le pouce, vers les doigts, hors de la paume).
POUCE = ((0.42, 0.42, 0.80), (0.02, 0.80, 0.60), (-0.38, 0.90, -0.12))
DETENDU = {1: (12, 16, 10), 2: (15, 20, 12), 3: (18, 22, 14), 4: (20, 22, 14)}


def unitaire(v):
    v = np.asarray(v, float)
    return v / max(np.linalg.norm(v), 1e-9)


def repere(x, h):
    """Matrice orthonormée [x, h, x × h], h redressé perpendiculairement à x."""
    x = unitaire(x); h = unitaire(h - (h @ x) * x)
    return np.stack([x, h, np.cross(x, h)], 1)


class Sujet:
    """Squelette de référence d'un sexe : repos, longueurs, repères des mains."""

    def __init__(self, sexe):
        d = lire_avatar(REFERENCE[sexe]); self.sexe, self.d, self.T, self.R = sexe, d, d['os_t'], d['os_r']; self.mains = {}
        for c in 'LR':
            p, i, m, a, bout = (self.T[RANG[c + n]] for n in ('Hand', 'Finger1', 'Finger2', 'Finger4', 'Finger22')); f = unitaire(m - p); s = i - a; s = unitaire(s - (s @ f) * f); n = np.cross(s, f); sens = np.sign(n @ (unitaire(bout - m) - f)) or 1.0
            self.mains[c] = {'repere': np.stack([s, f, n * sens], 1), 'sens': sens, 'long': np.linalg.norm(m - p)}
        self.jambe = self.T[RANG['LFoot']][1]; self.hanche = self.T[RANG['Pelvis']][1]

    def l(self, a, b):
        return np.linalg.norm(self.T[RANG[b]] - self.T[RANG[a]])


class Pose:
    def __init__(self, sujet, bassin=None, a=None):
        self.s = sujet; self.A = np.full((len(OS), 3, 3), np.nan) if a is None else a.copy(); self.bassin = np.array(sujet.T[0] if bassin is None else bassin, float)
        if a is None: self.A[0] = np.eye(3)

    # -- lecture
    def rot(self, nom):
        while np.isnan(self.A[RANG[nom]][0, 0]):
            nom = PARENTS[nom]
        return self.A[RANG[nom]]

    def pos(self, nom):
        p = PARENTS[nom]
        return self.bassin if p is None else self.pos(p) + self.rot(p) @ (self.s.T[RANG[nom]] - self.s.T[RANG[p]])

    def monde(self):
        """Rotations monde réelles et positions de tous les os."""
        return np.stack([self.rot(n) @ self.s.R[RANG[n]] for n in OS]), np.stack([self.pos(n) for n in OS])

    def fixer(self, nom, a):
        self.A[RANG[nom]] = a
        return self

    # -- tronc
    def tronc(self, bassin, base, courbure=0.0, torsion=0.0, tete=0.0, lacet=0.0):
        """base : rotation du bassin. courbure : flexion avant (+) répartie sur le dos, en degrés ; tete : idem pour la nuque."""
        self.bassin = np.array(bassin, float); self.fixer('Pelvis', base); a = base; r = np.radians
        for n, part in (('Spine', 0.25), ('Spine1', 0.40), ('Spine2', 0.35)):
            a = a @ rotation(X, -r(courbure) * part) @ rotation(Y, r(torsion) * part); self.fixer(n, a)
        for n, part in (('Neck', 0.45), ('Head', 0.55)):
            a = a @ rotation(X, -r(tete) * part) @ rotation(Y, r(lacet) * part); self.fixer(n, a)
        return self

    # -- membres
    def _deux_os(self, a, b, c, cible, pole):
        """Aligne a-b-c pour que c atteigne `cible`, le pli orienté vers `pole`. Renvoie l'atteinte manquée (m)."""
        T = self.s.T; A0, B0, C0 = T[RANG[a]], T[RANG[b]], T[RANG[c]]; l1, l2 = np.linalg.norm(B0 - A0), np.linalg.norm(C0 - B0); S = self.pos(a); v = np.asarray(cible, float) - S; dist = np.linalg.norm(v); utile = np.clip(dist, abs(l1 - l2) + 1e-3, (l1 + l2) * 0.998)
        u = unitaire(v); p = unitaire(np.asarray(pole, float) - (np.asarray(pole, float) @ u) * u); k = (l1 ** 2 - l2 ** 2 + utile ** 2) / (2 * utile); h = np.sqrt(max(l1 ** 2 - k ** 2, 0)); coude = S + u * k + p * h; bout = S + u * utile
        d1, d2 = unitaire(coude - S), unitaire(bout - coude); r1, r2 = unitaire(B0 - A0), unitaire(C0 - B0); axe0 = np.cross(r1, r2); axe = np.cross(p, u) if np.linalg.norm(np.cross(d1, d2)) < 1e-3 else np.cross(d1, d2)
        self.fixer(a, repere(d1, axe) @ repere(r1, axe0).T); self.fixer(b, repere(d2, axe) @ repere(r2, axe0).T)
        return max(0.0, dist - utile)

    def jambe(self, c, cheville, genou=AVANT, pied=None, orteils=0.0):
        """Cheville en `cheville`, genou vers `genou` ; pied : rotation depuis le repos (défaut : à plat, vers l'avant)."""
        manque = self._deux_os(f'{c}Thigh', f'{c}Calf', f'{c}Foot', cheville, genou); f = np.eye(3) if pied is None else pied; self.fixer(f'{c}Foot', f); self.fixer(f'{c}Toe0', f @ rotation(X, np.radians(orteils)))
        return manque

    def clavicule(self, c, hausse=0.0, avance=0.0):
        """Épaule haussée et avancée, en degrés, dans le repère du dos."""
        s = -1 if c == 'L' else 1; self.fixer(f'{c}Clavicle', self.rot('Spine2') @ rotation(Z, s * np.radians(hausse)) @ rotation(Y, s * np.radians(avance)))

    def bras(self, c, poignet, coude, main=None, vrille=0.55):
        """Poignet en `poignet`, coude vers `coude` ; l'épaule accompagne toute seule un bras levé."""
        self.clavicule(c); self._deux_os(f'{c}UpperArm', f'{c}Forearm', f'{c}Hand', poignet, coude); dos = self.rot('Spine2'); axe = dos.T @ unitaire(self.pos(f'{c}Forearm') - self.pos(f'{c}UpperArm')); leve = np.degrees(np.arccos(np.clip(-axe[1], -1, 1)))
        self.clavicule(c, float(np.clip((leve - 45) * 0.26, 0, 26)), float(np.clip(-axe[2] * 12, -4, 10))); manque = self._deux_os(f'{c}UpperArm', f'{c}Forearm', f'{c}Hand', poignet, coude)
        if main is not None:   # l'avant-bras prend une part de la rotation de la main (pronation)
            av = self.rot(f'{c}Forearm'); d = unitaire(self.pos(f'{c}Hand') - self.pos(f'{c}Forearm')); q = main @ av.T; ref = unitaire(np.cross(d, X) if abs(d @ X) < 0.9 else np.cross(d, Y)); w = q @ ref; w = unitaire(w - (w @ d) * d); ang = np.arctan2(np.cross(ref, w) @ d, ref @ w)
            self.fixer(f'{c}Forearm', rotation(d, ang * vrille) @ av); self.fixer(f'{c}Hand', main)
        return manque

    def main(self, c, pouce, doigts):
        """Rotation de la main : côté du pouce vers `pouce`, doigts vers `doigts`."""
        m = self.s.mains[c]; f = unitaire(doigts); s = unitaire(np.asarray(pouce, float) - (np.asarray(pouce, float) @ f) * f)
        return np.stack([s, f, np.cross(s, f) * m['sens']], 1) @ m['repere'].T

    def saisir(self, c, barre, pouce, coude, casse=0.0, serre=1.0, decal=(0.0, 0.0), vrille=0.55):
        """Ferme la main sur une barre passant par `barre`, le pouce du côté `pouce` (direction de la barre).
        casse : flexion du poignet en degrés (+ vers la paume)."""
        s = unitaire(pouce); g = np.asarray(barre, float); w = g.copy(); manque = 0
        for _ in range(12):
            manque = self.bras(c, w, coude); d = unitaire(self.pos(f'{c}Hand') - self.pos(f'{c}Forearm')); f = unitaire(d - (d @ s) * s); n = np.cross(s, f) * self.s.mains[c]['sens']; k = np.radians(casse); f = f * np.cos(k) + n * np.sin(k); n = np.cross(s, f) * self.s.mains[c]['sens']
            w = 0.4 * w + 0.6 * (g - f * (BARRE[0] + decal[0]) - n * (BARRE[1] + decal[1]))
        m = self.main(c, s, f); manque = self.bras(c, w, coude, m, vrille); self.fermer(c, serre)
        return manque

    def fermer(self, c, serre=1.0):
        """Doigts : 0 = main au repos, 1 = poing fermé sur une barre."""
        a = self.rot(f'{c}Hand'); r = self.s.mains[c]['repere']; axe = np.cross(r[:, 1], r[:, 2])
        for d in range(1, 5):
            cumul = 0
            for j, suffixe in enumerate(('', '1', '2')):
                cumul += DETENDU[d][j] * 0.35 * (1 - serre) + SERRE[d][j] * serre; self.fixer(f'{c}Finger{d}{suffixe}', a @ rotation(axe, np.radians(cumul)))
        # pouce : il passe devant la paume, de l'autre côté de la barre, et rejoint l'index
        m = self.s.mains[c]; T = self.s.T; suite = [f'{c}Finger0', f'{c}Finger01', f'{c}Finger02']; vises = POUCE
        dirs = [T[RANG[suite[1]]] - T[RANG[suite[0]]], T[RANG[suite[2]]] - T[RANG[suite[1]]]]; dirs.append(dirs[1])
        for n, d0, but in zip(suite, dirs, vises):
            d0 = unitaire(d0); d1 = unitaire(r @ np.array(but)); axe_p = np.cross(d0, d1); ang = np.arctan2(np.linalg.norm(axe_p), d0 @ d1); self.fixer(n, a @ rotation(axe_p, ang * serre) if ang > 1e-4 else a)

    # -- contrôle
    def peau(self, sel=None):
        """Points de la peau du sujet de référence dans cette pose."""
        d = self.s.d; v = d['points'] if sel is None else d['points'][sel]; w = d['poids'] if sel is None else d['poids'][sel]; out = np.zeros_like(v)
        for n in OS:
            k = RANG[n]; i = w[:, k] > 0
            if i.any(): out[i] += w[i, k][:, None] * ((v[i] - self.s.T[k]) @ self.rot(n).T + self.pos(n))
        return out


def depuis_clip(sujet, r, t):
    """Pose d'une image d'animation source : rotations monde r (os, 3, 3), positions t."""
    return Pose(sujet, t[0], np.einsum('nij,nkj->nik', r, sujet.R))


assert len(DOIGTS) == 15
