// Draws small synthetic bank statements for the import tests. No real statement is stored here.
const { createHash } = require("node:crypto");

function width(text, size) {
  return [...text].reduce((sum, c) => sum + (/[\d₹]/.test(c) ? 0.556 : /[.,\s]/.test(c) ? 0.278 : 0.5), 0) * size;
}

function rc4(key, data) {
  const s = Array.from({length:256},(_, i)=>i);
  for (let i=0,j=0;i<256;i++) { j=(j+s[i]+key[i%key.length])&255; [s[i],s[j]]=[s[j],s[i]]; }
  let i=0,j=0;
  return Buffer.from(data.map(byte=>{
    i=(i+1)&255; j=(j+s[i])&255; [s[i],s[j]]=[s[j],s[i]];
    return byte^s[(s[i]+s[j])&255];
  }));
}

// Each page is a list of [text, x, y, "right"]. y runs from the top of an A4 page.
function makePdf(pages, { password, size = 8 } = {}) {
  const id = createHash("md5").update(JSON.stringify(pages)).digest();
  const padding = Buffer.from("28BF4E5E4E758A4164004E56FFFA01082E2E00B6D0683E802F0CA9FE6453697A","hex");
  let key, security = "";
  if (password) {
    const secret = Buffer.concat([Buffer.from(password,"latin1"),padding]).subarray(0,32);
    const owner = rc4(createHash("md5").update(secret).digest().subarray(0,5),secret);
    const permissions = Buffer.from([0xfc,0xff,0xff,0xff]);
    key = createHash("md5").update(Buffer.concat([secret,owner,permissions,id])).digest().subarray(0,5);
    security = `<</Filter/Standard/V 1/R 2/P -4/O<${owner.toString("hex")}>/U<${rc4(key,padding).toString("hex")}>>>`;
  }
  const objects = ["<</Type/Catalog/Pages 2 0 R>>",
    `<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_, i)=>`${4+i*2} 0 R`).join(" ")}]>>`,
    "<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>"];
  pages.forEach((items,index)=>{
    const number = 5+index*2;
    let body = Buffer.from(items.map(([text,x,y,align])=>
      `BT /F1 ${size} Tf ${(align==="right"?x-width(text,size):x).toFixed(2)} ${842-y} Td (${text.replace(/[\\()]/g,"\\$&")}) Tj ET`).join("\n"),"latin1");
    if (key) body = rc4(createHash("md5").update(Buffer.concat([key,Buffer.from([number&255,number>>8,0,0,0])])).digest().subarray(0,10),body);
    objects.push(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</Font<</F1 3 0 R>>>>/Contents ${number} 0 R>>`,
      Buffer.concat([Buffer.from(`<</Length ${body.length}>>stream\n`),body,Buffer.from("\nendstream")]));
  });
  if (security) objects.push(security);
  const parts = [Buffer.from("%PDF-1.4\n")], offsets = [];
  let length = parts[0].length;
  const push = value => { const part = Buffer.from(value,"latin1"); parts.push(part); length += part.length; };
  objects.forEach((object,i)=>{ offsets.push(length); push(`${i+1} 0 obj\n`); push(Buffer.isBuffer(object)?object.toString("latin1"):object); push("\nendobj\n"); });
  const start = length;
  push(`xref\n0 ${objects.length+1}\n0000000000 65535 f \n${offsets.map(n=>`${String(n).padStart(10,"0")} 00000 n \n`).join("")}`);
  push(`trailer<</Size ${objects.length+1}/Root 1 0 R/ID[<${id.toString("hex")}><${id.toString("hex")}>]${security?`/Encrypt ${objects.length} 0 R`:""}>>\nstartxref\n${start}\n%%EOF`);
  return Buffer.concat(parts);
}

// Separate withdrawal and deposit columns, wrapped narrations and a closing balance.
function savings(entries, opening = 10000) {
  const money = value => value.toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2});
  const page = [["Statement of account",40,40],["Currency : INR",40,52],
    ["Date",40,100],["Narration",150,100],["Chq./Ref.No.",290,100],["Value Dt",355,100],
    ["Withdrawal Amt.",400,100],["Deposit Amt.",470,100],["Closing Balance",525,100]];
  let y = 118, balance = opening;
  for (const [date,notes,amount] of entries) {
    balance += amount;
    const lines = [].concat(notes);
    page.push([date,36,y],[lines[0],75,y],["0000012345678901",285,y],[date,355,y],
      [money(Math.abs(amount)),amount<0?455:518,y,"right"],[money(balance),585,y,"right"]);
    lines.slice(1).forEach((line,i)=>page.push([line,75,y+10*(i+1)]));
    y += 10*lines.length+6;
  }
  page.push(["STATEMENT SUMMARY",40,y+20],["Opening Balance",40,y+32],["Debits",200,y+32],["Credits",300,y+32],
    [money(opening),40,y+44],["This is a computer generated statement",40,800]);
  return page;
}
module.exports = { makePdf, savings };
