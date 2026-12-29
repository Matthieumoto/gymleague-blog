import { build } from 'esbuild';
const r=new URL("src/",import.meta.url).pathname;
const x=await build({entryPoints:[r+'mannequin.js'],bundle:true,minify:true,format:'esm',outfile:new URL("../../assets/mannequin/mannequin.js",import.meta.url).pathname,nodePaths:[new URL("node_modules",import.meta.url).pathname],legalComments:'none',banner:{js:'/*! Three.js, Copyright 2010-2026 Three.js Authors, licence MIT (https://github.com/mrdoob/three.js/blob/dev/LICENSE). meshoptimizer, Copyright 2016-2026 Arseny Kapoulkine, licence MIT. */'},metafile:true});
console.log(Object.values(x.metafile.outputs)[0].bytes);
