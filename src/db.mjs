import {repairDefaultServerRoleName} from './features/team/repair-default-role-names.mjs';
import {reconcileOrderPreparation} from './features/products/preparation.mjs';
import {readOrderTiming} from './features/orders/order-timing-settings.mjs';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes, scryptSync } from 'node:crypto';

const file = resolve(process.env.MESAFLOW_DB ?? 'data/mesaflow.sqlite');
export const dataRoot = dirname(file);
export const uploadRoot = resolve(dataRoot, 'uploads');
mkdirSync(dirname(file), { recursive: true });
export const db = new DatabaseSync(file);
const accessAlphabet='23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
export const makeCustomerAccessCode=()=>Array.from(randomBytes(8),byte=>accessAlphabet[byte&31]).join('');
export const staffPermissionCatalog={
  viewOpenTabs:'Ver comandas abertas',viewClosedTabs:'Ver histórico encerrado',openTabs:'Abrir comandas e entregar cartões',
  transferTabs:'Transferir comandas',finalizeTabs:'Finalizar ou reabrir comandas',combinedCharge:'Consultar cobrança conjunta',
  resolveCloseOrders:'Resolver pedidos no fechamento',viewCalls:'Ver chamados',manageCalls:'Assumir e concluir chamados',
  viewOrders:'Ver fila de pedidos',placeOrders:'Lançar pedidos na comanda',cancelOrders:'Cancelar pedidos',advanceOrders:'Avançar pedidos na cozinha',markOrdersServed:'Confirmar entrega de pedidos',updateOrderStatus:'Alterar qualquer estado de pedido',manageProducts:'Gerenciar cardápio',managePromotions:'Gerenciar promoções',
  manageTeam:'Gerenciar equipe e permissões',manageTables:'Gerenciar mesas e cartões',manageSettings:'Gerenciar configurações do restaurante',
  viewArrivals:'Ver chegadas de clientes',manageArrivals:'Resolver chegadas de clientes',kitchenQueue:'Acessar fila da cozinha'
};
db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
db.exec(`
CREATE TABLE IF NOT EXISTS restaurants (
  id INTEGER PRIMARY KEY, slug TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
  logo_url TEXT NOT NULL DEFAULT '', primary_color TEXT NOT NULL DEFAULT '#c59b55',
  accent_color TEXT NOT NULL DEFAULT '#f1d7a0', currency TEXT NOT NULL DEFAULT 'BRL'
);
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY, restaurant_id INTEGER NOT NULL REFERENCES restaurants(id),
  username TEXT NOT NULL, display_name TEXT NOT NULL, full_name TEXT NOT NULL DEFAULT '', role TEXT NOT NULL CHECK(role IN ('manager','server','kitchen','cashier')),
  pin_salt TEXT NOT NULL, pin_hash TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, permissions_json TEXT,
  UNIQUE(restaurant_id, username)
);
CREATE TABLE IF NOT EXISTS dining_tables (
  id INTEGER PRIMARY KEY, restaurant_id INTEGER NOT NULL REFERENCES restaurants(id),
  number INTEGER NOT NULL, table_token TEXT UNIQUE, area TEXT NOT NULL DEFAULT 'Salão', active INTEGER NOT NULL DEFAULT 1,
  UNIQUE(restaurant_id, number)
);
CREATE TABLE IF NOT EXISTS tabs (
  id INTEGER PRIMARY KEY, restaurant_id INTEGER NOT NULL REFERENCES restaurants(id),
  table_id INTEGER NOT NULL REFERENCES dining_tables(id), code TEXT NOT NULL UNIQUE,
  customer_token TEXT UNIQUE, customer_access_code TEXT UNIQUE, customer_code_required INTEGER NOT NULL DEFAULT 0,
  label TEXT NOT NULL DEFAULT '', festival_guests INTEGER NOT NULL DEFAULT 0,
  opened_by INTEGER REFERENCES users(id), status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','closed')),
  opened_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, closed_at TEXT
);
CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY, restaurant_id INTEGER NOT NULL REFERENCES restaurants(id), name TEXT NOT NULL, sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY, restaurant_id INTEGER NOT NULL REFERENCES restaurants(id), category_id INTEGER REFERENCES categories(id),
  name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', kind TEXT NOT NULL DEFAULT 'menu' CHECK(kind IN ('menu','festival')),
  price_cents INTEGER NOT NULL DEFAULT 0,
  options_json TEXT NOT NULL DEFAULT '[]', festival_eligible INTEGER NOT NULL DEFAULT 0,
  available INTEGER NOT NULL DEFAULT 1, sells_extra INTEGER NOT NULL DEFAULT 1,
  image_path TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS promotions (
  id INTEGER PRIMARY KEY, restaurant_id INTEGER NOT NULL REFERENCES restaurants(id), name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('discount','festival_benefit')), days_json TEXT NOT NULL DEFAULT '[]',
  start_time TEXT NOT NULL DEFAULT '00:00', end_time TEXT NOT NULL DEFAULT '23:59',
  starts_on TEXT, ends_on TEXT, benefit_per_guest INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS promotion_products (
  promotion_id INTEGER NOT NULL REFERENCES promotions(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  discount_price_cents INTEGER, PRIMARY KEY(promotion_id, product_id)
);
CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY, restaurant_id INTEGER NOT NULL REFERENCES restaurants(id), tab_id INTEGER NOT NULL REFERENCES tabs(id),
  source TEXT NOT NULL CHECK(source IN ('guest','server')), status TEXT NOT NULL DEFAULT 'new'
    CHECK(status IN ('new','preparing','ready','served','cancelled')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS order_items (
  id INTEGER PRIMARY KEY, restaurant_id INTEGER NOT NULL REFERENCES restaurants(id), order_id INTEGER NOT NULL REFERENCES orders(id),
  product_id INTEGER NOT NULL REFERENCES products(id), product_name TEXT NOT NULL, quantity INTEGER NOT NULL CHECK(quantity > 0),
  options_json TEXT NOT NULL DEFAULT '[]', note TEXT NOT NULL DEFAULT '', unit_price_cents INTEGER NOT NULL,
  promo_free_quantity INTEGER NOT NULL DEFAULT 0, promotion_id INTEGER REFERENCES promotions(id), promotion_name TEXT NOT NULL DEFAULT '',
  promo_discount_quantity INTEGER NOT NULL DEFAULT 0, promo_discount_price_cents INTEGER
);
CREATE TABLE IF NOT EXISTS order_history (
  id INTEGER PRIMARY KEY, restaurant_id INTEGER NOT NULL REFERENCES restaurants(id), order_id INTEGER NOT NULL REFERENCES orders(id),
  actor_id INTEGER REFERENCES users(id), action TEXT NOT NULL, details_json TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS service_calls (
  id INTEGER PRIMARY KEY, restaurant_id INTEGER NOT NULL REFERENCES restaurants(id), tab_id INTEGER NOT NULL REFERENCES tabs(id),
  message TEXT NOT NULL DEFAULT 'Preciso de atendimento', assigned_user_id INTEGER REFERENCES users(id),
  claimed_by INTEGER REFERENCES users(id), status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','claimed','done')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS table_arrivals (
  id INTEGER PRIMARY KEY, restaurant_id INTEGER NOT NULL REFERENCES restaurants(id), tab_id INTEGER NOT NULL REFERENCES tabs(id),
  status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','done')),
  close_reason TEXT NOT NULL DEFAULT '', closed_by INTEGER REFERENCES users(id),
  arrived_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, closed_at TEXT,
  UNIQUE(tab_id)
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, device_id INTEGER,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS staff_roles (
  id INTEGER PRIMARY KEY, restaurant_id INTEGER NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  role_key TEXT NOT NULL, name TEXT NOT NULL, legacy_role TEXT NOT NULL DEFAULT 'server', protected INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(restaurant_id,role_key), UNIQUE(restaurant_id,name)
);
CREATE TABLE IF NOT EXISTS staff_role_permissions (
  role_id INTEGER NOT NULL REFERENCES staff_roles(id) ON DELETE CASCADE, permission_key TEXT NOT NULL,
  PRIMARY KEY(role_id,permission_key)
);
CREATE TABLE IF NOT EXISTS staff_permission_catalog (
  permission_key TEXT PRIMARY KEY, label TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS staff_devices (
  id INTEGER PRIMARY KEY, restaurant_id INTEGER NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, token_hash TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL DEFAULT 'Dispositivo', active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, last_seen_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  revoked_at TEXT, revoked_by INTEGER REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS staff_invites (
  token_hash TEXT PRIMARY KEY, restaurant_id INTEGER NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, issued_by INTEGER NOT NULL REFERENCES users(id),
  purpose TEXT NOT NULL DEFAULT 'activate', created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL,
  consumed_at INTEGER, revoked_at INTEGER
);
CREATE TABLE IF NOT EXISTS staff_audit_events (
  id INTEGER PRIMARY KEY, restaurant_id INTEGER NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  actor_id INTEGER REFERENCES users(id), subject_user_id INTEGER REFERENCES users(id),
  action TEXT NOT NULL, details_json TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS restaurant_qr_settings (
  restaurant_id INTEGER PRIMARY KEY REFERENCES restaurants(id) ON DELETE CASCADE,
  show_menu INTEGER NOT NULL DEFAULT 1, show_prices INTEGER NOT NULL DEFAULT 1,
  show_items INTEGER NOT NULL DEFAULT 1, show_total INTEGER NOT NULL DEFAULT 1,
  allow_orders INTEGER NOT NULL DEFAULT 1, allow_calls INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS order_timing_settings (
  restaurant_id INTEGER PRIMARY KEY REFERENCES restaurants(id) ON DELETE CASCADE,
  settings_json TEXT NOT NULL, updated_by INTEGER REFERENCES users(id),
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS kitchen_grouping_settings (
  restaurant_id INTEGER PRIMARY KEY REFERENCES restaurants(id) ON DELETE CASCADE,
  enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN (0,1)),
  updated_by INTEGER REFERENCES users(id), updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS kitchen_grouping_products (
  restaurant_id INTEGER NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN (0,1)),
  updated_by INTEGER REFERENCES users(id), updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(restaurant_id,product_id)
);
CREATE TABLE IF NOT EXISTS kitchen_grouping_recommendations (
  id INTEGER PRIMARY KEY, restaurant_id INTEGER NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  requested_enabled INTEGER NOT NULL CHECK(requested_enabled IN (0,1)), reason TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
  requested_by INTEGER NOT NULL REFERENCES users(id), reviewed_by INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, reviewed_at TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_kitchen_grouping_pending_product
  ON kitchen_grouping_recommendations(restaurant_id,product_id) WHERE status='pending';
CREATE TABLE IF NOT EXISTS table_qr_overrides (
  table_id INTEGER PRIMARY KEY REFERENCES dining_tables(id) ON DELETE CASCADE,
  show_menu INTEGER NOT NULL, show_prices INTEGER NOT NULL, show_items INTEGER NOT NULL,
  show_total INTEGER NOT NULL, allow_orders INTEGER NOT NULL, allow_calls INTEGER NOT NULL,
  updated_by INTEGER REFERENCES users(id), updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS tab_transfers (
  id INTEGER PRIMARY KEY, restaurant_id INTEGER NOT NULL REFERENCES restaurants(id), tab_id INTEGER NOT NULL REFERENCES tabs(id),
  from_table_id INTEGER NOT NULL REFERENCES dining_tables(id), to_table_id INTEGER NOT NULL REFERENCES dining_tables(id),
  actor_id INTEGER NOT NULL REFERENCES users(id), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS physical_cards (
  id INTEGER PRIMARY KEY, restaurant_id INTEGER NOT NULL REFERENCES restaurants(id),
  code TEXT NOT NULL, token TEXT NOT NULL UNIQUE, label TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1, assigned_tab_id INTEGER REFERENCES tabs(id),
  created_by INTEGER REFERENCES users(id), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, archived_at TEXT,
  UNIQUE(restaurant_id,code)
);
CREATE TABLE IF NOT EXISTS physical_card_assignments (
  id INTEGER PRIMARY KEY, restaurant_id INTEGER NOT NULL REFERENCES restaurants(id),
  card_id INTEGER NOT NULL REFERENCES physical_cards(id), tab_id INTEGER NOT NULL REFERENCES tabs(id),
  table_id INTEGER NOT NULL REFERENCES dining_tables(id), assigned_by INTEGER NOT NULL REFERENCES users(id),
  assigned_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, released_by INTEGER REFERENCES users(id),
  released_at TEXT, release_reason TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_tabs_restaurant_status ON tabs(restaurant_id,status);
CREATE INDEX IF NOT EXISTS idx_orders_tab_created ON orders(tab_id,created_at);
CREATE INDEX IF NOT EXISTS idx_calls_status ON service_calls(restaurant_id,status,created_at);
`);

