import fs from 'fs';import * as es from 'esbuild';
const b=f=>fs.readFileSync(f).toString('base64');const A={};for(const f of fs.readdirSync('assets'))if(!/^Carbon_N|brick_r|water_n/.test(f))A[f]=b('assets/'+f);
const css=fs.readFileSync('src/style.css','utf8').replace(/FONT\((\d+)-(\w+)\)/g,(_,w,s)=>`url(data:font/woff2;base64,${b(`node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-${w}-${s}.woff2`)})`);
const r=await es.build({entryPoints:['src/main.js'],bundle:true,format:'iife',write:false,minifySyntax:false,target:'chrome110',legalComments:'none',minifyWhitespace:true});
const body=fs.readFileSync('src/body.html','utf8');fs.mkdirSync('dist',{recursive:true});
const html=(js,as)=>`<!DOCTYPE html>\n<html lang="it"><head><meta charset="utf-8"><title>Wetline</title><meta name="claude:search" content="Wetline è un gioco di corse notturne arcade-sim per PC e telefono: città procedurale sotto la pioggia, garage con cinque auto personalizzabili, gara, prova a tempo e guida libera. Si gioca con comandi touch, tastiera, controller o volante con pedali e cambio."><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,viewport-fit=cover"><style>${css}</style></head><body>${body}${as}${js}</body></html>`;
const safe=s=>s.replace(/<\/script/g,'<\\/script');
const code=safe(r.outputFiles[0].text),as=`window.ASSETS=${JSON.stringify(A)};`;
fs.writeFileSync('dist/WETLINE.html',html(`<script>${code}</script>`,`<script>${as}</script>`));
// hosted version: readable modules beside the page
fs.rmSync('dist/web',{recursive:true,force:true});fs.mkdirSync('dist/web/src',{recursive:true});for(const f of fs.readdirSync('src'))if(f.endsWith('.js'))fs.copyFileSync('src/'+f,'dist/web/src/'+f);
fs.writeFileSync('dist/web/assets.js',as);
const im=`<script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js","three/addons/":"https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/"}}</script>`;
fs.writeFileSync('dist/web/index.html',html(`<script type="module" src="src/main.js"></script>`,im+`<script src="assets.js"></script>`));
console.log(fs.statSync('dist/WETLINE.html').size/1e6);
