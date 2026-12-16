import test from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {Markdown} from '../../apps/web/src/entities/markdown/index.tsx';

test('Markdown renders tables, code and math without active HTML or remote media',()=>{
  const html=renderToStaticMarkup(createElement(Markdown,{text:'# Result\n\n| A | B |\n| - | - |\n| 1 | 2 |\n\n```js\nalert(1)\n```\n\n$x^2$\n\n<script>alert(1)</script>\n\n![remote](https://example.com/image.png)\n\n[link](javascript:alert(1))'}));
  assert.match(html,/<h1>Result/);
  assert.match(html,/<table>/);
  assert.match(html,/<code class="language-js">/);
  assert.match(html,/class="katex"/);
  assert.doesNotMatch(html,/<script|<img|href="javascript:/i);
});
