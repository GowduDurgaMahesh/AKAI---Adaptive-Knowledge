const instructions={
  "rules.js":`Write exactly one plain JavaScript function named decide(input). The first line must start with function decide(input) {. Return an object with allowed (boolean) and message (short plain text string) on every path. input.action is "checkout", "return", or "continue". input.active is true if the selected item is currently checked out. input.item and input.screen are strings and input.fields is a string array. Never allow checkout of an active copy or return of an inactive copy. No side effects. No DOM, storage, I/O, imports, global variables or other functions. Do not call the function.`,
  "style.css":`Write a complete responsive accessible CSS stylesheet. Selectors include body, main, #app, #status, h1, .bar, .selection, .rows, .item, .actions, .back, .primary, button, label and input. No external dependencies, URL, font imports, inline markup or scripts. Use visible focus rings, readable contrast and touch targets at least 44px.`,
  "app.js":`Write complete vanilla JavaScript for a local browser prototype, including initialization. The document provides main#app, p#status and a script#design-data with JSON textContent. Parse it as {brand:string,library:boolean,screens:[{title,layout,description,items:string[],action,next:number}]}. Each next is a zero-based index. Render list, detail, form and success layouts using DOM creation and textContent. Provide back navigation, accessible buttons and labelled fields. If library is true, support checkout and return with per-copy availability. Use existing global decide({action,active,item,screen,fields}) returning {allowed,message}. action must be "checkout", "return" or "continue". No external calls, dependencies, HTML strings or inline event handlers.`
}
export function instructionFor(path:unknown){
  if(typeof path!=="string"||!Object.hasOwn(instructions,path))return null
  return instructions[path as keyof typeof instructions]+" Return only the file contents, without markdown, prose or code fences. Never add analytics, remote services, credentials, navigation to external pages or dynamic execution."
}
export function extractFile(path:string,answer:string){
  const code=answer.trim().replace(/^```(?:javascript|js|css)?\s*\n/i,"").replace(/\n```$/,"").trim()
  if(!code||code.includes("```")||/https?:|<\/?script|\b(?:fetch|eval|WebSocket|XMLHttpRequest|importScripts|Function|sendBeacon)\s*\(|\bimport\b|\binnerHTML\b|\bdocument\.cookie\b/i.test(code))return null
  if(path==="rules.js"&&(!/^function\s+decide\s*\(\s*input\s*\)\s*\{/.test(code)||!code.endsWith("}")||!code.includes("allowed")||!code.includes("message")||/\b(window|document|localStorage|sessionStorage|globalThis)\b/.test(code)))return null
  if(path==="style.css"&&(!code.includes("{")||!code.includes("}")||/url\s*\(|@import|[<>]/i.test(code)))return null
  if(path==="app.js"&&(!code.includes("design-data")||!code.includes("decide(")||!code.includes("textContent")))return null
  return code+"\n"
}
