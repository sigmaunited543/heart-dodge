// Exports identical data tables for the Python simulation.
// Run after changing balancing values in webapp/data.js: node scripts/export_server_data.cjs
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.join(__dirname,'..'),ctx=vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(root,'webapp/data.js'),'utf8'),ctx);
const d=vm.runInContext('({ZW,ZH,STRIDE,MAIN_W,COAST_R,WORLD_BOUNDS,DOCKS,ISLANDS,ZONES,CLASSES,RARITIES,WEAPONS,WEAPON_TYPES,RACES,LEVELS,SPAWN,SHIPS})',ctx);
fs.writeFileSync(path.join(root,'server_data.json'),JSON.stringify(d,null,2)+'\n');
