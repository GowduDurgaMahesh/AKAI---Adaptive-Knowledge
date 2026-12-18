import type { Layout } from "@akai/contracts";
// Only public, explicitly editable copy enters the published site.
export function portfolio(layout: Layout, revision: string, screen = 0) {
  const payload = JSON.stringify({
    brand: layout.brand,
    labels: layout.labels,
    copy: layout.portfolio,
    accent: layout.accent,
    revision,
    screen,
  }).replace(/</g, "\\u003c");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none';style-src 'unsafe-inline';script-src 'unsafe-inline';base-uri 'none';form-action 'none'">
<title>Selected work</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f4f6f3;color:#102b37;--accent:#00655f;font:17px/1.6 system-ui;overflow-wrap:anywhere}body.indigo{--accent:#463599}
header,main,footer{width:min(1060px,88%);margin:auto}header,nav,footer{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:16px}header,footer{padding:24px 0;border-bottom:1px solid #b0c6c7}header strong{font-size:22px}a{color:var(--accent);display:inline-flex;align-items:center;min-height:44px;text-underline-offset:5px;font-weight:650}a:focus-visible{outline:3px solid #b63f11;outline-offset:4px}
h1,h2{font-family:Georgia,serif;font-weight:400;line-height:1.06;letter-spacing:-.025em;margin:20px 0}h1{font-size:clamp(40px,6vw,78px);max-width:21ch}h2{font-size:clamp(28px,4vw,45px)}section{padding:50px 0}small{letter-spacing:.15em;color:var(--accent);font-weight:750}article{background:white;padding:26px;border:1px solid #c4d2d1;border-radius:12px}article p,section p{max-width:54ch}summary{cursor:pointer;font-weight:650;color:var(--accent);min-height:44px;padding:8px 0}#work{display:grid;grid-template-columns:1fr 1fr;gap:20px;padding-top:0}#about{border-top:1px solid #b0c6c7}footer{border-top:1px solid #b0c6c7}
@media(max-width:680px){#work{grid-template-columns:1fr}section{padding:32px 0}header{gap:8px}nav{gap:14px}article{padding:18px}}
</style></head><body id="top">
<header><strong id="name"></strong><nav aria-label="Portfolio"><a href="#work">Work</a><a href="#about">About</a></nav></header>
<main><section><small>SELECTED WORK</small><h1></h1></section>
<section id="work" aria-label="Projects"><article><small>01</small><h2></h2><details><summary>Project notes</summary><p></p></details></article><article><small>02</small><h2></h2><details><summary>Project notes</summary><p></p></details></article></section>
<section id="about"><h2></h2><p></p></section></main><footer><a href="#top">Back to top ↑</a></footer>
<script>
const portfolio=${payload};
document.body.className=portfolio.accent;
document.title=portfolio.brand+" · Selected work";
document.querySelector("#name").textContent=portfolio.brand;
document.querySelector("h1").textContent=portfolio.copy[0];
document.querySelectorAll("h2").forEach((node,i)=>node.textContent=portfolio.labels[i]);
document.querySelectorAll("p").forEach((node,i)=>node.textContent=portfolio.copy[i+1]);
if(portfolio.screen)document.querySelector(portfolio.screen===1?"#work":"#about").scrollIntoView();
</script></body></html>`;
}
