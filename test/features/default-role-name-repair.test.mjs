import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {repairDefaultServerRoleName} from '../../src/features/team/repair-default-role-names.mjs';

test('corrige somente o cargo padrão corrompido sem sobrescrever nomes personalizados',()=>{
  const db=new DatabaseSync(':memory:');
  try{
    db.exec('CREATE TABLE staff_roles(id INTEGER PRIMARY KEY,restaurant_id INTEGER,role_key TEXT,legacy_role TEXT,name TEXT,UNIQUE(restaurant_id,name))');
    const insert=db.prepare('INSERT INTO staff_roles VALUES (?,?,?,?,?)');
    const broken='Gar\u00c3\u00a7om',correct='Gar\u00e7om';
    insert.run(1,1,'server','server',broken);
    insert.run(2,2,'server','server','Atendente');
    insert.run(3,3,'server','server',broken);
    insert.run(4,3,'custom','server',correct);
    insert.run(5,4,'custom','server',broken);
    assert.equal(repairDefaultServerRoleName(db),1);
    assert.equal(repairDefaultServerRoleName(db),0);
    assert.deepEqual(db.prepare('SELECT name FROM staff_roles ORDER BY id').all().map(row=>row.name),[correct,'Atendente',broken,correct,broken]);
  }finally{db.close();}
});
