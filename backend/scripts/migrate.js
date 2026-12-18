import {readFile} from 'node:fs/promises';import {pool} from '../src/db.js';
try{await pool.query(await readFile(new URL('../schema.sql',import.meta.url),'utf8'));console.log('Migration successful')}catch(err){console.error(err);process.exitCode=1}finally{await pool.end()}