const tableColumns=db.prepare('PRAGMA table_info(dining_tables)').all();
if(!tableColumns.some(column=>column.name==='table_token'))db.exec('ALTER TABLE dining_tables ADD COLUMN table_token TEXT');
for(const table of db.prepare("SELECT id FROM dining_tables WHERE table_token IS NULL OR table_token=''").all())db.prepare('UPDATE dining_tables SET table_token=? WHERE id=?').run(randomBytes(32).toString('base64url'),table.id);
db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_tables_table_token ON dining_tables(table_token)');
const tabColumns=db.prepare('PRAGMA table_info(tabs)').all();
const userRoleSql=db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='users'").get()?.sql||'';
if(!userRoleSql.includes("'cashier'")) {
  db.exec('PRAGMA foreign_keys=OFF; PRAGMA legacy_alter_table=ON; BEGIN IMMEDIATE; ALTER TABLE users RENAME TO users_legacy;');
  db.exec("CREATE TABLE users (id INTEGER PRIMARY KEY,restaurant_id INTEGER NOT NULL REFERENCES restaurants(id),username TEXT NOT NULL,display_name TEXT NOT NULL,role TEXT NOT NULL CHECK(role IN ('manager','server','kitchen','cashier')),pin_salt TEXT NOT NULL,pin_hash TEXT NOT NULL,active INTEGER NOT NULL DEFAULT 1,UNIQUE(restaurant_id,username)); INSERT INTO users SELECT * FROM users_legacy; DROP TABLE users_legacy; COMMIT; PRAGMA legacy_alter_table=OFF; PRAGMA foreign_keys=ON;");
}
const userColumns=db.prepare('PRAGMA table_info(users)').all();
if(!userColumns.some(column=>column.name==='permissions_json'))db.exec('ALTER TABLE users ADD COLUMN permissions_json TEXT');
for(const [name,definition] of [['role_id','INTEGER REFERENCES staff_roles(id)'],['additional_permissions_json',"TEXT NOT NULL DEFAULT '[]'"],['password_salt','TEXT'],['password_hash','TEXT'],['credential_ready','INTEGER NOT NULL DEFAULT 0'],['invite_required','INTEGER NOT NULL DEFAULT 0'],['full_name',"TEXT NOT NULL DEFAULT ''"]])if(!userColumns.some(column=>column.name===name))db.exec(`ALTER TABLE users ADD COLUMN ${name} ${definition}`);
db.exec("UPDATE users SET full_name=display_name WHERE full_name='' OR full_name IS NULL");
const sessionColumns=db.prepare('PRAGMA table_info(sessions)').all();if(!sessionColumns.some(column=>column.name==='device_id'))db.exec('ALTER TABLE sessions ADD COLUMN device_id INTEGER');
db.exec('DELETE FROM sessions WHERE device_id IS NULL');
const cardColumns=db.prepare('PRAGMA table_info(physical_cards)').all();
if(!cardColumns.some(column=>column.name==='archived_at'))db.exec('ALTER TABLE physical_cards ADD COLUMN archived_at TEXT');
db.prepare('INSERT OR IGNORE INTO restaurant_qr_settings(restaurant_id) SELECT id FROM restaurants').run();
const qrSettingColumns=db.prepare('PRAGMA table_info(restaurant_qr_settings)').all();
if(!qrSettingColumns.some(column=>column.name==='qr_mode'))db.exec("ALTER TABLE restaurant_qr_settings ADD COLUMN qr_mode TEXT NOT NULL DEFAULT 'table' CHECK(qr_mode IN ('table','cards'))");
if(!tabColumns.some(column=>column.name==='customer_token'))db.exec('ALTER TABLE tabs ADD COLUMN customer_token TEXT');
if(!tabColumns.some(column=>column.name==='customer_access_code'))db.exec('ALTER TABLE tabs ADD COLUMN customer_access_code TEXT');
if(!tabColumns.some(column=>column.name==='customer_code_required'))db.exec('ALTER TABLE tabs ADD COLUMN customer_code_required INTEGER NOT NULL DEFAULT 0');
for(const tab of db.prepare("SELECT id FROM tabs WHERE customer_token IS NULL OR customer_token=''").all())db.prepare('UPDATE tabs SET customer_token=? WHERE id=?').run(randomBytes(32).toString('base64url'),tab.id);
for(const tab of db.prepare("SELECT id FROM tabs WHERE customer_access_code IS NULL OR customer_access_code=''").all())db.prepare('UPDATE tabs SET customer_access_code=? WHERE id=?').run(makeCustomerAccessCode(),tab.id);
db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_tabs_customer_token ON tabs(customer_token)');
db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_tabs_customer_access_code ON tabs(customer_access_code)');

