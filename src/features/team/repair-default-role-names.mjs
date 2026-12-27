// Corrige apenas a grafia corrompida do cargo padrão, preservando nomes personalizados.
export function repairDefaultServerRoleName(db){
  return db.prepare(`UPDATE staff_roles SET name=?
    WHERE role_key='server' AND legacy_role='server' AND name=?
      AND NOT EXISTS (SELECT 1 FROM staff_roles other
        WHERE other.restaurant_id=staff_roles.restaurant_id AND other.name=? AND other.id!=staff_roles.id)`)
    .run('Gar\u00e7om','Gar\u00c3\u00a7om','Gar\u00e7om').changes;
}
