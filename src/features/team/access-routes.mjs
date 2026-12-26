// Labels are informational only. Authentication uses the random HttpOnly cookie.
function deviceLabel(req){
  const agent=String(req.headers['user-agent']||'');
  const browser=/Edg\//.test(agent)?'Edge':/Firefox\//.test(agent)?'Firefox':/CriOS\/|Chrome\//.test(agent)?'Chrome':/Safari\//.test(agent)?'Safari':'Navegador';
  const platform=/Android/i.test(agent)?'Android':/iPhone|iPad|iPod/i.test(agent)?'iOS':/Windows/i.test(agent)?'Windows':/Macintosh|Mac OS/i.test(agent)?'macOS':/Linux/i.test(agent)?'Linux':'sistema desconhecido';
  return `${browser} no ${platform}`.slice(0,80);
}
function readDeviceToken(cookie,req){
  const value=cookie(req,'mesaflow_device');
  if(!value)return null;
  try{const token=decodeURIComponent(value);return /^[A-Za-z0-9_-]{43}$/.test(token)?token:null;}catch{return null;}
}

export function createTeamAccessRoutes({db,body,fail,send,cookie,hash,scryptSync,timingSafeEqual,randomBytes,auditStaff}){
  const handledSend=(...args)=>{send(...args);return true;};
  const handledFail=(...args)=>{fail(...args);return true;};
  return async function handleTeamAccess(req,res,{route,method,restaurant}){
                if(route==='login' &&method==='POST') {
          const input=await body(req),user=db.prepare('SELECT * FROM users WHERE restaurant_id=? AND username=? AND active=1').get(restaurant.id,String(input.username??''));
          if(!user)return handledFail(res,401,'Usuário ou senha incorretos');if(user.invite_required&&!user.credential_ready)return handledFail(res,403,'Ative o convite emitido pela gerência');
          const supplied=String(user.credential_ready?input.password:(input.pin??input.password??''));
          if(user.credential_ready&&supplied.length<10||!user.credential_ready&&!/^\d{4,12}$/.test(supplied))return handledFail(res,401,'Usuário ou senha incorretos');
          const expected=Buffer.from(user.credential_ready?user.password_hash:user.pin_hash,'hex'),actual=scryptSync(supplied,user.credential_ready?user.password_salt:user.pin_salt,64);
          if(!expected.length||expected.length!==actual.length||!timingSafeEqual(expected,actual))return handledFail(res,401,'Usuário ou senha incorretos');
          let deviceToken=readDeviceToken(cookie,req);
          const devices=db.prepare('SELECT id,token_hash,active FROM staff_devices WHERE user_id=? AND restaurant_id=?').all(user.id,restaurant.id);
          const device=devices.find(row=>row.active&&deviceToken&&row.token_hash===hash(deviceToken));
          if(user.role!=='manager'&&devices.length&&!device)return handledFail(res,403,'Acesso em um novo dispositivo exige convite da gerência');
          let deviceId=device?.id;
          if(!device){
            const known=deviceToken&&db.prepare('SELECT id FROM staff_devices WHERE restaurant_id=? AND token_hash=? AND active=1').get(restaurant.id,hash(deviceToken));
            if(!known)deviceToken=randomBytes(32).toString('base64url');
            deviceId=Number(db.prepare('INSERT INTO staff_devices(restaurant_id,user_id,token_hash,label) VALUES (?,?,?,?)').run(restaurant.id,user.id,hash(deviceToken),deviceLabel(req)).lastInsertRowid);
          }
          const token=randomBytes(32).toString('base64url'),maxAge=30*24*60*60,deviceAge=365*24*60*60,secure=req.socket.encrypted||req.headers['x-forwarded-proto']==='https'?' Secure;':'';
          db.prepare('INSERT INTO sessions(token_hash,user_id,device_id,expires_at) VALUES (?,?,?,?)').run(hash(token),user.id,deviceId,Date.now()+maxAge*1000);
          db.prepare('UPDATE staff_devices SET last_seen_at=CURRENT_TIMESTAMP WHERE id=?').run(deviceId);
          res.writeHead(200,{'content-type':'application/json; charset=utf-8','set-cookie':[`mesaflow_session=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge};${secure}`,`mesaflow_device=${encodeURIComponent(deviceToken)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${deviceAge};${secure}`],'cache-control':'no-store'});
          res.end(JSON.stringify({user:{id:user.id,name:user.display_name,role:user.role},restaurant:{name:restaurant.name,slug:restaurant.slug}}));return true;
        }
        if(route==='invite/inspect'&&method==='GET') {
          const token=new URL(req.url,`http://${req.headers.host||'localhost'}`).searchParams.get('token')||'',invite=db.prepare(`SELECT i.user_id,u.username,u.display_name FROM staff_invites i JOIN users u ON u.id=i.user_id WHERE i.token_hash=? AND i.restaurant_id=? AND i.consumed_at IS NULL AND i.revoked_at IS NULL AND i.expires_at>? AND u.active=1`).get(hash(token),restaurant.id,Date.now());
          if(!invite)return handledFail(res,410,'Convite inv\u00e1lido, usado ou expirado');return handledSend(res,200,{username:invite.username,name:invite.display_name});
        }
        if(route==='invite/accept'&&method==='POST') {
          const input=await body(req),token=String(input.token??''),password=String(input.password??'');if(password.length<10||password.length>200)return handledFail(res,400,'Crie uma senha com pelo menos 10 caracteres');
          db.exec('BEGIN IMMEDIATE');try {
            const invite=db.prepare(`SELECT i.*,u.username,u.display_name,u.role FROM staff_invites i JOIN users u ON u.id=i.user_id WHERE i.token_hash=? AND i.restaurant_id=? AND i.consumed_at IS NULL AND i.revoked_at IS NULL AND i.expires_at>? AND u.active=1`).get(hash(token),restaurant.id,Date.now());
            if(!invite){db.exec('ROLLBACK');return handledFail(res,410,'Convite inválido, usado ou expirado');}
            const salt=randomBytes(16).toString('hex'),credential=scryptSync(password,salt,64).toString('hex'),deviceToken=randomBytes(32).toString('base64url'),deviceId=Number(db.prepare('INSERT INTO staff_devices(restaurant_id,user_id,token_hash,label) VALUES (?,?,?,?)').run(restaurant.id,invite.user_id,hash(deviceToken),deviceLabel(req)).lastInsertRowid),sessionToken=randomBytes(32).toString('base64url'),maxAge=30*24*60*60,deviceAge=365*24*60*60;
            db.prepare('UPDATE users SET password_salt=?,password_hash=?,credential_ready=1,invite_required=0 WHERE id=?').run(salt,credential,invite.user_id);db.prepare('UPDATE staff_invites SET consumed_at=? WHERE token_hash=?').run(Date.now(),invite.token_hash);db.prepare('UPDATE staff_invites SET revoked_at=? WHERE user_id=? AND token_hash!=? AND consumed_at IS NULL AND revoked_at IS NULL').run(Date.now(),invite.user_id,invite.token_hash);db.prepare('INSERT INTO sessions(token_hash,user_id,device_id,expires_at) VALUES (?,?,?,?)').run(hash(sessionToken),invite.user_id,deviceId,Date.now()+maxAge*1000);db.exec('COMMIT');auditStaff(restaurant.id,invite.user_id,'credential.activated',invite.user_id,{deviceId});
            const secure=req.socket.encrypted||req.headers['x-forwarded-proto']==='https'?' Secure;':'';res.writeHead(200,{'content-type':'application/json; charset=utf-8','set-cookie':[`mesaflow_session=${encodeURIComponent(sessionToken)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge};${secure}`,`mesaflow_device=${encodeURIComponent(deviceToken)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${deviceAge};${secure}`],'cache-control':'no-store'});res.end(JSON.stringify({user:{id:invite.user_id,name:invite.display_name,role:invite.role},restaurant:{name:restaurant.name,slug:restaurant.slug}}));return true;
          }catch(error){db.exec('ROLLBACK');throw error;}
        }
        if(route==='logout'&&method==='POST') { const token=cookie(req,'mesaflow_session'); if(token) db.prepare('DELETE FROM sessions WHERE token_hash=?').run(hash(decodeURIComponent(token)));res.writeHead(204,{'set-cookie':'mesaflow_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0'});res.end();return true; }

    return false;
  };
}
