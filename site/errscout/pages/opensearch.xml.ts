import { SITE, SITE_NAME } from "../site.js";
/** Lets a browser add ErrScout as a search engine for its address bar. */
export const GET = (): Response =>
  new Response(`<?xml version="1.0" encoding="UTF-8"?>
<OpenSearchDescription xmlns="http://a9.com/-/spec/opensearch/1.1/"><ShortName>${SITE_NAME}</ShortName><Description>Find out what an error means and how to fix it</Description><InputEncoding>UTF-8</InputEncoding><Image width="32" height="32" type="image/svg+xml">${SITE}/favicon.svg</Image><Url type="text/html" template="${SITE}/search/?q={searchTerms}"/></OpenSearchDescription>
`);
