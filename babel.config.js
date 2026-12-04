module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    plugins: [
      // Миграции Drizzle (drizzle/migrations.js) импортируют .sql как строку
      ['inline-import', { extensions: ['.sql'] }],
      // pdf.js читает выписку на телефоне; без этой замены Hermes не разбирает его код
      require.resolve('./scripts/babel-pdfjs-hermes'),
    ],
  };
};
