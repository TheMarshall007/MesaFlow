import { randomBytes,scryptSync } from 'node:crypto';
import { createInterface } from 'node:readline/promises';
import { stdin as input,stdout as output } from 'node:process';
import { db } from '../src/db.mjs';

const rl=createInterface({input,output});
try {
  const name=(await rl.question('Nome do restaurante: ')).trim();
  const slug=(await rl.question('Identificador da URL (ex.: koi-sushi): ')).trim().toLowerCase();
  const username=(await rl.question('Usuário da gerência: ')).trim().toLowerCase();
  if(!name||!/^[-a-z0-9]{3,48}$/.test(slug)||!/^[a-z0-9._-]{2,32}$/.test(username)) throw new Error('Nome, slug ou usuário inválido.');
  if(db.prepare('SELECT id FROM restaurants WHERE slug=?').get(slug)) throw new Error('Esse identificador já está cadastrado.');
  const pin=String(cryptoRandomPin());
  const salt=randomBytes(16).toString('hex');
  const create=db.prepare('INSERT INTO restaurants(slug,name) VALUES (?,?)');
  const user=db.prepare('INSERT INTO users(restaurant_id,username,display_name,role,pin_salt,pin_hash) VALUES (?,?,?,?,?,?)');
  const table=db.prepare('INSERT INTO dining_tables(restaurant_id,number,table_token,area) VALUES (?,?,?,?)');
  const category=db.prepare('INSERT INTO categories(restaurant_id,name,sort_order) VALUES (?,?,?)');
  db.exec('BEGIN IMMEDIATE');
  try {
    const id=Number(create.run(slug,name).lastInsertRowid);
    user.run(id,username,'Gerência','manager',salt,scryptSync(pin,salt,64).toString('hex'));
    for(let n=1;n<=8;n++)table.run(id,n,randomBytes(32).toString('base64url'),'Salão');
    for(const [title,order] of [['Sushis e rolls',1],['Temakis',2],['Bebidas',3],['Festival / rodízio',4]])category.run(id,title,order);
    db.exec('COMMIT');
  } catch(error) { db.exec('ROLLBACK');throw error; }
  console.log(`Restaurante criado: ${name} (/${slug})`);
  console.log(`Acesso inicial — usuário: ${username}; PIN: ${pin}`);
  console.log('Guarde o PIN agora. Cadastre os produtos, a equipe e as promoções no painel.');
} finally { rl.close();db.close(); }

function cryptoRandomPin(){return Number.parseInt(randomBytes(4).toString('hex'),16)%90_000_000+10_000_000;}