if (!db.prepare('PRAGMA table_info(products)').all().some(column => column.name === 'image_path')) {
  db.exec("ALTER TABLE products ADD COLUMN image_path TEXT NOT NULL DEFAULT ''");
}
const preparationColumns=db.prepare('PRAGMA table_info(orders)').all();
if(!preparationColumns.some(column=>column.name==='auto_no_prep'))db.exec('ALTER TABLE orders ADD COLUMN auto_no_prep INTEGER NOT NULL DEFAULT 0');
if(!db.prepare('PRAGMA table_info(products)').all().some(column=>column.name==='requires_prep')){
  db.exec("ALTER TABLE products ADD COLUMN requires_prep INTEGER NOT NULL DEFAULT 1 CHECK(requires_prep IN (0,1)); UPDATE products SET requires_prep=0 WHERE kind='festival'");
}
const orderItemColumns=db.prepare('PRAGMA table_info(order_items)').all();
if(!orderItemColumns.some(column=>column.name==='requires_prep')){
  db.exec('ALTER TABLE order_items ADD COLUMN requires_prep INTEGER NOT NULL DEFAULT 1 CHECK(requires_prep IN (0,1)); UPDATE order_items SET requires_prep=COALESCE((SELECT requires_prep FROM products WHERE id=order_items.product_id),1)');
  const pending=db.prepare("SELECT o.id FROM orders o JOIN tabs t ON t.id=o.tab_id WHERE o.status IN ('new','preparing','ready')").all();
  for(const order of pending)reconcileOrderPreparation(db,order.id);
}
if(!orderItemColumns.some(column=>column.name==='original_unit_price_cents'))db.exec('ALTER TABLE order_items ADD COLUMN original_unit_price_cents INTEGER');
if(!orderItemColumns.some(column=>column.name==='promo_discount_quantity'))db.exec('ALTER TABLE order_items ADD COLUMN promo_discount_quantity INTEGER NOT NULL DEFAULT 0');
if(!orderItemColumns.some(column=>column.name==='promo_discount_price_cents'))db.exec('ALTER TABLE order_items ADD COLUMN promo_discount_price_cents INTEGER');
if(!orderItemColumns.some(column=>column.name==='promotion_id'))db.exec('ALTER TABLE order_items ADD COLUMN promotion_id INTEGER REFERENCES promotions(id)');
if(!orderItemColumns.some(column=>column.name==='promotion_name'))db.exec("ALTER TABLE order_items ADD COLUMN promotion_name TEXT NOT NULL DEFAULT ''");
db.exec("UPDATE promotions SET starts_on=substr(created_at,1,10) WHERE starts_on IS NULL AND created_at IS NOT NULL");

