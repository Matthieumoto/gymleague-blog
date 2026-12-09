// Déclenche le téléchargement d'un fichier généré dans le navigateur (aucun réseau : objet Blob local).

const BOM_UTF8 = '﻿';

export function telecharger(nom, contenu, type) {
  const blob = new Blob([contenu], { type });
  const url = URL.createObjectURL(blob);
  const lien = document.createElement('a');
  lien.href = url;
  lien.download = nom;
  lien.hidden = true;
  document.body.append(lien);
  lien.click();
  lien.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export const telechargerCsv = (nom, texte) => telecharger(nom, BOM_UTF8 + texte, 'text/csv;charset=utf-8');
export const telechargerPdf = (nom, octets) => telecharger(nom, octets, 'application/pdf');
