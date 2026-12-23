// From 22 December 2026 on, this address had only the new design for a while. Links that people
// shared from its home page carry a search ("/#q=rain") and say nothing about a design. A server never sees
// what follows on "#", so this page passes them on. Whoever asked for this design by its button stays here,
// and a page that has been passed on once is never passed on again.
const pass = `(function(){try{
var visit=performance.getEntriesByType("navigation")[0],shared=function(){return location.pathname==="/"&&location.hash.indexOf("=")>0},
asked=visit&&/[?&]look=/.test(visit.name.split("#")[0])||document.querySelector("[data-design-change]"),
open=function(){var a=new URL(location.href);a.searchParams.set("look","new");location.replace(a.href)};
if(shared()&&asked)history.replaceState(history.state,"",location.pathname+location.search);else if(shared()&&visit)open();
addEventListener("hashchange",function(){if(shared())open()})
}catch(e){}})();`;

/** Stands in <head> after <DesignArrives>, which has taken the request for a design out of the address by then. */
export function SharedSearch() {
  // biome-ignore lint/security/noDangerouslySetInnerHtml: a fixed text, nothing from outside goes in
  return <script dangerouslySetInnerHTML={{ __html: pass }} />;
}
