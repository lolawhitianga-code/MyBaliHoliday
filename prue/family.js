let form = {};
try{ form = JSON.parse(localStorage.getItem("prueReunion")) ?? {}; }catch(e){}

export const NAME = form.name?.trim() || "The Smith family reunion";
export const WHEN = "2 to 4 October 2027";

/** @type {Record<string, string>} */
export const LOTS = { top:"Bill and Dot", maureen:"Maureen's lot", jan:"Jan's lot", barry:"Barry's lot", trev:"Trev's lot" };

/** @type {{id:string, g:"m"|"f", name:string, age:string, lot:string, parents?:string[], partner?:string}[]} */
export const PEOPLE = [
  { id:"bill", g:"m", name:"Bill", age:"84", lot:"top", parents:["nan","pop"], partner:"dot" },
  { id:"dot", g:"f", name:"Dot", age:"81", lot:"top", partner:"bill" },
  { id:"nev", g:"m", name:"Nev", age:"79", lot:"top", parents:["nan","pop"] },
  { id:"gaz", g:"m", name:"Gaz", age:"50", lot:"top", parents:["nev"] },
  { id:"maureen", g:"f", name:"Maureen", age:"60", lot:"maureen", parents:["bill","dot"], partner:"col" },
  { id:"col", g:"m", name:"Col", age:"63", lot:"maureen", partner:"maureen" },
  { id:"kylie", g:"f", name:"Kylie", age:"37", lot:"maureen", parents:["maureen","col"], partner:"brett" },
  { id:"brett", g:"m", name:"Brett", age:"39", lot:"maureen", partner:"kylie" },
  { id:"ruby", g:"f", name:"Ruby", age:"8", lot:"maureen", parents:["kylie","brett"] },
  { id:"ned", g:"m", name:"Ned", age:"5", lot:"maureen", parents:["kylie","brett"] },
  { id:"jan", g:"f", name:"Jan", age:"54", lot:"jan", parents:["bill","dot"], partner:"keith" },
  { id:"keith", g:"m", name:"Keith", age:"56", lot:"jan", partner:"jan" },
  { id:"zoe", g:"f", name:"Zoe", age:"19", lot:"jan", parents:["jan","keith"] },
  { id:"barry", g:"m", name:"Barry", age:"48", lot:"barry", parents:["bill","dot"], partner:"deb" },
  { id:"deb", g:"f", name:"Deb", age:"45", lot:"barry", partner:"barry" },
  { id:"tilly", g:"f", name:"Tilly", age:"12", lot:"barry", parents:["barry","deb"] },
  { id:"archie", g:"m", name:"Archie", age:"9", lot:"barry", parents:["barry","deb"] },
  { id:"trev", g:"m", name:"Trev", age:"41", lot:"trev", parents:["bill","dot"], partner:"shaz" },
  { id:"shaz", g:"f", name:"Shaz", age:"36", lot:"trev", partner:"trev" },
  { id:"max", g:"m", name:"Max", age:"8 months", lot:"trev", parents:["trev","shaz"] }
];

/** @type {{name:string, who:string[], lot:string, from:string, coming:"Coming"|"Maybe"|"Can't make it", time?:string, travel?:string, spare?:number, bed?:string, brings:string}[]} */
export const FAMILIES = [
  { name:"Bill and Dot", who:["bill","dot"], lot:"top", from:"Narromine", coming:"Coming", time:"Already here", travel:"They live here", bed:"Home", brings:"Dot's pavlova" },
  { name:"Jan and Keith", who:["jan","keith","zoe"], lot:"jan", from:"Brisbane", coming:"Coming", time:"10.40 am", travel:"Flying to Dubbo", bed:"Motel room 6", brings:"Cheese and biscuits" },
  { name:"Maureen and Col", who:["maureen","col"], lot:"maureen", from:"Orange", coming:"Coming", time:"11.30 am", travel:"Driving", spare:2, bed:"Caravan site 12", brings:"Potato bake" },
  { name:"Kylie and Brett", who:["kylie","brett","ruby","ned"], lot:"maureen", from:"Newcastle", coming:"Coming", time:"1 pm", travel:"Driving", bed:"Cabin 3", brings:"Sausage rolls" },
  { name:"Barry and Deb", who:["barry","deb","tilly","archie"], lot:"barry", from:"Tamworth", coming:"Coming", time:"1.15 pm", travel:"Driving", spare:1, bed:"Cabin 4", brings:"Barry's brisket" },
  { name:"Nev", who:["nev"], lot:"top", from:"Trangie", coming:"Coming", time:"2 pm", travel:"Driving", spare:3, bed:"Bill and Dot's sofa", brings:"Lamingtons" },
  { name:"Trev and Shaz", who:["trev","shaz","max"], lot:"trev", from:"Cobar", coming:"Maybe", time:"3 pm", travel:"Driving", bed:"Cabin 5", brings:"The big esky" },
  { name:"Gaz", who:["gaz"], lot:"top", from:"Perth", coming:"Can't make it", brings:"A video hello" }
];

/** @type {{day:string, date:string, note?:string, items:{t:string, what:string, where:string, who:string}[]}[]} */
export const PLAN = [
  { day:"Saturday", date:"2 October", items:[
    { t:"12 pm", what:"Check in, name tags on", where:"The caravan park", who:"Deb" },
    { t:"2 pm", what:"Aviation museum", where:"See the Wright Flyer", who:"Bill" },
    { t:"4 pm", what:"Family cricket", where:"Dundas Park", who:"Brett" },
    { t:"6 pm", what:"BBQ tea", where:"Everyone brings a plate", who:"Barry" },
    { t:"8 pm", what:"Campfire and yarns", where:"Bring a chair and a jumper", who:"Nev" }
  ] },
  { day:"Sunday", date:"3 October", note:"Clocks go forward an hour overnight", items:[
    { t:"9 am", what:"The zoo", where:"Dubbo, about half an hour", who:"Kylie" },
    { t:"1 pm", what:"Long lunch by the river", where:"Rotary Park", who:"Jan" },
    { t:"3 pm", what:"Bush olympics", where:"Rotary Park", who:"Trev" },
    { t:"5 pm", what:"The big family photo", where:"Everyone in a hat", who:"Zoe" },
    { t:"6 pm", what:"Reunion dinner, then Family's Got Talent", where:"The museum hall", who:"Maureen" }
  ] },
  { day:"Monday", date:"4 October", items:[
    { t:"8 am", what:"Cook-up breakfast", where:"The camp kitchen", who:"Col" },
    { t:"10 am", what:"Walk round the wetlands", where:"Take the binoculars", who:"Keith" },
    { t:"12 pm", what:"Raffle, prizes and goodbyes", where:"The caravan park", who:"Dot" }
  ] }
];
