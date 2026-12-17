/* eslint-disable @typescript-eslint/no-require-imports -- Node tests use CommonJS. */
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const React=require('react');
const {renderToStaticMarkup}=require('react-dom/server');
const {loadSource}=require('../personal/helpers/load-source.cjs');
const {normalizeAssistantMath:normalize}=loadSource('src/features/asistente/utils/assistant-math.ts');
let Streamdown,math;
test.before(async()=>{({Streamdown}=await import('streamdown'));({math}=await import('@streamdown/math'));});
const render=(text,mode='static')=>renderToStaticMarkup(React.createElement(Streamdown,{mode,isAnimating:mode==='streaming',plugins:{math},controls:false,disallowedElements:['img','iframe','video','audio','script','style','object','embed','form','button']},normalize(text)));
const mathCount=html=>(html.match(/class="katex"/g)??[]).length;
test('precios en pesos no se convierten en fórmulas',()=>{
  const source='Precio $12.500, descuento $1.250 y total $11.250.\n\n| A | B |\n|---|---|\n| $680.000 | $210.000 |';
  assert.equal(normalize(source),source);
  assert.equal(mathCount(render(source)),0);
});
test('LaTeX inline, delimitador de bloque y signos matemáticos',()=>{
  const source=String.raw`Cálculo: $15 \times 12.500 = 187.500$; \(x^2 + \sqrt{9}\); $$\frac{3}{4}$$.`;
  const html=render(source);
  assert.equal(mathCount(html),3);assert.ok(!html.includes('katex-error'));assert.ok(html.includes('<math'));
  const block=render(String.raw`\[\int_0^1 x^2\,dx = \frac13\]`);
  assert.ok(block.includes('katex-display'));assert.ok(!block.includes('katex-error'));
});
test('respuesta histórica con moneda dentro de fórmula y cierre simple',()=>{
  const source=String.raw`- Cálculo: $$382.500 \text{(Classic)} + $315.000 \text{(Premium con descuento)} + $304.000 \text{(Doble)}$`;
  const normalized=normalize(source);
  assert.ok(normalized.includes(String.raw`$$\$382.500`));
  assert.ok(normalized.includes(String.raw`+ \$315.000`));
  const html=render(source);assert.equal(mathCount(html),1);assert.ok(!html.includes('katex-error'));
});
test('LaTeX correcto con signo de moneda dentro y precios externos',()=>{
  const source=String.raw`Precio $17.500; fórmula $$12 \times \$17.500 = \$210.000$$; total $210.000.`;
  assert.equal(normalize(source),source);assert.equal(mathCount(render(source)),1);
});
test('no modificar código inline, fences completos ni abiertos',()=>{
  const source='Ejemplo `$x^2$`\n\n```js\nconst x = "$y^2$";\n```\n\n~~~text\n$x^2$';
  assert.equal(normalize(source),source);
});
test('fórmula incompleta durante streaming no rompe el render',()=>{
  const source=String.raw`Cálculo: $$\frac{1}{`;
  assert.doesNotThrow(()=>render(source,'streaming'));
});

test('tablas con fórmulas, desigualdades, sumatorias y matrices',()=>{
  const source=String.raw`| Operación | Resultado |
|---|---|
| Suma | $$\sum_{i=1}^n i = \frac{n(n+1)}2$$ |
| Álgebra | $a+b$ |
| Desigualdad | $$x \leq 3$$ |

$$
\begin{pmatrix}1&2\\3&4\end{pmatrix}
$$`;
  const html=render(source);
  assert.ok(html.includes('<table'));assert.equal(mathCount(html),4);assert.ok(!html.includes('katex-error'));
});
test('no habilitar enlaces arbitrarios desde comandos LaTeX',()=>{
  const html=render(String.raw`$$\href{javascript:alert(1)}{click}$$`);
  assert.ok(!/href=["']javascript:/i.test(html));
});

test('porcentajes y decimales no convierten la explicación en matemática',()=>{
  const source=String.raw`* Si la tasa es del $10\%$ ($1.1$), el factor de expansión para una inversión de $10000 \text{ ARS}$ se calcula como:`;
  const expected=String.raw`* Si la tasa es del $$10\%$$ ($$1.1$$), el factor de expansión para una inversión de $$10000 \text{ ARS}$$ se calcula como:`;
  assert.equal(normalize(source),expected);
  for(const mode of ['static','streaming']){
    const html=render(source,mode);
    assert.equal(mathCount(html),3);assert.ok(html.includes('el factor de expansión para una inversión de'));assert.ok(!html.includes('katex-error'));
  }
});
test('sistemas y matrices multilínea con delimitadores contiguos preservan los encabezados',()=>{
  const source=String.raw`## 4. Restricciones

El costo ($C_1$) no debe superar el presupuesto.

$$\begin{cases}
C_1 + C_2 \le 50000 \\
C_1 \ge 2 C_2
\end{cases}$$

---

## 5. Sumatorias

$$\sum_{k=1}^{3} k = 6$$

## 6. Matrices

$$M = \begin{pmatrix}
100 & 150 \\
200 & 250
\end{pmatrix}$$

| Costo | Fórmula |
|---|---|
| $15.000 | $M \cdot V$ |`;
  for(const mode of ['static','streaming']){
    const html=render(source,mode);
    assert.equal(mathCount(html),5);assert.equal((html.match(/<h2/g)??[]).length,3);
    assert.ok(html.includes('<table'));assert.ok(!html.includes('katex-error'));assert.ok(!html.includes('$$'));
  }
});
test('precios, porcentajes, moneda y texto LaTeX fuera de fórmula',()=>{
  const source=String.raw`Pesos argentinos (\text{ARS}), precio $15.000 y total $32.500. Descuento $10%$.`;
  assert.equal(normalize(source),String.raw`Pesos argentinos (ARS), precio $15.000 y total $32.500. Descuento $$10\%$$.`);
  assert.ok(!render(source).includes('katex-error'));
});
test('delimitador incompleto no absorbe otro encabezado',()=>{
  const source=String.raw`Ecuación $$\frac{1}{

## Siguiente

La fórmula es $$x^2$$.`;
  for(const mode of ['static','streaming']){
    const html=render(source,mode);assert.ok(html.includes('<h2'));assert.equal(mathCount(html),1);
  }
});
