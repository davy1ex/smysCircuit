import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {migrateConversations,migrateConversationSetup} from '../../apps/server/src/shared/conversation-migration.ts';

test('legacy branch migration retains evidence, aliases and reviewed returns and is repeatable',()=>{
  const dir=mkdtempSync(join(tmpdir(),'conversation-migration-'));
  const db=new DatabaseSync(join(dir,'copy.sqlite'));
  try {
    db.exec(`PRAGMA foreign_keys=ON;
      CREATE TABLE migrations(version INTEGER PRIMARY KEY);
      CREATE TABLE workflows(id TEXT PRIMARY KEY,revision INTEGER,definition TEXT);
      CREATE TABLE providers(id TEXT PRIMARY KEY);
      CREATE TABLE provider_bindings(workflow_id TEXT REFERENCES workflows(id),alias TEXT,provider_id TEXT REFERENCES providers(id));
      CREATE TABLE pins(workflow_id TEXT REFERENCES workflows(id),node_id TEXT,run_id TEXT);
      CREATE TABLE runs(id TEXT PRIMARY KEY,workflow_id TEXT,status TEXT,snapshot TEXT,body TEXT);
      CREATE TABLE chat_workspace(workflow_id TEXT REFERENCES workflows(id) ON DELETE CASCADE,body TEXT);
      CREATE TABLE chat_returns(id TEXT PRIMARY KEY,workflow_id TEXT REFERENCES workflows(id) ON DELETE CASCADE,anchor_run TEXT,body TEXT);
      INSERT INTO providers VALUES ('p');`);
    const graph=JSON.parse(readFileSync('examples/workflows/21-chat-reconstructed.json','utf8'));
    const insert=db.prepare('INSERT INTO workflows VALUES (?,?,?)');
    insert.run('original',2,JSON.stringify(graph));
    for(const id of ['branch','edited','ordinary']) {
      const copy=structuredClone(graph);copy.name=id;copy.viewport.x=42;
      if(id==='edited') copy.nodes.find((n:{id:string})=>n.id==='model-assistant').config.systemPrompt='Changed';
      insert.run(id,1,JSON.stringify(copy));
      db.prepare('INSERT INTO chat_workspace VALUES (?,?)').run(id,JSON.stringify({parent:{chatId:'original',eventId:'e',name:'Original'},origins:[]}));
      db.prepare('INSERT INTO provider_bindings VALUES (?,?,?)').run(id,'demo-model','p');
    }
    db.prepare('INSERT INTO provider_bindings VALUES (?,?,?)').run('original','demo-model','p');
    db.prepare('INSERT INTO runs VALUES (?,?,?,?,?)').run('r','branch','succeeded','{"immutable":true}',JSON.stringify({scope:{chatTurn:true}}));
    db.prepare('INSERT INTO runs VALUES (?,?,?,?,?)').run('ordinary-run','ordinary','succeeded','{}','{}');
    for(const [id,parent] of [['cycle-a','cycle-b'],['cycle-b','cycle-a']]) {
      insert.run(id!,1,JSON.stringify({...graph,name:id}));
      db.prepare('INSERT INTO chat_workspace VALUES (?,?)').run(id!,JSON.stringify({parent:{chatId:parent,eventId:'e',name:'Cycle'},origins:[]}));
      db.prepare('INSERT INTO provider_bindings VALUES (?,?,?)').run(id!,'demo-model','p');
    }
    db.prepare('INSERT INTO chat_returns VALUES (?,?,?,?)').run('return','original','r','{"reviewed":"kept"}');
    migrateConversations(db);
    const count=(table:string)=>(db.prepare('SELECT count(*) n FROM '+table).get() as {n:number}).n;
    assert.equal(count('workflows'),5);
    assert.equal(count('conversations'),6);
    assert.equal(count('conversation_runs'),1);
    assert.equal(count('conversation_returns'),1);
    assert.equal((db.prepare('SELECT snapshot FROM runs WHERE id=?').get('r') as {snapshot:string}).snapshot,'{"immutable":true}');
    const branch=db.prepare("SELECT c.* FROM conversations c JOIN conversation_aliases a ON a.conversation_id=c.id WHERE a.legacy_id='branch'").get() as {workflow_id:string;viewport:string};
    assert.equal(branch.workflow_id,'original');assert.equal(JSON.parse(branch.viewport).x,42);
    assert.ok(db.prepare("SELECT 1 FROM workflows WHERE id='edited'").get());
    assert.ok(db.prepare("SELECT 1 FROM workflows WHERE id='ordinary'").get());
    migrateConversations(db);
    db.exec('ALTER TABLE conversation_aliases DROP COLUMN follow_setup');
    migrateConversationSetup(db);migrateConversationSetup(db);
    assert.ok(db.prepare('SELECT follow_setup FROM conversation_aliases LIMIT 1').get());
    assert.equal(count('workflows'),5);assert.equal(count('conversation_returns'),1);
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
    assert.equal((db.prepare('PRAGMA integrity_check').get() as {integrity_check:string}).integrity_check,'ok');
  } finally {db.close();rmSync(dir,{recursive:true,force:true});}
});
