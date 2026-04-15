const fs = require('fs');
const path = require('path');
const { PDFParse } = require('pdf-parse');

const { buildProfile } = require('./profile-schema');

function parseArgs(argv) {
  const args = {};

  for (let index = 0; index < argv.length; index += 1) {
    const value = argv[index];
    if (value === '--input') {
      args.input = argv[index + 1];
      index += 1;
    } else if (value === '--output') {
      args.output = argv[index + 1];
      index += 1;
    }
  }

  return args;
}

async function extractResumeProfile(inputPath, outputPath) {
  const absoluteInputPath = path.resolve(inputPath);
  const buffer = fs.readFileSync(absoluteInputPath);
  const parser = new PDFParse({ data: buffer });
  const parsedPdf = await parser.getText();
  const profile = buildProfile(parsedPdf.text, absoluteInputPath);

  await parser.destroy();

  if (outputPath) {
    const absoluteOutputPath = path.resolve(outputPath);
    fs.mkdirSync(path.dirname(absoluteOutputPath), { recursive: true });
    fs.writeFileSync(absoluteOutputPath, `${JSON.stringify(profile, null, 2)}\n`, 'utf8');
  }

  return profile;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const input = args.input || 'Vamsi_banoth_resume.pdf';
  const output = args.output || '';

  if (!fs.existsSync(path.resolve(input))) {
    console.error(`Resume file not found: ${input}`);
    process.exit(1);
  }

  const profile = await extractResumeProfile(input, output);
  process.stdout.write(`${JSON.stringify(profile, null, 2)}\n`);
}

if (require.main === module) {
  main().catch((error) => {
    console.error(`Failed to extract resume profile: ${error.message}`);
    process.exit(1);
  });
}

module.exports = {
  extractResumeProfile,
  parseArgs
};