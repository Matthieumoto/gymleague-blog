import { build } from 'esbuild';
const r=new URL("src/",import.meta.url).pathname;
const x=await build({entryPoints:[r+'mannequin.js'],bundle:true,minify:true,format:'esm',outfile:new URL("../../assets/mannequin/mannequin.js",import.meta.url).pathname,nodePaths:[new URL("node_modules",import.meta.url).pathname],legalComments:'none',metafile:true});
console.log(Object.values(x.metafile.outputs)[0].bytes);
