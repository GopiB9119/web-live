const fs = require('fs');
const path = require('path');

const { evaluateJobTrust } = require('./evaluate-job');

function parseArgs(argv) {
  const args = {};

  for (let index = 0; index < argv.length; index += 1) {
    const key = argv[index];
    const next = argv[index + 1];

    if (!key.startsWith('--')) {
      continue;
    }

    const normalizedKey = key.slice(2);
    if (next && !next.startsWith('--')) {
      args[normalizedKey] = next;
      index += 1;
    } else {
      args[normalizedKey] = 'true';
    }
  }

  return args;
}

function usage() {
  return [
    'Usage:',
    '  node src/trust/evaluate-job-cli.js --input path/to/job.json',
    '  node src/trust/evaluate-job-cli.js --source-url https://jobs.example.com/role --company-name Example --title "Software Engineer" --description "..."',
    '',
    'Optional flags:',
    '  --final-url <url>',
    '  --recruiter-email <email>',
    '  --contact-channels whatsapp,telegram',
    '  --attachment-names offer.pdf,installer.exe',
    '  --notes "extra notes"',
    '  --output path/to/evaluation.json'
  ].join('\n');
}

function buildJobFromArgs(args) {
  return {
    sourceUrl: args['source-url'] || '',
    finalUrl: args['final-url'] || '',
    companyName: args['company-name'] || '',
    title: args.title || '',
    descriptionText: args.description || '',
    recruiterEmail: args['recruiter-email'] || '',
    contactChannels: args['contact-channels']
      ? args['contact-channels'].split(',').map((value) => value.trim()).filter(Boolean)
      : [],
    attachmentNames: args['attachment-names']
      ? args['attachment-names'].split(',').map((value) => value.trim()).filter(Boolean)
      : [],
    notes: args.notes || ''
  };
}

function loadJobInput(args) {
  if (args.input) {
    const absoluteInputPath = path.resolve(args.input);
    return JSON.parse(fs.readFileSync(absoluteInputPath, 'utf8'));
  }

  return buildJobFromArgs(args);
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const job = loadJobInput(args);

  if (!job.sourceUrl) {
    console.error(usage());
    process.exit(1);
  }

  const evaluation = evaluateJobTrust(job);

  if (args.output) {
    const absoluteOutputPath = path.resolve(args.output);
    fs.mkdirSync(path.dirname(absoluteOutputPath), { recursive: true });
    fs.writeFileSync(absoluteOutputPath, `${JSON.stringify(evaluation, null, 2)}\n`, 'utf8');
  }

  process.stdout.write(`${JSON.stringify(evaluation, null, 2)}\n`);
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error(`Failed to evaluate job trust: ${error.message}`);
    process.exit(1);
  }
}

module.exports = {
  parseArgs,
  buildJobFromArgs,
  loadJobInput
};