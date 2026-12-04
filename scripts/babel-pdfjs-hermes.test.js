const fs = require('node:fs');

const babel = require('@babel/core');

const plugin = require('./babel-pdfjs-hermes');

const transform = (code, filename) =>
  babel.transformSync(code, { filename, plugins: [plugin], babelrc: false, configFile: false, compact: false }).code;

const LOADER = 'const load = async (src) => await import(/*webpackIgnore: true*/ src);';
const DYNAMIC_IMPORT = /\bimport\(\s*(\/\*[^*]*\*\/\s*)?(this\.|src\b)/;

describe('babel-pdfjs-hermes', () => {
  it('внутри pdfjs-dist динамический импорт по переменной заменяется отказом', () => {
    const out = transform(LOADER, '/app/node_modules/pdfjs-dist/legacy/build/pdf.mjs');
    expect(out).not.toMatch(DYNAMIC_IMPORT);
    expect(out).toContain('Promise.reject');
  });

  it('чужие файлы не трогает', () => {
    expect(transform(LOADER, '/app/src/loader.js')).toMatch(DYNAMIC_IMPORT);
  });

  it('импорт по строке оставляет Metro', () => {
    const out = transform("const load = () => import('./part');", '/app/node_modules/pdfjs-dist/part.mjs');
    expect(out).toContain("import('./part')");
  });

  it('в установленной сборке pdf.js, которую читает приложение, таких вызовов не остаётся', () => {
    const file = require.resolve('pdfjs-dist/legacy/build/pdf.mjs');
    const source = fs.readFileSync(file, 'utf8');
    expect(source).toMatch(DYNAMIC_IMPORT);
    expect(transform(source, file)).not.toMatch(DYNAMIC_IMPORT);
  }, 60_000);
});