const hasRestaurant = db.prepare('SELECT id FROM restaurants WHERE slug = ?').get('koi-sushi');
if (!hasRestaurant) {
  const createRestaurant = db.prepare('INSERT INTO restaurants(slug,name) VALUES (?,?)');
  const restaurantId = Number(createRestaurant.run('koi-sushi', 'Koi Sushi').lastInsertRowid);
  const addUser = db.prepare('INSERT INTO users(restaurant_id,username,display_name,role,pin_salt,pin_hash) VALUES (?,?,?,?,?,?)');
  for (const [username, display, role] of [['gerente','Gerente','manager'],['garcom','Garçom','server'],['cozinha','Cozinha','kitchen']]) {
    const salt = randomBytes(16).toString('hex');
    addUser.run(restaurantId, username, display, role, salt, scryptSync('1234', salt, 64).toString('hex'));
  }
  const addTable = db.prepare('INSERT INTO dining_tables(restaurant_id,number,table_token,area) VALUES (?,?,?,?)');
  for (let n = 1; n <= 8; n++) addTable.run(restaurantId, n, randomBytes(32).toString('base64url'), n <= 4 ? 'Salão' : 'Deck');
  const category = db.prepare('INSERT INTO categories(restaurant_id,name,sort_order) VALUES (?,?,?)');
  const rolls = Number(category.run(restaurantId, 'Sushis e rolls', 1).lastInsertRowid);
  const temaki = Number(category.run(restaurantId, 'Temakis', 2).lastInsertRowid);
  const bebidas = Number(category.run(restaurantId, 'Bebidas', 3).lastInsertRowid);
  const festival = Number(category.run(restaurantId, 'Festival / rodízio', 4).lastInsertRowid);
  const addProduct = db.prepare('INSERT INTO products(restaurant_id,category_id,name,description,price_cents,options_json,festival_eligible) VALUES (?,?,?,?,?,?,?)');
  const salmon = Number(addProduct.run(restaurantId, rolls, 'Uramaki salmão', 'Salmão, cream cheese e gergelim', 2890, JSON.stringify([{name:'Molho',choices:['Sem molho','Tarê','Ponzu']}]), 0).lastInsertRowid);
  const tuna = Number(addProduct.run(restaurantId, rolls, 'Hot roll', 'Empanado e finalizado com tarê', 2590, JSON.stringify([{name:'Quantidade',choices:['6 peças','10 peças']}]), 0).lastInsertRowid);
  const temakiId = Number(addProduct.run(restaurantId, temaki, 'Temaki salmão', 'Salmão, cebolinha e arroz', 3290, JSON.stringify([{name:'Arroz',choices:['Com arroz','Sem arroz']}]), 1).lastInsertRowid);
  addProduct.run(restaurantId, bebidas, 'Chá verde gelado', 'Feito na casa', 990, '[]', 0);
  db.prepare(`INSERT INTO products(restaurant_id,category_id,name,description,kind,price_cents,requires_prep)
    VALUES (?,?,?,?,?,?,0)`).run(restaurantId,festival,'Festival adulto','Preço por participante','festival',8990);
  db.prepare(`INSERT INTO products(restaurant_id,category_id,name,description,kind,price_cents,requires_prep)
    VALUES (?,?,?,?,?,?,0)`).run(restaurantId,festival,'Festival infantil','Preço por participante','festival',4990);
  const promoId = Number(db.prepare(`INSERT INTO promotions(restaurant_id,name,kind,days_json,start_time,end_time,starts_on,benefit_per_guest)
    VALUES (?,?,?,?,?,?,?,?)`).run(restaurantId, 'Festival: 2 temakis de salmão por pessoa', 'festival_benefit', '[]', '00:00','23:59',new Date().toISOString().slice(0,10),2).lastInsertRowid);
  db.prepare('INSERT INTO promotion_products(promotion_id,product_id) VALUES (?,?)').run(promoId, temakiId);
  const addTab = db.prepare('INSERT INTO tabs(restaurant_id,table_id,code,customer_token,customer_access_code,label,festival_guests,opened_by) VALUES (?,?,?,?,?,?,?,?)');
  addTab.run(restaurantId, 1, 'KOI-101', randomBytes(32).toString('base64url'), makeCustomerAccessCode(), 'Mesa 1 · comanda principal', 0, 2);
}
db.prepare('INSERT OR IGNORE INTO restaurant_qr_settings(restaurant_id) SELECT id FROM restaurants').run();

