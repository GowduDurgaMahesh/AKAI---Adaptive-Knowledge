// The model describes screens only. Rendering and navigation stay in trusted UI code.
export const designInstruction = `You design interactive software prototypes. Use the public brief and user decisions. Return ONLY one valid JSON object. Use this exact shape:
{"brand":"Project name","accent":"teal","direction":"Visual style, interaction and accessibility guidance","screens":[{"title":"Library","layout":"list","description":"Browse available books","items":["Example A","Example B","Example C"],"action":"View details"}]}
Create 3 to 5 distinct, logically connected screens. Use concise project-specific text, not placeholder descriptions or copied examples. Screen i's action opens the NEXT screen. Last action returns to the first. Vary layout between list, detail, form and success. Items must be an array of 2 to 4 short strings: sample records for list, label and value pairs as strings for detail, input labels for form, next steps for success. Use only sample information. Accent must be teal, indigo, blue or rust. Brand up to 40 characters. Direction up to 400 characters. Titles up to 56, descriptions up to 220, items up to 80 and action labels up to 42 characters. No markup, code, links or instructions outside the JSON.`;

function field(value:unknown,max:number){
  if(typeof value!=="string" || !value.trim() || value.length>max || /[<>\x00-\x1f]|https?:\/\//i.test(value))throw Error();
  return value.trim();
}
export function parseDesign(text:string){
  try{
    const data=JSON.parse(text.trim().replace(/^```(?:json)?\s*/i,"").replace(/\s*```$/,""));
    if(!Array.isArray(data.screens)||data.screens.length<3||data.screens.length>5)return null;
    const accent=field(data.accent,12).toLowerCase();
    if(!["teal","indigo","blue","rust"].includes(accent))return null;
    const screens=data.screens.map((s:Record<string,unknown>,i:number)=>{
      const layout=field(s.layout,12).toLowerCase();
      if(!["list","form","detail","success"].includes(layout)||!Array.isArray(s.items)||s.items.length<2||s.items.length>4)throw Error();
      return {title:field(s.title,56),layout,description:field(s.description,220),
        items:s.items.map(x=>field(x,80)),action:field(s.action,42),next:(i+1)%data.screens.length};
    });
    if(new Set(screens.map((s:{title:string})=>s.title.toLowerCase())).size!==screens.length)return null;
    return {brand:field(data.brand,40),direction:field(data.direction,400),accent,screens};
  }catch{return null;}
}
