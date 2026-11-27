import mysql from 'mysql2/promise';
import fs from 'node:fs/promises';
import { config } from '../src/config.js';
let conn;
try{
  const {database,...settings}=config.db;
  conn=await mysql.createConnection({...settings,multipleStatements:true});
  await conn.query("SET time_zone = '+00:00'");
  // Database name is allow-listed by config.js. User data always uses placeholders.
  await conn.query(`CREATE DATABASE IF NOT EXISTS \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  await conn.query(`USE \`${database}\``);
  const [oldTables]=await conn.query("SHOW TABLES LIKE 'users'");
  if(oldTables.length){
    const [columns]=await conn.query("SHOW COLUMNS FROM users LIKE 'advisor_id'");
    if(!columns.length) throw new Error('This is a V1 database. Use a NEW DB_NAME for V2; your old data must remain unchanged.');
  }
  await conn.query(await fs.readFile(new URL('../database/schema.sql',import.meta.url),'utf8'));
  console.log(`Database ${database} is ready. No existing data was deleted.`);
  console.log('Next: npm run create:admin. Then start the app and add department HODs from the Admin dashboard.');
}catch(error){
  console.error(`Database setup failed: ${error.message}. Check MySQL and .env. See docs/RUN_PROJECT.md.`);process.exitCode=1;
}finally{if(conn)await conn.end();}
