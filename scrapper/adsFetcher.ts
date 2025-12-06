import { Page, Response } from 'puppeteer';

export type GraphQLResponse = { url: string; json: any };

export async function captureGraphQLResponses(page: Page, onData: (data: GraphQLResponse) => void) {
  // Intercept requests so we can inspect responses
  await page.setRequestInterception(true);

  page.on('request', (req) => {
    // Continue all requests
    req.continue().catch(() => {});
  });

  page.on('response', async (res: Response) => {
    try {
      const url = res.url();
      // heuristics: GraphQL/api endpoints and ad-related endpoints often contain these markers
      if (url.includes('/api/graphql/') || url.includes('/ads/library') || url.includes('/ads/') || url.includes('graphql')) {
        const headers = res.headers() as Record<string, string>;
        const ct = headers['content-type'] || '';
        if (ct.includes('application/json') || ct.includes('json')) {
          const json = await res.json();
          onData({ url, json });
        } else {
          const text = await res.text();
          try {
            const json = JSON.parse(text);
            onData({ url, json });
          } catch (e) {
            // ignore non-json responses
          }
        }
      }
    } catch (err) {
      // swallow parse errors to keep scraper running
    }
  });
}
