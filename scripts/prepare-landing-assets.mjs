import {readdir,stat} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {dirname,join} from 'node:path';
import sharp from 'sharp';

const projectRoot=join(dirname(fileURLToPath(import.meta.url)),'..');
const source=join(projectRoot,'assets');
const destination=join(projectRoot,'public','images','landing');
const files=(await readdir(source)).filter(name=>name.toLowerCase().endsWith('.png')).sort();
if(!files.length)throw new Error(`Nenhum PNG encontrado em ${source}`);
for(const filename of files){
  const input=join(source,filename),output=join(destination,`${filename.slice(0,-4)}.webp`);
  const metadata=await sharp(input).metadata();
  await sharp(input).webp({quality:86,alphaQuality:90,effort:5}).toFile(output);
  console.log(`${filename} → ${filename.slice(0,-4)}.webp (${metadata.width}×${metadata.height}; ${Math.round((await stat(output)).size/1024)} KB)`);
}
