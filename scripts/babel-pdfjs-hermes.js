/**
 * pdf.js зовёт `import(this.workerSrc)` с пометкой webpackIgnore: Metro оставляет такой вызов как есть, а Hermes не
 * может его разобрать и роняет всю функцию вокруг. Воркер в приложении подключён напрямую (`globalThis.pdfjsWorker`,
 * см. `src/shared/lib/pdfText`), до этого вызова дело не доходит, поэтому он заменяется отказом.
 */
module.exports = function pdfjsHermes({ types: t }) {
  const inPdfjs = (state) => /[\\/]pdfjs-dist[\\/]/.test(state.filename ?? '');
  const rejection = () =>
    t.callExpression(t.memberExpression(t.identifier('Promise'), t.identifier('reject')), [
      t.newExpression(t.identifier('Error'), [t.stringLiteral('pdf.js: динамический импорт на устройстве недоступен')]),
    ]);
  const replace = (path, source, state) => {
    if (inPdfjs(state) && !t.isStringLiteral(source)) path.replaceWith(rejection());
  };
  return {
    name: 'pdfjs-hermes',
    visitor: {
      CallExpression(path, state) {
        if (t.isImport(path.node.callee)) replace(path, path.node.arguments[0], state);
      },
      // Тот же вызов у парсера с включённым createImportExpressions.
      ImportExpression(path, state) {
        replace(path, path.node.source, state);
      },
    },
  };
};
