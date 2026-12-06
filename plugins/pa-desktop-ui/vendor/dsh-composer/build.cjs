const fs=require('fs');
const esbuild=require(process.argv[2] || 'esbuild');
(async()=>{
const result=await esbuild.build({entryPoints:['plugins/pa-desktop-ui/vendor/dsh-composer/entry.ts'],bundle:true,format:'cjs',write:false,outfile:'/tmp/pa-controls.js',external:['react','react-dom','@deepseek-ai/dsh-client-ui-primitives'],jsxFactory:'React.createElement',jsxFragment:'React.Fragment',banner:{js:'const React = require("react");'},loader:{'.css':'local-css'},plugins:[{name:'clsx',setup(b){b.onResolve({filter:/^clsx$/},()=>({path:'clsx',namespace:'inline'}));b.onLoad({filter:/.*/,namespace:'inline'},()=>({contents:'export default (...values) => values.filter(Boolean).join(" ");'}));}}]});
const scoped = text => text.replaceAll('ModelSelect_', 'paNative_ModelSelect_').replaceAll('PermissionSelect_', 'paNative_PermissionSelect_').replace(/(ComposerAttachments|AttachmentRail|FileCard|DropOverlay|MessageFile|MessageImage)_/g, 'paNative_$1_');
const js=scoped(result.outputFiles.find(f=>f.path.endsWith('.js')).text);
const css=scoped(result.outputFiles.find(f=>f.path.endsWith('.css')).text);
const p='plugins/pa-desktop-ui/src/client/index.js';let s=fs.readFileSync(p,'utf8');const block='    // BEGIN VENDORED DSH COMPOSER\n    const nativeControls = (() => { const module = { exports: {} };\n'+js+'\nreturn { ...module.exports, css: '+JSON.stringify(css)+' }; })();\n    // END VENDORED DSH COMPOSER\n';
if(s.includes('// BEGIN VENDORED'))s=s.replace(/    \/\/ BEGIN VENDORED DSH COMPOSER[\s\S]*?    \/\/ END VENDORED DSH COMPOSER\n/,()=>block);else s=s.replace("    const markdownLabels = {",block+"    const markdownLabels = {");fs.writeFileSync(p,s);
})();