const demoPhotos = new Map([
  ['Uramaki salmão', '/images/products/uramaki-salmon.jpg'], ['Hot roll', '/images/products/hot-roll.jpg'],
  ['Temaki salmão', '/images/products/temaki-salmon.jpg'], ['Chá verde gelado', '/images/products/iced-green-tea.jpg'],
  ['Festival adulto', '/images/products/festival-adult.jpg'], ['Festival infantil', '/images/products/festival-child.jpg']
]);
for (const [name, imagePath] of demoPhotos) {
  db.prepare("UPDATE products SET image_path=? WHERE name=? AND image_path='' AND restaurant_id=(SELECT id FROM restaurants WHERE slug='koi-sushi')").run(imagePath, name);
}


// Realistic, repeatable operating scene kept separate from clean KOI-101.
const koi = db.prepare("SELECT id FROM restaurants WHERE slug='koi-sushi'").get();
export function seedDemoScenario(rid=koi?.id) {
  if(!rid)return;
  const displayNames=[['gerente','Marina Aoki'],['garcom','Lucas Sato'],['cozinha','Ren Nakamura']];
  for (const [username,name] of displayNames) db.prepare("UPDATE users SET display_name=? WHERE restaurant_id=? AND username=? AND display_name IN ('Gerente','Garçom','Cozinha')").run(name,rid,username);
  const tea=db.prepare("SELECT id FROM products WHERE restaurant_id=? AND name LIKE 'Ch% verde gelado'").get(rid);
  if (tea&&!db.prepare("SELECT id FROM promotions WHERE restaurant_id=? AND name='Pausa para o cha' ").get(rid)) {
    const promo=Number(db.prepare("INSERT INTO promotions(restaurant_id,name,kind,days_json,start_time,end_time,starts_on) VALUES (?,?, 'discount','[]','00:00','23:59',?)").run(rid,'Pausa para o cha',new Date().toISOString().slice(0,10)).lastInsertRowid);
    db.prepare('INSERT INTO promotion_products(promotion_id,product_id,discount_price_cents) VALUES (?,?,?)').run(promo,tea.id,790);
  }
  const temaki=db.prepare("SELECT id FROM products WHERE restaurant_id=? AND name='Temaki salmão'").get(rid);
  let festivalPromo=db.prepare("SELECT id,days_json FROM promotions WHERE restaurant_id=? AND name LIKE 'Festival%2 temakis%pessoa' AND kind='festival_benefit'").get(rid);
  if(temaki&&!festivalPromo) {
    const id=Number(db.prepare("INSERT INTO promotions(restaurant_id,name,kind,days_json,start_time,end_time,starts_on,benefit_per_guest,active) VALUES (?,?,'festival_benefit','[]','00:00','23:59',?,2,1)").run(rid,'Festival: 2 temakis de salmão por pessoa',new Date().toISOString().slice(0,10)).lastInsertRowid);
    db.prepare('INSERT INTO promotion_products(promotion_id,product_id) VALUES (?,?)').run(id,temaki.id);
  } else if(temaki&&festivalPromo) {
    // Upgrade the original Thursday-only demo promotion once; later manager edits remain intact.
    if(JSON.stringify(JSON.parse(festivalPromo.days_json))==='[4]') db.prepare("UPDATE promotions SET name='Festival: 2 temakis de salmão por pessoa',days_json='[]',start_time='00:00',end_time='23:59',ends_on=NULL,benefit_per_guest=2,active=1 WHERE id=?").run(festivalPromo.id);
    db.prepare('INSERT OR IGNORE INTO promotion_products(promotion_id,product_id) VALUES (?,?)').run(festivalPromo.id,temaki.id);
  }
  const demoTables=[['KOI-D01',3,'Mesa 3 - jantar de casal',0],['KOI-D02',4,'Mesa 4 - festival em familia',2],['KOI-D03',6,'Mesa 6 - encontro',0]];
  const server=db.prepare("SELECT id FROM users WHERE restaurant_id=? AND role='server' ORDER BY id LIMIT 1").get(rid)?.id;
  for(const [code,number,label,guests] of demoTables) {
    let tab=db.prepare('SELECT id FROM tabs WHERE restaurant_id=? AND code=?').get(rid,code);
    if(!tab) {const table=db.prepare('SELECT id FROM dining_tables WHERE restaurant_id=? AND number=?').get(rid,number);if(table)tab={id:Number(db.prepare('INSERT INTO tabs(restaurant_id,table_id,code,customer_token,customer_access_code,label,festival_guests,opened_by) VALUES (?,?,?,?,?,?,?,?)').run(rid,table.id,code,randomBytes(32).toString('base64url'),makeCustomerAccessCode(),label,guests,server).lastInsertRowid)};}
    if(!tab||db.prepare('SELECT id FROM orders WHERE tab_id=?').get(tab.id))continue;
    const products=db.prepare('SELECT id,name,price_cents FROM products WHERE restaurant_id=? ORDER BY id').all(rid),pick=name=>products.find(p=>p.name.startsWith(name));
    const scenarios=code==='KOI-D01'?[['Uramaki',2,'new'],['Ch',2,'new']]:code==='KOI-D02'?[['Festival adulto',2,'preparing'],['Temaki',2,'preparing']]:[['Hot roll',1,'ready'],['Temaki',1,'ready']];
    const order=Number(db.prepare('INSERT INTO orders(restaurant_id,tab_id,source,status) VALUES (?,?,?,?)').run(rid,tab.id,'server',scenarios[0][2]).lastInsertRowid);
    for(const [name,quantity] of scenarios) {const product=pick(name);if(product)db.prepare("INSERT INTO order_items(restaurant_id,order_id,product_id,product_name,quantity,unit_price_cents,requires_prep) VALUES (?,?,?,?,?,?,(SELECT requires_prep FROM products WHERE id=?))").run(rid,order,product.id,product.name,quantity,product.price_cents,product.id);}
    db.prepare("INSERT INTO order_history(restaurant_id,order_id,actor_id,action,details_json) VALUES (?,?,?,'created',?)").run(rid,order,server,JSON.stringify({source:'demo',code}));
  }
  const groupingDemo=[
    {code:'KOI-G01',table:2,status:'new',createdMinutes:28,stateMinutes:8,items:[{name:'Uramaki salmão',quantity:2,options:[{group:'Molho',value:'Tarê'}],note:'Pouco tarê'},{name:'Chá verde gelado',quantity:1,options:[],note:'Levar junto'}]},
    {code:'KOI-G02',table:5,status:'new',createdMinutes:23,stateMinutes:5,items:[{name:'Uramaki salmão',quantity:3,options:[{group:'Molho',value:'Tarê'}],note:'Sem cebolinha'}]},
    {code:'KOI-G03',table:7,status:'new',createdMinutes:18,stateMinutes:3,items:[{name:'Uramaki salmão',quantity:1,options:[{group:'Molho',value:'Ponzu'}],note:'Molho à parte'}]},
    {code:'KOI-G04',table:8,status:'preparing',createdMinutes:47,stateMinutes:17,items:[{name:'Temaki salmão',quantity:2,options:[{group:'Arroz',value:'Sem arroz'}],note:'Sem cebolinha'}]},
    {code:'KOI-G05',table:1,status:'preparing',createdMinutes:39,stateMinutes:11,items:[{name:'Temaki salmão',quantity:1,options:[{group:'Arroz',value:'Sem arroz'}],note:'Pouco salmão'}]},
    {code:'KOI-G06',table:2,status:'ready',createdMinutes:65,stateMinutes:6,items:[{name:'Hot roll',quantity:2,options:[{group:'Quantidade',value:'10 peças'}],note:'Molho à parte'}]},
    {code:'KOI-G07',table:5,status:'ready',createdMinutes:58,stateMinutes:3,items:[{name:'Hot roll',quantity:1,options:[{group:'Quantidade',value:'10 peças'}],note:'Sem cebolinha'}]}
  ];
  const groupingDemoExists=Boolean(db.prepare("SELECT 1 FROM tabs WHERE restaurant_id=? AND code LIKE 'KOI-G%' LIMIT 1").get(rid));
  const groupingProducts=db.prepare("SELECT id,name,price_cents FROM products WHERE restaurant_id=? AND kind='menu'").all(rid),groupingProduct=name=>groupingProducts.find(product=>product.name===name);
  const groupingDate=minutesAgo=>new Date(Date.now()-minutesAgo*60_000).toISOString().replace('T',' ').slice(0,19);
  for(const sample of groupingDemo) {
    let tab=db.prepare('SELECT id FROM tabs WHERE restaurant_id=? AND code=?').get(rid,sample.code);
    if(!tab){const table=db.prepare('SELECT id FROM dining_tables WHERE restaurant_id=? AND number=? AND active=1').get(rid,sample.table);if(table)tab={id:Number(db.prepare('INSERT INTO tabs(restaurant_id,table_id,code,customer_token,customer_access_code,label,opened_by) VALUES (?,?,?,?,?,?,?)').run(rid,table.id,sample.code,randomBytes(32).toString('base64url'),makeCustomerAccessCode(),`Teste agrupamento - ${sample.code}`,server).lastInsertRowid)};}
    if(!tab||db.prepare('SELECT 1 FROM orders WHERE tab_id=? LIMIT 1').get(tab.id))continue;
    const createdAt=groupingDate(sample.createdMinutes),updatedAt=groupingDate(sample.stateMinutes),orderId=Number(db.prepare('INSERT INTO orders(restaurant_id,tab_id,source,status,created_at,updated_at) VALUES (?,?,\'server\',?,?,?)').run(rid,tab.id,sample.status,createdAt,updatedAt).lastInsertRowid),insertItem=db.prepare('INSERT INTO order_items(restaurant_id,order_id,product_id,product_name,quantity,options_json,note,unit_price_cents) VALUES (?,?,?,?,?,?,?,?)');
    for(const item of sample.items){const product=groupingProduct(item.name);if(product)insertItem.run(rid,orderId,product.id,product.name,item.quantity,JSON.stringify(item.options),item.note,product.price_cents);}
    db.prepare('INSERT INTO order_history(restaurant_id,order_id,actor_id,action,details_json,created_at) VALUES (?,?,?,\'created\',?,?)').run(rid,orderId,server,JSON.stringify({source:'demo',code:sample.code,items:sample.items.map(item=>({name:item.name,quantity:item.quantity}))}),createdAt);
    if(sample.status!=='new')db.prepare('INSERT INTO order_history(restaurant_id,order_id,actor_id,action,details_json,created_at) VALUES (?,?,?,\'status_changed\',?,?)').run(rid,orderId,server,JSON.stringify({status:sample.status}),updatedAt);
  }
  if(!groupingDemoExists){
    db.prepare('INSERT INTO kitchen_grouping_settings(restaurant_id,enabled) VALUES (?,1) ON CONFLICT(restaurant_id) DO UPDATE SET enabled=1 WHERE kitchen_grouping_settings.updated_by IS NULL').run(rid);
    for(const name of ['Uramaki salmão','Temaki salmão','Hot roll']){const product=groupingProduct(name);if(product)db.prepare(`INSERT INTO kitchen_grouping_products(restaurant_id,product_id,enabled) VALUES (?,?,1)
      ON CONFLICT(restaurant_id,product_id) DO UPDATE SET enabled=1 WHERE kitchen_grouping_products.updated_by IS NULL`).run(rid,product.id);}
  }
  const d02=db.prepare("SELECT id FROM tabs WHERE restaurant_id=? AND code='KOI-D02'").get(rid),existingCall=d02&&db.prepare("SELECT id FROM service_calls WHERE tab_id=?").get(d02.id);
  if(d02&&!existingCall)db.prepare("INSERT INTO service_calls(restaurant_id,tab_id,message,assigned_user_id) VALUES (?,?,?,?)").run(rid,d02.id,'Pedir mais shari e confirmar alergia',server);
}
seedDemoScenario();

