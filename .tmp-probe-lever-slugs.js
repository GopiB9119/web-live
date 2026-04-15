const slugs = [
  '3pillarglobal','airbyte','anrok','appliedintuition','ashby','attio','beamery','bigid','branch','chainguard',
  'checkr','circleci','clerk','coda','codeium','dbtlabs','devrev','doximity','flatfile','flocksafety',
  'gong','intercom','ironclad','kalshi','launchdarkly','lilt','mercury','modem','mux','narrativ',
  'netlify','nextdoor','nylas','openly','panoramaeducation','posthog','replit','retool','secureframe','semgrep',
  'singlestore','sourcegraph','speak','sprinto','stytch','superblocks','temporal','trulioo','unit','vanta',
  'vts','zip','chainlinklabs','scaleapi','samsara','segment','soundcloud','sambatv','gem','loom'
];
const titleRegex = /\b(software engineer|backend engineer|back-end engineer|full stack engineer|full-stack engineer)\b/i;
async function fetchJson(slug) {
  const url = `https://api.lever.co/v0/postings/${slug}?mode=json`;
  try {
    const response = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0' } });
    if (!response.ok) return null;
    const data = await response.json();
    return Array.isArray(data) ? data : null;
  } catch {
    return null;
  }
}
(async () => {
  const results = [];
  for (const slug of slugs) {
    const data = await fetchJson(slug);
    if (!data) continue;
    const matches = data.filter((job) => titleRegex.test(job.text || ''));
    for (const job of matches) {
      results.push({
        slug,
        company: job.categories?.team || '',
        title: job.text,
        location: job.categories?.location || '',
        workplace: job.categories?.commitment || '',
        hostedUrl: job.hostedUrl,
        applyUrl: job.applyUrl || `${job.hostedUrl.replace(/\/$/, '')}/apply`
      });
    }
  }
  console.log(JSON.stringify(results, null, 2));
})();
