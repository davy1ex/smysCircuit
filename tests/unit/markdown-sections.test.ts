import test from 'node:test';
import assert from 'node:assert/strict';
import {markdownSections,replaceSection} from '../../apps/web/src/features/node-focus/document-workspace/sections.ts';

test('section replacement preserves surrounding outline and ignores fenced headings',()=>{
  const outline='# Video\n\n## Opening\nOld\n```md\n## Example\n```\n\n## Practice\nKeep this.\n### Detail\nMore\n';
  const sections=markdownSections(outline);
  assert.deepEqual(sections.map(s=>s.title),['Video','Opening','Practice','Detail']);
  const result=replaceSection(outline,sections[1]!,'## Opening\nNew opening.');
  assert.match(result,/## Opening\n\nNew opening\./);
  assert.ok(result.endsWith('## Practice\nKeep this.\n### Detail\nMore\n'));
  assert.doesNotMatch(result,/Old|Example/);
});
