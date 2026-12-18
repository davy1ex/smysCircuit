import test from 'node:test';
import assert from 'node:assert/strict';
import {renderToStaticMarkup} from 'react-dom/server';
import {createElement} from 'react';
import {createRegistry} from '@circuits/components';
import {registerCommunityExample} from '../../packages/components/src/community-example.ts';
import {ComponentRegistry} from '@circuits/component-sdk';
import {NUMBER,createDataTypeRegistry} from '@circuits/contracts';
import {ComponentPreview,compatibleCandidates,matchesComponent,readLibraryPreference} from '../../apps/web/src/features/component-library/index.tsx';
import {PresentedFields as PresentedFieldsForTest} from '../../apps/web/src/shared/config-editors/presentation.tsx';
import {componentAccent,portClass,portHelp} from '../../apps/web/src/shared/component-presentation/index.ts';

test('built-in manifests document purpose, usage, authorship, effects and ports',()=>{
  const catalog=createRegistry().catalog();
  for(const m of catalog) {
    assert.ok(m.description.length>8,m.typeId);
    assert.ok(m.documentation?.tags.length,m.typeId);
    assert.ok(m.documentation?.examples.length,m.typeId);
    assert.equal(m.documentation?.author,'SMYS Circuits');
    assert.ok(m.documentation?.limitations.length,m.typeId);
    for(const p of [...m.inputs,...m.outputs,...(m.parameterPorts ?? [])]) assert.ok(p.description,m.typeId+' '+p.id);
  }
});
test('registered community components appear in search and read-only previews',()=>{
  const registry=registerCommunityExample(new ComponentRegistry(createDataTypeRegistry()));
  const catalog=registry.catalog(), types=registry.types.catalog();
  const m=catalog.find(c=>c.typeId==='community.context-count')!;
  assert.ok(matchesComponent(m,'community document count',types));
  assert.ok(matchesComponent(m,'context',types));
  assert.equal(matchesComponent(m,'unrelated',types),false);
  const html=renderToStaticMarkup(createElement(ComponentPreview,{manifest:m}));
  assert.match(html,/Count context documents/);
  assert.match(html,/community.document-count@1.0.0/);
  assert.match(html,/Required/);
  assert.doesNotMatch(html,/<input|<textarea|<button/);
  assert.equal(componentAccent(m),'cyan');
  assert.equal(portClass(NUMBER),'type-number');
  assert.match(portHelp(m.inputs[0]!,'input'),/Required/);
});
test('discovery uses exact registered types and marks configurable ports',()=>{
  const registry=createRegistry(), catalog=registry.catalog(), types=registry.types.catalog();
  const candidates=compatibleCandidates(catalog,types,{type:NUMBER,direction:'output'});
  assert.ok(candidates.some(c=>c.manifest.typeId==='core.sampling' && c.configurable && c.port==='param.temperature'));
  assert.ok(candidates.every(c=>[...c.manifest.inputs,...(c.manifest.parameterPorts ?? [])].some(p=>p.id===c.port && p.type===NUMBER)));
  assert.deepEqual(compatibleCandidates(catalog,types,{type:'unknown',direction:'output'}),[]);
  assert.ok(compatibleCandidates(catalog,types,{type:'text',direction:'input'}).every(c=>!c.configurable));
});
test('legacy metadata is explicitly marked and the default view is preview',()=>{
  const base=createRegistry().catalog()[0]!;
  const registry=new ComponentRegistry().register({
    manifest:{...base,typeId:'example.legacy',documentation:undefined,outputs:[{id:'text',type:'text'}]},
    config:createRegistry().get(base.typeId,base.version)!.config,execute:async()=>({})
  });
  assert.equal(registry.catalog()[0]?.documentation?.author,'Unspecified');
  assert.ok(registry.catalog()[0]?.outputs[0]?.description);
  assert.equal(readLibraryPreference().view,'preview');
});
test('knowledge sources are discoverable and expose compatible Context outputs',()=>{
  const registry=createRegistry(),catalog=registry.catalog(),types=registry.types.catalog();
  const sources=compatibleCandidates(catalog,types,{type:'context',direction:'input'});
  for(const [id,query] of [['core.human-profile','personal knowledge'],['core.local-text-file','local markdown']]) {
    const m=catalog.find(c=>c.typeId===id)!;
    assert.ok(matchesComponent(m,query!,types));
    assert.ok(sources.some(c=>c.manifest.typeId===id && c.port==='context'));
    const html=renderToStaticMarkup(createElement(ComponentPreview,{manifest:m}));
    assert.match(html,/context/);
    assert.doesNotMatch(html,/<input|<textarea/);
  }
});

test('field presentation is declarative and rejects unknown references',()=>{
  const base=createRegistry().catalog().find(m=>m.typeId==='core.llm')!;
  const definition=createRegistry().get(base.typeId,base.version)!;
  assert.equal(base.presentation?.fields?.sampling?.level,'advanced');
  assert.equal(base.presentation?.fields?.profileAlias?.level,'essential');
  const invalid:NonNullable<NonNullable<typeof base.presentation>["fields"]>[]=[
    {missing:{level:'advanced' as const}},
    {sampling:{level:'advanced' as const,when:{field:'missing',equals:true}}},
    {sampling:{level:'advanced' as const,order:Infinity}}
  ];
  for(const fields of invalid) {
    assert.throws(()=>new ComponentRegistry(createDataTypeRegistry()).register({
      ...definition,manifest:{...base,presentation:{fields}}
    }),/Invalid field presentation/);
  }
  const html=renderToStaticMarkup(createElement(
    // Use the same generic presentation as the inspector and Node Focus.
    PresentedFieldsForTest,{node:{id:'n',type:base.typeId,version:base.version,label:'Model',position:{x:0,y:0},config:base.defaults},
      manifest:base,render:f=>createElement('span',null,f.label)}
  ));
  assert.match(html,/Sampling parameters/);
  assert.match(html,/Provider defaults/);
  assert.match(html,/<details/);
});
