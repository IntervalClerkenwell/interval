/* ------------------------------------------------------------------
   Real addresses for the Artists pages: /artists, /artists/<name>, and
   /artists/<name>/works or /enquire for the parts of one artist's page.

   The same arrangement exhibitions, events and Visit have: the one
   index.html, served from a deeper path, with a head that says what
   this address is, so a link sent to a collector previews as the artist
   and not as the gallery in general. The page draws itself afterwards,
   in the browser, from the gallery's desk.

   Like an event and unlike an exhibition, the copy is not in this file:
   an artist's name and words are written in the desk. So the desk is
   asked, briefly. If it does not answer in time the page is served
   anyway with the general Artists head, because the page can still draw
   itself and a slow preview card is not worth a slow page.

   ARTISTS_LIVE is the same switch as the one in index.html, and the two
   are turned together. While it is false these addresses work for
   whoever is given one and ask search engines to leave them alone.
   ------------------------------------------------------------------ */

const ARTISTS_LIVE = false;

const SITE = "https://interval-clerkenwell.art";
const FEED = "https://interval-desk.netlify.app/api/artists/public";
const WAIT_MS = 1500;

const esc = (s) =>
  String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");

async function artistFor(slug){
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), WAIT_MS);
  try{
    const res = await fetch(FEED, { headers: { accept: "application/json" }, signal: stop.signal });
    if(!res.ok) return null;
    const list = ((await res.json()) || {}).artists || [];
    return list.find(a => a.slug === slug) || null;
  }catch(e){
    return null;
  }finally{
    clearTimeout(timer);
  }
}

/* The first sentence or so of the overview, for the card. */
function lead(text){
  const t = String(text || "").replace(/\s+/g, " ").trim();
  if(t.length <= 200) return t;
  const cut = t.slice(0, 200);
  return cut.slice(0, Math.max(cut.lastIndexOf(". ") + 1, cut.lastIndexOf(" "))).trim() + (/[.!?]$/.test(cut.trim()) ? "" : "…");
}

function headFor(path, a){
  const url = SITE + path;
  const title = a ? a.name + " · Interval" : "Artists · Interval";
  const desc = a
    ? (lead(a.bio) || a.name + " at Interval, Clerkenwell.")
    : "The artists Interval has exhibited at 73 Compton Street, Clerkenwell, with available works and installation photographs.";
  /* Their first available work, or failing that a photograph of their
     work installed here, or failing that the gallery's own card. */
  const firstWork = a && (a.works || []).find(w => w.image);
  const photo = a && (a.photos || [])[0];
  const img = firstWork
    ? "https://interval-desk.netlify.app/api/artist-image/web/" + encodeURIComponent(firstWork.image.id)
    : photo ? (photo.src.startsWith("/") ? SITE + photo.src : photo.src)
    : SITE + "/assets/site/social-preview.jpg";
  return [
    /* Every URL in the page is written relative to the root, and this
       is not served from it. */
    `<base href="/">`,
    `<title>${esc(title)}</title>`,
    `<link rel="canonical" href="${esc(url)}">`,
    ARTISTS_LIVE ? "" : `<meta name="robots" content="noindex, nofollow">`,
    `<meta name="description" content="${esc(desc)}">`,
    `<meta property="og:type" content="${a ? "profile" : "website"}">`,
    `<meta property="og:url" content="${esc(url)}">`,
    `<meta property="og:title" content="${esc(a ? a.name : "Artists")}">`,
    `<meta property="og:description" content="${esc(desc)}">`,
    `<meta property="og:image" content="${esc(img)}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${esc(a ? a.name : "Artists")}">`,
    `<meta name="twitter:description" content="${esc(desc)}">`,
    `<meta name="twitter:image" content="${esc(img)}">`
  ].filter(Boolean).join("\n");
}

/* The head already carries a set of these for the site as a whole.
   Same rule, same shapes, as the other edge functions. */
function stripSiteHead(html){
  return html
    .replace(/<title>[\s\S]*?<\/title>\s*/i, "")
    .replace(/<link\s+rel="canonical"[^>]*>\s*/gi, "")
    .replace(/<meta\s+property="og:(?:type|url|title|description|image(?::width|:height)?)"[^>]*>\s*/gi, "")
    .replace(/<meta\s+name="(?:description|twitter:card|twitter:title|twitter:description|twitter:image)"[^>]*>\s*/gi, "");
}

export default async (request) => {
  const { pathname } = new URL(request.url);
  const m = /^\/artists(?:\/([a-z0-9][a-z0-9-]{0,59})(?:\/(works|enquire))?)?\/?$/.exec(pathname);

  /* Anything under /artists that is not one of these shapes goes to the
     list: whoever typed it wanted the artists. */
  if(!m) return Response.redirect(new URL("/artists", request.url), 302);

  const slug = m[1] || "", part = m[2] || "";
  const route = slug ? "artist-" + slug + (part ? "/" + part : "") : "artists";
  const path = "/artists" + (slug ? "/" + slug : "");

  let html;
  try{
    const page = await fetch(new URL("/index.html", request.url), { headers: { accept: "text/html" } });
    if(!page.ok) throw new Error("no page");
    html = await page.text();
  }catch(e){
    /* The hash route needs nothing from this function. */
    return Response.redirect(new URL("/#" + route, request.url), 302);
  }

  const artist = slug ? await artistFor(slug) : null;
  const inject = headFor(path, artist) +
    `\n<script>window.__route=${JSON.stringify(route)}</script>\n</head>`;

  return new Response(stripSiteHead(html).replace("</head>", inject), {
    status: 200,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "public, max-age=0, must-revalidate"
    }
  });
};
