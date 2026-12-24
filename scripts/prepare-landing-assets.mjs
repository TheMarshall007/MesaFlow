import {readdir,stat,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {basename,dirname,join} from 'node:path';
import sharp from 'sharp';

const projectRoot=join(dirname(fileURLToPath(import.meta.url)),'..');
const destination=join(projectRoot,'public','images','landing');
const styles=['semi-realistic','stylized-3d'];
const convert=async(sourceDir,outputDir)=>{
  await mkdir(outputDir,{recursive:true});
  const files=(await readdir(sourceDir)).filter(name=>name.toLowerCase().endsWith('.png')).sort();
  if(!files.length)throw new Error(`Nenhum PNG encontrado em ${sourceDir}`);
  for(const filename of files){
    const input=join(sourceDir,filename),output=join(outputDir,`${filename.slice(0,-4)}.webp`);
    const metadata=await sharp(input).metadata();
    await sharp(input).webp({quality:86,alphaQuality:90,effort:5}).toFile(output);
    console.log(`${filename} → ${basename(outputDir)} (${metadata.width}×${metadata.height}; ${Math.round((await stat(output)).size/1024)} KB)`);
  }
};

for(const style of styles)await convert(join(projectRoot,'assets',style),join(destination,style));
await convert(join(projectRoot,'assets','shared'),join(destination,'shared'));