const permissionKeys=Object.keys(staffPermissionCatalog),legacyDefaults={
  manager:permissionKeys,
  cashier:['viewOpenTabs','viewClosedTabs','finalizeTabs','combinedCharge','resolveCloseOrders','viewCalls','manageCalls','viewOrders','viewArrivals','manageArrivals'],
  server:['viewOpenTabs','openTabs','transferTabs','viewCalls','manageCalls','viewOrders','placeOrders','cancelOrders','markOrdersServed','viewArrivals','manageArrivals'],
  kitchen:['viewOrders','advanceOrders','kitchenQueue']
};
repairDefaultServerRoleName(db);
const defaultRoleNames={manager:'Gerente',server:'Garçom',kitchen:'Cozinha',cashier:'Caixa'};
for(const restaurant of db.prepare('SELECT id FROM restaurants').all()) {
  for(const legacyRole of Object.keys(defaultRoleNames)) {
    db.prepare('INSERT OR IGNORE INTO staff_roles(restaurant_id,role_key,name,legacy_role,protected) VALUES (?,?,?,?,?)')
      .run(restaurant.id,legacyRole,defaultRoleNames[legacyRole],legacyRole,legacyRole==='manager'?1:0);
    const roleId=db.prepare('SELECT id FROM staff_roles WHERE restaurant_id=? AND role_key=?').get(restaurant.id,legacyRole).id;
    for(const key of legacyDefaults[legacyRole])db.prepare('INSERT OR IGNORE INTO staff_role_permissions(role_id,permission_key) VALUES (?,?)').run(roleId,key);
    db.prepare('UPDATE users SET role_id=? WHERE restaurant_id=? AND role=? AND role_id IS NULL').run(roleId,restaurant.id,legacyRole);
  }
  for(const user of db.prepare('SELECT id,role,permissions_json,additional_permissions_json FROM users WHERE restaurant_id=?').all(restaurant.id)) {
    const legacy=(()=>{try{return JSON.parse(user.permissions_json||'{}');}catch{return {};}})();
    const extras=new Set((()=>{try{return JSON.parse(user.additional_permissions_json||'[]');}catch{return [];}})());
    for(const key of permissionKeys)if(legacy[key]===true&&!legacyDefaults[user.role]?.includes(key))extras.add(key);
    db.prepare('UPDATE users SET additional_permissions_json=? WHERE id=?').run(JSON.stringify([...extras]),user.id);
  }
  db.prepare("UPDATE users SET invite_required=1 WHERE restaurant_id=? AND role!='manager' AND credential_ready=0").run(restaurant.id);
}
for(const [key,label] of Object.entries(staffPermissionCatalog))db.prepare('INSERT OR IGNORE INTO staff_permission_catalog(permission_key,label) VALUES (?,?)').run(key,label);

