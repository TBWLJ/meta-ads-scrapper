import { initialSync } from './scrapper/initialSync';
import { incrementalSync } from './scrapper/incrementalSync';

async function main() {
  console.log('Meta Ads Scraper');

  // Example invocations (uncomment to run):
  await initialSync('https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=ALL&is_targeted_country=false&media_type=all&search_type=page&view_all_page_id=282592881929497', 50);
  await incrementalSync('282592881929497');
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
