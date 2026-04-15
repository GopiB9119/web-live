const { closeDatabase, getDatabase, resolveDatabasePath } = require('./db');

function main() {
  const db = getDatabase();
  const tables = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
    .all()
    .map((row) => row.name);

  process.stdout.write(
    `${JSON.stringify(
      {
        dbPath: resolveDatabasePath(),
        tables
      },
      null,
      2
    )}\n`
  );

  closeDatabase();
}

if (require.main === module) {
  main();
}