db.exec(`UPDATE order_items
  SET promotion_id=(SELECT p.id FROM promotions p JOIN promotion_products pp ON pp.promotion_id=p.id
      WHERE p.restaurant_id=order_items.restaurant_id AND p.kind='festival_benefit' AND pp.product_id=order_items.product_id ORDER BY p.id DESC LIMIT 1),
      promotion_name=(SELECT p.name FROM promotions p JOIN promotion_products pp ON pp.promotion_id=p.id
      WHERE p.restaurant_id=order_items.restaurant_id AND p.kind='festival_benefit' AND pp.product_id=order_items.product_id ORDER BY p.id DESC LIMIT 1)
  WHERE promotion_id IS NULL AND promo_free_quantity>0 AND EXISTS(SELECT 1 FROM promotions p JOIN promotion_products pp ON pp.promotion_id=p.id
      WHERE p.restaurant_id=order_items.restaurant_id AND p.kind='festival_benefit' AND pp.product_id=order_items.product_id)`);

export function restaurantBySlug(slug) {
  return db.prepare('SELECT * FROM restaurants WHERE slug = ?').get(slug);
}

export function safeRestaurantState(restaurantId) {
  const restaurant = db.prepare('SELECT id,slug,name,logo_url,primary_color,accent_color,currency FROM restaurants WHERE id=?').get(restaurantId);
  const tables = db.prepare('SELECT * FROM dining_tables WHERE restaurant_id=? AND active=1 ORDER BY number').all(restaurantId);
  const qrSettings=db.prepare('SELECT show_menu,show_prices,show_items,show_total,allow_orders,allow_calls,qr_mode FROM restaurant_qr_settings WHERE restaurant_id=?').get(restaurantId);
  for(const table of tables)table.qrOverride=db.prepare('SELECT show_menu,show_prices,show_items,show_total,allow_orders,allow_calls FROM table_qr_overrides WHERE table_id=?').get(table.id)||null;
  const tabs = db.prepare(`SELECT t.*, d.number AS table_number, d.area, u.display_name AS opened_by_name
    FROM tabs t JOIN dining_tables d ON d.id=t.table_id LEFT JOIN users u ON u.id=t.opened_by
    WHERE t.restaurant_id=? ORDER BY t.opened_at DESC`).all(restaurantId);
  const categories = db.prepare('SELECT * FROM categories WHERE restaurant_id=? ORDER BY sort_order,id').all(restaurantId);
  const products = db.prepare('SELECT * FROM products WHERE restaurant_id=? ORDER BY category_id,id').all(restaurantId).map(p=>({...p,options:JSON.parse(p.options_json),imageUrl:p.image_path.startsWith('uploads/')?`/api/public/${restaurant.slug}/products/${p.id}/image`:p.image_path}));
  db.prepare('INSERT OR IGNORE INTO kitchen_grouping_settings(restaurant_id) VALUES (?)').run(restaurantId);
  const kitchenGrouping=db.prepare('SELECT enabled,updated_at FROM kitchen_grouping_settings WHERE restaurant_id=?').get(restaurantId);
  const groupableProductIds=db.prepare('SELECT product_id FROM kitchen_grouping_products WHERE restaurant_id=? AND enabled=1 ORDER BY product_id').all(restaurantId).map(row=>row.product_id);
  const promotions = db.prepare(`SELECT p.*, GROUP_CONCAT(pp.product_id) AS product_ids FROM promotions p
    LEFT JOIN promotion_products pp ON pp.promotion_id=p.id WHERE p.restaurant_id=? GROUP BY p.id ORDER BY p.id DESC`).all(restaurantId)
    .map(p=>({...p,days:JSON.parse(p.days_json),productIds:p.product_ids?p.product_ids.split(',').map(Number):[],
      prices:Object.fromEntries(db.prepare('SELECT product_id,discount_price_cents FROM promotion_products WHERE promotion_id=?').all(p.id).map(row=>[row.product_id,row.discount_price_cents]))}));
  const orders = db.prepare(`SELECT o.*, t.code AS tab_code, d.number AS table_number,
    json_group_array(json_object('id',i.id,'productId',i.product_id,'name',i.product_name,'quantity',i.quantity,'requiresPrep',i.requires_prep,
      'options',json(i.options_json),'note',i.note,'unitPriceCents',i.unit_price_cents,'promoFreeQuantity',i.promo_free_quantity,'promoDiscountQuantity',i.promo_discount_quantity,'promoDiscountPriceCents',i.promo_discount_price_cents,'promotionName',i.promotion_name)) AS items
    FROM orders o JOIN tabs t ON t.id=o.tab_id JOIN dining_tables d ON d.id=t.table_id
    JOIN order_items i ON i.order_id=o.id JOIN products p ON p.id=i.product_id WHERE o.restaurant_id=? GROUP BY o.id ORDER BY o.created_at DESC`).all(restaurantId)
    .map(o=>({...o,items:JSON.parse(o.items)}));
  const calls = db.prepare(`SELECT c.*,t.code AS tab_code,d.number AS table_number,
    a.display_name AS assigned_name,u.display_name AS claimed_name FROM service_calls c JOIN tabs t ON t.id=c.tab_id
    JOIN dining_tables d ON d.id=t.table_id LEFT JOIN users a ON a.id=c.assigned_user_id LEFT JOIN users u ON u.id=c.claimed_by
    WHERE c.restaurant_id=? ORDER BY CASE c.status WHEN 'open' THEN 0 WHEN 'claimed' THEN 1 ELSE 2 END,c.created_at DESC`).all(restaurantId);
  const arrivals = db.prepare(`SELECT a.id,a.status,a.close_reason,a.arrived_at,a.closed_at,t.id AS tab_id,t.code AS tab_code,
    t.label,d.number AS table_number,u.display_name AS closed_by_name
    FROM table_arrivals a JOIN tabs t ON t.id=a.tab_id JOIN dining_tables d ON d.id=t.table_id
    LEFT JOIN users u ON u.id=a.closed_by WHERE a.restaurant_id=? AND a.status='open' ORDER BY a.arrived_at,a.id`).all(restaurantId);
  const staff = db.prepare('SELECT id,username,display_name,role,active,permissions_json FROM users WHERE restaurant_id=? ORDER BY id').all(restaurantId);
  const cards=db.prepare(`SELECT c.id,c.code,c.label,c.active,c.assigned_tab_id,c.created_at,
    t.code AS tab_code,t.table_id,d.number AS table_number FROM physical_cards c
    LEFT JOIN tabs t ON t.id=c.assigned_tab_id LEFT JOIN dining_tables d ON d.id=t.table_id
    WHERE c.restaurant_id=? AND c.archived_at IS NULL ORDER BY c.id`).all(restaurantId);
  return {restaurant,tables,tabs,categories,products,promotions,orders,calls,arrivals,staff,qrSettings,cards,orderTiming:readOrderTiming(db,restaurantId),kitchenGrouping:{enabled:Boolean(kitchenGrouping?.enabled),updatedAt:kitchenGrouping?.updated_at??null,eligibleProductIds:groupableProductIds}};
}
