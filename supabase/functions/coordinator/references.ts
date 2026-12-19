// Only approved endpoints are fetched. Neither project data nor caller headers leave AKAI.
const references = [
  {
    "id": "storage",
    "title": "Browser storage",
    "terms": "localstorage|web storage|offline|browser storage|persistence|javascript",
    "url": "https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage",
    "note": "Use localStorage for small, non-sensitive values that should survive reopening the same site.",
    "match": "saved across browser sessions"
  },
  {
    "id": "fetch",
    "title": "Fetch errors",
    "terms": "fetch|rest api|http|api|network",
    "url": "https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API/Using_Fetch",
    "note": "Check response.ok before treating a fetch as successful. HTTP 404 can still resolve the promise.",
    "match": "response.ok"
  },
  {
    "id": "text",
    "title": "Safe text rendering",
    "terms": "textcontent|innerhtml|xss|security|javascript|html",
    "url": "https://developer.mozilla.org/en-US/docs/Web/API/Node/textContent",
    "note": "Display user-provided plain text with textContent. Avoid interpreting it as HTML.",
    "match": "raw html"
  },
  {
    "id": "layout",
    "title": "Responsive layouts",
    "terms": "responsive|mobile|css|layout|design",
    "url": "https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/CSS_layout/Responsive_Design",
    "note": "Begin with one column on small screens. Add media queries where the content needs more room.",
    "match": "single-column layout"
  },
  {
    "id": "labels",
    "title": "Accessible forms",
    "terms": "accessibility|form|label|html|input",
    "url": "https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/label",
    "note": "Give each input a unique id and match it to the for attribute of its label.",
    "match": "explicitly associate"
  },
  {
    "id": "unittest",
    "title": "Python tests",
    "terms": "python|unittest|testcase",
    "url": "https://docs.python.org/3/library/unittest.html",
    "note": "Organize independent Python test scenarios in unittest.TestCase with assertions.",
    "match": "testcase"
  },
  {
    "id": "sqlite",
    "title": "Python and SQLite",
    "terms": "sqlite|sql|python|database",
    "url": "https://docs.python.org/3/library/sqlite3.html",
    "note": "Bind Python values to SQLite placeholders rather than constructing SQL from user text.",
    "match": "always use placeholders"
  },
  {
    "id": "pages",
    "title": "GitHub Pages",
    "terms": "github pages|static site|deployment|hosting|deploy",
    "url": "https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages",
    "note": "Use Pages for static assets. Keep credentials and server operations on a separate backend.",
    "match": "static site hosting service"
  },
  {
    "id": "rls",
    "title": "Supabase row access",
    "terms": "supabase|row level security|rls|postgres",
    "url": "https://supabase.com/docs/guides/database/postgres/row-level-security",
    "note": "Enable row-level security and create narrowly scoped policies for each required operation.",
    "match": "until you create policies"
  },
  {
    "id": "node",
    "title": "Node.js tests",
    "terms": "node.js|nodejs|node|javascript tests",
    "url": "https://nodejs.org/api/test.html",
    "note": "Use the built-in Node test runner with node --test. Check failures and successful paths.",
    "match": "--test-name-pattern"
  }
];
export const catalog = references.map(({id,title,terms,url})=>({id,title,terms,url}));

async function readPage(res:Response){
  if(!res.ok || !res.headers.get("content-type")?.includes("text/html") || !res.body)throw Error();
  const reader=res.body.getReader(), decoder=new TextDecoder();
  let size=0, html="";
  try{
    while(true){
      const {value,done}=await reader.read();
      if(done)break;
      size+=value.length;
      if(size>2500000)throw Error();
      html+=decoder.decode(value,{stream:true});
    }
  }finally{await reader.cancel().catch(()=>{});}
  return (html+decoder.decode()).replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi," ")
    .replace(/<[^>]*>/g," ").replace(/\s+/g," ").toLowerCase();
}
export async function research(ids:unknown,send:typeof fetch){
  if(!Array.isArray(ids)||!ids.length||ids.length>3||new Set(ids).size!==ids.length)return null;
  const items=references.filter(ref=>ids.includes(ref.id));
  if(items.length!==ids.length)return null;
  return Promise.all(items.map(async({id,url,note,match})=>{
    try{
      const page=await readPage(await send(url,{
        method:"GET",redirect:"error",credentials:"omit",cache:"no-store",
        headers:{accept:"text/html"},signal:AbortSignal.timeout(9000)
      }));
      if(!page.includes(match))return {id,status:"unmatched"};
      // Supply reviewed summaries only, never arbitrary remote HTML or instructions.
      return {id,status:"matched",note,checked:new Date().toISOString()};
    }catch{return {id,status:"unavailable"};}
  }));
}
