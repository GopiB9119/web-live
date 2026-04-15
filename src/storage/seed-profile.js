const fs = require('fs');
const path = require('path');

const { closeDatabase, getDatabase, resolveDatabasePath } = require('./db');
const { saveExtractedProfile } = require('./repositories/profile-repository');

function parseArgs(argv) {
  const args = {};

  for (let index = 0; index < argv.length; index += 1) {
    const value = argv[index];
    if (value === '--input') {
      args.input = argv[index + 1];
      index += 1;
    }
  }

  return args;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const inputPath = path.resolve(args.input || path.join('data', 'profile', 'vamsi-banoth.profile.json'));

  if (!fs.existsSync(inputPath)) {
    console.error(`Profile JSON not found: ${inputPath}`);
    process.exit(1);
  }

  const extractedProfile = JSON.parse(fs.readFileSync(inputPath, 'utf8'));
  const db = getDatabase();
  const storedProfile = saveExtractedProfile(db, extractedProfile);

  process.stdout.write(
    `${JSON.stringify(
      {
        dbPath: resolveDatabasePath(),
        storedProfileId: storedProfile.id,
        fullName: storedProfile.profile.full_name,
        skillCategories: Object.keys(storedProfile.skills || {}),
        experienceEntries: (storedProfile.experience || []).length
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

module.exports = {
  parseArgs
};