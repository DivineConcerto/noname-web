// Parse the reference as data: do not import or run either upstream project.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { ALL_CHARACTERS, ALL_SKILLS, CHARACTER_PACKS, STANDARD_108_DECK, EXTRA_53_DECK, YINGBIAN_161_DECK, YINGBIAN_40_DECK } from "../packages/engine/dist/index.js";
const here = path.dirname(fileURLToPath(import.meta.url));
const core = process.env.CORE_DIR || path.resolve(process.env.NONAME_REFS_DIR || path.join(here,"../../refs"),"noname/apps/core");
const source = (name) => ts.createSourceFile(name,fs.readFileSync(name,"utf8"),ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);
const props = (n) => new Map(n.properties.filter(ts.isPropertyAssignment).map(p=>[p.name.text,p.initializer]));
function literal(n) {
  if (!n) return undefined;
  if (ts.isArrayLiteralExpression(n)) return n.elements.map(literal);
  if (ts.isStringLiteral(n)) return n.text;
  if (ts.isNumericLiteral(n)) return Number(n.text);
  if (n.kind === ts.SyntaxKind.TrueKeyword) return true;
  if (n.kind === ts.SyntaxKind.FalseKeyword) return false;
  if (n.kind === ts.SyntaxKind.NullKeyword) return null;
}
const ref=new Map();
for (const pack of fs.readdirSync(path.join(core,"character")).sort()) {
  const file=path.join(core,"character",pack,"character.js"); if (!fs.existsSync(file)) continue;
  const ast=source(file);
  function visit(n) {
    if (ts.isVariableDeclaration(n) && n.name.getText(ast)==="characters" && n.initializer && ts.isObjectLiteralExpression(n.initializer)) {
      for (const [id, def] of props(n.initializer)) {
        if (!ts.isObjectLiteralExpression(def)) continue;
        const p=props(def); ref.set(id,{pack,hp:literal(p.get("hp")),maxHp:literal(p.get("maxHp")),skills:literal(p.get("skills"))??[],group:literal(p.get("group")),sex:literal(p.get("sex")),isZhugong:literal(p.get("isZhugong"))??false,hujia:literal(p.get("hujia"))??0});
      }
    } else ts.forEachChild(n,visit);
  }
  visit(ast);
}
const result=[];
for (const [pack,chars] of Object.entries(CHARACTER_PACKS)) for (const c of chars) {
  const u=ref.get(c.id);
  const norm = (xs) => [...new Set(xs.map(x=>x.replaceAll("_","")))].sort().join(",");
  const metadata = !!u && c.hp===u.hp && (c.maxHp??c.hp)===(u.maxHp??u.hp) && c.group===u.group && c.sex===u.sex && !!c.isZhugong===u.isZhugong && (c.hujia??0) === u.hujia;
  const skills=!!u && norm(c.skills)===norm(u.skills);
  result.push({pack,id:c.id,found:!!u,basicFieldsMatch:metadata,normalizedSkillListMatch:skills,local:{hp:c.hp,maxHp:c.maxHp??c.hp,group:c.group,sex:c.sex,isZhugong:!!c.isZhugong,hujia:c.hujia??0,skills:c.skills},reference:u??null});
}
const decks={};
for (const [name,deck] of Object.entries({standard:STANDARD_108_DECK,extra:EXTRA_53_DECK,yingbian:YINGBIAN_40_DECK,"yingbian-full":YINGBIAN_161_DECK})) {
  const file=path.join(core,"card",(name==="yingbian-full"?"yingbian":name)+".js");const ast=source(file);let rows=[];
  function visit(n){if(ts.isPropertyAssignment(n)&&n.name.getText(ast)==="list"&&ts.isArrayLiteralExpression(n.initializer)){
    const x=literal(n.initializer);if(x?.length>rows.length) rows=x;
  }ts.forEachChild(n,visit);}
  visit(ast);
  const counts=xs=>{const m=new Map();for(const row of xs){const k=JSON.stringify([row[0],row[1],row[2],row[3]??""]);m.set(k,(m.get(k)??0)+1);}return m;};
  const a=counts(deck), b=counts(rows);
  const shared=[...a].reduce((t,[k,n])=>t+Math.min(n,b.get(k)??0),0);
  decks[name]={localCards:deck.length,referenceCards:rows.length,matchingCopiesBySuitRankNameNature:shared,conditionalTagsCompared:name==="yingbian-full",...(name==="yingbian-full"?{allRowsIncludingTagsMatch:JSON.stringify(deck)===JSON.stringify(rows)}:{})};
}
const totals={characterDefinitions:ALL_CHARACTERS.length,registeredSkills:ALL_SKILLS.length,staticReferenceCharactersIndexed:ref.size,matchedById:result.filter(c=>c.found).length,basicFieldsMatch:result.filter(c=>c.basicFieldsMatch).length,normalizedSkillListMatch:result.filter(c=>c.normalizedSkillListMatch).length};
const out={method:"Exact IDs; static upstream literal definitions only. Skill IDs ignore underscores, order and duplicates. Matching names/metadata do not prove runtime behavior. Nonliteral or absent upstream entries are unverified.",totals,decks,characters:result};
fs.writeFileSync(path.join(here,"../docs/parity-audit.json"),JSON.stringify(out,null,2)+"\n");
console.log(JSON.stringify({totals,decks},null,2));
