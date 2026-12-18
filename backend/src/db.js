import pg from 'pg';import 'dotenv/config';
export const pool=new pg.Pool({connectionString:process.env.DATABASE_URL,max:10});
pool.on('error',e=>console.error('Idle database client error:',e.message));
export async function transact(fn){const c=await pool.connect();try{await c.query('BEGIN');const value=await fn(c);await c.query('COMMIT');return value}catch(err){await c.query('ROLLBACK');throw err}finally{c.release()}}
