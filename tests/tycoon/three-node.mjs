// Permet d'importer sous Node les modules du jeu qui dépendent de Three.js : mêmes adresses que l'importmap des pages.
// À importer avant eux : import './three-node.mjs'.
import { registerHooks } from 'node:module';

const VENDOR = new URL('../../static/jeu/vendor/three/', import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'three') return next(new URL('three.module.js', VENDOR).href, context);
    if (specifier.startsWith('three/addons/')) return next(new URL(specifier.slice('three/'.length), VENDOR).href, context);
    return next(specifier, context);
  },
});
