import fs from 'node:fs/promises';
import mysql from 'mysql2/promise';
import {config} from '../src/config.js';
let conn;
try {
 conn=await mysql.createConnection(config.db);
 const [columns]=await conn.query("SHOW COLUMNS FROM users LIKE 'advisor_id'");
 if(!columns.length)throw new Error('This update requires the existing V2 database.');
 await conn.query(await fs.readFile(new URL('../database/od-update.sql',import.meta.url),'utf8'));
 console.log('OD update complete. Existing accounts and applications were kept. Start with npm start.');
} catch(error){console.error('OD update failed:',error.code||error.message);process.exitCode=1;}
finally{if(conn)await conn.end();}
